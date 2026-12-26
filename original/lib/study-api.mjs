import {speakingQuestions,speakUpQuestions} from './speaking-catalogue.mjs';
import {error,json,readJsonBody,resourceAccess} from './profile-api.mjs';
import {writingId,limits,validMarks} from '../public/js/writing-text.js';
import {studyKind,studyPrefixes,sampleLimit} from '../public/js/study-keys.js';
import {parseReferenceKey,parseSpeakingRef,referencePrefix,validReference} from '../public/js/writing-reference-data.js';
import {validWord} from '../public/js/vocabulary.js';
const material=/^(1[5-9]|2[01])\/[1-4]\/(reading-[1-3]|listening-[1-4])$/;
const slug=/^[a-z0-9-]{1,200}$/;
function validKey(family,key){
  if(typeof key!=='string'||key.length>400)return false;
  if(family==='material')return material.test(key);
  if(family==='writing')return Boolean(parseReferenceKey(key));
  if(family==='speaking')return speakingQuestions.has(parseSpeakingRef(key)?.question);
  const k=studyKind(key);if(k<0)return false;
  const id=key.slice(studyPrefixes[k].length);
  if(k===6)return speakUpQuestions.has(id);
  if(k===7)return speakingQuestions.has(id);
  if(k===8)return /^(reading|listening)\/[a-z0-9-]{1,200}$/.test(id);
  if([0,1,5].includes(k))return writingId.test(id);
  if(k===2)return /^[a-z0-9~-]+$/.test(id);
  return slug.test(id);
}
function validValue(family,key,value){
  if(value===null)return true;
  if(typeof value!=='string'||!value.length||value.length>1000000)return false;
  const k=studyKind(key);
  if(k===1)return value==='1';if(k===7)return value.length<=sampleLimit;
  if(k===3||k===8)return /^\d{1,16}$/.test(value);if(k===4)return value.length<=220000;
  let d;try{d=JSON.parse(value);}catch{return false;}
  if(!d||typeof d!=='object'||Array.isArray(d))return false;
  if(family==='writing'||family==='speaking')return validReference(d);
  if(family==='material')return ['text','questions','keyText','evidence'].every(n=>d[n]===undefined||typeof d[n]==='string'&&d[n].length<=220000)
    &&(!d.audioId||writingId.test(d.audioId))&&(!d.audioName||typeof d.audioName==='string'&&d.audioName.length<=512)&&(!d.seconds||Number.isFinite(d.seconds))
    &&Object.keys(d).every(n=>['text','questions','keyText','evidence','audioId','audioName','seconds'].includes(n));
  const id=key.slice(studyPrefixes[k].length);
  if(k===6)return Object.keys(d).length===2&&typeof d.notes==='string'&&d.notes.length<=4000&&Array.isArray(d.used)
    &&d.used.length<=8&&d.used.every(i=>Number.isInteger(i)&&i>=0&&i<8)&&new Set(d.used).size===d.used.length;
  if(k===9)return Object.keys(d).every(n=>n==='answers'||n==='marks')&&d.answers&&typeof d.answers==='object'&&!Array.isArray(d.answers)&&Object.keys(d.answers).length<=1000
    &&Object.entries(d.answers).every(([q,a])=>/^[0-9a-f]{6,8}$/.test(q)&&Array.isArray(a)&&a.length===2&&typeof a[0]==='string'&&a[0].length>0&&a[0].length<=12&&[0,1].includes(a[1]))
    &&(d.marks===undefined||Array.isArray(d.marks)&&d.marks.length<=1000&&d.marks.every(q=>typeof q==='string'&&/^[0-9a-f]{6,8}$/.test(q))&&new Set(d.marks).size===d.marks.length);
  if(k===2)return d.id===id&&validWord(d);
  if(k===5)return d.key===id&&writingId.test(d.id)&&[1,2].includes(d.task)&&Number.isSafeInteger(d.revision)&&d.revision>=0
    &&Number.isFinite(d.updatedAt)&&(!Object.hasOwn(d,'edition')||Number.isSafeInteger(d.edition)&&d.edition>0&&d.edition<=10000)
    &&Object.entries(limits).every(([name,max])=>typeof d[name]==='string'&&d[name].length<=max)
    &&(d.notes===undefined||typeof d.notes==='string'&&d.notes.length<=16000)&&validMarks(d.marks??[],d.body.length)
    &&(!d.imageId||d.task===1&&writingId.test(d.imageId));
  const dict=o=>o&&typeof o==='object'&&!Array.isArray(o);
  return d.id===id&&typeof d.name==='string'&&slug.test(d.unit)&&Array.isArray(d.passages)&&d.passages.every(p=>slug.test(p))
    &&Array.isArray(d.marks)&&d.marks.every(m=>m&&writingId.test(m.id)&&slug.test(m.pid)&&Number.isInteger(m.pi)&&m.pi>=0&&Number.isInteger(m.start)&&m.start>=0&&Number.isInteger(m.end)&&m.end>m.start&&(!m.note||typeof m.note==='string'))
    &&Number.isSafeInteger(d.count)&&d.count>0&&d.count<=100&&Number.isFinite(d.started)&&dict(d.answers)&&dict(d.flags)&&dict(d.notes)
    &&Object.entries(d.answers).every(([n,v])=>/^(?:(?:reading|listening)-)?\d{1,2}$/.test(n)&&typeof v==='string')
    &&Object.entries(d.notes).every(([n,v])=>/^(?:(?:reading|listening)-)?\d{1,2}$/.test(n)&&typeof v==='string')
    &&['finished','minutes','deadline','part','current','spent','since','day','timedStarted','reviewUntil'].every(n=>d[n]==null||Number.isFinite(d[n]))
    &&(!d.cambridge||Number.isInteger(d.cambridge.book)&&d.cambridge.book>=15&&d.cambridge.book<=21&&Number.isInteger(d.cambridge.test)&&d.cambridge.test>=1&&d.cambridge.test<=4&&['reading','listening','full'].includes(d.cambridge.kind)&&Number.isInteger(d.cambridge.part)&&d.cambridge.part>=0&&d.cambridge.part<=4);
}
// An untouched notebook has revision zero. Writing text turns it into a regular essay.
function referenceNotebook(db,learnerId,ref,key,value){
  const args=[learnerId,ref.id,ref.task];
  if(value!==null){
    return db.prepare(`INSERT INTO writing_entries(learner_id,id,task,title,prompt,body,words,updated_at,revision)
      SELECT ?,?,?,'','','',0,?,0 WHERE EXISTS
        (SELECT 1 FROM study_records WHERE learner_id=? AND collection='writing' AND resource_key=? AND value=?)
      ON CONFLICT(learner_id,id) DO NOTHING`).bind(...args,Date.now(),learnerId,key,value);
  }
  return db.prepare(`DELETE FROM writing_entries WHERE learner_id=? AND id=? AND task=? AND revision=0
    AND NOT EXISTS (SELECT 1 FROM study_records WHERE learner_id=? AND collection='writing' AND resource_key LIKE ? AND value IS NOT NULL)`)
    .bind(...args,learnerId,referencePrefix(ref.task,ref.id)+'%');
}

export async function studyRecords(request,env){
  try{
    const {learner,failure}=await resourceAccess(request,env);if(failure)return failure;
    const p=new URL(request.url).searchParams,family=p.get('collection')||'study';
    if(!['study','material','writing','speaking'].includes(family))return error(400,'Resurs turi xato.');
    const where=' FROM study_records WHERE learner_id=? AND collection=?';
    const select='SELECT resource_key AS key,value,revision'+where+' AND resource_key=?';
    if(request.method==='GET'){
      const key=p.get('key');
      if(key!==null){if(!validKey(family,key))return error(400,'Resurs manzili xato.');
        const record=await env.DB.prepare(select).bind(learner.id,family,key).first();return json({record});}
      const prefix=p.get('prefix')||'',after=p.get('after')||'';
      const validPrefix=family==='speaking'?speakingQuestions.has(parseSpeakingRef(prefix,true)?.question):family==='writing'?parseReferenceKey(prefix,true):!prefix||family==='material'&&/^(1[5-9]|2[01])\/[1-4]\/$/.test(prefix);
      if(after.length>400||!validPrefix)return error(400,'Sahifa manzili xato.');
      const listOnly=p.get('index')==='1',columns=listOnly?'resource_key AS key, revision':'resource_key AS key, value, revision';
      const filter=prefix?' AND resource_key LIKE ?':'',args=prefix?[prefix+'%']:[];
      const limit=family==='material'&&!listOnly?5:32;
      const {results}=await env.DB.prepare('SELECT '+columns+where+' AND resource_key>?'+filter+(listOnly||family==='writing'||family==='speaking'?' AND value IS NOT NULL':'')+' ORDER BY resource_key LIMIT ?').bind(learner.id,family,after,...args,limit).all();
      return json({items:results,next:results.length===limit?results.at(-1).key:null});
    }
    const input=await readJsonBody(request,1900000,'Resursni tanlang.','Resursni o‘qib bo‘lmadi.');if(input.failure)return input.failure;
    const {key,value,revision}=input.body||{};
    if(!validKey(family,key)||!Number.isSafeInteger(revision)||revision<0||!validValue(family,key,value))return error(422,'Resurs ma’lumotlarini tekshiring.');
    const ref=family==='writing'?parseReferenceKey(key):null;
    const taskMatch=ref?' AND NOT EXISTS (SELECT 1 FROM writing_entries WHERE learner_id=? AND id=? AND task<>?)':'';
    const write=env.DB.prepare('INSERT INTO study_records(learner_id,collection,resource_key,value,revision) SELECT ?,?,?,?,1 WHERE (?=0 OR EXISTS (SELECT 1'+where+' AND resource_key=? AND revision=?))'+taskMatch+' ON CONFLICT(learner_id,collection,resource_key) DO UPDATE SET value=excluded.value,revision=study_records.revision+1 WHERE study_records.revision=? AND study_records.value IS NOT excluded.value')
      .bind(learner.id,family,key,value,revision,learner.id,family,key,revision,...(ref?[learner.id,ref.id,ref.task]:[]),revision);
    const queries=[write,env.DB.prepare(select).bind(learner.id,family,key)];
    if(ref)queries.push(referenceNotebook(env.DB,learner.id,ref,key,value));
    const [,sel]=await env.DB.batch(queries);
    const record=sel.results[0];
    if(!record||record.value!==value)return json({message:'Bu resurs boshqa qurilmada yangilangan.',record:record||{key,value:null,revision:0}},409);
    return json({record});
  }catch{return error(503,'Profil resurslariga ulanib bo‘lmadi. Qayta urinib ko‘ring.');}
}
