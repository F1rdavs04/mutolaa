import {writingEditor,versionPart} from './writing-editor.js';
import {$,esc,icon,dateLabel} from './common.js';
import {api} from './profile-session.js';
import {content} from './store.js';
import {studyKey} from './profile-storage.js';
import {challengeList,challengePlace,dayPath,groupFor,writingTabs} from './writing-challenge.js';
import {isReturning,keepInPlace,openedFrom,readPlace,returnTo,savedGroup,savePlace} from './list-place.js';
import {draftPrefix,draftsFor} from './writing-drafts.js';
import {challengeDay,challengeId,challengeLength,entryTitle,wordCount,writingId} from './writing-text.js';

const path=(task,id='',variant='')=>'#writing/'+task+(id?'/'+id:'')+(variant?'/'+variant:'');
const tasksPlace=task=>'writing-task-'+task,maxSeekPages=5;
const query=(params,signal)=>api('/api/writing?'+new URLSearchParams(params),{withProfile:true,signal});
const timeLabel=t=>dateLabel(t)+' · '+new Date(t).toLocaleTimeString('uz-UZ',{hour:'2-digit',minute:'2-digit'});

function writingList(shell,task){
  $('#app').innerHTML=shell('writing','<div class="writing-desk"><header class="page-title"><h1>Writing</h1><p>Task 1 hisobotlaringiz va Task 2 insholaringizni shu yerda yozing, saqlang va tahrirlang.</p></header>'+
    writingTabs(task)+
    '<div class="writing-list-head"><h2>Yozuvlarim</h2><a class="primary" href="'+path(task,crypto.randomUUID(),'new')+'">'+icon('pencil',16)+' Yangi yozuv</a></div>'+
    '<div id="writing-list"></div><p id="writing-fetch" class="writing-message" role="status"></p><button class="plain" id="writing-more" type="button" hidden></button></div>');
  const list=$('#writing-list'),message=$('#writing-fetch'),more=$('#writing-more'),abort=new AbortController();
  let saved=new Map(),next=null,busy=false,failed=false,pages=0;
  const place=tasksPlace(task),last=readPlace(place).last;
  const render=()=>keepInPlace(list,'[data-last]',paint);
  function paint(){
    const drafts=draftsFor(task).filter(d=>!challengeDay(d.id));
    const rows=[...drafts,...[...saved.values()].filter(e=>!drafts.some(d=>d.id===e.id&&d.revision===e.revision&&(d.edition??1)===(e.edition??1)))]
      .sort((a,b)=>b.updatedAt-a.updatedAt||b.id.localeCompare(a.id));
    list.innerHTML=rows.map(e=>{
      const title=e.firstTerm||entryTitle(e),count=e.key?wordCount(e.body):e.words;
      return '<a class="writing-row" data-entry="'+esc(e.id)+'"'+(e.id===last?' data-last title="Oxirgi ochilgan yozuv"':'')+' href="'+path(task,e.id,e.key)+'"><span class="writing-icon">'+icon('sheets',20)+'</span><span class="writing-caption"><strong>'+esc(title)+'</strong><small>'+
        (e.key?'Qoralama · ':e.firstTerm?'Shaxsiy lug‘at · ':'')+'Versiya '+(e.edition??1)+' · '+esc(timeLabel(e.updatedAt))+'</small></span><span class="writing-total">'+count+' ta so‘z</span>'+icon('next',16)+'</a>';
    }).join('')||(!busy&&!failed?'<div class="writing-empty"><h3>Hozircha Task '+task+' yozuvi yo‘q</h3><p>Birinchi '+(task===1?'hisobotingizni':'inshoingizni')+' boshlash uchun «Yangi yozuv»ni bosing.</p></div>':'');
    more.hidden=busy||(!next&&!failed);more.textContent=failed?'Qayta urinish':'Oldingi yozuvlarni ko‘rish';
  }
  async function load(){
    if(busy)return;
    busy=true;failed=false;message.textContent='Yozuvlar yuklanmoqda…';render();
    try{
      const data=await query({task,...(next?{before:next}:{})},abort.signal);
      if(abort.signal.aborted)return;
      for(const e of data.items)saved.set(e.id,e);
      next=data.next;pages++;message.textContent='';
    }catch(err){if(abort.signal.aborted)return;failed=true;message.textContent=err.message;}
    finally{if(!abort.signal.aborted){busy=false;render();seek();}}
  }
  // The opened entry can be on a later page; look a few pages ahead for it.
  function seek(){
    if(!isReturning(place))return;
    const row=$('[data-last]',list);
    if(!row&&next&&!failed&&pages<maxSeekPages){load();return;}
    if(row||!failed)returnTo(place,row);
  }
  list.onclick=e=>{const row=e.target.closest('[data-entry]');if(row)openedFrom(place,row.dataset.entry);};
  const sync=e=>{const key=studyKey(e.key);if(key===null||key.startsWith(draftPrefix))render();};
  window.addEventListener('storage',sync);more.onclick=load;load();
  return ()=>{abort.abort();window.removeEventListener('storage',sync);};
}

export function writingPage(shell,segments){
  const [taskValue,id,variant]=segments,task=Number(taskValue||1);
  if(!taskValue){
    const tab=readPlace('writing').tab;
    if(tab==='challenge'||tab===2){location.replace('#writing/'+tab);return;}
  }
  if(taskValue==='challenge')return openChallenge(shell,segments.slice(1));
  if(![1,2].includes(task)||(id&&!writingId.test(id))||(variant&&variant!=='new'&&!versionPart(variant)&&!writingId.test(variant))||segments.length>3){
    location.replace('#writing');return;
  }
  const reservedDay=challengeDay(id);
  if(reservedDay){location.replace(dayPath(reservedDay,variant==='new'?'':variant));return;}
  savePlace('writing',{tab:task});
  document.title=(id?'Task '+task:'Writing')+' · Mutolaa';
  return id?writingEditor(shell,task,id,variant):writingList(shell,task);
}

function openChallenge(shell,segments){
  const [which,variant]=segments;
  const group=which==='group'?Number(variant):savedGroup(readPlace(challengePlace).group),day=which&&which!=='group'?Number(which):null;
  const valid=segments.length<=2&&(which==='group'?/^[1-5]$/.test(variant):
    (!which||String(day)===which&&challengeId(day))&&(!variant||writingId.test(variant)||versionPart(variant)));
  if(!valid){location.replace('#writing/challenge');return;}
  savePlace('writing',{tab:'challenge'});
  if(day)openedFrom(challengePlace,day,{group:groupFor(day)});
  $('#app').innerHTML=shell('writing','<div class="writing-desk"><p id="challenge-loading" class="writing-message" role="status">Mavzular yuklanmoqda…</p></div>');
  let closed=false,cleanup;
  async function load(){
    try{
      const lessons=await content('writing-challenge');if(closed)return;
      if(day){
        const lesson=lessons[day-1];document.title=lesson.title+' · '+day+'-kun · Mutolaa';
        cleanup=writingEditor(shell,2,challengeId(day),variant,lesson);
      }else cleanup=challengeList(shell,lessons,group);
    }catch{
      if(closed)return;
      const host=$('#challenge-loading');
      if(host){host.innerHTML='Mavzularni yuklab bo‘lmadi. <button type="button" class="plain">Qayta urinish</button>';$('button',host).onclick=load;}
    }
  }
  load();return ()=>{closed=true;cleanup?.();};
}
