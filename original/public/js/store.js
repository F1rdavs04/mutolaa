import {studyStorage,studyKey} from './profile-storage.js';
import {notify} from './common.js';
const prefix='mutolaa.studio.v1.', cache=new Map(), memory=new Map();
const removedPrefix='mutolaa.removed.v1/', volatile=new Set(), removed=new Set();
if(typeof window!=='undefined')window.addEventListener('mutolaa:profilechange',()=>{memory.clear();removed.clear();volatile.clear()});
export function isAttemptChange(rawKey){const key=studyKey(rawKey);return key===null||key.startsWith(prefix)||key.startsWith(removedPrefix)}
export async function content(id){
 if(!/^[a-z0-9-]+$/.test(id))throw Error('id');
 if(!cache.has(id)){
  const pending=fetch('content/'+id+'.json').then(r=>{if(!r.ok)throw Error('content');return r.json()}).catch(error=>{cache.delete(id);throw error});
  cache.set(id,pending);
 }
 return cache.get(id);
}
export const partsOf=a=>Promise.all(a.passages.map(content));
function removedId(id){
 if(removed.has(id))return true;
 try{if(studyStorage.getItem(removedPrefix+id)!==null){removed.add(id);memory.delete(id);volatile.delete(id);return true}}catch{}
 return false;
}
function write(a){
 if(removedId(a.id))return null;
 memory.set(a.id,a);
 try{
  studyStorage.setItem(prefix+a.id,JSON.stringify(a));volatile.delete(a.id);
  if(removedId(a.id)){studyStorage.removeItem(prefix+a.id);return null}
 }catch{
  if(!volatile.has(a.id))notify('Brauzerda saqlash imkoni yo‘q. Urinish shu ochiq oynada saqlanadi.');
  volatile.add(a.id);
 }
 return a;
}
export function deleteResult(id){
 const inMemoryOnly=volatile.has(id);
 try{
  try{studyStorage.setItem(removedPrefix+id,'1')}catch{
   studyStorage.removeItem(prefix+id);try{studyStorage.setItem(removedPrefix+id,'1')}catch{}
  }
  studyStorage.removeItem(prefix+id);
 }catch{if(!inMemoryOnly)return false}
 removed.add(id);memory.delete(id);volatile.delete(id);return true;
}
export function read(id){
 if(!id||removedId(id))return null;
 let a=memory.get(id);
 if(!volatile.has(id))try{a=JSON.parse(studyStorage.getItem(prefix+id))}catch{}
 if(!a)return null;
 if(a.finished)return a;
 const c=a.cambridge;
 if(c?.stage==='listening'&&(a.minutes||a.deadline||(c.kind==='listening'&&c.mode!=='audio'))){
  // Preserve previous progress when opening a Listening draft created with a wall-clock limit.
  if(a.minutes&&a.deadline)a.spent=Math.max(a.spent||0,Math.min(Date.now(),a.deadline)-a.started);
  a.minutes=0;a.deadline=null;
  if(c.kind==='listening')c.mode='audio';
  return write(a);
 }
 if(a.subject==='listening'&&a.reviewUntil){
  a.audioFinished=true;delete a.reviewUntil;
  return write(a);
 }
 const end=a.deadline;
 if(end&&Date.now()>=end){
  a.finished=end;a.expired=true;
  if(a.since){a.spent+=Math.max(0,end-a.since);a.since=null}
  return write(a);
 }
 return a;
}
export function records(){
 const ids=new Set(memory.keys());
 try{for(const key of studyStorage.keys())if(key.startsWith(prefix))ids.add(key.slice(prefix.length))}catch{}
 return Array.from(ids,read).filter(Boolean).sort((a,b)=>(b.finished||b.started)-(a.finished||a.started));
}
export function begin(unit,parts,minutes){
 const started=Date.now();
 if(unit.subject==='listening'||unit.cambridge?.stage==='listening')minutes=0;
 return write({id:crypto.randomUUID(),unit:unit.id,name:unit.title,...(unit.origin?{origin:unit.origin}:{}),...(unit.subject?{subject:unit.subject,day:unit.day}:{}),mock:!!unit.mock,passages:parts.map(p=>p.id),count:parts.reduce((s,p)=>s+p.items.length,0),
  ...(unit.cambridge?{cambridge:unit.cambridge}:{}),started,deadline:minutes?started+minutes*60000:null,minutes,finished:null,answers:{},flags:{},notes:{},marks:[],part:0,current:parts[0].items[0].n,spent:0,since:null});
}
export function update(id,fn){const a=read(id);if(!a||a.finished)return a;fn(a);return write(a)}
export function pause(id){const a=read(id);if(!a?.since||a.finished)return a;return update(id,x=>{if(x.since)x.spent+=Math.max(0,Date.now()-x.since);x.since=null})}
export function resume(id){return update(id,a=>{if(!a.minutes&&!a.since)a.since=Date.now()})}
export function finish(id){pause(id);return update(id,a=>a.finished=Date.now())}
export function duration(a){
 if(!a.minutes)return Math.floor((a.spent+(a.since?Date.now()-a.since:0))/1000);
 const end=Math.min(a.finished||Date.now(),a.deadline);
 const elapsed=a.timedStarted?a.spent+end-a.timedStarted:end-a.started;
 return Math.max(0,Math.floor(elapsed/1000));
}
export const normal=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/[‘’ʼ]/g,"'").replace(/[‐‑‒–—]/g,'-').trim().replace(/\s+/g,' ');
const accepts=(q,a)=>a.length>0&&q.answers.some(v=>normal(v)===normal(a));
export function grade(parts,answers){
 const lines=[];
 for(const p of parts){
  const used=new Set();
  for(const q of p.items){
   const answer=String(answers[q.n]??'').trim();
   let evidence=q, keys=q.answers, ok=accepts(q,answer);
   if(q.pool){
    const group=p.items.filter(i=>q.pool.includes(i.n));
    keys=group.map(i=>i.answers[0]);
    const hit=group.find(i=>!used.has(i.n)&&accepts(i,answer));
    ok=!!hit;if(hit){used.add(hit.n);evidence=hit}
   }
   lines.push({p,q,answer,evidence,keys,status:!answer?'empty':ok?'right':'wrong'});
  }
 }
 return lines;
}

