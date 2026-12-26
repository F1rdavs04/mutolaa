import {api,activeOwner} from './profile-session.js';
import {studyStorage,studyScope,allSyncKeys,syncInfo,setSyncInfo,acceptRemote} from './profile-storage.js';
import {studyKind} from './study-keys.js';
import {$,esc,modal,closeModal} from './common.js';
let current='',loaded='',job=null,timer=null,pending=false,issue='',conflicts=new Map();
export function syncBadge(){
 if(!issue&&!conflicts.size)return '';
 return '<button class="sync-badge plain" type="button" data-sync-status>'+esc(conflicts.size?conflicts.size+' ta tahrirni solishtirish':issue+' · Qayta urinish')+'</button>';
}
function announce(){
 window.dispatchEvent(new Event('mutolaa:sync-status'));
 const badge=$('[data-sync-holder]');if(badge)badge.innerHTML=syncBadge();
}
async function run(scope,owner,pull){
 const live=()=>scope===studyScope();
 const call=(url,options={})=>api(url,{...options,owner,withProfile:true});
 let after='';
 if(pull){
  do{
   const page=await call('/api/study?after='+encodeURIComponent(after));if(!live())return;
   for(const record of page.items){
    const meta=syncInfo(record.key),value=studyStorage.getItem(record.key);
    if(!meta.dirty||value===record.value){acceptRemote(record);conflicts.delete(record.key);}
    else if(record.revision!==meta.revision)conflicts.set(record.key,record);
   }
   after=page.next;
  }while(after&&live());
 }
 if(!live())return;
 let firstError;
 for(const key of allSyncKeys()){
  if(!live())return;
  const meta=syncInfo(key);if(!meta.dirty||conflicts.has(key))continue;
  const value=studyStorage.getItem(key);
  try{
   const {record}=await call('/api/study',{method:'PUT',body:{key,value,revision:meta.revision}});
   if(!live())return;
   if(studyStorage.getItem(key)===value)acceptRemote(record);
   else{setSyncInfo(key,{revision:record.revision,dirty:true});pending=true;}
  }catch(err){
   if(!live())return;
   if(err.status===409&&err.record)conflicts.set(key,err.record);
   else if(err.status===422){firstError||=err;continue;}else throw err;
  }
 }
 if(firstError)throw firstError;
}
export function syncProfile(pull=false){
 const scope=studyScope();if(!scope)return Promise.resolve();
 if(scope!==current){current=scope;job=null;loaded='';issue='';conflicts=new Map();}
 if(job){if(!pull)pending=true;return job;}
 if(!pull&&loaded!==scope)pull=true;
 const owner=activeOwner();
 job=run(scope,owner,pull).then(()=>{if(scope===studyScope()){loaded=scope;issue='';}}).catch(e=>{
  if(scope===studyScope())issue=e.status===422?'Ayrim yozuvlar sinxronlanmadi':'Profil bilan aloqa uzildi';
 }).finally(()=>{if(current!==scope)return;job=null;announce();if(pending){pending=false;schedule();}});
 return job;
}
export function initialSync(){return loaded===studyScope()?Promise.resolve():syncProfile(true);}
function schedule(){clearTimeout(timer);timer=setTimeout(()=>syncProfile(),650);}
const labels=['Test urinishi','Natija holati','Vocabulary','Mashq sanasi','Transkript','Writing qoralamasi','SpeakUp qaydlari','Speaking · Text sample','Lug‘at ro‘yxati','SAT natijalari'];
function excerpt(value,key){
 if(value===null)return 'O‘chirilgan';
 if(studyKind(key)===7)return value.slice(0,1400);
 if(studyKind(key)===8)return 'Ro‘yxat o‘chirildi · '+new Date(Number(value)).toLocaleString('uz');
 if(studyKind(key)===9)try{const list=Object.values(JSON.parse(value).answers);return list.length+' ta javob, '+list.filter(a=>a[1]).length+' tasi to‘g‘ri';}catch{}
 try{const d=JSON.parse(value);if(typeof d==='object'&&d)return [d.title||d.name||d.word,d.used?d.notes+' · '+d.used.map(i=>i+1).join(', '):d.body||d.meaning||JSON.stringify(d.answers||{})].filter(Boolean).join('\n').slice(0,1400);}catch{}
 return value.slice(0,1400);
}
document.addEventListener('click',e=>{
 if(!e.target.closest('[data-sync-status]'))return;
 const item=conflicts.entries().next().value;
 if(!item){syncProfile(true);return;}
 const [key,record]=item,scope=studyScope();
 modal('<h2 id="modal-title">Ikki qurilmadagi tahrir</h2><p>'+esc(labels[studyKind(key)])+' uchun qaysi nusxani saqlaysiz?</p><h3>Shu qurilmadagi</h3><pre class="sync-excerpt">'+esc(excerpt(studyStorage.getItem(key),key))+'</pre><h3>Profildagi</h3><pre class="sync-excerpt">'+esc(excerpt(record.value,key))+'</pre><div class="dialog-actions"><button type="button" class="plain" data-close>Keyinroq</button><button type="button" class="plain" data-cloud>Profildagini olish</button><button type="button" class="primary" data-local>Qurilmadagisini saqlash</button></div>',d=>{
  const resolve=local=>{if(scope!==studyScope())return;conflicts.delete(key);if(local)setSyncInfo(key,{revision:record.revision,dirty:true});else acceptRemote(record);closeModal();announce();syncProfile();};
  $('[data-cloud]',d).onclick=()=>resolve(false);$('[data-local]',d).onclick=()=>resolve(true);
 });
});
window.addEventListener('mutolaa:studychange',schedule);
window.addEventListener('online',()=>syncProfile(true));
window.addEventListener('focus',()=>{if(studyScope())syncProfile(true);});
window.addEventListener('mutolaa:profilechange',()=>{current='';loaded='';job=null;clearTimeout(timer);pending=false;issue='';conflicts=new Map();});
