import {$,esc,icon,modal,closeModal,notify} from './common.js';
import {api,activeOwner} from './profile-session.js';
import {parseReferenceKey,parseSpeakingRef,referenceLimits} from './writing-reference-data.js';

const labels={
 words:{item:'So‘z',add:'So‘z qo‘shish',edit:'So‘zni tahrirlash',remove:'So‘zni o‘chirish',empty:'Hali so‘z qo‘shmagansiz.'},
 chunks:{item:'Chunk yoki ibora',add:'Chunk qo‘shish',edit:'Chunkni tahrirlash',remove:'Chunkni o‘chirish',empty:'Hali chunk qo‘shmagansiz.'}
};

function entryRow(entry){
 const {key,kind,term,meaning,example}=entry,label=labels[kind];
 const action=(type,title,art)=>'<button type="button" data-ref-'+type+'="'+esc(key)+'" aria-label="'+esc(title+' · '+term)+'" title="'+title+'">'+icon(art,15)+'</button>';
 return '<div class="room-ref-entry"><dt lang="en">'+esc(term)+'</dt><dd class="room-ref-actions">'+action('edit',label.edit,'pencil')+action('delete',label.remove,'trash')+'</dd>'+
  (meaning?'<dd>'+esc(meaning)+'</dd>':'')+(example?'<dd class="room-example" lang="en">'+esc(example)+'</dd>':'')+'</div>';
}

function referenceFields(kind,entry={}){
 return '<label for="reference-term">'+labels[kind].item+'</label><input id="reference-term" name="term" lang="en" required maxlength="'+referenceLimits.term+'" value="'+esc(entry.term)+'" autocomplete="off">'+
  '<label for="reference-meaning">O‘zbekcha ma’nosi <small>(ixtiyoriy)</small></label><textarea id="reference-meaning" name="meaning" rows="2" maxlength="'+referenceLimits.meaning+'">'+esc(entry.meaning)+'</textarea>'+
  '<label for="reference-example">Misol gap <small>(ixtiyoriy)</small></label><textarea id="reference-example" name="example" rows="2" lang="en" maxlength="'+referenceLimits.example+'">'+esc(entry.example)+'</textarea>';
}

export function mountReferences(host,{collection,prefix,signal,openFold,changed=()=>{}}){
 const endpoint='/api/study?collection='+collection,owner=activeOwner();
 const parseKey=collection==='speaking'?parseSpeakingRef:parseReferenceKey;
 const call=(url,options={})=>api(url,{...options,owner,signal,withProfile:true});
 let entries=new Map(),sequence=0,loaded=false,issue='';
 function apply(map,record){
  if(!record||typeof record.key!=='string'||!record.key.startsWith(prefix))return;
  if(record.value===null){map.delete(record.key);return;}
  const ref=parseKey(record.key);if(!ref)return;
  const {kind}=ref;
  map.set(record.key,{...JSON.parse(record.value),key:record.key,kind,revision:record.revision});
 }
 function render(){
  for(const kind of Object.keys(labels)){
   const items=[...entries.values()].filter(e=>e.kind===kind).sort((a,b)=>a.term.localeCompare(b.term,'en')||a.key.localeCompare(b.key));
   const count=$('[data-ref-count="'+kind+'"]',host),list=$('[data-ref-list="'+kind+'"]',host);
   count.textContent=String(items.length);count.hidden=!items.length;
   const empty=loaded?labels[kind].empty:'Yuklanmoqda…';
   list.innerHTML=(items.length?'<dl>'+items.map(entryRow).join('')+'</dl>':!issue?'<p class="room-ref-empty">'+empty+'</p>':'')+
    (issue?'<p class="room-ref-issue" role="status">'+esc(issue)+' <button type="button" class="mark-clear" data-ref-retry>Qayta urinish</button></p>':'');
  }
 }
 async function load(){
  const ticket=++sequence,rows=new Map();
  try{
   let after='';
   do{
    const page=await call(endpoint+'&'+new URLSearchParams({prefix,after}));
    if(signal.aborted||sequence!==ticket)return;
    for(const record of page.items)apply(rows,record);
    after=page.next;
   }while(after);
   entries=rows;loaded=true;issue='';
  }catch(err){if(signal.aborted||sequence!==ticket)return;issue=err.message;}
  render();
 }
 function accept(record){
  if(signal.aborted)return;
  sequence++;apply(entries,record);issue='';render();
  // Fetch the whole list again if an add completed before its first load.
  if(!loaded)load();
 }
 function edit(kind,original,prefill){
  const label=labels[kind],title=original?label.edit:label.add;
  let key=original?.key||prefix+kind+'/'+crypto.randomUUID(),revision=original?.revision||0;
  modal('<h2 id="modal-title">'+title+'</h2><form class="reference-form">'+referenceFields(kind,original||prefill)+
   '<p class="reference-issue" role="alert"></p><div class="dialog-actions"><button type="button" class="plain" data-close>Bekor qilish</button><button type="submit" class="primary">Saqlash</button></div></form>',dialog=>{
   const form=$('form',dialog),fields=form.elements,submit=$('[type=submit]',form),message=$('[role=alert]',form);
   fields.term.focus();fields.term.oninput=()=>fields.term.setCustomValidity('');
   form.onsubmit=async event=>{
    event.preventDefault();if(submit.disabled||signal.aborted)return;
    const value={term:fields.term.value.trim(),meaning:fields.meaning.value.trim(),example:fields.example.value.trim()};
    if(!value.term){fields.term.setCustomValidity(label.item+'ni kiriting.');fields.term.reportValidity();return;}
    submit.disabled=true;message.textContent='';
    try{
     const {record}=await call(endpoint,{method:'PUT',body:{key,value:JSON.stringify(value),revision}});
     if(signal.aborted)return;accept(record);changed(entries.size);
     if(form.isConnected&&dialog.open){
      closeModal();openFold(kind);
      const button=host.querySelector('[data-ref-edit="'+key+'"]');
      button?.focus({preventScroll:true});button?.scrollIntoView({block:'nearest'});
      notify(kind==='words'?'So‘z profilga saqlandi.':'Chunk profilga saqlandi.');
     }
    }catch(err){
     if(signal.aborted||!form.isConnected)return;
     if(err.status===409&&err.record){
      accept(err.record);
      if(err.record.value!==null){
       revision=err.record.revision;
       const other=entries.get(key);
       message.textContent='Boshqa qurilmadagi tahrir: '+[other?.term,other?.meaning,other?.example].filter(Boolean).join(' · ');
       submit.textContent='Mening tahririmni saqlash';
      }else{
       key=prefix+kind+'/'+crypto.randomUUID();revision=0;
       message.textContent='Bu yozuv boshqa qurilmada o‘chirilgan. Kiritgan matningizni yangi yozuv sifatida saqlashingiz mumkin.';
       submit.textContent='Yangi yozuvni saqlash';
      }
     }else message.textContent=err.message;
    }finally{submit.disabled=false;}
   };
  });
 }
 function remove(entry){
  const label=labels[entry.kind];
  modal('<h2 id="modal-title">'+label.remove+'</h2><p><strong lang="en">'+esc(entry.term)+'</strong> shu yozuvning ro‘yxatidan o‘chirilsinmi?</p>'+
   '<p class="reference-issue" role="alert"></p><div class="dialog-actions"><button type="button" class="plain" data-close autofocus>Bekor qilish</button><button type="button" class="danger" data-ref-confirm>O‘chirish</button></div>',dialog=>{
   const button=$('[data-ref-confirm]',dialog),message=$('[role=alert]',dialog);
   button.onclick=async()=>{
    if(button.disabled||signal.aborted)return;button.disabled=true;
    try{
     const {record}=await call(endpoint,{method:'PUT',body:{key:entry.key,value:null,revision:entry.revision}});
     if(signal.aborted)return;accept(record);changed(entries.size);
     if(button.isConnected&&dialog.open){closeModal();$('[data-ref-add="'+entry.kind+'"]',host).focus({preventScroll:true});notify('Ro‘yxatdan o‘chirildi.');}
    }catch(err){
     if(signal.aborted||!button.isConnected)return;
     if(err.status===409&&err.record){accept(err.record);message.textContent='Bu yozuv boshqa qurilmada o‘zgargan. O‘chirishdan oldin yangilangan yozuvni ko‘ring.';}
     else{message.textContent=err.message;button.disabled=false;}
    }
   };
  });
 }
 host.addEventListener('click',event=>{
  const button=event.target.closest('button');if(!button)return;
  if(button.hasAttribute('data-ref-retry')){load();return;}
  if(button.dataset.refAdd){edit(button.dataset.refAdd);return;}
  const item=entries.get(button.dataset.refEdit||button.dataset.refDelete);
  if(item){if(button.dataset.refEdit)edit(item.kind,item);else remove(item);}
 },{signal});
 window.addEventListener('focus',load,{signal});
 render();load();
 return {size:()=>entries.size,add(kind,prefill){
  const match=[...entries.values()].find(e=>e.kind===kind&&e.term.toLowerCase()===prefill.term.toLowerCase());
  edit(kind,match,prefill);
 }};
}
