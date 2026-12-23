import {$,esc,icon,brand,notify,jump} from './common.js';
import {rememberHere,savedProfiles,chooseSaved,chooseAnother,saveMyProfile,linkSaved,signOut} from './profile-session.js';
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
function profileForm(p,google){
 return '<form id="member-form">'+nameFields(p||google)+'<div class="member-checks">'+(google?'':'<label><input name="remember" type="checkbox" '+(!p||rememberHere()?'checked':'')+'>Shu qurilmada profilimni eslab qolish</label>')+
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
   await saveMyProfile(form.firstName.value,form.lastName.value,!!form.remember?.checked);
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
const signInNotes={cancelled:'Google orqali kirish bekor qilindi.',expired:'Kirish vaqti tugadi. Qayta urinib ko‘ring.',failed:'Google hisobini tekshirib bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.'};
export function entryPage(state,onReady){
 const google=state.google,saved=google&&!google.signedIn?[]:savedProfiles();
 const note=signInNotes[new URLSearchParams(location.search).get('signin')];
 document.title='Profilga kirish · IELTS Listening and Reading';
 $('#app').innerHTML='<header class="site-head"><div class="wrap entry-head">'+brand()+'<a class="entry-admin" href="#admin">'+icon('lock',16)+' Admin paneli</a></div></header>'+
 '<main class="wrap entry-main"><div class="entry-pair"><section class="entry-cover"><div><h1 lang="en">IELTS Listening and Reading</h1><p>Reading matnlari, Listening audiolari va to‘liq mock testlar.</p></div><img src="assets/reading-illustration.webp" alt=""></section>'+
 '<section class="entry-form-card">'+(google&&!google.signedIn?'<h2>Profilga kirish</h2><p>Mashqlarni boshlash uchun Google hisobingiz bilan kiring.</p>'+(note?'<p class="member-error" role="alert">'+note+'</p>':'')+
 '<a class="google-button" href="/auth/google"><img src="assets/google.svg" alt="" width="20" height="20">Google bilan kirish</a><p class="entry-privacy">Sayt egasiga ism-familiyangiz va bajargan mashqlaringiz ko‘rinadi. Email manzilingiz so‘ralmaydi.</p></section></div></main>':
 '<h2>Profilga kirish</h2><p>'+(google?'Ism va familiyangizni tekshiring.':'Ism va familiyangizni kiriting. ')+'</p>'+
 (saved.length?'<div class="local-members"><h3>'+(google?'Avvalgi profilingizni Google hisobingizga bog‘lang':'Bu qurilmadagi profillar')+'</h3>'+saved.map((person,i)=>'<button type="button" class="local-member" data-member="'+i+'"><span class="member-avatar">'+esc(initials(person))+'</span><span>'+esc(fullName(person))+'</span></button>').join('')+'<p>Yangi profil</p></div>':'')+
 profileForm(null,google)+(google?'<button type="button" id="other-account" class="plain">Boshqa Google hisobi</button>':'')+'</section></div></main>');
 if(google&&!google.signedIn)return;
 bindSignOut($('#other-account'),onReady);
 $('.local-members')?.addEventListener('click',async e=>{
  const btn=e.target.closest('[data-member]');if(!btn||btn.disabled)return;
  const person=saved[Number(btn.dataset.member)];
  if(google){
   btn.disabled=true;
   try{await linkSaved(person.key);notify('Avvalgi profilingiz bog‘landi.');onReady()}
   catch(err){btn.disabled=false;notify(err.message)}
   return;
  }
  if(person&&chooseSaved(person.key))onReady();
 });
 bindProfile(null,onReady);
}
function bindSignOut(button,done){
 if(button)button.onclick=async()=>{button.disabled=true;try{await signOut();done()}catch(err){button.disabled=false;notify(err.message)}};
}

export function accountPage(state,shell,onRefresh){
 const p=state.profile;
 document.title='Mening profilim · Mutolaa';
 $('#app').innerHTML=shell('profile','<div class="page-title"><h1>Mening profilim</h1></div><div class="member-account"><section class="member-settings"><header><span class="member-avatar large-avatar">'+esc(initials(p))+'</span><div><h2>'+esc(fullName(p))+'</h2><span>O‘quvchi profili</span></div></header>'+profileForm(p,state.google)+'</section>'+
 '<aside class="member-links"><h2>Profil bo‘limlari</h2><a href="#history">'+icon('chart',18)+' Natijalarim</a><a href="#vocabulary">'+icon('bookmark',18)+' Vocabulary</a>'+(state.isAdmin?'<a href="#admin">'+icon('lock',18)+' Admin paneli</a>':'')+
 '<p>Natijalar, lug‘at va Writing yozuvlari profilingizga saqlanadi.</p><button type="button" id="switch-member" class="plain">'+(state.google?'Google hisobidan chiqish':'Profilni almashtirish')+'</button>'+(state.isAdmin?'<a href="/signout-with-chatgpt">Kabinetdan chiqish</a>':'')+'</aside></div>');
 if(state.google)bindSignOut($('#switch-member'),()=>jump('library'));
 else $('#switch-member').onclick=()=>{chooseAnother();jump('library')};
 bindProfile(p,onRefresh);
}
