import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import book from '../public/content/speakup.json' with {type:'json'};
import {speakUpQuestions,speakingQuestions} from '../lib/speaking-catalogue.mjs';
import {parseSpeakingRef} from '../public/js/writing-reference-data.js';
import {environment} from './support/d1.mjs';
import {editProfile} from '../lib/profile-api.mjs';
import {speakingAudio} from '../lib/speaking-api.mjs';
import {studyRecords} from '../lib/study-api.mjs';

test('SpeakUp has the original PDF and every chapter, cue card, model answer and bilingual term',()=>{
 const pdf=readFileSync(new URL('../public/books/speakup.pdf',import.meta.url));
 assert.equal(createHash('sha256').update(pdf).digest('hex'),'a87bd36da7af47b25e2f5fbcf6c4fd0a76b9ffc6248d9d57bfc7dcb53e8f264e');
 assert.equal(book.length,89);
 const ids=[],pages=new Set();
 let models=0,exercises=0,terms=0;
 book.forEach((t,i)=>{
  assert.equal(t.id,i+1);
  assert.equal(t.part,t.id<30?1:t.id<60?2:3);
  const words=t.questions.flatMap(q=>q.terms?.map(entry=>entry[0].toLowerCase())||[]);
  assert.ok(t.instruction && t.bank.length>=6 && t.bank.every(x=>words.includes(x.toLowerCase())));
  assert.equal(t.questions[0].page,t.page);
  for(const q of t.questions){
   ids.push(q.id);pages.add(q.page);
   assert.equal(parseSpeakingRef(q.id+'/',true)?.question,q.id);
   assert.ok(speakingQuestions.has(q.id)&&q.text&&q.answer&&q.marks.length);
   for(const [a,b] of q.marks)assert.ok(a>=0&&b>a&&b<=q.answer.length&&q.answer.slice(a,b).trim());
   if(t.part===2)assert.ok(q.cues.length>=3 && q.cues.every(c=>c.trim()));
   if(q.terms){
    models++;terms+=q.terms.length;
    assert.equal(q.examples.length,q.terms.length);
    for(const loc of q.examples){
     if(loc===null||loc==='prompt')continue;
     const [start,end]=loc;
     assert.ok(start>=0&&end>start&&end<=q.answer.length&&q.answer.slice(start,end).trim());
    }
    for(const row of q.terms)assert.ok(row.length===3&&row.every(s=>s.trim()));
   }else exercises++;
  }
 });
 assert.deepEqual([models,exercises,terms,pages.size],[296,207,1229,269]);
 const first=book[0].questions[0];
 assert.match(first.answer.slice(...first.examples[1]),/took a gap year/);
 assert.deepEqual(ids,[...speakUpQuestions]);
 assert.equal(speakingQuestions.size,535+503);
});
const user={'X-Mutolaa-Profile':'a'.repeat(64)},other={'X-Mutolaa-Profile':'b'.repeat(64)};
const request=(path,headers,body)=>new Request('https://fixture.test'+path,{headers:{...headers,'Content-Type':'application/json'},method:body?'PUT':'GET',body:body?JSON.stringify(body):undefined});
async function setup(){
 const env=environment();
 for(const h of [user,other])await editProfile(request('/api/profile',h,{firstName:'Study',lastName:'Book',revision:0}),env);
 return env;
}
test('SpeakUp uses separate learner keys and enforces revision, phrase, note and vocabulary rules',async()=>{
 const env=await setup(),id='su30-p01',key='mutolaa.speakup.1/'+id;
 const set=(item,data,revision=0,url='/api/study')=>studyRecords(request(url,user,{key:item,value:JSON.stringify(data),revision}),env);
 const read=async h=>(await (await studyRecords(request('/api/study?key='+encodeURIComponent(key),h),env)).json()).record;
 const v={notes:'Ak-Saray',used:[1,3]};
 assert.equal((await set(key,v)).status,200);
 assert.deepEqual(JSON.parse((await read(user)).value),v);
 assert.ok(!(await read(other)));
 assert.equal((await set(key,{notes:'Stale',used:[]})).status,409);
 for(const bad of [[8],[1,1],['0']])assert.equal((await set(key,{notes:'',used:bad},1)).status,422);
 assert.equal((await set(key,{notes:'X'.repeat(4001),used:[]},1)).status,422);
 assert.equal((await set('mutolaa.speakup.1/su30-p08',v)).status,422);
 for(const kind of ['words','chunks']){
  const ref=id+'/'+kind+'/'+crypto.randomUUID();
  assert.equal((await set(ref,{term:'well preserved',meaning:'yaxshi saqlangan',example:''},0,'/api/study?collection=speaking')).status,200);
 }
});
test('book recordings can have versions without affecting the 50-day challenge or another learner',async()=>{
 const env=await setup(),clips=new Map();
 env.BUCKET={head:key=>clips.get(key),get:key=>clips.get(key),delete:key=>clips.delete(key),put(key,body,{httpMetadata}){const obj={body,httpMetadata};clips.set(key,obj);return obj}};
 const q='su89-p03',uid=crypto.randomUUID();
 const call=(question,method,headers=user,id='')=>speakingAudio(new Request('https://fixture.test/api/speaking?'+new URLSearchParams({question,...(id?{id,duration:'2000'}:{})}),{method,headers,body:method==='PUT'?Buffer.from('RIFF1234WAVEfmt test'):undefined}),env);
 assert.equal((await call(q,'PUT',user,uid)).status,200);
 assert.equal((await call(q,'PUT',user,crypto.randomUUID())).status,200);
 assert.equal((await call(q,'GET',user,uid)).status,200);
 assert.equal((await call(q,'GET',other,uid)).status,404);
 assert.equal((await call('su89-p04','PUT',user,crypto.randomUUID())).status,400);
 const list=async key=>(await (await call(key,'GET')).json()).versions;
 assert.equal((await list(q)).length,2);
 assert.equal((await list('d01-p1-q01')).length,0);
 assert.equal((await call(q,'DELETE',user,uid)).status,200);
 assert.equal((await list(q)).length,1);
});
