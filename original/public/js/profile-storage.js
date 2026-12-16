import {studyKind} from './study-keys.js';
const root='mutolaa.member-data.v1/',legacyOwner='mutolaa.member-legacy.v1';
const oldResults='mutolaa.studio.v1.',oldWords='mutolaa.vocabulary.1/',oldRemoved='mutolaa.removed.v1/';
let scope='',managed=false;
const storage=()=>managed?sessionStorage:localStorage;
export const studyScope=()=>scope?(managed?'admin/':'own/')+scope:'';
export function setStudyProfile(id,manage=false){
 const next=Number.isSafeInteger(id)&&id>0?String(id):'';
 if(next===scope&&managed===manage)return;
 scope=next;managed=manage;
 if(typeof window!=='undefined')window.dispatchEvent(new Event('mutolaa:profilechange'));
}
const namespace=()=>root+scope+'/';
const metaPrefix=()=> 'mutolaa.sync.v1/'+scope+'/';
function ownsOld(){return !managed&&!!scope&&localStorage.getItem(legacyOwner)===scope;}
function oldKey(key){return key.startsWith(oldResults)||key.startsWith(oldWords)||key.startsWith(oldRemoved);}
export function unclaimedStudyData(){
 try{return !managed&&!localStorage.getItem(legacyOwner)&&Object.keys(localStorage).some(k=>k.startsWith(oldResults)||k.startsWith(oldWords));}catch{return false;}
}
export async function connectOldData(){
 const claim=()=>{try{if(!scope||managed)return false;const owner=localStorage.getItem(legacyOwner);if(owner)return owner===scope;localStorage.setItem(legacyOwner,scope);if(typeof window!=='undefined')window.dispatchEvent(new Event('mutolaa:studychange'));return ownsOld();}catch{return false;}};
 if(navigator.locks?.request)return navigator.locks.request('mutolaa-legacy-records',claim);
 return claim();
}
export function studyKey(key){
 if(key===null)return null;
 if(!scope||typeof key!=='string')return '';
 if(key.startsWith(namespace()))return key.slice(namespace().length);
 try{if(oldKey(key)&&ownsOld())return key;}catch{}
 return '';
}
function locationFor(key){
 if(!scope)throw new Error('Profil tanlanmagan');
 const scoped=namespace()+key;
 if(oldKey(key)&&ownsOld()&&localStorage.getItem(scoped)===null&&localStorage.getItem(key)!==null)return key;
 return scoped;
}
export function syncInfo(key){
 const raw=storage().getItem(metaPrefix()+key);
 return raw?JSON.parse(raw):{revision:0,dirty:studyStorage.getItem(key)!==null};
}
export function setSyncInfo(key,meta){storage().setItem(metaPrefix()+key,JSON.stringify(meta));}
export function allSyncKeys(){
 const prefix=metaPrefix();
 return [...new Set([...studyStorage.keys(),...Object.keys(storage()).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length))])].filter(k=>studyKind(k)>=0);
}
function assign(key,value){
 const loc=locationFor(key);
 if(value===null){storage().removeItem(loc);if(oldKey(key)&&ownsOld())localStorage.removeItem(key);}
 else storage().setItem(loc,value);
}
export function acceptRemote(record){
 const old=studyStorage.getItem(record.key);
 if(old!==record.value)assign(record.key,record.value);
 setSyncInfo(record.key,{revision:record.revision,dirty:false});
 if(old!==record.value&&typeof window!=='undefined')window.dispatchEvent(new StorageEvent('storage',{key:namespace()+record.key,oldValue:old,newValue:record.value}));
}
function change(key,value){
 const revision=studyKind(key)>=0?syncInfo(key).revision:0;
 if(studyStorage.getItem(key)===value)return;
 assign(key,value);
 if(studyKind(key)>=0){setSyncInfo(key,{revision,dirty:true});if(typeof window!=='undefined')window.dispatchEvent(new Event('mutolaa:studychange'));}
}
export const studyStorage={
 getItem(key){return scope?storage().getItem(locationFor(key)):null;},
 setItem(key,value){change(key,String(value));},
 removeItem(key){if(scope)change(key,null);},
 keys(){
  if(!scope)return [];
  const prefix=namespace(),legacy=ownsOld(),keys=new Set();
  for(const key of Object.keys(storage())){
    if(key.startsWith(prefix))keys.add(key.slice(prefix.length));else if(legacy&&oldKey(key))keys.add(key);
  }
  return [...keys];
 }
};
