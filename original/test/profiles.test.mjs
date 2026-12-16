import assert from 'node:assert/strict';
import { test } from 'node:test';
import { environment } from './support/d1.mjs';
import { myProfile, editProfile, listLearners } from '../lib/profile-api.mjs';
import { studyStorage, setStudyProfile, connectOldData, unclaimedStudyData } from '../public/js/profile-storage.js';

const origin='https://studio.example.test';
const admin={'oai-authenticated-user-id':'site-owner','oai-authenticated-user-email':'OWNER@example.test'};
function req(path, method='GET', headers={}, body) {
  return new Request(origin + path, {method, headers: {...headers,...(body?{Origin:origin,'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
}
const make=(n,name)=>({revision:0,firstName:name||'O‘tkir',lastName:'Jumayev',...n});

test('registration retries, separate devices and an owner-only editable roster', async () => {
  const env=environment(), one={'X-Mutolaa-Profile':'a'.repeat(64)}, two={'X-Mutolaa-Profile':'b'.repeat(64)};
  const put=(h,b)=>editProfile(req('/api/profile','PUT',h,b),env);
  const dir=(h,query='')=>listLearners(req('/api/admin/learners'+query,'GET',h),env);
  const patch=(h,b)=>editProfile(req('/api/admin/learners','PATCH',h,b),env,true);
  assert.equal((await dir({})).status,401);
  assert.equal((await put({},make())).status,401);
  assert.equal((await put(one,make({firstName:'  '}))).status,422);
  const first=(await (await put(one,make())).json()).profile;
  assert.equal((await (await put(one,make())).json()).profile.id, first.id);
  const other=(await (await put(two,make())).json()).profile;
  assert.notEqual(other.id,first.id);
  const visitor={...one,'oai-authenticated-user-id':'visitor','oai-authenticated-user-email':'visitor@example.test'};
  assert.equal((await dir(visitor)).status,403);
  assert.equal((await patch(visitor,{...first,firstName:'Ali'})).status,403);
  assert.equal((await (await myProfile(req('/api/profile','GET',two),env)).json()).profile.id,other.id);
  assert.equal((await (await myProfile(req('/api/profile','GET',admin),env)).json()).isAdmin,true);
  const updated=await patch(admin,{...first,firstName:'Muzaffar',lastName:'O‘razov'});
  assert.equal(updated.status,200);
  const outdated=await put(one,{...first,firstName:'Bek'});
  assert.equal(outdated.status,409);
  const search=await (await dir(admin,"?q=O%27razov+Muzaffar")).json();
  assert.equal(search.total,1);assert.equal(search.rows[0].id,first.id);
  assert.ok(!('device_hash' in search.rows[0]));
  assert.equal((await (await dir(admin)).json()).total,2);
  assert.equal((await patch(admin,{...first,id:999,revision:1})).status,404);
});

test('pagination returns each registration once when a new learner registers between pages', async () => {
  const env=environment();
  const create=i=>editProfile(req('/api/profile','PUT',{'X-Mutolaa-Profile':i.toString(16).padStart(64,'0')},make()),env);
  for(let i=1;i<=28;i++)assert.equal((await create(i)).status,200);
  const page1=await (await listLearners(req('/api/admin/learners','GET',admin),env)).json();
  assert.equal(page1.rows.length,25);assert.equal(page1.total,28);
  await create(100);
  const page2=await (await listLearners(req('/api/admin/learners?before='+page1.next,'GET',admin),env)).json();
  assert.equal(page2.rows.length,3);assert.equal(page2.next,null);
  assert.equal(new Set([...page1.rows,...page2.rows].map(r=>r.id)).size,28);
});

test('only the claiming local profile can see pre-existing attempts and vocabulary', async () => {
  const backing={};
  globalThis.localStorage=new Proxy(backing,{get(t,k){if(k==='getItem')return key=>t[key]??null;if(k==='setItem')return (key,v)=>{t[key]=String(v)};if(k==='removeItem')return key=>{delete t[key]};return Reflect.get(t,k)}});
  const old='mutolaa.studio.v1.old',word='mutolaa.vocabulary.1/example',fresh='mutolaa.studio.v1.new';
  localStorage.setItem(old,'initial');localStorage.setItem(word,'word');
  setStudyProfile(1);assert.equal(studyStorage.getItem(old),null);assert.ok(unclaimedStudyData());
  studyStorage.setItem(fresh,'first user');assert.ok(await connectOldData());
  assert.equal(studyStorage.getItem(old),'initial');assert.equal(studyStorage.getItem(word),'word');
  setStudyProfile(2);assert.equal(studyStorage.getItem(old),null);assert.equal(studyStorage.getItem(word),null);
  assert.equal(studyStorage.getItem(fresh),null);assert.ok(!(await connectOldData()));
  studyStorage.setItem(fresh,'second user');studyStorage.removeItem(old);
  setStudyProfile(1);assert.equal(studyStorage.getItem(fresh),'first user');assert.equal(studyStorage.getItem(old),'initial');
  setStudyProfile(null);assert.equal(studyStorage.getItem(word),null);
});
