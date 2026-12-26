import {$,all,esc,icon,brand,closeModal,mockHeader} from './common.js';
import {content,partsOf,records,read,isAttemptChange} from './store.js';
import {listeningPage,listeningAttempt} from './listening.js';
import {vocabularyPage} from './vocab-notebook.js';
import {writingPage} from './writing.js';
import {speakingPage} from './speaking.js';
import {satCatalogue,satPage} from './sat.js';
import {sourceCatalogue} from './vocab-sources.js';
import {openExam} from './exam.js';
import {openReview} from './review.js';

import {readingUnit,prepareReading,openReader} from './reading.js';
import {historyPage} from './history.js';
import {currentSession,refreshProfile,managedProfile,selectManagedProfile} from './profile-session.js';
import {accountPage,entryPage,initials,fullName} from './profile.js';
import {initialSync,syncBadge} from './cloud-sync.js';
import {adminPage,adminWorkspace} from './admin.js';
import {cambridgeExam,cambridgeReview} from './cambridge-exam.js';
import {loadMaterials,migrateMaterials} from './cambridge-materials.js';

let sat, catalogue, member, stop, pageVersion=0, selectedPart=1, query='';
const app=$('#app');
const links=[['library','book','Reading'],['mocks','sheets','Mock tests'],['writing','pencil','Writing'],['speaking','mic','Speaking'],['sat','target','SAT'],['vocabulary','bookmark','Vocabulary'],['history','chart','Natijalar']];
function shell(active,body){
 if(!member?.profile){
  return '<header class="site-head"><div class="wrap entry-head">'+brand()+'<a class="entry-admin" href="#library">O‘quvchi sifatida kirish</a></div></header><main class="wrap site-main">'+body+'</main>';
 }
 const p=member.profile;
 const profileContext=(member.managing?'<div class="manage-band"><div class="wrap"><strong>Admin · '+esc(fullName(p))+' <small>#'+p.id+'</small></strong><a href="#admin/learner/'+p.id+'">Profil resurslari</a><a href="#admin">Ro‘yxatga qaytish</a></div></div>':'')+'<div data-sync-holder class="wrap">'+syncBadge()+'</div>';
 if(active==='writing-room')return '<main class="writing-room" aria-label="IELTS Writing">'+profileContext+body+'</main>';
 return '<header class="site-head"><div class="wrap head-inner">'+brand()+'<nav aria-label="Asosiy menyu">'+links.filter(([key])=>key!=='sat'||sat).map(([key,art,title])=>'<a href="#'+key+'" '+(active===key?'aria-current="page"':'')+'>'+icon(art,17)+title+'</a>').join('')+'</nav><a class="profile" href="#profile" title="'+esc(fullName(p))+'" aria-label="Mening profilim · '+esc(fullName(p))+'">'+esc(initials(p))+'</a></div></header>'+
 profileContext+'<main class="wrap site-main">'+body+'</main><footer class="site-foot wrap"><span>Mutolaa · IELTS Listening and Reading</span><a href="#admin" class="entry-admin" '+(active==='admin'?'aria-current="page"':'')+'>'+icon('lock',14)+' Admin paneli</a></footer>';
}
const tiny=(art,text)=>'<span class="meta-bit">'+icon(art,15)+text+'</span>';
function startButton(unit,history){
 const prev=history.find(a=>a.unit===unit.id&&!a.finished)||history.find(a=>a.unit===unit.id);
 return '<button class="start" data-start="'+unit.id+'" aria-label="'+esc(unit.title)+' — '+(prev&&!prev.finished?'davom ettirish':'boshlash')+'">'+icon(prev?.finished?'redo':'play',15)+(prev ? prev.finished?'Qayta ishlash':'Davom etish':'Boshlash')+'</button>';
}
function mockCard(m,history){
 return '<article class="mock-card tone-'+m.number+' large" data-mock="'+esc(m.id)+'"><div class="mock-cover" aria-hidden="true"><div class="cover-lines"></div><span>TEST</span><strong>0'+m.number+'</strong><i></i></div><div class="mock-info"><h3>'+esc(m.title)+'</h3><div class="meta-bits">'+tiny('clock','60 daq')+tiny('sheets',m.count+' savol')+'</div>'+
 '<ol class="title-list">'+m.titles.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ol>'+startButton(m,history)+'</div></article>';
}
function progress(history){
 const done=new Set(history.filter(a=>a.finished).map(a=>a.unit));
 const p=catalogue.practice.filter(u=>done.has(u.id)).length, m=catalogue.mocks.filter(u=>done.has(u.id)).length;
 return '<section class="progress-card"><div class="section-name">'+icon('chart')+'<h3>Mening natijam</h3></div>'+
 '<div class="prog-lab"><span>Ishlangan Reading passagelari</span><b>'+p+' / '+catalogue.practice.length+'</b></div><progress max="'+catalogue.practice.length+'" value="'+p+'"></progress>'+
 '<div class="prog-lab"><span>Yakunlangan mocklar</span><b>'+m+' / '+catalogue.mocks.length+'</b></div><progress max="'+catalogue.mocks.length+'" value="'+m+'"></progress><a href="#history" class="progress-link">Natijalar tarixi</a></section>';
}
function libraryPage(listening){
 const history=records();
 const hero='<section class="hero"><div class="hero-copy"><span class="overline"><i></i>IELTS ACADEMIC</span><h1 lang="en">IELTS Listening and Reading</h1><p>Reading matnlarini o‘qing yoki mock ishlang, Listening audiolarini tinglab savollarga javob bering. So‘zlarni lug‘atga saqlang va natijalarda har bir javobni tahlil qiling.</p><div class="hero-stats">'+tiny('book',catalogue.practice.length+' ta passage')+'<span class="divider"></span><a href="#mocks/reading">'+tiny('sheets',catalogue.mocks.length+' ta Reading mock')+'</a><span class="divider"></span><a href="#mocks/listening">'+tiny('headphones',listening.tests.length+' ta Listening testi')+'</a></div></div><img class="hero-art" src="assets/reading-illustration.webp" alt="" fetchpriority="high"></section>';
 const panel='<section class="practice-section"><div class="collection-head"><h2>Passage mashqlari</h2><label class="search">'+icon('search',17)+'<input type="search" id="search" placeholder="Passage qidirish" aria-label="Passage qidirish" value="'+esc(query)+'"></label></div><div class="tabs" aria-label="Passage bo‘limlari">'+[1,2,3].map(i=>'<button data-part="'+i+'" aria-pressed="'+(i===selectedPart)+'">Passage '+i+' <span>'+catalogue.practice.filter(p=>p.part===i).length+'</span></button>').join('')+'</div><div id="passage-list"></div></section>';
 const side='<aside class="side">'+progress(history)+'</aside>';
 app.innerHTML=shell('library',hero+'<div class="home-grid">'+panel+side+'</div>');
 const list=()=>{
  const match=query.trim().toLocaleLowerCase();
  const items=catalogue.practice.filter(p=>p.part===selectedPart&&(p.title+' '+p.topic).toLocaleLowerCase().includes(match));
  $('#passage-list').innerHTML=items.length?items.map(p=>'<article class="passage-row"><img class="art-tile" src="assets/plate-'+p.plate+'.webp" alt="" loading="lazy"><div class="passage-info"><span class="topic">'+esc(p.topic)+'</span><h3 lang="en">'+esc(p.title)+'</h3><div class="meta-bits">'+tiny('sheets',p.count+' savol')+tiny('clock','20 daq')+'</div></div>'+startButton(p,history)+'</article>').join('') : '<div class="empty"><h3>Passage topilmadi</h3><p>Qidiruv so‘zini yoki passage bo‘limini o‘zgartiring.</p></div>';
 };
 list();$('#search').oninput=e=>{query=e.target.value;list()};
 all('[data-part]').forEach(b=>b.onclick=()=>{selectedPart=+b.dataset.part;all('[data-part]').forEach(t=>t.setAttribute('aria-pressed',String(+t.dataset.part===selectedPart)));list()});
}
function mocksPage(){
 const history=records();
 app.innerHTML=shell('mocks',mockHeader('reading')+'<p class="mock-description">Uchta passageni 60 daqiqada ishlang yoki bittasini alohida tanlang.</p><div class="mock-grid">'+catalogue.mocks.map(m=>mockCard(m,history)).join('')+'</div>');
}
app.addEventListener('click',e=>{const b=e.target.closest('[data-start]');if(b)prepareReading(catalogue,b.dataset.start)});
async function route(){
 const version=++pageVersion;if(stop){stop();stop=null}closeModal();window.scrollTo(0,0);
 const path=location.hash.slice(1).split('/'),[screen,id]=path;document.body.classList.remove('in-exam');
 if(screen==='cambridge'){location.replace('#library');return}
 if(screen==='listening'){location.replace('#mocks/listening');return}
 try{
  if(screen==='admin'){
   const number=id==='learner'&&/^[1-9]\d{0,14}$/.test(path[2])?Number(path[2]):null;
   selectManagedProfile(number);
  }
  member=await currentSession();if(version!==pageVersion)return;
  if(screen==='admin'&&!managedProfile()){stop=adminPage(member,shell);return}
  if(!member.profile){entryPage(route);return}
  sat=await satCatalogue();if(version!==pageVersion)return;
  await initialSync();if(version!==pageVersion)return;
  if(!member.managing)migrateMaterials(member.profile.id);
  if(member.managing&&(screen==='admin'||screen==='profile')){stop=adminWorkspace(member.profile,shell);return;}
  if(screen==='speaking'){
   const days=await content(id==='speakup'?'speakup':'speaking-challenge');if(version!==pageVersion)return;
   stop=speakingPage(shell,days,path.slice(1));return;
  }
  if(screen==='sat'&&sat){stop=satPage(shell,sat,path.slice(1));return}
  if(screen==='writing'){stop=writingPage(shell,path.slice(1));return}
  if(screen==='profile'){
   member=await refreshProfile();if(version!==pageVersion)return;
   if(!member.profile){entryPage(route);return}
   accountPage(member,shell,route);return;
  }
  document.body.classList.toggle('in-exam',screen==='exam');
  catalogue ||= await content('catalogue');if(version!==pageVersion)return;
  if(screen==='read'){
   const unit=readingUnit(catalogue,id);if(!unit||unit.mock){location.replace('#library');return}
   const p=await content(id);if(version!==pageVersion)return;document.title=p.title+' · Mutolaa';stop=openReader(p,unit,shell);return;
  }
  if(screen==='exam'||screen==='review'){
   let a=read(id);if(!a){location.replace('#history');return}
   if(Boolean(a.finished)!==(screen==='review')){location.replace('#'+(a.finished?'review/':'exam/')+a.id);return}
   if(a.cambridge){
    const owner=member.profile.id,c=a.cambridge;
    const [titles,materials]=await Promise.all([content('cambridge-titles'),loadMaterials(owner,c.book,c.test).catch(()=>({}))]);
    if(version!==pageVersion)return;
    document.title=a.name+' · Mutolaa';
    stop=(screen==='exam'?cambridgeExam:cambridgeReview)(owner,a,titles[c.book][c.test-1],materials,shell);
    return;
   }
   const parts=await partsOf(a);if(version!==pageVersion)return;
   document.title=a.name+' · Mutolaa';
   if(a.subject==='listening'){
    const listening=await content('listening-catalogue');if(version!==pageVersion)return;
    stop=listeningAttempt(a,parts,listening,shell);return;
   }
   if(screen==='exam')stop=openExam(a,parts);else stop=openReview(a,parts,shell);return;
  }
  document.title='IELTS Listening and Reading';
  if(screen==='mocks'){
   if(id==='listening'){
    const listening=await content('listening-catalogue');if(version!==pageVersion)return;
    document.title='Listening Mock Test · Mutolaa';listeningPage(listening,shell);
   }else{document.title='Reading Mock Tests · Mutolaa';mocksPage()}
  }else if(screen==='vocabulary'){
   const [listening,books]=await Promise.all([content('listening-catalogue'),content('cambridge-titles')]);
   if(version!==pageVersion)return;
   stop=vocabularyPage(shell,path.slice(1),sourceCatalogue(catalogue,listening,books),member.profile.id);
  }else if(screen==='history')await historyPage(shell,()=>version===pageVersion,member.profile.id);else {const listening=await content('listening-catalogue');if(version===pageVersion)libraryPage(listening)}
 }catch(err){if(version!==pageVersion)return;
  if(managedProfile()&&[401,403,404].includes(err.status)){selectManagedProfile(null);member=null;location.replace('#admin');return;}
  document.body.classList.remove('in-exam');app.innerHTML=shell('library','<div class="empty"><h2>Sahifani yuklab bo‘lmadi</h2><p>Internet aloqasini tekshirib, qayta urinib ko‘ring.</p><button id="retry" class="primary">Qayta yuklash</button></div>');$('#retry').onclick=()=>location.reload()}
}
let historyRefresh;
window.addEventListener('storage',e=>{
 if(!isAttemptChange(e.key))return;
 const [screen,id]=location.hash.slice(1).split('/');
 if((screen==='exam'||screen==='review')&&!read(id)){closeModal();location.replace('#history')}
 else if(screen==='history'){
  if(e.oldValue&&e.newValue){try{if(JSON.parse(e.oldValue)?.finished===JSON.parse(e.newValue)?.finished)return}catch{}}
  clearTimeout(historyRefresh);historyRefresh=setTimeout(()=>{if(location.hash==='#history')route()},120)}
});
const landing=new URL(location.href);
if(landing.searchParams.get('panel')==='admin'){
 landing.searchParams.delete('panel');landing.hash='admin';history.replaceState(null,'',landing);
}
window.addEventListener('mutolaa:admin-expired',()=>{if(managedProfile()){selectManagedProfile(null);member=null;location.replace('#admin');}});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
window.addEventListener('hashchange',route);route();
