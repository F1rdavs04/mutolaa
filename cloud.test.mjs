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
// Stands in for Google's token endpoint. The code sent back is "<account> <nonce>".
const google={clientId:'client.test',clientSecret:'secret-for-tests',fetch:async(url,{body})=>{
  const [sub,nonce]=body.get('code').split(' ');
  assert.equal(body.get('redirect_uri'),'https://'+domain+'/auth/google/callback');
  return Response.json({id_token:'x.'+Buffer.from(JSON.stringify({iss:'https://accounts.google.com',aud:'client.test',exp:Date.now()/1000+600,nonce,sub,given_name:'Local',family_name:'Test'})).toString('base64url')+'.x'});
}};
const launch={key,domain,google,bind:'127.0.0.1',port:0};
test('service cannot start without an origin, secret and a persistent data location', async()=>{
  await assert.rejects(startCloud({...launch,domain:null}));
  await assert.rejects(startCloud({...launch,folder:null}));
  await assert.rejects(startCloud({...launch,folder:tmpdir(),key:'short'}));
  await assert.rejects(startCloud({...launch,folder:tmpdir(),google:null}),/GOOGLE_CLIENT_ID/);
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
    const r=await call(path,method,content?JSON.stringify(content):null,{'content-type':'application/json',...extra});
    assert.equal(r.code,200,path+' '+r.body.toString().slice(0,100));
    return JSON.parse(String(r.body));
  };
  const signin=key=>call('/_enter','POST',new URLSearchParams({key}).toString(),{'content-type':'application/x-www-form-urlencoded'});
  const googleLogin=async account=>{
    const start=await call('/auth/google'),to=new URL(start.headers.location).searchParams;
    const done=await call('/auth/google/callback?'+new URLSearchParams({state:to.get('state'),code:account+' '+to.get('nonce')}),'GET',null,{cookie:start.headers['set-cookie'][0].split(';')[0]});
    assert.equal(done.headers.location,'/');
    const ticket=done.headers['set-cookie'].find(c=>c.startsWith('__Host-mutolaa_google='));
    assert.match(ticket,/HttpOnly; SameSite=Lax; .*Secure/);
    return ticket.split(';')[0];
  };
  try {
    assert.equal((await call('/healthz','GET',null,{host:'healthcheck.railway.app'})).code,200);
    assert.match(String((await call('/signin-with-chatgpt')).body),/Kirish kodi/);
    assert.equal(JSON.parse((await call('/api/profile')).body).google.signedIn,false);
    assert.equal((await call('/api/study')).code,401);
    assert.equal((await call('/content/catalogue.json')).code,401);
    assert.equal((await call('/api/admin/learners','GET',null,{'oai-authenticated-user-id':'owner'})).code,401);
    assert.equal((await call('/books/speakup.pdf')).code,401);
    assert.equal((await signin('incorrect')).code,401);
    const auth=await signin(key);
    assert.equal(auth.code,303);
    const ticket=auth.headers['set-cookie'][0];
    assert.match(ticket,/Secure; HttpOnly; SameSite=Lax/);
    const learner=await googleLogin('1001'),admin=ticket.split(';')[0];
    assert.equal((await call('/api/admin/learners','GET',null,{cookie:learner})).code,401);
    assert.equal((await call('/api/admin/learners','GET',null,{cookie:learner+'; mutolaa_local_owner=x'})).code,401);
    cookie=admin+'; '+learner;
    assert.match(String((await call('/')).body),/js\/main.js/);
    assert.match(String((await call('/js/profile.js')).body),/Kabinetdan chiqish/);
    assert.equal((await call('/','GET',null,{host:'other.test'})).code,403);
    assert.equal((await call('/api/profile','PUT',null,{origin:'https://other.test'})).code,403);
    assert.equal((await call('/.env')).code,404);
    assert.equal((await call('/data/media.sqlite')).code,404);
    assert.equal((await call('/api/study','GET',null,{cookie:learner+'x'})).code,401);
    assert.equal((await call('/api/admin/learners','GET',null,{cookie:admin+'x'})).code,401);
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
    assert.equal((await call(audio+'&duration=3700','PUT',wave)).code,200);
    await app.close();
    app=await startCloud({...launch,folder});
    assert.equal((await api('/api/writing?id='+id)).entry.body,'My first essay.');
    const other={cookie:admin,'x-mutolaa-manage':'1'};
    assert.equal((await api('/api/writing?id='+id,'GET',null,other)).entry.notes,'Check articles.');
    assert.deepEqual((await call(audio,'GET',null,other)).body,wave);
    assert.equal((await call(audio,'DELETE')).code,200);
    const logout=await call('/signout-with-chatgpt');
    assert.match(logout.headers['set-cookie'][0],/Max-Age=0/);
  } finally { await app.close();rmSync(folder,{force:true,recursive:true}); }
});
