import test from 'node:test';
import assert from 'node:assert/strict';
import {environment} from './support/d1.mjs';
import {editProfile,myProfile} from '../lib/profile-api.mjs';
import {studyRecords} from '../lib/study-api.mjs';
import {profileAsset} from '../lib/profile-assets.mjs';
import {getWriting,putWriting,nextEdition} from '../lib/writing-api.mjs';
import {challengeId,paintMarks,rebaseMarks,validMarks} from '../public/js/writing-text.js';

const base='https://fixture.test';
const first={'X-Mutolaa-Profile':'1'.repeat(64)},second={'X-Mutolaa-Profile':'2'.repeat(64)};
const owner={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test','X-Mutolaa-Manage':'1'};
const jsonRequest=(path,headers,body,method=body?'PUT':'GET')=>new Request(base+path,{method,headers:{Origin:base,'Content-Type':'application/json',...headers},body:body?JSON.stringify(body):undefined});
async function setup(){
 const env=environment();for(const h of [first,second])await editProfile(jsonRequest('/api/profile',h,{firstName:'Test',lastName:'Learner',revision:0}),env);
 const files=new Map();
 env.BUCKET={async head(k){return files.get(k);},async put(k,bytes,opt){if(files.has(k))return null;const obj={body:bytes,httpMetadata:opt.httpMetadata};files.set(k,obj);return obj;},async get(k){return files.get(k);}};
 return env;
}
const draft=()=>({task:2,id:crypto.randomUUID(),title:'City life',prompt:'Discuss urban living.',body:'The city is changing.',notes:'Maqolani qayta tekshir.',marks:[[4,8,'mint']],edition:1,revision:0});
const create=(e,h,data)=>putWriting(jsonRequest('/api/writing',h,data),e);
const get=(e,h,id,edition)=>getWriting(jsonRequest('/api/writing?'+new URLSearchParams({id,...(edition?{edition}:{})}),h),e);
const version=(e,h,s,suggestion)=>nextEdition(jsonRequest('/api/writing',h,{id:s.id,edition:s.edition,revision:s.revision,suggestion},'POST'),e);

test('owner opens exactly the selected learner across devices, without needing that learner’s device credential',async()=>{
 const e=await setup(),saved=(await (await create(e,first,draft())).json()).entry;
 assert.equal((await (await myProfile(jsonRequest('/api/profile',owner),e)).json()).profile.id,1);
 const admin=(await (await get(e,owner,saved.id)).json()).entry;assert.equal(admin.body,saved.body);
 assert.equal((await create(e,owner,{...admin,notes:'Owner edit'})).status,200);
 assert.equal((await (await get(e,first,saved.id)).json()).entry.notes,'Owner edit');
 assert.equal((await get(e,second,saved.id)).status,404);
 for(const [h,status] of [[{...second,'X-Mutolaa-Manage':'1'},401],[{...owner,'oai-authenticated-user-email':'other@example.test'},403],[{...owner,'X-Mutolaa-Expected-Profile':'2'},409],[{...owner,'X-Mutolaa-Manage':'999'},404]]){
   assert.equal((await get(e,h,saved.id)).status,status);
   assert.equal((await studyRecords(jsonRequest('/api/study',h),e)).status,status);
 }
});

test('each edition retains its text, highlights, notes and revision when a manual or AI revision is accepted',async()=>{
 const e=await setup(),a=(await (await create(e,first,draft())).json()).entry;
 const b=(await (await version(e,first,a)).json()).entry;assert.equal(b.edition,2);assert.equal(b.notes,'');assert.deepEqual(b.marks,a.marks);
 assert.equal((await version(e,first,a)).status,409);
 const updated=(await (await create(e,first,{...b,body:'Cities are changing.',notes:'Ko‘plik ishlatildi.',marks:[[0,6,'yellow']]})).json()).entry;
 const c=(await (await version(e,owner,updated,'Urban areas are changing.')).json()).entry;
 assert.equal(c.edition,3);assert.equal(c.body,'Urban areas are changing.');assert.deepEqual(c.marks,[]);assert.equal(c.notes,'');
 assert.deepEqual((await (await get(e,first,a.id,1)).json()).entry,a);
 assert.deepEqual((await (await get(e,first,a.id,2)).json()).entry,updated);
 assert.equal((await create(e,owner,{...a,notes:'Eski versiyaga qayd.'})).status,200);
 assert.equal((await (await get(e,first,a.id)).json()).entry.edition,3);
 assert.equal((await create(e,first,{...a,notes:'Stale edit'})).status,409);
});

test('study resources sync with revision checks, safe retries, separate learners and deletion tombstones',async()=>{
 const e=await setup(),key='mutolaa.vocab-transcript.1/practice-a';
 const send=(h,value,revision)=>studyRecords(jsonRequest('/api/study',h,{key,value,revision}),e);
 const resp=await send(first,'This is the transcript.',0);assert.equal(resp.status,200);const orig=(await resp.json()).record;
 assert.equal((await (await send(owner,orig.value,0)).json()).record.revision,orig.revision);
 assert.equal((await (await send(owner,'Updated transcript.',1)).json()).record.revision,2);
 assert.equal((await send(first,'Offline conflicting edit',1)).status,409);
 assert.equal((await (await studyRecords(jsonRequest('/api/study',second),e)).json()).items.length,0);
 assert.equal((await (await send(owner,null,2)).json()).record.revision,3);
 assert.equal((await send(first,'Recreate from an old browser',0)).status,409);
 const material={key:'15/1/listening-1',revision:0,value:JSON.stringify({text:'The audio transcript',keyText:'1. twelve'})};
 assert.equal((await studyRecords(jsonRequest('/api/study?collection=material',owner,material),e)).status,200);
 assert.equal((await (await studyRecords(jsonRequest('/api/study?collection=material&index=1',first),e)).json()).items[0].key,material.key);
});

test('Task 1 images persist across versions and are owner scoped and content checked',async()=>{
 const e=await setup(),imageId=crypto.randomUUID(),path='/api/files?kind=image&id='+imageId;
 const upload=(h,bytes)=>profileAsset(new Request(base+path,{method:'PUT',headers:{Origin:base,...h},body:new Uint8Array(bytes)}),e);
 assert.equal((await upload(first,[72,84,77,76])).status,415);
 assert.equal((await upload(first,[137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82])).status,200);
 const h=await profileAsset(jsonRequest(path,owner),e);assert.equal(h.headers.get('content-type'),'image/png');
 assert.equal((await profileAsset(jsonRequest(path,second),e)).status,404);
 const d={...draft(),imageId,task:1};
 assert.equal((await create(e,second,d)).status,422);
 assert.equal((await create(e,first,{...d,task:2})).status,422);
 const initial=(await (await create(e,owner,d)).json()).entry;
 const next=(await (await version(e,owner,initial)).json()).entry;
 assert.equal(next.imageId,imageId);
 assert.equal((await create(e,owner,{...next,imageId:''})).status,200);
 assert.equal((await (await get(e,first,d.id,1)).json()).entry.imageId,imageId);
});

test('highlight offsets survive typing, replacement, overlaps and removal',()=>{
 const s='The city grew.',m=[[4,8,'mint']];
 assert.deepEqual(rebaseMarks(m,s,'Yesterday '+s),[[14,18,'mint']]);
 assert.deepEqual(rebaseMarks(m,s,'The town grew.'),[]);
 assert.deepEqual(paintMarks(m,5,7,'rose'),[[4,5,'mint'],[5,7,'rose'],[7,8,'mint']]);
 assert.deepEqual(paintMarks(m,6,12,'clear'),[[4,6,'mint']]);
 assert.equal(validMarks([[2,5,'mint'],[4,6,'rose']],20),false);
});

test('the grammar assistant keeps Task 1 quantities, trends and entities intact when evaluating suggestions',async()=>{
 const {faithfulSentence,sentenceUnits}=await import('../public/js/writing-suggestions.js');
 assert.equal(faithfulSentence('The number of passengers rose from 20 to 30.','The number of cruise ships decreased from 20 to 30.'),false);
 assert.equal(faithfulSentence('Car ownership rose to 20%.','Car ownership rose to 30%.'),false);
 assert.equal(faithfulSentence('Many people believes we should invest in schools.','Many people believe we should invest in schools.'),true);
 assert.equal(faithfulSentence('People do not live alone.','People do live alone.'),false);
 const essay='The ratio was 2.5 percent.\n\nIt rose in 2010.';
 assert.equal(sentenceUnits(essay).join(''),essay);
});

const refApi='/api/study?collection=writing';
const term=(text,meaning='',example='')=>JSON.stringify({term:text,meaning,example});
const listRefs=(env,headers,prefix,after='')=>studyRecords(jsonRequest(refApi+'&'+new URLSearchParams({prefix,after}),headers),env);
const putRef=(env,headers,key,value,revision)=>studyRecords(jsonRequest(refApi,headers,{key,value,revision}),env);

test('each day and learner owns an initially empty notebook with independently editable words and chunks',async()=>{
 const env=await setup(),day=challengeId(1),prefix='2/'+day+'/',next='2/'+challengeId(2)+'/';
 const word=prefix+'words/'+crypto.randomUUID(),chunk=prefix+'chunks/'+crypto.randomUUID();
 assert.deepEqual((await (await listRefs(env,first,prefix)).json()).items,[]);
 const [a,b]=await Promise.all([putRef(env,first,word,term('venue','musobaqa joyi','The venue is open.'),0),
  putRef(env,first,chunk,term('bring lasting benefits'),0)]);
 assert.equal(a.status,200);assert.equal(b.status,200);
 const listed=await (await listRefs(env,owner,prefix)).json();
 assert.deepEqual(listed.items.map(r=>r.key),[chunk,word]);
 assert.deepEqual((await (await listRefs(env,first,next)).json()).items,[]);
 assert.deepEqual((await (await listRefs(env,second,prefix)).json()).items,[]);
 assert.equal((await putRef(env,second,word,term('other learner'),0)).status,200);
 const updated=term('sports venue','sport inshooti','The sports venue opened in May.');
 assert.equal((await (await putRef(env,owner,word,updated,1)).json()).record.revision,2);
 assert.equal((await (await putRef(env,first,word,updated,1)).json()).record.revision,2);
 const stale=await putRef(env,first,word,null,1);
 assert.equal(stale.status,409);assert.equal((await stale.json()).record.value,updated);
 assert.equal((await putRef(env,owner,word,null,2)).status,200);
 assert.deepEqual((await (await listRefs(env,first,prefix)).json()).items.map(r=>r.key),[chunk]);
 assert.equal((await putRef(env,first,word,updated,0)).status,409);
 assert.equal((await (await get(env,first,day)).json()).entry.revision,0);
 const challengeList=await getWriting(jsonRequest('/api/writing?collection=challenge',first),env);
 assert.deepEqual((await challengeList.json()).items.map(s=>s.id),[day]);
 assert.equal((await putRef(env,first,chunk,null,1)).status,200);
 assert.equal((await get(env,first,day)).status,404);
 assert.equal((await (await listRefs(env,second,prefix)).json()).items[0].value,term('other learner'));
 assert.equal((await putRef(env,first,'1/'+day+'/words/'+crypto.randomUUID(),term('wrong task'),0)).status,422);
 assert.equal((await listRefs(env,first,'')).status,400);
 assert.equal((await putRef(env,first,word,term(' '),0)).status,422);
 assert.equal((await putRef(env,first,word,term('a'.repeat(241)),0)).status,422);
});

test('a reference-first personal writing reopens from the notebook and its terms remain shared across essay versions',async()=>{
 const env=await setup(),essay={...draft(),task:1},prefix='1/'+essay.id+'/',key=prefix+'chunks/'+crypto.randomUUID();
 const other=crypto.randomUUID();
 assert.equal((await putRef(env,first,key,term('rose steadily','barqaror oshdi'),0)).status,200);
 const placeholder=(await (await get(env,first,essay.id)).json()).entry;
 assert.equal(placeholder.revision,0);
 const notebook=await getWriting(jsonRequest('/api/writing?task=1',first),env);
 assert.equal((await notebook.json()).items.find(row=>row.id===essay.id).firstTerm,'rose steadily');
 assert.deepEqual((await (await listRefs(env,first,'1/'+other+'/')).json()).items,[]);
 assert.equal((await putRef(env,first,'2/'+essay.id+'/words/'+crypto.randomUUID(),term('wrong task'),0)).status,409);
 const saved=(await (await create(env,first,essay)).json()).entry;
 assert.equal(saved.revision,1);assert.equal(saved.body,essay.body);
 const next=(await (await version(env,first,saved)).json()).entry;
 assert.equal(next.edition,2);
 assert.equal((await (await listRefs(env,owner,prefix)).json()).items[0].value,term('rose steadily','barqaror oshdi'));
 assert.equal((await putRef(env,owner,key,null,1)).status,200);
 assert.equal((await (await get(env,first,essay.id,1)).json()).entry.body,essay.body);
 assert.equal((await (await get(env,first,essay.id)).json()).entry.edition,2);
});

test('writing vocabulary pagination returns every personal entry exactly once after a deletion',async()=>{
 const env=await setup(),id=crypto.randomUUID(),prefix='2/'+id+'/',keys=[];
 for(let n=0;n<35;n++){
  const key=prefix+(n%2?'words/':'chunks/')+crypto.randomUUID();keys.push(key);
  assert.equal((await putRef(env,first,key,term('Entry '+n),0)).status,200);
 }
 assert.equal((await putRef(env,first,keys.pop(),null,1)).status,200);
 const page=await (await listRefs(env,first,prefix)).json();
 assert.equal(page.items.length,32);assert.ok(page.next);
 const end=await (await listRefs(env,first,prefix,page.next)).json();
 assert.equal(end.next,null);
 assert.deepEqual([...page.items,...end.items].map(r=>r.key),keys.sort());
});
