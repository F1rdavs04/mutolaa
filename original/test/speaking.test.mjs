import test from 'node:test';
import assert from 'node:assert/strict';
import {environment} from './support/d1.mjs';
import {editProfile} from '../lib/profile-api.mjs';
import {speakingAudio} from '../lib/speaking-api.mjs';
import {studyRecords} from '../lib/study-api.mjs';
import {recordStream} from '../public/js/speaking-microphone.js';
import days from '../public/content/speaking-challenge.json' with {type:'json'};

const base='https://fixture.test',first={'X-Mutolaa-Profile':'a'.repeat(64)},second={'X-Mutolaa-Profile':'b'.repeat(64)};
const owner={'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.test','X-Mutolaa-Manage':'1'};
const question='d01-p1-q01',other='d50-p2-q01';
const uid=()=>crypto.randomUUID();
const wav=value=>new Uint8Array([82,73,70,70,44,0,0,0,87,65,86,69,102,109,116,32,value]);
const jsonReq=(path,headers,body)=>new Request(base+path,{method:body?'PUT':'GET',headers:{Origin:base,'Content-Type':'application/json',...headers},body:body?JSON.stringify(body):undefined});
async function setup(){
 const env=environment(),files=new Map();
 for(const headers of [first,second])await editProfile(jsonReq('/api/profile',headers,{firstName:'Speaking',lastName:'Test',revision:0}),env);
 env.BUCKET={head:k=>files.get(k),get:k=>files.get(k),put(k,body,options){
  if(files.has(k))return null;const obj={body,httpMetadata:options.httpMetadata};files.set(k,obj);return obj;
 },delete(k){files.delete(k);}};
 return env;
}
function audio(env,method,args={},headers=first,bytes){
 return speakingAudio(new Request(base+'/api/speaking?'+new URLSearchParams(args),{method,headers:{Origin:base,...headers},body:bytes}),env);
}
async function versions(env,who=first,q=question){return (await (await audio(env,'GET',{question:q},who)).json()).versions;}
const put=(env,id,replace='',body=wav(7),who=first,q=question)=>audio(env,'PUT',{question:q,id,replaces:replace,duration:900},who,body);
const erase=(env,id,who=first)=>audio(env,'DELETE',{question,id},who);

test('source challenge has fifty ordered complete days with stable per-question IDs and intact cue cards',()=>{
 assert.equal(days.length,50);
 const ids=new Set(),counts=[0,0,0,0];
 days.forEach((day,i)=>{
  assert.equal(day.day,i+1);assert.ok(day.topic.trim());
  for(const part of [1,2,3]){
   const qs=day.questions.filter(q=>q.part===part);assert.ok(qs.length);
   if(part===2){assert.equal(qs.length,1);assert.ok(qs[0].cues.length>=3);}
   qs.forEach((q,n)=>{
    assert.equal(q.id,'d'+String(i+1).padStart(2,'0')+'-p'+part+'-q'+String(n+1).padStart(2,'0'));
    assert.ok(q.text.trim());assert.ok(!ids.has(q.id));ids.add(q.id);counts[part]++;
   });
  }
 });
 assert.deepEqual(counts,[0,232,50,253]);assert.match(days[33].questions.find(q=>q.part===2).text,/interested in$/);
 assert.match(days[44].questions.find(q=>q.part===2).text,/app or program/);
});

test('separate versions, safe upload retries, replacement, playback and permanent removal stay linked to the selected question and learner',async()=>{
 const env=await setup(),a=uid(),b=uid(),c=uid();
 assert.deepEqual(await versions(env),[]);
 const created=await put(env,a);assert.equal(created.status,200);assert.equal((await created.json()).version.edition,1);
 assert.equal((await put(env,a)).status,200);
 assert.equal((await put(env,b)).status,200);
 assert.deepEqual((await versions(env,owner)).map(v=>v.edition),[2,1]);
 assert.deepEqual(await versions(env,second),[]);assert.deepEqual(await versions(env,first,other),[]);
 assert.equal((await audio(env,'GET',{question,id:a},second)).status,404);
 assert.equal((await put(env,c,a,wav(8),owner)).status,200);
 assert.deepEqual((await versions(env)).map(v=>v.id),[b,c]);
 assert.equal((await put(env,c,a)).status,200);
 assert.equal((await put(env,uid(),a)).status,409);
 assert.equal((await put(env,a)).status,409);
 assert.equal((await audio(env,'GET',{question,id:a})).status,404);
 assert.equal(await env.BUCKET.head('profiles/1/speaking/'+question+'/'+a),undefined);
 const played=await audio(env,'GET',{question,id:c},owner);
 assert.equal(played.headers.get('content-type'),'audio/wav');assert.deepEqual(new Uint8Array(await played.arrayBuffer()),wav(8));
 assert.equal((await put(env,uid(),'',new Uint8Array([1,2,3]))).status,415);
 assert.equal((await put(env,uid(),c,new Uint8Array([1,2,3]))).status,415);
 assert.equal((await audio(env,'GET',{question,id:c})).status,200);
 assert.equal((await put(env,uid(),'',wav(3),first,'d01-p1-q99')).status,400);
 assert.equal((await erase(env,b,second)).status,404);
 assert.equal((await erase(env,b,owner)).status,200);assert.equal((await erase(env,b)).status,200);
 assert.equal((await audio(env,'GET',{question,id:b})).status,404);assert.equal((await versions(env))[0].id,c);
 assert.deepEqual((await (await audio(env,'GET')).json()).items,[{question,versions:1}]);
 assert.equal((await erase(env,c)).status,200);
 assert.deepEqual((await (await audio(env,'GET')).json()).items,[]);
 assert.equal((await (await put(env,uid())).json()).version.edition,3);
 assert.equal((await audio(env,'GET',{},{})).status,401);
 assert.equal((await erase(env,c,{...second,'X-Mutolaa-Manage':'1'})).status,401);
});

test('concurrent creations get separate edition numbers and only one replacement wins',async()=>{
 const env=await setup(),ids=[uid(),uid()];
 const made=await Promise.all(ids.map(id=>put(env,id)));assert.deepEqual(made.map(r=>r.status),[200,200]);
 assert.deepEqual((await versions(env)).map(v=>v.edition),[2,1]);
 const attempts=await Promise.all([uid(),uid()].map(id=>put(env,id,ids[0])));
 assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409]);
 assert.deepEqual((await versions(env)).map(v=>v.edition),[2,1]);
});

test('speaking vocabulary and chunks support per-question edits and deletion without making a writing entry',async()=>{
 const env=await setup(),path='/api/study?collection=speaking',prefix=question+'/',word=prefix+'words/'+uid(),chunk=prefix+'chunks/'+uid();
 const value=(term,meaning='',example='')=>JSON.stringify({term,meaning,example});
 const send=(key,text,revision,who=first)=>studyRecords(jsonReq(path,who,{key,value:text,revision}),env);
 const list=async(q,h)=>((await (await studyRecords(jsonReq(path+'&prefix='+q+'/',h),env)).json()).items);
 assert.equal((await send(word,value('get along','chiqishmoq','We get along well.'),0)).status,200);
 assert.equal((await send(chunk,value('as far as I can remember'),0)).status,200);
 assert.equal((await send(word,value('get along with'),1,owner)).status,200);
 assert.equal((await send(word,value('stale'),1)).status,409);
 assert.equal((await list(question,first)).length,2);
 assert.deepEqual(await list(other,first),[]);assert.deepEqual(await list(question,second),[]);
 assert.equal((await send(word,null,2)).status,200);assert.equal((await list(question,first))[0].key,chunk);
 assert.equal((await send('d50-p2-q02/words/'+uid(),value('wrong'),0)).status,422);
 assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM writing_entries').first()).n,0);
});

test('microphone capture produces a playable-format blob and releases its tracks on stop, discard and setup failure',async()=>{
 let last;class Recorder{
  static isTypeSupported(m){return m==='audio/webm;codecs=opus';}
  constructor(stream,{mimeType}){this.mimeType=mimeType;this.state='inactive';last=this;}
  start(){this.state='recording';}
  stop(){this.state='inactive';queueMicrotask(()=>{this.ondataavailable({data:new Blob([new Uint8Array([26,69,223,163])],{type:this.mimeType})});this.onstop();});}
 }
 for(const discard of [false,true]){
  const track={stopped:false,stop(){this.stopped=true;},addEventListener(){}},stream={getTracks:()=>[track],getAudioTracks:()=>[track]};
  let session;
  const finished=new Promise((resolve,reject)=>{session=recordStream(stream,{finished:(blob,ms)=>resolve({blob,ms}),failed:reject},Recorder);});
  assert.equal(last.state,'recording');session.stop(discard);
  const {blob,ms}=await finished;assert.ok(track.stopped);assert.ok(ms>=1);
  if(discard)assert.equal(blob,null);else{assert.equal(blob.size,4);assert.equal(blob.type,'audio/webm;codecs=opus');}
 }
 const t={stopped:false,stop(){this.stopped=true;}};
 assert.throws(()=>recordStream({getTracks:()=>[t]},{},class {constructor(){throw Error('Unavailable');}}));assert.ok(t.stopped);
});

test('speaking text samples sync per question and per profile, independently of audio and book notes',async()=>{
 const env=await setup();
 const sample='mutolaa.speaking-sample.1/',q=sample+question,book=sample+'su01-q01';
 const write=(key,value,revision=0,h=first)=>studyRecords(jsonReq('/api/study',h,{key,value,revision}),env);
 const read=async(key,h=first)=>(await (await studyRecords(jsonReq('/api/study?key='+encodeURIComponent(key),h),env)).json()).record;
 const clip=uid();
 assert.equal((await put(env,clip)).status,200);
 assert.equal((await write(q,'My first answer.')).status,200);
 assert.equal((await read(q,owner)).value,'My first answer.');
 assert.ok(!await read(q,second));
 assert.ok(!await read(sample+other));
 assert.equal((await write(book,'A different answer.')).status,200);
 assert.equal((await write(q,'Admin edit.',1,owner)).status,200);
 assert.equal((await write(q,'Stale draft',1)).status,409);
 assert.equal((await read(q)).value,'Admin edit.');
 assert.equal((await write(q,null,2)).status,200);
 assert.equal((await read(q)).value,null);
 assert.equal((await read(book)).value,'A different answer.');
 assert.equal((await versions(env))[0].id,clip);
 assert.equal((await write(sample+'missing','Text')).status,422);
 assert.equal((await write(q,'X'.repeat(12001),3)).status,422);
});

test('vocabulary folder deletion markers sync per learner and validate names',async()=>{
 const env=await setup(),key='mutolaa.vocab-removed.1/listening/listen-4';
 const write=(key,value)=>studyRecords(jsonReq('/api/study',first,{key,value,revision:0}),env);
 const read=async h=>(await (await studyRecords(jsonReq('/api/study?key='+encodeURIComponent(key),h),env)).json()).record;
 assert.equal((await write(key,'12345')).status,200);
 assert.equal((await read(owner)).value,'12345');
 assert.ok(!await read(second));
 assert.equal((await write(key+'/wrong','12345')).status,422);
 assert.equal((await write(key,'bad timestamp')).status,422);
});
