import {error,json,resourceAccess} from './profile-api.mjs';
import {assetKey,saveProfileMedia} from './profile-assets.mjs';
import {writingId} from '../public/js/writing-text.js';
import {speakingQuestions} from './speaking-catalogue.mjs';

const table='speaking_recordings';
const columns='clip_id AS id, edition, duration_ms AS durationMs, created_at AS createdAt, replaces, active';
const scope='learner_id=? AND question=?';
const selectClip='SELECT '+columns+' FROM '+table+' WHERE '+scope+' AND clip_id=?';
const conflict=()=>error(409,'Bu audio boshqa qurilmada o‘zgargan. Javobingizni yangi versiya sifatida saqlashingiz mumkin.');
const info=row=>({id:row.id,edition:row.edition,durationMs:row.durationMs,createdAt:row.createdAt});

export async function speakingAudio(request,env){
 try{
  const {learner,failure}=await resourceAccess(request,env);if(failure)return failure;
  const query=new URL(request.url).searchParams,question=query.get('question'),id=query.get('id');
  if(request.method==='GET'&&!question&&!id){
   const {results}=await env.DB.prepare('SELECT question,COUNT(*) AS versions FROM '+table+' WHERE learner_id=? AND active=1 GROUP BY question').bind(learner.id).all();
   return json({items:results});
  }
  if(!speakingQuestions.has(question)||(id!==null&&!writingId.test(id)))return error(400,'Speaking savoli yoki audio manzili xato.');
  const args=[learner.id,question],key=clip=>assetKey(learner.id,'speaking',question+'/'+clip);
  const lookup=clip=>env.DB.prepare(selectClip).bind(...args,clip).first();
  if(request.method==='GET'){
   if(!id){
    const {results}=await env.DB.prepare('SELECT '+columns+' FROM '+table+' WHERE '+scope+' AND active=1 ORDER BY edition DESC').bind(...args).all();
    return json({versions:results.map(info)});
   }
   const row=await lookup(id);
   if(!row?.active)return error(404,'Audio yozuv topilmadi.');
   const obj=await env.BUCKET.get(key(id));if(!obj)return error(404,'Audio fayl topilmadi.');
   return new Response(obj.body,{headers:{'Content-Type':obj.httpMetadata.contentType,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
  }
  if(!id)return error(400,'Audio manzilini ko‘rsating.');
  const origin=request.headers.get('origin');
  if((origin&&origin!==new URL(request.url).origin)||request.headers.get('sec-fetch-site')==='cross-site')return error(403,'Audioni sayt ichidan tahrirlang.');
  if(request.method==='DELETE'){
   // Only the exact clip the learner selected can be deleted.
   const prior=await lookup(id);if(!prior)return error(404,'Audio yozuv topilmadi.');
   await env.DB.prepare('UPDATE '+table+' SET active=0 WHERE '+scope+' AND clip_id=? AND active=1').bind(...args,id).all();
   await env.BUCKET.delete(key(id));
   return json({deleted:id});
  }
  if(request.method!=='PUT')return error(405,'Amal mavjud emas.');
  const replaces=query.get('replaces')||'',durationMs=Number(query.get('duration')||0);
  if((replaces&&(!writingId.test(replaces)||replaces===id))||!Number.isSafeInteger(durationMs)||durationMs<0||durationMs>86400000)
   return error(422,'Audio versiyasi yoki davomiyligini tekshiring.');
  const existing=await lookup(id);
  if(existing){
   if(!existing.active||existing.replaces!==replaces)return conflict();
   if(replaces)await env.BUCKET.delete(key(replaces));
   return json({version:info(existing)});
  }
  if(replaces&&!(await lookup(replaces))?.active)return conflict();
  // Upload privately first. The clip becomes playable only when its database row is committed.
  if(!await env.BUCKET.head(key(id))){
   const uploaded=await saveProfileMedia(request,env,key(id),'audio',id);
   if(!uploaded.ok&&(uploaded.status!==409||!await env.BUCKET.head(key(id))))return uploaded;
  }
  const insert='INSERT INTO '+table+' (learner_id,question,clip_id,edition,replaces,duration_ms,created_at) ';
  const once=' ON CONFLICT(learner_id,question,clip_id) DO NOTHING';
  const now=Date.now();
  const queries=replaces?[
   env.DB.prepare(insert+'SELECT learner_id,question,?,edition,?,?,? FROM '+table+' WHERE '+scope+' AND clip_id=? AND active=1'+once)
    .bind(id,replaces,durationMs,now,...args,replaces),
   env.DB.prepare('UPDATE '+table+' SET active=0 WHERE '+scope+' AND clip_id=? AND EXISTS (SELECT 1 FROM '+table+' WHERE '+scope+' AND clip_id=? AND replaces=? AND active=1)')
    .bind(...args,replaces,...args,id,replaces),
  ]:[
   env.DB.prepare(insert+'SELECT ?,?,?,COALESCE(MAX(edition),0)+1,?,?,? FROM '+table+' WHERE '+scope+once)
    .bind(...args,id,'',durationMs,now,...args)
  ];
  queries.push(env.DB.prepare(selectClip).bind(...args,id));
  const result=await env.DB.batch(queries),saved=result.at(-1).results[0];
  if(!saved?.active){await env.BUCKET.delete(key(id));return conflict();}
  if(saved.replaces!==replaces)return conflict();
  if(replaces)await env.BUCKET.delete(key(replaces));
  return json({version:info(saved)});
 }catch{return error(503,'Audio yozuvlar omboriga ulanib bo‘lmadi. Qayta urinib ko‘ring.');}
}
