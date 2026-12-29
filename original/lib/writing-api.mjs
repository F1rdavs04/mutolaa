import {error,json,readJsonBody,resourceAccess} from './profile-api.mjs';
import {challengeDay,challengeId,challengeLength,chartDay,chartId,chartLength,limits,reservedTask,validMarks,rebaseMarks,sameWriting,wordCount,writingId} from '../public/js/writing-text.js';

import {assetKey} from './profile-assets.mjs';
const fields='id, task, title, prompt, body, words, updated_at AS updatedAt, revision, edition, notes, marks, image_id AS imageId';
const unpack=row=>row?{...row,marks:JSON.parse(row.marks)}:null;
const byEdition='SELECT '+fields+' FROM writing_editions WHERE learner_id=? AND id=? AND edition=?';
const byId='SELECT '+fields+' FROM writing_entries WHERE learner_id = ? AND id = ?';
const pageSize=24;
const series={
  challenge:{task:2,day:challengeDay,range:[challengeId(1),challengeId(challengeLength)]},
  charts:{task:1,day:chartDay,range:[chartId(1),chartId(chartLength)]},
};

const unavailable=()=>error(503,'Yozuvlar omboriga ulanib bo‘lmadi. Qayta urinib ko‘ring.');

export async function getWriting(request,env){
  try{
    const {learner,failure}=await resourceAccess(request,env);if(failure)return failure;
    const params=new URL(request.url).searchParams,id=params.get('id'),collection=params.get('collection'),challenge=Object.hasOwn(series,collection||'')?series[collection]:null;
    if(id!==null){
      if(!writingId.test(id))return error(400,'Yozuv manzili xato.');
      if(challenge&&!challenge.day(id))return error(400,'Challenge kuni topilmadi.');
      const entry=await env.DB.prepare(byId).bind(learner.id,id).first();
      if(!entry)return challenge?json({entry:null}):error(404,'Yozuv topilmadi.');
      const which=params.get('edition'),number=which===null?entry.edition:Number(which);
      if(!Number.isSafeInteger(number)||number<1||number>entry.edition)return error(404,'Versiya topilmadi.');
      const row=number===entry.edition?entry:await env.DB.prepare(byEdition).bind(learner.id,id,number).first();
      return row?json({entry:unpack(row),latestEdition:entry.edition}):error(404,'Versiya topilmadi.');
    }
    if(challenge){
      const {results}=await env.DB.prepare('SELECT id, words, revision, length(trim(notes, char(9,10,13,32,160))) > 0 AS hasNotes, updated_at AS updatedAt FROM writing_entries WHERE learner_id = ? AND task = ? AND id BETWEEN ? AND ?')
        .bind(learner.id,challenge.task,...challenge.range).all();
      return json({items:results});
    }
    const task=Number(params.get('task'));
    if(task!==1&&task!==2)return error(400,'Task 1 yoki Task 2 ni tanlang.');
    const before=params.get('before'),reserved=Object.values(series).find(s=>s.task===task),args=[learner.id,task,...reserved.range];
    let cursor='';
    if(before!==null){
      const parts=before.split('.');
      if(parts.length!==2||!/^\d{1,15}$/.test(parts[0])||!writingId.test(parts[1]))return error(400,'Sahifa manzili xato.');
      cursor=' AND (updated_at, id) < (?, ?)';args.push(Number(parts[0]),parts[1]);
    }
    const columns=`id, task, title, substr(prompt,1,110) AS prompt, substr(body,1,110) AS body, words, edition, updated_at AS updatedAt, revision,
      CASE WHEN revision=0 THEN (SELECT json_extract(value,'$.term') FROM study_records
        WHERE learner_id=writing_entries.learner_id AND collection='writing' AND value IS NOT NULL
          AND resource_key LIKE (writing_entries.task||'/'||writing_entries.id||'/%') ORDER BY resource_key LIMIT 1) END AS firstTerm`;
    const {results}=await env.DB.prepare('SELECT '+columns+' FROM writing_entries WHERE learner_id = ? AND task = ? AND id NOT BETWEEN ? AND ?'+cursor+' ORDER BY updated_at DESC, id DESC LIMIT ?').bind(...args,pageSize+1).all();
    const items=results.slice(0,pageSize),end=items.at(-1);
    return json({items,next:results.length>pageSize?end.updatedAt+'.'+end.id:null});
  }catch{return unavailable();}
}

export async function putWriting(request,env){
  try{
    const {learner,failure}=await resourceAccess(request,env);if(failure)return failure;
    const input=await readJsonBody(request,260000,'Yozuvni kiriting.','Yozuvni o‘qib bo‘lmadi.');if(input.failure)return input.failure;
    const e=input.body;
    if(!e||typeof e.id!=='string'||!writingId.test(e.id)||![1,2].includes(e.task)||!Number.isSafeInteger(e.revision)||e.revision<0)return error(400,'Yozuvni qayta oching.');
    for(const [field,max] of Object.entries(limits)){
      if(typeof e[field]!=='string'||e[field].length>max)return error(422,'Maydon juda uzun yoki noto‘g‘ri.',field);
    }
    const challenge=reservedTask(e.id);
    if(challenge&&e.task!==challenge)return error(422,'Challenge uchun Task '+challenge+' ni tanlang.');
    const latest=unpack(await env.DB.prepare(byId).bind(learner.id,e.id).first());
    const edition=e.edition??1;
    if(!Number.isSafeInteger(edition)||edition<1||edition>(latest?.edition??1))return error(409,'Versiyalar ro‘yxatini qayta oching.');
    const archived=latest&&edition<latest.edition;
    const existing=archived?unpack(await env.DB.prepare(byEdition).bind(learner.id,e.id,edition).first()):latest;
    if(e.revision>0&&!existing)return error(404,'Yozuv topilmadi.');
    const notes=e.notes??existing?.notes??'',marks=e.marks??rebaseMarks(existing?.marks||[],existing?.body||'',e.body),imageId=e.imageId??existing?.imageId??'';
    if(typeof notes!=='string'||notes.length>16000||!validMarks(marks,e.body.length)||typeof imageId!=='string'||imageId&&(!writingId.test(imageId)||e.task!==1))return error(422,'Qayd, belgi yoki rasmni tekshiring.');
    if(challenge&&!existing?.revision&&!e.body.trim()&&!notes.trim())return error(422,(e.task===1?'Hisobot':'Insho')+' matni yoki xato qaydini kiriting.','body');
    if(!e.title.trim()&&!e.prompt.trim()&&!e.body.trim()&&!notes.trim()&&!imageId)return error(422,'Sarlavha, topshiriq yoki javobdan birini kiriting.');
    if(imageId&&imageId!==existing?.imageId&&!await env.BUCKET?.head(assetKey(learner.id,'image',imageId)))return error(422,'Rasmni yana yuklang.');
    const sent={...e,edition,notes,marks,imageId};
    if(sameWriting(sent,existing))return json({entry:existing,latestEdition:latest.edition});
    if(existing&&(existing.revision!==e.revision||existing.task!==e.task))return error(409,'Bu yozuv boshqa oynada o‘zgargan.');
    const words=wordCount(e.body),now=Date.now(),markText=JSON.stringify(marks);
    const table=archived?'writing_editions':'writing_entries';
    const mutation=!existing
      ?env.DB.prepare('INSERT INTO writing_entries (learner_id,id,task,title,prompt,body,words,updated_at,notes,marks,image_id) VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(learner_id,id) DO UPDATE SET title=excluded.title,prompt=excluded.prompt,body=excluded.body,words=excluded.words,updated_at=excluded.updated_at,notes=excluded.notes,marks=excluded.marks,image_id=excluded.image_id,revision=1 WHERE writing_entries.revision=0 AND writing_entries.task=excluded.task')
          .bind(learner.id,e.id,e.task,e.title,e.prompt,e.body,words,now,notes,markText,imageId)
      :env.DB.prepare('UPDATE '+table+' SET title=?,prompt=?,body=?,words=?,updated_at=?,notes=?,marks=?,image_id=?,revision=revision+1 WHERE learner_id=? AND id=? AND task=? AND revision=? AND edition=?')
          .bind(e.title,e.prompt,e.body,words,now,notes,markText,imageId,learner.id,e.id,e.task,e.revision,edition);
    const selected=archived?env.DB.prepare(byEdition).bind(learner.id,e.id,edition):env.DB.prepare(byId).bind(learner.id,e.id);
    const [,result]=await env.DB.batch([mutation,selected]);
    const saved=unpack(result.results[0]);
    if(!sameWriting(saved,sent))return error(409,'Bu yozuv boshqa oynada o‘zgargan.');
    return json({entry:saved,latestEdition:latest?.edition??1});
  }catch{return unavailable();}
}
export async function nextEdition(request,env){
  try{
    const {learner,failure}=await resourceAccess(request,env);if(failure)return failure;
    const input=await readJsonBody(request,260000,'Yozuvni tanlang.','Versiya ochilmadi.');if(input.failure)return input.failure;
    const {id,edition,revision,suggestion}=input.body||{};
    if(!writingId.test(id)||!Number.isSafeInteger(edition)||edition<1||!Number.isSafeInteger(revision)||revision<1)return error(422,'Joriy versiyani qayta oching.');
    if(suggestion!==undefined&&(typeof suggestion!=='string'||!suggestion.trim()||suggestion.length>limits.body))return error(422,'Tahrirlangan matnni tekshiring.');
    const source=await env.DB.prepare(byId).bind(learner.id,id).first();
    if(!source)return error(404,'Yozuv topilmadi.');
    if(source.edition!==edition||source.revision!==revision)return error(409,'Boshqa oynada yangi versiya yoki tahrir saqlangan. Yozuvni qayta oching.');
    const cols='learner_id,id,edition,task,title,prompt,body,words,notes,marks,image_id,updated_at,revision';
    const condition=' WHERE learner_id=? AND id=? AND edition=? AND revision=?';
    const args=[learner.id,id,edition,revision];
    const snapshot=env.DB.prepare('INSERT INTO writing_editions ('+cols+') SELECT '+cols+' FROM writing_entries'+condition+' ON CONFLICT(learner_id,id,edition) DO NOTHING').bind(...args);
    const body=suggestion??source.body;
    const advance=env.DB.prepare("UPDATE writing_entries SET edition=edition+1,revision=revision+1,notes='',marks=?,body=?,words=?,updated_at=?"+condition+' RETURNING '+fields)
      .bind(suggestion===undefined?source.marks:'[]',body,wordCount(body),Date.now(),...args);
    const [,created]=await env.DB.batch([snapshot,advance]);
    const entry=unpack(created.results[0]);
    return entry?json({entry,latestEdition:entry.edition}):error(409,'Yozuv yangilangan. Oxirgi versiyani qayta oching.');
  }catch{return unavailable();}
}
