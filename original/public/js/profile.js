import {$,esc,icon,brand,band,notify,jump} from './common.js';
import {stairs,mottoMark} from './wordmark.js';
import {rememberHere,savedProfiles,chooseSaved,chooseAnother,saveMyProfile} from './profile-session.js';
import {unclaimedStudyData,connectOldData} from './profile-storage.js';

export const adminSignIn='/signin-with-chatgpt?return_to=%2F%3Fpanel%3Dadmin';
export const initials=p=>[p.firstName,p.lastName].map(n=>Array.from(n.trim())[0]||'').join('').toLocaleUpperCase('uz');
export const fullName=p=>p.firstName+' '+p.lastName;
export function nameFields(p){
 return '<div class="name-fields"><label for="member-first">Ism</label><input id="member-first" name="firstName" autocomplete="given-name" type="text" maxlength="64" required value="'+esc(p?.firstName||'')+'"><label for="member-last">Familiya</label><input id="member-last" name="lastName" autocomplete="family-name" type="text" maxlength="64" required value="'+esc(p?.lastName||'')+'"></div>';
}
export function showFormError(form,error){
 const msg=$('[data-error]',form);msg.hidden=false;msg.textContent=error.message;
 const field=error.field&&form.elements.namedItem(error.field);
 if(field){field.setAttribute('aria-invalid','true');field.focus()}
}
function profileForm(p){
 return '<form id="member-form">'+nameFields(p)+'<div class="member-checks"><label><input name="remember" type="checkbox" '+(!p||rememberHere()?'checked':'')+'>Shu qurilmada profilimni eslab qolish</label>'+
 (unclaimedStudyData()?'<label><input name="legacy" type="checkbox">Bu brauzerdagi avvalgi natijalar va lug‘atni profilimga bog‘lash</label>':'')+
 '</div><p data-error class="member-error" role="alert" hidden></p><button class="primary member-submit" type="submit">'+(p?'O‘zgarishlarni saqlash':'Kirish')+'</button></form>';
}
function bindProfile(p,onSaved){
 const form=$('#member-form'),submit=$('button[type="submit"]',form),msg=$('[data-error]',form);
 form.oninput=e=>{e.target.removeAttribute('aria-invalid');msg.hidden=true};
 form.onsubmit=async e=>{
  e.preventDefault();if(submit.disabled)return;
  for(const key of ['firstName','lastName']){
   if(!form.elements.namedItem(key).value.trim()){
    showFormError(form,{message:key==='firstName'?'Ismingizni kiriting.':'Familiyangizni kiriting.',field:key});return;
   }
  }
  submit.disabled=true;submit.textContent='Saqlanmoqda…';msg.hidden=true;
  try{
   await saveMyProfile(form.firstName.value,form.lastName.value,form.remember.checked);
   const claim=form.legacy?.checked?await connectOldData():true;
   if(!form.isConnected)return;
   notify(!claim?'Profil saqlandi. Avvalgi yozuvlarni bog‘lashni profil sozlamalarida tekshiring.':p?'Profil yangilandi.':'Profil tayyor.');
   onSaved();
  }catch(err){
   if(!form.isConnected)return;
   if(err.profile){form.firstName.value=err.profile.firstName;form.lastName.value=err.profile.lastName}
   showFormError(form,err);submit.disabled=false;submit.textContent=p?'O‘zgarishlarni saqlash':'Kirish';
  }
 };
}
export function entryPage(onReady){
 const saved=savedProfiles();
 document.title='Profilga kirish · Zinama-Zina';
 $('#app').innerHTML='<header class="site-head"><div class="wrap entry-head">'+brand()+'<a class="entry-admin" href="#admin">'+icon('lock',16)+' Admin paneli</a></div></header>'+
 '<main class="wrap entry-main"><div class="entry-pair"><section class="entry-cover"><h1 class="entry-logo" lang="en">'+stairs()+mottoMark()+'</h1><p>Reading matnlari, Listening audiolari va to‘liq mock testlar.</p></section>'+
 '<section class="entry-form-card"><h2>Profilga kirish</h2><p>Ism va familiyangizni kiriting. </p>'+
 (saved.length?'<div class="local-members"><h3>Bu qurilmadagi profillar</h3>'+'<div class="local-list">'+saved.map((person,i)=>'<button type="button" class="local-member" data-member="'+i+'"><span class="member-avatar">'+esc(initials(person))+'</span><span>'+esc(fullName(person))+'</span>'+icon('next',18)+'</button>').join('')+'</div><p>Yangi profil</p></div>':'')+
 profileForm(null)+'</section></div></main>';
 $('.local-members')?.addEventListener('click',e=>{
  const btn=e.target.closest('[data-member]');if(!btn)return;
  const person=saved[Number(btn.dataset.member)];
  if(person&&chooseSaved(person.key))onReady();
 });
 bindProfile(null,onReady);
}

export function accountPage(state,shell,onRefresh){
 const p=state.profile;
 document.title='Mening profilim · Zinama-Zina';
 $('#app').innerHTML=shell('profile',band('Mening profilim')+'<div class="member-account"><section class="member-settings"><header><span class="member-avatar large-avatar">'+esc(initials(p))+'</span><div><h2>'+esc(fullName(p))+'</h2><span>O‘quvchi profili</span></div></header>'+profileForm(p)+'</section>'+
 '<aside class="member-links"><h2>Profil bo‘limlari</h2><a href="#history">'+icon('chart',18)+'<span>Natijalarim</span>'+icon('next',16)+'</a><a href="#vocabulary">'+icon('bookmark',18)+'<span>Vocabulary</span>'+icon('next',16)+'</a>'+(state.isAdmin?'<a href="#admin">'+icon('lock',18)+'<span>Admin paneli</span>'+icon('next',16)+'</a>':'')+
 '<p>Natijalar, lug‘at va Writing yozuvlari profilingizga saqlanadi.</p><button type="button" id="switch-member" class="plain">Profilni almashtirish</button></aside></div>');
 $('#switch-member').onclick=()=>{chooseAnother();jump('library')};
 bindProfile(p,onRefresh);
}
