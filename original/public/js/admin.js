import {$,esc,icon,modal,closeModal,notify} from './common.js';
import {api} from './profile-session.js';
import {nameFields,showFormError,fullName,initials,adminSignIn} from './profile.js';

const dates=new Intl.DateTimeFormat('uz-Latn-UZ',{year:'numeric',month:'short',day:'numeric',timeZone:'Asia/Tashkent'});
const moments=new Intl.DateTimeFormat('uz-Latn-UZ',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'Asia/Tashkent'});
const kinds={reading:['book','Reading'],listening:['headphones','Listening'],writing:['pencil','Writing'],speaking:['mic','Speaking']};
function activityList(items){
 if(!items?.length)return '<span class="roster-idle">Hali mashq bajarmagan</span>';
 return '<ul class="roster-activity">'+items.map(a=>{
  const [art,label]=kinds[a.kind]||kinds.reading,test=a.total!==undefined;
  const state=test?(a.done?'Yakunladi':'Davom etmoqda')+' · '+a.answered+'/'+a.total+' javob':a.kind==='writing'?a.words+' so‘z':'Ovozli javob';
  return '<li'+(test&&!a.done?' class="is-open"':'')+'>'+icon(art,15)+'<span><strong>'+label+' · '+esc(a.title)+'</strong><small>'+esc(state)+' · <time datetime="'+new Date(a.at).toISOString()+'">'+esc(moments.format(a.at))+'</time></small></span></li>';
 }).join('')+'</ul>';
}
function authView(state,shell){
 const action=state.signedIn?'<a class="plain" href="/signout-with-chatgpt?return_to=%2F%3Fpanel%3Dadmin" target="_top">Hisobni almashtirish</a>':'<a class="primary" href="'+adminSignIn+'" target="_top">ChatGPT orqali kirish</a>';
 $('#app').innerHTML=shell('admin','<section class="admin-gate"><span class="dialog-icon">'+icon('lock',23)+'</span><h1>Admin paneli</h1><p>'+(state.signedIn?'Bu bo‘lim sayt egasiga ochiq. Egasi sifatida kirish uchun tegishli ChatGPT hisobini tanlang.':'O‘quvchilar ro‘yxatini ko‘rish uchun sayt egasining ChatGPT hisobi bilan kiring.')+'</p><div class="admin-gate-actions">'+action+'<a class="back-link" href="#library">Mashqlarga qaytish</a></div></section>');
}
export function adminPage(state,shell){
 document.title='Admin paneli · Mutolaa';
 if(!state.isAdmin){authView(state,shell);return}
 $('#app').innerHTML=shell('admin','<div class="page-title admin-heading"><div><h1>Admin paneli</h1><p>O‘quvchilarni ism yoki familiya bo‘yicha qidiring va profilning yozuvlari, natijalari va boshqa materiallarini oching.</p></div></div>'+
 '<section class="roster-panel"><div class="roster-tools"><div><h2>O‘quvchilar ro‘yxati</h2><span id="roster-count" role="status"></span></div><label class="search">'+icon('search',17)+'<input id="roster-search" type="search" maxlength="128" placeholder="Ism yoki familiya" aria-label="Ism yoki familiya bo‘yicha qidirish"></label></div>'+
 '<div id="roster-list" aria-live="polite"></div><div id="roster-pages"></div></section>');
 const host=$('#roster-list'),counter=$('#roster-count'),pages=$('#roster-pages'),search=$('#roster-search');
 let cursor=null,previous=[],next=null,students=[],request,seq=0,delay,refresh,live=true;
 function edit(student){
  modal('<div class="dialog-icon">'+icon('pencil',21)+'</div><h2 id="modal-title">O‘quvchini tahrirlash</h2><form id="roster-edit">'+nameFields(student)+'<p data-error class="member-error" role="alert" hidden></p><div class="dialog-actions"><button type="button" class="plain" data-close>Bekor qilish</button><button type="submit" class="primary">Saqlash</button></div></form>',d=>{
   const form=$('#roster-edit',d),button=$('[type=submit]',form);
   form.onsubmit=async e=>{
    e.preventDefault();if(button.disabled)return;
    button.disabled=true;
    try{
     await api('/api/admin/learners',{method:'PATCH',body:{id:student.id,revision:student.revision,firstName:form.firstName.value,lastName:form.lastName.value}});
     if(!live||!d.open||!form.isConnected)return;
     closeModal();notify('O‘quvchi profili yangilandi.');load();
    }catch(err){
     if(!live||!form.isConnected)return;
     if(err.profile){student=err.profile;form.firstName.value=student.firstName;form.lastName.value=student.lastName}
     showFormError(form,err);button.disabled=false;
    }
   };
  });
 }
 function render(){
  host.innerHTML=students.length?'<table class="roster-table"><thead><tr><th scope="col">Ism va familiya</th><th scope="col">So‘nggi mashqlar</th><th scope="col">Ro‘yxatdan o‘tgan sana</th><th scope="col"><span class="sr-only">Tahrirlash</span></th></tr></thead><tbody>'+students.map((s,i)=>'<tr><td><div class="roster-person"><span class="member-avatar" aria-hidden="true">'+esc(initials(s))+'</span><strong>'+esc(fullName(s))+'</strong><small>#'+s.id+'</small></div></td><td>'+activityList(s.activity)+'</td><td><time datetime="'+new Date(s.createdAt).toISOString()+'">'+esc(dates.format(s.createdAt))+'</time></td><td><div class="roster-actions"><a class="start" href="#admin/learner/'+s.id+'">Resurslarni ochish</a><button class="plain roster-edit" data-edit="'+i+'" aria-label="'+esc(fullName(s))+' profilini tahrirlash">'+icon('pencil',15)+'<span>Tahrirlash</span></button><button class="plain" data-delete="'+i+'" aria-label="'+esc(fullName(s))+' profilini o‘chirish"><span>O‘chirish</span></button></div></td></tr>').join('')+'</tbody></table>':
   '<div class="roster-empty"><h3>'+(search.value.trim()?'O‘quvchi topilmadi':'Hozircha o‘quvchi yo‘q')+'</h3><p>'+(search.value.trim()?'Ism yoki familiyaning boshqa qismini kiriting.':'Saytga kirgan o‘quvchilar shu yerda ko‘rinadi.')+'</p></div>';
  pages.innerHTML=previous.length||next?'<div class="roster-pagination"><button id="previous-page" class="plain" '+(!previous.length?'disabled':'')+'>Oldingi</button><span>'+(previous.length+1)+'-sahifa</span><button id="next-page" class="plain" '+(!next?'disabled':'')+'>Keyingi</button></div>':'';
  if($('#previous-page'))$('#previous-page').onclick=()=>{cursor=previous.pop()??null;load()};
  if($('#next-page'))$('#next-page').onclick=()=>{if(next){previous.push(cursor);cursor=next;load()}};
 }
 // Keep the exercises current without disturbing an open dialog or a hidden tab.
 function schedule(){clearTimeout(refresh);refresh=setTimeout(()=>{if(document.hidden||$('dialog[open]')||host.contains(document.activeElement))schedule();else load(true)},30000)}
 async function load(quiet=false){
  clearTimeout(refresh);const version=++seq;request?.abort();request=new AbortController();
  const q=search.value.trim(),params=new URLSearchParams();if(q)params.set('q',q);if(cursor)params.set('before',String(cursor));
  if(!quiet){pages.replaceChildren();counter.textContent='';}
  if(!quiet)host.innerHTML='<p class="roster-loading">Ro‘yxat yuklanmoqda…</p>';
  try{
   const data=await api('/api/admin/learners?'+params.toString(),{signal:request.signal});
   if(!live||version!==seq)return;
   students=data.rows;next=data.next;counter.textContent=data.total+(q?' ta mos o‘quvchi':' ta o‘quvchi');render();schedule();
  }catch(err){
   if(!live||version!==seq||err.name==='AbortError')return;
   if(err.status===401||err.status===403){authView({signedIn:err.status===403},shell);return}
   if(quiet){schedule();return}
   host.innerHTML='<div class="roster-empty"><p role="alert">'+esc(err.message)+'</p><button class="plain" id="retry-roster">Qayta urinish</button></div>';$('#retry-roster').onclick=()=>load();
  }
 }
 host.onclick=async e=>{
  const b=e.target.closest('[data-edit]');if(b){edit(students[Number(b.dataset.edit)]);return}
  const d=e.target.closest('[data-delete]');if(!d||d.disabled)return;
  const student=students[Number(d.dataset.delete)];
  if(!confirm(fullName(student)+' profili va barcha materiallari butunlay o‘chiriladi. Davom etasizmi?'))return;
  d.disabled=true;
  try{await api('/api/admin/learners?id='+student.id,{method:'DELETE'});if(!live)return;notify('Profil o‘chirildi.');cursor=null;previous=[];load()}
  catch(err){if(!live)return;d.disabled=false;notify(err.message)}
 };
 search.oninput=()=>{clearTimeout(delay);request?.abort();seq++;cursor=null;previous=[];clearTimeout(refresh);delay=setTimeout(load,180)};
 load();
 return ()=>{live=false;seq++;request?.abort();clearTimeout(delay);clearTimeout(refresh)};
}

export function adminWorkspace(person,shell){
 document.title=fullName(person)+' · Profil resurslari';
 const groups=[['writing/1','pencil','Writing Task 1','Hisobotlar, rasmlar va versiyalar'],['writing/2','pencil','Writing Task 2','Insholar va xatolar bo‘yicha qaydlar'],['writing/challenge','sheets','50 kunlik challenge','Kunlar bo‘yicha insholar'],['speaking','mic','Speaking · SpeakUp va 50 kunlik challenge','Ovozli va yozma javoblar, versiyalar va lug‘at'],['vocabulary','bookmark','Vocabulary','Reading va Listening lug‘ati'],['history','chart','Urinishlar va natijalar','Javoblar, qaydlar va tahlil']];
 $('#app').innerHTML=shell('admin','<header class="page-title"><a class="back-link" href="#admin">‹ O‘quvchilar ro‘yxati</a><h1>'+esc(fullName(person))+'</h1><p>Profil #'+person.id+' · Shu yerda saqlagan tahrirlaringiz ushbu o‘quvchi profiliga yoziladi.</p></header><div class="resource-grid">'+groups.map(([route,art,title,sub])=>'<a class="resource-card" href="#'+route+'">'+icon(art,20)+'<span><strong>'+title+'</strong><small>'+sub+'</small></span>'+icon('next',16)+'</a>').join('')+'</div>');
}
