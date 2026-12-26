import {studyStorage} from './profile-storage.js';

// Remembers, per profile, where the learner was in each exercise list.
const prefix='mutolaa.list-place.1/';
const returning=new Set();

export function readPlace(list){
 try{const saved=JSON.parse(studyStorage.getItem(prefix+list));return saved&&typeof saved==='object'?saved:{};}catch{return {};}
}
export function savePlace(list,change){
 try{studyStorage.setItem(prefix+list,JSON.stringify({...readPlace(list),...change}));}catch{}
}
// Called when an exercise opens; the next visit to its list scrolls back to it once.
export function openedFrom(list,last,change={}){savePlace(list,{...change,last});returning.add(list);}
export const isReturning=list=>returning.has(list);
export function returnTo(list,row){
 returning.delete(list);
 row?.scrollIntoView({block:'center'});
}
// Repainting a list must not move the row the learner is looking at.
export function keepInPlace(host,selector,paint){
 const top=host.querySelector(selector)?.getBoundingClientRect().top;
 paint();
 const now=host.querySelector(selector)?.getBoundingClientRect().top;
 if(top!==undefined&&now!==undefined&&window.scrollY>0&&now!==top)window.scrollBy(0,now-top);
}

export const savedDay=(value,total=50)=>Number.isInteger(value)&&value>=1&&value<=total?value:null;
export const savedGroup=value=>savedDay(value,5)||1;
// The last opened day if it is unfinished, otherwise the first unfinished one after it.
export function resumeDay(total,last,started,finished){
 const from=savedDay(last,total)||Math.max(1,...started);
 for(let i=0;i<total;i++){
  const day=(from-1+i)%total+1;
  if(!finished.has(day))return day;
 }
 return null;
}
export function showResume(link,day,href,fresh){
 link.hidden=!day;
 if(!day)return;
 link.href=href;
 link.querySelector('span').textContent=(fresh?'Boshlash: ':'Davom etish: ')+day+'-kun';
}
