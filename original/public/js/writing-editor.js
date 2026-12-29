import {$,esc} from './common.js';
import {api,activeOwner} from './profile-session.js';
import {studyScope} from './profile-storage.js';
import {dayPath} from './writing-challenge.js';
import {clearDraft,draftsFor,readDraft,writeDraft} from './writing-drafts.js';
import {sameWriting,wordCount} from './writing-text.js';
import {mountImage,mountMarks,polishDialog} from './writing-tools.js';
import {referencePrefix} from './writing-reference-data.js';
import {mountReferences} from './writing-references.js';

import {backToWriting,bindRoomPanes,fitWritingViewport,readRoomLayout,writingForm} from './writing-layout.js';

export const versionPart=s=>/^v[1-9]\d{0,7}$/.test(s||'');
export function writingEditor(shell,task,id,variant,lesson=null){
 const abort=new AbortController(),owner=activeOwner(),scope=studyScope(),editorKey=crypto.randomUUID();
 const makePath=v=>lesson?dayPath(lesson.set,lesson.day,v):'#writing/'+task+'/'+id+(v?'/'+v:'');
 const selected=versionPart(variant)?Number(variant.slice(1)):null;
 const recent=()=>draftsFor(task).filter(d=>d.id===id&&(!selected||(d.edition??1)===selected)).sort((a,b)=>b.updatedAt-a.updatedAt)[0];
 const requested=readDraft(variant),recovered=requested?.id===id&&requested.task===task?requested:(!variant&&lesson?recent():null);
 let previous=recovered,local=null,server=null,latest=1,autosave,attachments,highlights,pending=null,copyId;
 const alive=()=>!abort.signal.aborted&&scope===studyScope();
 const fresh=()=>({id,task,title:lesson?lesson.day+'-kun · '+lesson.title:'',prompt:lesson?.prompt||'',body:'',edition:1,notes:'',marks:[],imageId:'',revision:0});
 const url=v=>{if(alive()&&location.hash!==makePath(v))history.replaceState(history.state,'',makePath(v));};
 $('#app').innerHTML=shell('writing-room','<div id="writing-editor"></div>');
 const host=$('#writing-editor'),back=backToWriting(task,lesson);
 fitWritingViewport(host.closest('.writing-room'),abort.signal);
 function edit(seed){
  if(!alive())return;
  const edition=seed.edition??1;let revision=seed.revision,uploading=false,transition=false,collision=false;
  latest=Math.max(latest,edition);
  const layout=readRoomLayout(id,lesson);
  const initialPane=seed.body?'answer':(lesson?.image?'task':lesson||seed.notes?'notes':'task');
  host.innerHTML=writingForm(task,lesson,edition,latest,initialPane,layout);
  const form=$('form',host),title=$('#writing-title-input',host),prompt=$('#writing-prompt',host),answer=$('#writing-answer',host),notes=$('#edition-notes',host);
  const select=$('#version-picker',host),next=$('#next-version',host),ai=$('#ai-polish',host),save=$('[type=submit]',form),copy=$('#writing-copy',host),state=$('#writing-state',host),nextDay=$('#next-day',host);
  const openFold=bindRoomPanes(form,id,layout);
  answer.value=seed.body;notes.value=seed.notes||'';if(title){title.value=seed.title;prompt.value=seed.prompt;}
  function message(text,error=false){state.textContent=text;state.classList.toggle('issue',error);}
  function values(){return {id,task,title:title?title.value:fresh().title,prompt:prompt?prompt.value:lesson.prompt,body:answer.value,notes:notes.value,marks:highlights.values(),imageId:attachments.id(),revision,edition};}
  const has=e=>lesson?Boolean(e.revision||e.body.trim()||e.notes.trim()):Boolean(e.body.trim()||e.title.trim()||e.prompt.trim()||e.notes.trim()||e.imageId);
  function controls(){
   $('#writing-count',host).textContent=wordCount(answer.value)+' ta so‘z';
   const locked=uploading||transition;
   save.disabled=locked;select.disabled=locked||latest<2;next.disabled=locked||edition!==latest||collision||!has(values())||Boolean(lesson&&!answer.value.trim());ai.disabled=next.disabled||!answer.value.trim();
   if(nextDay)nextDay.hidden=!server?.body?.trim();
  }
  highlights=mountMarks(host,seed.marks||[],checkpoint,message);
  attachments=mountImage(host,seed.imageId,abort.signal,checkpoint,b=>{uploading=b;controls();});
  const references=mountReferences(host,{collection:'writing',prefix:referencePrefix(task,id),signal:abort.signal,openFold,changed:count=>{
   if(!alive()||revision!==0)return;
   if(!count&&server?.revision===0)server=null;
   if(!local&&!pending)url(count?'v'+edition:(lesson?'':'new'));
  }});
  function forget(){if(scope!==studyScope())return;clearDraft(local);clearDraft(previous);local=previous=null;}
  function checkpoint(){
   if(!alive())return;const e=values();controls();clearTimeout(autosave);
   if(sameWriting(e,server)||!server&&!e.revision&&!has(e)){
    forget();url(server||references.size()?'v'+edition:(lesson?'':'new'));if(!pending&&!transition)message(server||references.size()?'Profilga saqlangan.':'');return;
   }
   const draft={...e,key:editorKey,updatedAt:Date.now()};
   if(writeDraft(draft)){clearDraft(previous);previous=null;local=draft;url(editorKey);if(!pending&&!collision)message('Qoralama saqlandi.');}
   else message('Qurilmada joy yetmadi. «Saqlash»ni bosing.',true);
   if(has(e)&&!uploading&&!transition&&!collision)autosave=setTimeout(()=>commit().catch(()=>{}),1600);
  }
  async function commit(){
   clearTimeout(autosave);
   if(pending){await pending;if(!alive())return;return commit();}
   const sent=values();if(sameWriting(sent,server))return server;
   if(!has(sent)&&references.size()){
    message('Shaxsiy lug‘atingiz profilga saqlangan.');return server;
   }
   if(!has(sent))throw Error(lesson?(task===1?'Hisobot':'Insho')+' matni yoki xato qaydini kiriting.':'Avval topshiriq, rasm yoki javobni kiriting.');
   if(uploading)throw Error('Rasm yuklanishini kuting.');
   if(collision)throw Error('Bu versiya boshqa qurilmada o‘zgargan. Matningizni alohida nusxa sifatida saqlang.');
   message('Profilga saqlanmoqda…');
   const saving=api('/api/writing',{method:'PUT',body:sent,withProfile:true,owner}).then(data=>{
    if(!alive()){if(scope===studyScope())for(const d of [previous,local])if(d&&sameWriting(d,sent))clearDraft(d);return data.entry;}
    server=data.entry;revision=server.revision;
    if(data.latestEdition>latest){for(let i=latest+1;i<=data.latestEdition;i++)select.add(new Option('Versiya '+i,String(i)));latest=data.latestEdition;controls();}
    if(sameWriting(values(),server)){forget();url('v'+edition);message('Profilga saqlandi.');controls();}
    else queueMicrotask(()=>{if(alive())checkpoint();});
    return server;
   }).catch(err=>{if(alive()){if(err.status===409||err.status===404&&revision){collision=true;copy.hidden=false;controls();}message(err.message,true);}throw err;}).finally(()=>{if(pending===saving)pending=null;});
   pending=saving;return saving;
  }
  async function advance(suggestion){
   if(transition)return;transition=true;form.inert=true;controls();
   try{const saved=await commit();if(!alive()||!saved)return;
    const data=await api('/api/writing',{method:'POST',withProfile:true,owner,body:{id,edition:saved.edition,revision:saved.revision,...(suggestion===undefined?{}:{suggestion})}});
    if(alive())location.hash=makePath('v'+data.entry.edition);
   }catch(err){if(alive())message(err.message,true);throw err;}
   finally{if(alive()){transition=false;form.inert=false;controls();}}
  }
  form.oninput=e=>{if(e.target!==select&&e.target.type!=='file')checkpoint();};
  form.onsubmit=e=>{e.preventDefault();commit().catch(err=>message(err.message,true));};
  if(nextDay)nextDay.onclick=async e=>{
   if(e.ctrlKey||e.metaKey||e.shiftKey||sameWriting(values(),server))return;
   e.preventDefault();
   try{await commit();if(alive())location.hash=nextDay.hash;}catch(err){message(err.message,true);}
  };
  next.onclick=()=>advance().catch(()=>{});
  select.onchange=async()=>{const n=select.value;select.value=String(edition);try{if(!sameWriting(values(),server)&&has(values()))await commit();if(alive())location.hash=makePath('v'+n);}catch(err){message(err.message,true);}};
  ai.onclick=()=>polishDialog(values(),advance);
  copy.onclick=async()=>{copy.disabled=true;try{copyId||=crypto.randomUUID();const data=await api('/api/writing',{method:'PUT',withProfile:true,owner,body:{...values(),id:copyId,edition:1,revision:0}});
    if(alive()){forget();location.hash='#writing/'+task+'/'+data.entry.id;}}
    catch(err){if(alive())message(err.message,true);}finally{copy.disabled=false;}};
  controls();
  if(previous){if(server&&sameWriting(values(),server)){forget();url('v'+edition);message('Profilga saqlangan.');}else{message('Qoralama ochildi.');}}
  else if(server){message('Profilga saqlangan.');}
  if(variant==='new'&&layout.prompt&&title&&matchMedia('(min-width:701px) and (hover:hover)').matches)title.focus({preventScroll:true});
 }
 async function load(){
  host.innerHTML='<div class="room-wait">'+back+'<p role="status">Yozuv yuklanmoqda…</p></div>';
  if(variant==='new'){edit(fresh());return;}
  const which=selected||previous?.edition;
  try{const data=await api('/api/writing?'+new URLSearchParams({id,...(lesson?{collection:lesson.set.key}:{}),...(which?{edition:which}:{})}),{withProfile:true,owner,signal:abort.signal});
   if(!alive())return;server=data.entry;latest=data.latestEdition||1;
   if(server&&server.task!==task){location.replace('#writing/'+server.task+'/'+id);return;}
   edit(previous||server||fresh());
  }catch(err){if(!alive())return;if(previous){edit(previous);return;}
   host.innerHTML='<div class="room-wait">'+back+'<p role="alert">'+esc(err.message)+'</p><button class="plain" type="button">Qayta urinish</button></div>';$('button',host).onclick=load;}
 }
 load();return ()=>{abort.abort();clearTimeout(autosave);highlights?.close();attachments?.close();};
}
