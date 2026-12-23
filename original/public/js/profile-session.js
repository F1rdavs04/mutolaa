import {setStudyProfile} from './profile-storage.js';

const savedPrefix='mutolaa.member.saved.v1/', last='mutolaa.member.last.v1', active='mutolaa.member.tab.v1';
const validKey=key=>typeof key==='string'&&/^[a-f0-9]{64}$/.test(key);
function readLocal(storage,key){try{return window[storage].getItem(key)}catch{return null}}
function putLocal(storage,key,value){
 try{if(value===null)window[storage].removeItem(key);else window[storage].setItem(key,value);return true}catch{return false}
}
let token=readLocal('sessionStorage',active)??readLocal('localStorage',last);
if(!validKey(token))token=null;
let session,loading,generation=0;
const manageKey='mutolaa.admin.target.v1';
let target=Number(readLocal('sessionStorage',manageKey))||null;
export const managedProfile=()=>target;
export const activeOwner=()=>session?.profile?.id||null;
export function selectManagedProfile(id){
 const next=Number.isSafeInteger(id)&&id>0?id:null;
 if(next===target)return;
 target=next;generation++;session=null;loading=null;setStudyProfile(null);
 putLocal('sessionStorage',manageKey,next?String(next):null);
}
export function resourceHeaders(owner){
 const headers={};
 if(token)headers['X-Mutolaa-Profile']=token;
 if(target)headers['X-Mutolaa-Manage']=String(target);
 if(owner)headers['X-Mutolaa-Expected-Profile']=String(owner);
 return headers;
}
export async function assetRequest(kind,id,file,owner=activeOwner(),signal){
 const response=await fetch('/api/files?'+new URLSearchParams({kind,id}),{method:file?'PUT':'GET',body:file||undefined,cache:'no-store',credentials:'same-origin',signal,headers:resourceHeaders(owner)});
 if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.message||'Fayl ochilmadi.');}
 return file?response.json():response.blob();
}
export async function api(path,{method='GET',body,withProfile=false,signal,owner=activeOwner()}={}){
 const intended=target,headers={Accept:'application/json'};
 if(withProfile)Object.assign(headers,resourceHeaders(owner));
 if(body)headers['Content-Type']='application/json';
 let response;
 try{response=await fetch(path,{method,headers,body:body?JSON.stringify(body):undefined,cache:'no-store',credentials:'same-origin',signal})}
 catch(e){if(e.name==='AbortError')throw e;throw new Error('Ulanish uzildi. Internet aloqasini tekshirib, qayta urinib ko‘ring.')}
 let data;try{data=await response.json()}catch{throw new Error('Sahifa yuklanmadi. Qayta urinib ko‘ring.')}
 if(!response.ok){if(withProfile&&intended&&target===intended&&[401,403].includes(response.status))window.dispatchEvent(new Event('mutolaa:admin-expired'));const err=new Error(data.message||'Amal bajarilmadi. Qayta urinib ko‘ring.');err.status=response.status;err.field=data.field;err.profile=data.profile;err.record=data.record;throw err}
 return data;
}
export function rememberHere(){
 return !!token&&readLocal('localStorage',savedPrefix+token)!==null;
}
function rememberProfile(profile,remember){
 if(!token)return;
 putLocal('sessionStorage',active,token);
 if(remember){
  const ok=putLocal('localStorage',savedPrefix+token,JSON.stringify({firstName:profile.firstName,lastName:profile.lastName}));
  if(ok)putLocal('localStorage',last,token);
 }else{
  putLocal('localStorage',savedPrefix+token,null);
  if(readLocal('localStorage',last)===token)putLocal('localStorage',last,null);
 }
}
export function currentSession(){
 if(session)return Promise.resolve(session);
 if(!loading){
  const seq=generation;
  loading=api('/api/profile',{withProfile:true,owner:null}).then(info=>{
   if(seq!==generation)throw new Error('Profil o‘zgardi.');
   session=info;setStudyProfile(info.profile?.id,!!info.managing);
   if(info.profile&&!info.managing&&!info.google)rememberProfile(info.profile,rememberHere());
   return session;
  }).finally(()=>{if(seq===generation)loading=null});
 }
 return loading;
}
export function savedProfiles(){
 const list=[];
 try{
  for(const key of Object.keys(localStorage)){
   if(!key.startsWith(savedPrefix))continue;
   const value=key.slice(savedPrefix.length);
   if(!validKey(value))continue;
   let name;try{name=JSON.parse(localStorage.getItem(key))}catch{continue}
   if(typeof name?.firstName==='string'&&typeof name?.lastName==='string')list.push({key:value,...name});
  }
 }catch{}
 return list;
}
export function chooseSaved(key){
 if(!validKey(key)||!readLocal('localStorage',savedPrefix+key))return false;
 selectManagedProfile(null);generation++;token=key;putLocal('sessionStorage',active,key);putLocal('localStorage',last,key);
 session=null;loading=null;
 return true;
}
export function chooseAnother(){
 selectManagedProfile(null);generation++;token=null;session=null;loading=null;setStudyProfile(null);
 putLocal('sessionStorage',active,'choose');
 putLocal('localStorage',last,null);
}
// Google sign-in: a profile made earlier on this device can be attached to the account.
export async function linkSaved(key){
 await api('/api/profile',{method:'POST',body:{key}});
 putLocal('localStorage',savedPrefix+key,null);putLocal('localStorage',last,null);putLocal('sessionStorage',active,null);
 token=null;generation++;session=null;loading=null;
}
export async function signOut(){
 await api('/auth/signout',{method:'POST'});
 selectManagedProfile(null);generation++;session=null;loading=null;setStudyProfile(null);
}
export async function saveMyProfile(firstName,lastName,remember){
 const google=!!session?.google;
 if(!token&&!google){
  const bytes=crypto.getRandomValues(new Uint8Array(32));
  token=Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
  putLocal('sessionStorage',active,token);
 }
 const revision=session?.profile?.revision||0;
 try{
  const data=await api('/api/profile',{method:'PUT',body:{firstName,lastName,revision},withProfile:true});
  session={...session,profile:data.profile};setStudyProfile(data.profile.id);
  if(!google)rememberProfile(data.profile,remember);
  return session;
 }catch(e){
  if(e.status===409&&e.profile){session={...session,profile:e.profile};setStudyProfile(e.profile.id);if(!google)rememberProfile(e.profile,rememberHere())}
  throw e;
 }
}
export function refreshProfile(){session=null;return currentSession()}
