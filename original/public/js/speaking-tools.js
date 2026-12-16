import {$} from './common.js';
import {api} from './profile-session.js';
import {mountReferences} from './writing-references.js';

export function watchProgress(host,signal,paint){
 let seq=0;
 async function load(){
  const current=++seq;
  try{
   const {items}=await api('/api/speaking',{withProfile:true,signal});
   if(signal.aborted||seq!==current)return;
   host.replaceChildren();paint(new Set(items.map(item=>item.question)));
  }catch(err){
   if(signal.aborted||seq!==current)return;
   host.textContent='Natijalarni yuklab bo‘lmadi. ';
   const button=document.createElement('button');button.type='button';button.className='mark-clear';button.textContent='Qayta urinish';button.onclick=load;host.append(button);
  }
 }
 window.addEventListener('focus',load,{signal});load();return load;
}

export function questionReferences(refs,question,signal){
 function setFold(kind,open){
  const button=$('[data-fold="'+kind+'"]',refs);button.setAttribute('aria-expanded',String(open));
  button.closest('.room-fold').dataset.open=String(open);$('#fold-'+kind,refs).hidden=!open;
 }
 refs.querySelectorAll('[data-fold]').forEach(b=>b.onclick=()=>setFold(b.dataset.fold,b.getAttribute('aria-expanded')!=='true'));
 return mountReferences(refs,{collection:'speaking',prefix:question+'/',signal,openFold:kind=>setFold(kind,true)});
}
