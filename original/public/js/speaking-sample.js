import {$,all,icon,modal,closeModal,notify} from './common.js';
import {speakingSamplePrefix as prefix,sampleLimit} from './study-keys.js';
import {studyKey,studyStorage,studyScope,syncInfo} from './profile-storage.js';
import {wordCount} from './writing-text.js';
import {syncProfile} from './cloud-sync.js';

export function mountSample(room,question,signal){
 const scope=studyScope(),key=prefix+question;
 const host=$('[data-sample]',room);
 host.innerHTML='<div class="sp-sample-head"><h3><label for="sample-body">'+icon('pencil',18)+' Text sample</label></h3>'+
   '<span data-words></span><button class="sp-icon-btn" type="button" data-erase title="Matnni o‘chirish" aria-label="Matnni o‘chirish" hidden>'+icon('trash',17)+'</button></div>'+
   '<textarea id="sample-body" lang="en" rows="4" maxlength="'+sampleLimit+'" aria-label="Text sample" placeholder="Javobingizni ingliz tilida yozing…"></textarea>'+
   '<div class="sp-sample-foot"><small data-save-note role="status"></small><button class="plain" type="button" data-save>Saqlash</button></div>';
 const legend=document.createElement('small');
 legend.className='sp-sample-key';
 legend.textContent='Yozma javob saqlangan';
 $('.sp-picker',room).append(legend);
 const field=$('textarea',host),erase=$('[data-erase]',host),save=$('[data-save]',host),status=$('[data-save-note]',host);
 const active=()=>!signal.aborted&&scope===studyScope();
 let failed=false;
 function indicators(){
  for(const a of all('[data-question]',room)){
   const present=Boolean(studyStorage.getItem(prefix+a.dataset.question)?.trim());
   a.classList.toggle('has-sample',present);
   if(present)a.setAttribute('aria-description','Yozma javob saqlangan');
   else a.removeAttribute('aria-description');
  }
  legend.hidden=!$('.sp-question-grid a.has-sample',room);
 }
 function update(){
  if(!active())return;
  const count=wordCount(field.value);
  $('[data-words]',host).textContent=count+' ta so‘z';
  erase.hidden=!field.value.length;
  const pending=syncInfo(key).dirty;
  status.textContent=failed?'Saqlanmadi. Qayta urinib ko‘ring.':pending?'Qurilmada saqlandi':count?'Profilga saqlandi':'Avtomatik saqlanadi';
  status.classList.toggle('sp-error',failed);
  save.disabled=!failed&&!pending;
 }
 function read(){
  if(!active())return;
  const value=studyStorage.getItem(key)||'';
  if(field.value!==value)field.value=value;
  failed=false;update();indicators();
 }
 function write(){
  if(!active())return;
  const value=field.value;
  try{
   if(value.trim())studyStorage.setItem(key,value);
   else studyStorage.removeItem(key);
   failed=false;indicators();
  }catch{failed=true;}
  update();
 }
 function push(){
  if(!active())return;
  write();
  if(failed)return;
  if(syncInfo(key).dirty)syncProfile().then(update);
 }
 field.oninput=write;
 field.onblur=()=>{if(active()&&syncInfo(key).dirty)syncProfile().then(update);};
 field.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();push();}};
 save.onclick=push;
 erase.onclick=()=>{
  const before=field.value;
  modal('<h2 id="modal-title">Matnli javob o‘chirilsinmi?</h2><p>Faqat shu savolga yozgan matningiz o‘chadi. Audio javoblaringiz saqlanadi.</p>'+
   '<div class="dialog-actions"><button type="button" class="plain" data-close autofocus>Bekor qilish</button><button type="button" class="danger" data-confirm>O‘chirish</button></div>',d=>{
    $('[data-confirm]',d).onclick=()=>{
     closeModal();if(!active())return;
     if(before!==field.value){notify('Matn o‘zgardi. Javobni qayta tekshiring.');return;}
     field.value='';push();
     if(failed)field.value=before;
     else notify('Matnli javob o‘chirildi.');
     update();field.focus();
    };
   });
 };
 window.addEventListener('storage',e=>{
  const changed=studyKey(e.key);
  if(changed===key||changed===null)read();
  else if(changed.startsWith(prefix)&&active())indicators();
 },{signal});
 window.addEventListener('mutolaa:sync-status',update,{signal});
 read();
}

