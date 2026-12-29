import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {environment} from './support/d1.mjs';
import {editProfile} from '../lib/profile-api.mjs';
import {getWriting,putWriting} from '../lib/writing-api.mjs';
import {setStudyProfile} from '../public/js/profile-storage.js';
import {clearDraft,draftsFor,writeDraft} from '../public/js/writing-drafts.js';
import {challengeDay,challengeId,challengeLength,chartDay,chartId,chartLength,entryTitle,wordCount,writingId} from '../public/js/writing-text.js';

const origin='https://fixture.test',one='a'.repeat(64),two='b'.repeat(64);
const request=(path,key,body)=>new Request(origin+path,{method:body?'PUT':'GET',
  headers:{'X-Mutolaa-Profile':key,Origin:origin,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
const enroll=(env,key)=>editProfile(request('/api/profile',key,{firstName:'Test',lastName:'Writer',revision:0}),env);
const write=(env,key,e)=>putWriting(request('/api/writing',key,e),env);
const read=(env,key,search)=>getWriting(request('/api/writing?'+new URLSearchParams(search),key),env);
const entry=()=>({id:crypto.randomUUID(),task:1,title:'',prompt:'Changes in travel',body:'Rail rose by 2.5 percent.',revision:0});

test('a saved task reopens exactly, ignores retry duplicates and preserves concurrent revisions',async()=>{
  const env=environment();await enroll(env,one);await enroll(env,two);
  const a=entry(),put=await write(env,one,a);assert.equal(put.status,200);
  const {entry:first}=await put.json();assert.equal(first.words,5);assert.equal(first.revision,1);
  assert.equal((await (await write(env,one,a)).json()).entry.revision,1);
  const edit={...first,title:'Annual travel',body:'First line.\n\nSecond line.'};
  const renewed=(await (await write(env,one,edit)).json()).entry;
  assert.equal(renewed.revision,2);
  assert.deepEqual((await (await read(env,one,{id:a.id})).json()).entry,renewed);
  assert.equal((await write(env,one,{...first,body:'Changed elsewhere.'})).status,409);
  assert.equal((await write(env,one,edit)).status,200);
  assert.equal((await read(env,two,{id:a.id})).status,404);
  assert.equal((await write(env,two,{...renewed,body:'Other learner.'})).status,404);
  assert.equal((await read(env,'',{task:1})).status,401);
  assert.equal((await write(env,one,{...entry(),body:'',prompt:'',title:'   '})).status,422);
  const essay={...entry(),task:2,title:'Education'};
  await write(env,one,essay);
  assert.deepEqual((await (await read(env,one,{task:1})).json()).items.map(e=>e.id),[a.id]);
  assert.deepEqual((await (await read(env,one,{task:2})).json()).items.map(e=>e.id),[essay.id]);
  assert.deepEqual((await (await read(env,two,{task:2})).json()).items,[]);
});

test('older writing remains openable beyond the first list page',async()=>{
  const env=environment();await enroll(env,one);
  for(let i=0;i<29;i++)assert.equal((await write(env,one,{...entry(),title:'Report '+i})).status,200);
  const first=await (await read(env,one,{task:1})).json();
  const second=await (await read(env,one,{task:1,before:first.next})).json();
  assert.equal(first.items.length,24);assert.equal(second.next,null);
  assert.equal(new Set([...first.items,...second.items].map(e=>e.id)).size,29);
});

test('all fifty challenge days keep their questions and start without preset words or chunks',()=>{
  const lessons=JSON.parse(readFileSync(new URL('../public/content/writing-challenge.json',import.meta.url)));
  assert.equal(lessons.length,challengeLength);
  assert.equal(new Set(lessons.map(l=>l.prompt)).size,challengeLength);
  for(const [i,l] of lessons.entries()){
    assert.equal(l.day,i+1);
    assert.ok(writingId.test(challengeId(l.day)));
    assert.equal(challengeDay(challengeId(l.day)),l.day);
    assert.ok(l.title&&l.prompt.length>65);
    assert.equal(l.vocabulary,undefined);assert.equal(l.chunks,undefined);
  }
  assert.equal(challengeId(0),null);assert.equal(challengeId(51),null);assert.equal(challengeDay(crypto.randomUUID()),null);
});

test('challenge essays reopen by day and stay separate from other profiles and paginated notebooks',async()=>{
  const env=environment();await enroll(env,one);await enroll(env,two);
  const collection='challenge',id=challengeId(50),search={collection,id};
  assert.deepEqual(await (await read(env,one,search)).json(),{entry:null});
  assert.equal((await read(env,one,{collection,id:crypto.randomUUID()})).status,400);
  const essay={...entry(),task:2,id,title:'50-kun',prompt:'Watching alone',body:'First draft.'};
  assert.equal((await write(env,one,{...essay,body:' '})).status,422);
  assert.equal((await write(env,one,{...essay,task:1})).status,422);
  const noteOnly=(await (await write(env,one,{...essay,body:'',notes:'Check the example.'})).json()).entry;
  assert.equal(noteOnly.words,0);
  assert.equal((await (await read(env,one,search)).json()).entry.notes,'Check the example.');
  assert.equal((await (await read(env,one,{collection})).json()).items[0].hasNotes,1);
  const cleared=(await (await write(env,one,{...noteOnly,notes:''})).json()).entry;
  assert.equal(cleared.notes,'');
  assert.equal((await (await read(env,one,{collection})).json()).items[0].hasNotes,0);
  const first=(await (await write(env,one,{...essay,revision:cleared.revision})).json()).entry;
  await write(env,one,{...first,body:'A longer revised essay.'});
  assert.equal((await (await read(env,one,search)).json()).entry.body,'A longer revised essay.');
  assert.deepEqual(await (await read(env,two,search)).json(),{entry:null});
  await write(env,two,{...essay,body:'My own essay.'});
  await write(env,one,{...essay,id:crypto.randomUUID(),title:'Independent essay'});
  for(let day=1;day<50;day++)await write(env,one,{...essay,id:challengeId(day)});
  const own=(await (await read(env,one,{collection})).json()).items;
  assert.equal(own.length,50);assert.equal(own.find(e=>e.id===id).words,4);
  assert.deepEqual((await (await read(env,two,{collection})).json()).items.map(e=>e.id),[id]);
  const notebook=await (await read(env,one,{task:2})).json();
  assert.deepEqual(notebook.items.map(e=>e.title),['Independent essay']);assert.equal(notebook.next,null);
});

test('every Task 1 day has its own prompt and chart image',()=>{
  const lessons=JSON.parse(readFileSync(new URL('../public/content/writing-task1.json',import.meta.url)));
  assert.equal(lessons.length,chartLength);
  for(const key of ['title','prompt','image'])assert.equal(new Set(lessons.map(l=>l[key])).size,chartLength);
  for(const [i,l] of lessons.entries()){
    assert.equal(l.day,i+1);
    assert.ok(writingId.test(chartId(l.day)));
    assert.equal(chartDay(chartId(l.day)),l.day);assert.equal(challengeDay(chartId(l.day)),null);
    assert.ok(existsSync(new URL('../public/'+l.image,import.meta.url)),l.image);
  }
  assert.equal(chartId(0),null);assert.equal(chartId(chartLength+1),null);assert.equal(chartDay(challengeId(1)),null);
});

test('Task 1 chart reports stay apart from Task 2 days and the Task 1 notebook',async()=>{
  const env=environment();await enroll(env,one);
  const id=chartId(chartLength),report={...entry(),id,title:'51-kun',body:'The chart shows change.'};
  assert.equal((await write(env,one,{...report,task:2})).status,422);
  assert.equal((await write(env,one,{...report,body:' '})).status,422);
  assert.equal((await write(env,one,report)).status,200);
  await write(env,one,{...report,id:challengeId(1),task:2});
  await write(env,one,{...entry(),title:'Own report'});
  const ids=async search=>(await (await read(env,one,search)).json()).items.map(e=>e.id);
  assert.deepEqual(await ids({collection:'charts'}),[id]);
  assert.deepEqual(await ids({collection:'challenge'}),[challengeId(1)]);
  assert.deepEqual((await (await read(env,one,{task:1})).json()).items.map(e=>e.title),['Own report']);
  assert.deepEqual(await ids({task:2}),[]);
  assert.equal((await read(env,one,{collection:'charts',id:challengeId(1)})).status,400);
  assert.equal((await (await read(env,one,{collection:'charts',id})).json()).entry.body,report.body);
});

test('draft recovery isolates profiles and open editors, and retains newer edits on cleanup',()=>{
  globalThis.localStorage=Object.create({getItem(k){return this[k]??null;},setItem(k,v){this[k]=v;},removeItem(k){delete this[k];}});
  setStudyProfile(1);
  const draft={...entry(),key:crypto.randomUUID(),updatedAt:1};
  writeDraft(draft);const next={...draft,key:crypto.randomUUID(),body:'Second window.'};writeDraft(next);
  assert.equal(draftsFor(1).length,2);assert.equal(draftsFor(2).length,0);
  setStudyProfile(2);assert.deepEqual(draftsFor(1),[]);
  setStudyProfile(1);writeDraft({...draft,body:'Latest edit.'});clearDraft(draft);
  assert.equal(draftsFor(1).length,2);clearDraft(next);assert.equal(draftsFor(1)[0].body,'Latest edit.');
  assert.equal(wordCount("Workers' well-being improved by 1,200.5 points."),6);
  assert.equal(entryTitle({...draft,title:'   ',prompt:'The growth of rail'}),'The growth of rail');
});
