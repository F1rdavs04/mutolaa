import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {start} from './server.mjs';
import {googleSettings} from './google.mjs';

// Stands in for Google's token endpoint. No network is used.
function fakeGoogle() {
  const g={clientId:'client.test',clientSecret:'secret-for-tests',claims:{},status:200,last:null};
  g.fetch=async(url,{body})=>{
    assert.equal(url,'https://oauth2.googleapis.com/token');g.last=body;
    const claims={iss:'https://accounts.google.com',aud:g.clientId,exp:Date.now()/1000+600,nonce:g.nonce,...g.claims};
    return Response.json({id_token:'x.'+Buffer.from(JSON.stringify(claims)).toString('base64url')+'.x'},{status:g.status});
  };
  return g;
}
async function sandbox(run) {
  const folder=mkdtempSync(join(tmpdir(),'mutolaa-google-')),google=fakeGoogle();
  let app;
  const close=()=>new Promise(done=>app.server.close(done));
  const boot=async(settings=google)=>{if(app?.server.listening)await close();app=await start({port:0,folder,google:settings});return app};
  const call=(path,{method='GET',cookie='',body,headers={}}={})=>fetch(app.origin+path,{method,redirect:'manual',
    headers:{origin:app.origin,...(cookie?{cookie}:{}),...(body?{'content-type':'application/json'}:{}),...headers},body:body&&JSON.stringify(body)});
  const jar=r=>r.headers.getSetCookie().filter(c=>!/Max-Age=0/.test(c)).map(c=>c.split(';')[0]).join('; ');
  async function begin() {
    const r=await call('/auth/google'),to=new URL(r.headers.get('location'));
    google.nonce=to.searchParams.get('nonce');
    return {to,cookie:jar(r)};
  }
  async function signIn(claims) {
    google.claims=claims;const {to,cookie}=await begin();
    // A real browser reports this navigation as cross-site.
    const r=await call('/auth/google/callback?code=abc&state='+to.searchParams.get('state'),{cookie,headers:{'sec-fetch-site':'cross-site'}});
    return {place:r.headers.get('location'),cookie:jar(r)};
  }
  try{await boot();await run({google,call,begin,signIn,boot,app:()=>app})}
  finally{if(app?.server.listening)await close();rmSync(folder,{recursive:true,force:true})}
}
const ali={sub:'1001',given_name:'Ali',family_name:'Valiyev'},guli={sub:'1002',given_name:'Guli',family_name:'Karimova'};
const device='d'.repeat(64);

test('both Google settings are needed',()=>{
  assert.equal(googleSettings({}),null);
  assert.throws(()=>googleSettings({GOOGLE_CLIENT_ID:'a'}));
  assert.deepEqual(googleSettings({GOOGLE_CLIENT_ID:' a ',GOOGLE_CLIENT_SECRET:'b'}),{clientId:'a',clientSecret:'b'});
});
test('nothing but the sign-in page is available without a Google account',()=>sandbox(async({call})=>{
  assert.equal((await call('/')).status,200);
  const state=await (await call('/api/profile')).json();
  assert.equal(state.google.signedIn,false);assert.equal(state.profile,null);
  for(const path of ['/content/catalogue.json','/listening/audio/t01-p1.m4a','/books/speakup.pdf'])assert.equal((await call(path)).status,401,path);
  // The earlier name-only profile key no longer opens or creates anything.
  const headers={'X-Mutolaa-Profile':device};
  assert.equal((await call('/api/profile',{method:'PUT',headers,body:{firstName:'Ali',lastName:'Valiyev',revision:0}})).status,401);
  assert.equal((await call('/api/study',{headers})).status,401);
}));
test('sign-in asks for no e-mail, keeps learners apart and survives a restart',()=>sandbox(async({google,call,begin,signIn,boot})=>{
  const {to}=await begin();
  assert.equal(to.origin+to.pathname,'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(to.searchParams.get('scope'),'openid profile');
  const first=await signIn(ali),second=await signIn(guli);
  assert.equal(first.place,'/');assert.ok(google.last.get('code_verifier'));
  const state=await (await call('/api/profile',{cookie:first.cookie})).json();
  assert.deepEqual(state.google,{signedIn:true,firstName:'Ali',lastName:'Valiyev'});
  const save=(who,firstName,lastName)=>call('/api/profile',{method:'PUT',cookie:who.cookie,body:{firstName,lastName,revision:0}});
  assert.equal((await save(first,'Ali','Valiyev')).status,200);assert.equal((await save(second,'Guli','Karimova')).status,200);
  assert.equal((await call('/content/catalogue.json',{cookie:first.cookie})).status,200);
  await boot();
  assert.equal((await (await call('/api/profile',{cookie:first.cookie})).json()).profile.firstName,'Ali');
  assert.equal((await (await call('/api/profile',{cookie:(await signIn(guli)).cookie})).json()).profile.firstName,'Guli');
  const out=await call('/auth/signout',{method:'POST',cookie:first.cookie});
  assert.equal(out.status,200);assert.match(out.headers.get('set-cookie'),/mutolaa_google=;.*Max-Age=0/);
  assert.equal((await call('/auth/signout',{method:'POST',headers:{origin:'https://other.test'}})).status,403);
}));
test('forged, foreign and expired sign-ins are refused',()=>sandbox(async({google,call,begin,signIn})=>{
  for(const bad of [{aud:'another-app'},{iss:'https://evil.test'},{exp:1},{nonce:'other'},{sub:undefined}]) {
    const r=await signIn({...ali,...bad});assert.equal(r.place,'/?signin=failed');assert.equal(r.cookie,'');
  }
  google.status=400;assert.equal((await signIn(ali)).place,'/?signin=failed');google.status=200;
  const {to,cookie}=await begin(),state=to.searchParams.get('state');
  const visit=async(query,c)=>(await call('/auth/google/callback?'+query,{cookie:c})).headers.get('location');
  assert.equal(await visit('code=abc&state='+state,''),'/?signin=expired');
  assert.equal(await visit('code=abc&state=wrong',cookie),'/?signin=expired');
  assert.equal(await visit('error=access_denied&state='+state,cookie),'/?signin=cancelled');
  const good=(await signIn(ali)).cookie;
  assert.equal((await (await call('/api/profile',{cookie:good.slice(0,-2)+'xx'})).json()).google.signedIn,false);
  // A sign-in attempt cookie is not a session.
  assert.equal((await (await call('/api/profile',{cookie:cookie.replace('google_attempt','google')})).json()).google.signedIn,false);
}));
test('an earlier profile moves to one Google account together with its work',()=>sandbox(async({google,call,signIn,boot})=>{
  await boot(null);
  const headers={'X-Mutolaa-Profile':device},key='mutolaa.vocab-visit.1/la01p1';
  assert.equal((await call('/api/profile',{method:'PUT',headers,body:{firstName:'Ali',lastName:'Valiyev',revision:0}})).status,200);
  assert.equal((await call('/api/study',{method:'PUT',headers,body:{key,value:'1700000000000',revision:0}})).status,200);
  await boot(google);
  const mine=await signIn(ali),other=await signIn(guli);
  const link=(cookie,value)=>call('/api/profile',{method:'POST',cookie,body:{key:value}});
  assert.equal((await link('',device)).status,401);
  assert.equal((await link(mine.cookie,'zz')).status,400);
  assert.equal((await link(mine.cookie,device)).status,200);
  assert.equal((await (await call('/api/study?key='+encodeURIComponent(key),{cookie:mine.cookie})).json()).record.value,'1700000000000');
  assert.equal((await link(other.cookie,device)).status,404);
}));
test('the owner sees names and current exercises only',()=>sandbox(async({call,signIn,app})=>{
  const {cookie}=await signIn({...ali,email:'ali@example.test'});
  await call('/api/profile',{method:'PUT',cookie,body:{firstName:'Ali',lastName:'Valiyev',revision:0}});
  const now=Date.now(),attempt=(id,name,more)=>({id,unit:'m1',name,mock:true,passages:['m1p1'],count:13,started:now-9000,deadline:null,minutes:0,finished:null,answers:{},flags:{},notes:{},marks:[],part:0,current:1,spent:0,since:null,...more});
  for(const a of [attempt(crypto.randomUUID(),'Silk',{answers:{1:'yes',2:' '},since:now-10}),attempt(crypto.randomUUID(),'Old test',{finished:now-5000,subject:'listening'})]) {
    const r=await call('/api/study',{method:'PUT',cookie,body:{key:'mutolaa.studio.v1.'+a.id,value:JSON.stringify(a),revision:0}});
    assert.equal(r.status,200,await r.text());
  }
  const essay={id:crypto.randomUUID(),task:2,title:'Cities',prompt:'Discuss',body:'Three short words.',revision:0,notes:'',marks:[]};
  assert.equal((await call('/api/writing',{method:'PUT',cookie,body:essay})).status,200);
  assert.equal((await call('/api/admin/learners',{cookie})).status,401);
  const login=await fetch(app().origin+'/signin-with-chatgpt',{method:'POST',redirect:'manual',headers:{origin:app().origin},body:new URLSearchParams({code:app().ownerCode})});
  const text=await (await call('/api/admin/learners',{cookie:login.headers.get('set-cookie').split(';')[0]})).text(),[row]=JSON.parse(text).rows;
  assert.ok(!text.includes('ali@example.test'));
  assert.deepEqual(Object.keys(row).sort(),['activity','createdAt','firstName','id','lastName','revision']);
  assert.deepEqual(row.activity.map(a=>[a.kind,a.title]),[['writing','Task 2 · Cities'],['reading','Silk'],['listening','Old test']]);
  assert.equal(row.activity[1].answered,1);assert.equal(row.activity[1].total,13);assert.ok(!row.activity[1].done);assert.ok(row.activity[2].done);
}));
