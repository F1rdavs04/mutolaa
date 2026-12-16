import {$,icon,modal,closeModal,formatTime,dateLabel,notify} from './common.js';
import {api,activeOwner,resourceHeaders} from './profile-session.js';
import {recordStream,microphoneMessage} from './speaking-microphone.js';

const drafts=new Map();
const url=(question,params={})=>'/api/speaking?'+new URLSearchParams({question,...params});
const elapsed=ms=>formatTime(ms/1000);
const refire=(key,saved=false)=>window.dispatchEvent(new CustomEvent('mutolaa:speaking-draft',{detail:{key,saved}}));
let microphones=0;
window.addEventListener('beforeunload',e=>{if(microphones||drafts.size){e.preventDefault();e.returnValue='';}});

async function audioRequest(question,params,method,owner,blob,signal){
 let response;
 try{response=await fetch(url(question,params),{method,body:blob||undefined,headers:resourceHeaders(owner),credentials:'same-origin',cache:'no-store',signal});}
 catch(err){if(err.name==='AbortError')throw err;throw Error('Internet aloqasi uzildi. Qayta urinib ko‘ring.');}
 if(!response.ok){
  const data=await response.json().catch(()=>({})),err=new Error(data.message||'Audio ochilmadi. Qayta urinib ko‘ring.');
  err.status=response.status;throw err;
 }
 return method==='GET'?response.blob():response.json();
}

export function mountSpeakingAudio(host,question,signal,onSaved){
 const owner=activeOwner(),key=owner+'/'+question;
 let versions=[],selected='',loading=true,waiting=false,mic=null,timer=0,playUrl='',playRequest=0,listRequest=0;
 let listenAbort,localUrl='';
 host.innerHTML='<div class="sp-record-head"><h3>'+icon('mic',20)+' Audio javob</h3><div class="sp-buttons" data-mic-actions></div></div>'+
  '<div data-saved></div><div data-controls></div><p class="sp-feedback" role="status" data-feedback></p>';
 const saved=$('[data-saved]',host),controls=$('[data-controls]',host),feedback=$('[data-feedback]',host);
 const actions=$('[data-mic-actions]',host);
 const getDraft=()=>drafts.get(key);
 const current=()=>versions.find(v=>v.id===selected);
 const doButton=(act,title,art,kind='plain')=>'<button type="button" class="'+kind+'" data-audio-action="'+act+'">'+icon(art,16)+title+'</button>';
 function message(text){feedback.textContent=text;}
 function stopPlayback(){
  listenAbort?.abort();listenAbort=null;playRequest++;
  if(playUrl)URL.revokeObjectURL(playUrl);playUrl='';
 }
 function clearPreview(){if(localUrl)URL.revokeObjectURL(localUrl);localUrl='';}
 function renderSaved(){
  stopPlayback();
  if(!versions.length){saved.innerHTML='';return;}
  const entry=current();
  const options=versions.map(v=>'<option value="'+v.id+'"'+(selected===v.id?' selected':'')+'>Versiya '+v.edition+'</option>').join('');
  saved.innerHTML='<div class="sp-version-row"><select aria-label="Audio versiyasi">'+options+'</select>'+
   '<small>'+dateLabel(entry.createdAt)+(entry.durationMs?' · '+elapsed(entry.durationMs):'')+'</small>'+
   '<div data-playback>'+doButton('listen','Tinglash','play','plain sp-listen')+'</div>'+
   '<button type="button" class="sp-icon-btn" data-audio-action="delete" title="Versiyani o‘chirish" aria-label="Versiya '+entry.edition+'ni o‘chirish">'+icon('trash',17)+'</button></div>';
 }
 async function listen(){
  const item=current(),area=$('[data-playback]',saved);if(!item||!area)return;
  stopPlayback();const sequence=playRequest;listenAbort=new AbortController();area.textContent='Audio yuklanmoqda…';
  try{
   const blob=await audioRequest(question,{id:item.id},'GET',owner,null,listenAbort.signal);
   if(signal.aborted||sequence!==playRequest)return;
   playUrl=URL.createObjectURL(blob);area.innerHTML='<audio controls preload="metadata" aria-label="Saqlangan audio javob"></audio>';
   const audio=$('audio',area);audio.src=playUrl;audio.play().catch(()=>{});
  }catch(err){
   if(signal.aborted||sequence!==playRequest)return;
   area.innerHTML=doButton('listen','Tinglashni qayta ochish','play');message(err.message);
  }
 }
 function renderControls(){
  const draft=getDraft(),entry=current(),disabled=Boolean(mic||waiting||draft||loading);
  const select=$('select',saved),del=$('[data-audio-action="delete"]',saved);
  if(select)select.disabled=disabled;if(del)del.disabled=disabled;
  clearPreview();actions.replaceChildren();
  if(mic){
   controls.innerHTML='<div class="sp-recording"><span class="sp-live-dot"></span>Ovoz yozilmoqda <time>'+elapsed(mic.elapsed())+'</time></div>'+
    '<div class="sp-buttons">'+doButton('stop','To‘xtatish','stop','primary')+doButton('cancel-mic','Bekor qilish','close')+'</div>';return;
  }
  if(waiting){controls.innerHTML='<p role="status">Mikrofon kutilmoqda…</p>'+doButton('cancel-wait','Bekor qilish','close');return;}
  if(draft){
   const target=draft.replaces?'Versiya '+draft.targetEdition+' o‘rniga':'Yangi versiya';
   localUrl=URL.createObjectURL(draft.blob);
   controls.innerHTML='<div class="sp-draft-label"><strong>Yozilgan javob</strong><span>'+target+(draft.durationMs?' · '+elapsed(draft.durationMs):'')+'</span></div>'+
    '<audio controls preload="metadata" aria-label="Saqlashdan oldin tinglash"></audio><div class="sp-buttons">'+
    doButton('save',draft.saving?'Saqlanmoqda…':draft.conflict?'Yangi versiya sifatida saqlash':draft.replaces?'Versiya '+draft.targetEdition+' o‘rniga saqlash':'Profilga saqlash','bookmark','primary')+
    doButton('discard','Bekor qilish','close')+'</div>';
   const preview=$('audio',controls);
   preview.onloadedmetadata=()=>{
    if(!draft.durationMs&&Number.isFinite(preview.duration)&&preview.duration>0){
     draft.durationMs=Math.min(86400000,Math.round(preview.duration*1000));
     $('.sp-draft-label span',controls).textContent=target+' · '+elapsed(draft.durationMs);
    }
   };
   preview.src=localUrl;
   for(const b of controls.querySelectorAll('button'))b.disabled=!!draft.saving;
   if(draft.issue)message(draft.issue);
   return;
  }
  if(loading){controls.innerHTML='<p role="status">Versiyalar yuklanmoqda…</p>';return;}
  controls.replaceChildren();
  actions.innerHTML=doButton('record',entry?'Yangi versiya':'Mikrofonda yozish','mic','primary')+
   (entry?doButton('replace','Qayta yozish','redo'):'');
 }
 async function load(prefer='',quiet=false){
  const seq=++listRequest;
  try{
   const data=await api(url(question),{withProfile:true,owner,signal});
   if(signal.aborted||seq!==listRequest)return;
   const same=JSON.stringify(versions)===JSON.stringify(data.versions);
   versions=data.versions;selected=versions.some(v=>v.id===(prefer||selected))?(prefer||selected):versions[0]?.id||'';
   const wasLoading=loading;loading=false;
   if(!same||prefer||wasLoading){renderSaved();renderControls();}
   if(!quiet&&!getDraft()?.issue)message('');
  }catch(err){
   if(signal.aborted||seq!==listRequest)return;
   loading=false;renderControls();message(err.message+' ');
   const b=document.createElement('button');b.type='button';b.className='mark-clear';b.textContent='Qayta urinish';b.onclick=()=>load();feedback.append(b);
  }
 }
 function target(replace){const v=current();return replace&&v?{replaces:v.id,targetEdition:v.edition}:{replaces:'',targetEdition:0};}
 function collect(blob,durationMs,destination){
  drafts.set(key,{...destination,blob,durationMs,id:crypto.randomUUID()});refire(key);
 }
 let micAttempt=0;
 async function start(replace){
  if(waiting||mic||getDraft())return;
  if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){message('Bu brauzerda mikrofon orqali yozib bo‘lmaydi. Saytni boshqa brauzerda ochib ko‘ring.');return;}
  const dest=target(replace),ticket=++micAttempt;waiting=true;message('');renderControls();
  $('audio',saved)?.pause();
  try{
   const stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(signal.aborted||ticket!==micAttempt){stream.getTracks().forEach(t=>t.stop());return;}
   waiting=false;let counted=false;
   function release(){clearInterval(timer);if(counted){microphones--;counted=false;}mic=null;}
   mic=recordStream(stream,{
    finished(blob,ms){release();if(blob)collect(blob,ms,dest);else if(!signal.aborted)renderControls();},
    failed(note){release();if(!signal.aborted){renderControls();message(note);}}
   });
   counted=true;microphones++;renderControls();
   timer=setInterval(()=>{const time=$('time',controls);if(time&&mic)time.textContent=elapsed(mic.elapsed());},250);
  }catch(err){if(signal.aborted||ticket!==micAttempt)return;waiting=false;renderControls();message(microphoneMessage(err));}
 }
 async function save(){
  const draft=getDraft();if(!draft||draft.saving)return;
  if(draft.conflict){draft.id=crypto.randomUUID();draft.replaces='';draft.conflict=false;}
  draft.saving=true;draft.issue='';message('');renderControls();
  try{
   const data=await audioRequest(question,{id:draft.id,replaces:draft.replaces,duration:String(draft.durationMs)},'PUT',owner,draft.blob);
   drafts.delete(key);
   if(!signal.aborted){await load(data.version.id);notify('Versiya '+data.version.edition+' profilga saqlandi.');}
  }catch(err){
   draft.conflict=err.status===409;draft.issue=err.message||'Ulanish uzildi. Yozuvni qayta saqlang.';
   if(draft.conflict&&!signal.aborted)await load('',true);
  }finally{draft.saving=false;refire(key,!drafts.has(key));}
 }
 function remove(){
  const entry=current();if(!entry||getDraft()||mic||waiting)return;
  modal('<h2 id="modal-title">Versiya '+entry.edition+' o‘chirilsinmi?</h2><p>Shu savolga yozilgan tanlangan audio o‘chiriladi.</p>'+
   '<p role="alert"></p><div class="dialog-actions"><button class="plain" data-close autofocus>Bekor qilish</button><button class="danger" data-confirm>O‘chirish</button></div>',dialog=>{
   const button=$('[data-confirm]',dialog);button.onclick=async()=>{
    button.disabled=true;
    try{
     await api(url(question,{id:entry.id}),{method:'DELETE',withProfile:true,owner});
     if(!signal.aborted){if(dialog.open&&button.isConnected)closeModal();await load();onSaved();notify('Audio versiya o‘chirildi.');}
    }catch(err){if(!signal.aborted&&button.isConnected){$('[role=alert]',dialog).textContent=err.message;button.disabled=false;}}
   };
  });
 }
 host.addEventListener('click',e=>{
  const a=e.target.closest('[data-audio-action]')?.dataset.audioAction;
  if(a==='record'||a==='replace')start(a==='replace');else if(a==='listen')listen();else if(a==='stop')mic?.stop();
  else if(a==='cancel-mic')mic?.stop(true);else if(a==='cancel-wait'){micAttempt++;waiting=false;renderControls();}
  else if(a==='save')save();else if(a==='delete')remove();
  else if(a==='discard'&&!getDraft()?.saving){drafts.delete(key);refire(key);}
 },{signal});
 host.addEventListener('change',e=>{
  if(e.target.matches('select')){selected=e.target.value;renderSaved();renderControls();}
 },{signal});
 window.addEventListener('mutolaa:speaking-draft',e=>{if(e.detail.key===key){renderControls();if(!getDraft()?.issue)message('');if(e.detail.saved){load('',true);onSaved();}}},{signal});
 window.addEventListener('focus',()=>{if(!mic&&!waiting&&!getDraft())load('',true);},{signal});
 signal.addEventListener('abort',()=>{micAttempt++;clearInterval(timer);mic?.stop();stopPlayback();clearPreview();},{once:true});
 renderControls();load();
}
