import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import http from 'node:http';
import {startCloud} from './cloud.mjs';

const domain='mutolaa.example.test';
const key=randomBytes(32).toString('hex');
const launch={key,domain,bind:'127.0.0.1',port:0};
test('service cannot start without an origin, secret and a persistent data location', async()=>{
  await assert.rejects(startCloud({...launch,domain:null}));
  await assert.rejects(startCloud({...launch,folder:null}));
  await assert.rejects(startCloud({...launch,folder:tmpdir(),key:'short'}));
});
test('private HTTPS, database, multi-device access, Writing, Speaking, and media survive restart',async()=>{
  const folder=mkdtempSync(join(tmpdir(),'mutolaa-cloud-'));
  let app=await startCloud({...launch,folder});
  let cookie='';
  const call=(path,method='GET',body=null,more={})=>new Promise((resolve,reject)=>{
    const headers={host:domain,'x-forwarded-proto':'https',origin:'https://'+domain,cookie,...more};
    if(body)headers['content-length']=Buffer.byteLength(body);
    const req=http.request({host:'127.0.0.1',port:app.web.address().port,path,method,headers},r=>{
      const parts=[];
      r.on('data',p=>parts.push(p));
      r.on('end',()=>resolve({code:r.statusCode,headers:r.headers,body:Buffer.concat(parts)}));
    });req.on('error',reject);req.end(body);
  });
  const api=async(path,method='GET',content,extra={})=>{
    const r=await call(path,method,content?JSON.stringify(content):null,{'content-type':'application/json','x-mutolaa-profile':'a'.repeat(64),...extra});
    assert.equal(r.code,200,path+' '+r.body.toString().slice(0,100));
    return JSON.parse(String(r.body));
  };
  const signin=key=>call('/_enter','POST',new URLSearchParams({key}).toString(),{'content-type':'application/x-www-form-urlencoded'});
  try {
    assert.equal((await call('/healthz','GET',null,{host:'healthcheck.railway.app'})).code,200);
    assert.match(String((await call('/')).body),/Kirish kodi/);
    assert.equal((await call('/api/profile')).code,401);
    assert.equal((await call('/api/admin/learners','GET',null,{'oai-authenticated-user-id':'owner'})).code,401);
    assert.equal((await call('/books/speakup.pdf')).code,401);
    assert.equal((await signin('incorrect')).code,401);
    const auth=await signin(key);
    assert.equal(auth.code,303);
    const ticket=auth.headers['set-cookie'][0];
    assert.match(ticket,/Secure; HttpOnly; SameSite=Lax/);
    cookie=ticket.split(';')[0];
    assert.match(String((await call('/')).body),/js\/main.js/);
    assert.match(String((await call('/js/profile.js')).body),/Kabinetdan chiqish/);
    assert.equal((await call('/','GET',null,{host:'other.test'})).code,403);
    assert.equal((await call('/api/profile','PUT',null,{origin:'https://other.test'})).code,403);
    assert.equal((await call('/.env')).code,404);
    assert.equal((await call('/data/media.sqlite')).code,404);
    assert.equal((await call('/api/profile','GET',null,{cookie:cookie+'x'})).code,401);
    assert.equal((await api('/api/profile','PUT',{revision:0,firstName:'Local',lastName:'Test'})).profile.id,1);
    assert.equal((await api('/api/admin/learners')).total,1);
    for(const path of ['/listening/audio/t01-p1.m4a','/books/speakup.pdf']){
      const r=await call(path,'GET',null,{range:'bytes=0-31'});
      assert.equal(r.code,206);assert.equal(r.body.length,32);
    }
    const id=randomUUID();
    assert.equal((await api('/api/writing','PUT',{id,task:2,title:'Topic',prompt:'Discuss',body:'My first essay.',revision:0,notes:'Check articles.',marks:[]})).entry.words,3);
    const audio='/api/speaking?question=d01-p1-q01&id='+randomUUID();
    const wave=Buffer.from('RIFF1234WAVEfmt audio sample');
    const profile={'x-mutolaa-profile':'a'.repeat(64)};
    assert.equal((await call(audio+'&duration=3700','PUT',wave,profile)).code,200);
    await app.close();
    app=await startCloud({...launch,folder});
    assert.equal((await api('/api/writing?id='+id)).entry.body,'My first essay.');
    const other={'x-mutolaa-profile':'c'.repeat(64),'x-mutolaa-manage':'1'};
    assert.equal((await api('/api/writing?id='+id,'GET',null,other)).entry.notes,'Check articles.');
    assert.deepEqual((await call(audio,'GET',null,other)).body,wave);
    assert.equal((await call(audio,'DELETE',null,profile)).code,200);
    const logout=await call('/signout-with-chatgpt');
    assert.match(logout.headers['set-cookie'][0],/Max-Age=0/);
  } finally { await app.close();rmSync(folder,{force:true,recursive:true}); }
});
