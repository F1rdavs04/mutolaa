import {$,all,esc,icon} from './common.js';
import {studyStorage,studyKey} from './profile-storage.js';
import {satPrefix} from './study-keys.js';
import {isReturning,openedFrom,readPlace,returnTo,savePlace} from './list-place.js';
import {isChoice,isRight,readable} from './sat-answer.js';

const base='#sat',levels=['Barchasi','Easy','Medium','Hard'],subjects=[['math','Math'],['english','Reading and Writing']];
const placeKey=skill=>'sat/'+skill;
let pending;
// The question bank lives only in the local data folder. Without it the section stays hidden.
export function satCatalogue(){
 return pending||=fetch('/sat/catalogue.json').then(r=>r.ok?r.json():null).then(data=>{
  if(!data)return null;
  for(const skill of data.skills)skill.questions=data.questions.filter(q=>q.skill===skill.id).sort((a,b)=>a.level-b.level);
  return data;
 }).catch(()=>{pending=null;return null;});
}
function results(skill){
 try{const answers=JSON.parse(studyStorage.getItem(satPrefix+skill))?.answers;return answers&&typeof answers==='object'?answers:{};}catch{return {};}
}
function saveResult(skill,id,entry){
 const answers=results(skill);
 if(entry)answers[id]=entry;else delete answers[id];
 studyStorage.setItem(satPrefix+skill,JSON.stringify({answers}));
}
function tally(questions,answers){
 let done=0,right=0;
 for(const q of questions)if(answers[q.id]){done++;right+=answers[q.id][1];}
 return {done,right,total:questions.length};
}
const levelOf=skill=>[1,2,3].includes(readPlace(placeKey(skill.id)).level)?readPlace(placeKey(skill.id)).level:0;
const inLevel=(skill,level)=>skill.questions.filter(q=>!level||q.level===level);
const link=(skill,q)=>base+'/'+skill.id+(q?'/'+q.id:'');
function nextOpen(questions,answers,from=0){
 for(let i=0;i<questions.length;i++){const q=questions[(from+i)%questions.length];if(!answers[q.id])return q;}
 return null;
}

function home(shell,data){
 document.title='SAT · Mutolaa';
 const last=readPlace('sat').last;
 const card=skill=>{
  const {done,right,total}=tally(skill.questions,results(skill.id));
  return '<a class="sat-topic" href="'+link(skill)+'"'+(skill.id===last?' data-last title="Oxirgi ochilgan mavzu"':'')+'><strong lang="en">'+esc(skill.title)+'</strong>'+
   '<small>'+(done?done+' / '+total+' ishlandi · '+Math.round(100*right/done)+'% to‘g‘ri':total+' ta savol')+'</small><progress max="'+total+'" value="'+done+'" aria-label="Ishlangan savollar"></progress></a>';
 };
 $('#app').innerHTML=shell('sat','<div class="sat-page"><header class="page-title"><h1>SAT</h1><p>Mavzuni tanlang. Har bir savoldan keyin javobingiz tekshiriladi va izoh ochiladi.</p></header>'+
  subjects.map(([key,title])=>{
   const own=data.skills.filter(s=>s.subject===key);
   return '<section class="sat-subject"><h2 lang="en">'+title+' <small>'+own.reduce((n,s)=>n+s.questions.length,0)+' ta savol</small></h2>'+
    [...new Set(own.map(s=>s.domain))].map(domain=>'<h3 lang="en">'+esc(domain)+'</h3><div class="sat-topics">'+own.filter(s=>s.domain===domain).map(card).join('')+'</div>').join('')+'</section>';
  }).join('')+'</div>');
 if(isReturning('sat'))returnTo('sat',$('.sat-topic[data-last]'));
}

function topic(shell,skill){
 document.title=skill.title+' · SAT · Mutolaa';
 openedFrom('sat',skill.id);
 const key=placeKey(skill.id),last=readPlace(key).last;
 $('#app').innerHTML=shell('sat','<div class="sat-page"><a class="sat-back" href="'+base+'">'+icon('prev',16)+' SAT mavzulari</a>'+
  '<header class="page-title"><p lang="en">'+esc(skill.domain)+'</p><h1 lang="en">'+esc(skill.title)+'</h1></header><p class="sat-start"><a class="primary" data-resume></a><span data-score></span></p>'+
  '<nav class="sat-levels" aria-label="Qiyinlik darajasi">'+levels.map((name,i)=>'<button type="button" data-level="'+i+'">'+name+' <small>'+inLevel(skill,i).length+'</small></button>').join('')+'</nav>'+
  '<div class="sat-grid"></div><p class="sat-legend"><span class="right">✓ to‘g‘ri</span><span class="wrong">✕ xato</span></p></div>');
 function paint(){
  const answers=results(skill.id),level=levelOf(skill),list=inLevel(skill,level),{done,right}=tally(list,answers);
  all('[data-level]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.level===level)));
  $('.sat-grid').innerHTML=list.map((q,i)=>{
   const a=answers[q.id],state=a?(a[1]?'right':'wrong'):'';
   return '<a href="'+link(skill,q)+'" class="'+state+'"'+(q.id===last?' data-last title="Oxirgi ochilgan savol"':'')+' aria-label="'+(i+1)+'-savol, '+levels[q.level]+(a?(a[1]?', to‘g‘ri':', xato'):'')+'">'+(i+1)+'<small aria-hidden="true">'+(a?(a[1]?'✓':'✕'):levels[q.level][0])+'</small></a>';
  }).join('');
  const at=list.findIndex(q=>q.id===last),next=nextOpen(list,answers,Math.max(0,at)),resume=$('[data-resume]');
  resume.hidden=!next;
  if(next){resume.href=link(skill,next);resume.innerHTML=icon('play',15)+(done||at>=0?' Davom etish: ':' Boshlash: ')+(list.indexOf(next)+1)+'-savol';}
  $('[data-score]').textContent=done?done+' / '+list.length+' ishlandi, '+right+' tasi to‘g‘ri':'';
 }
 all('[data-level]').forEach(b=>b.onclick=()=>{savePlace(key,{level:+b.dataset.level});paint();});
 paint();
 if(isReturning(key))returnTo(key,$('.sat-grid [data-last]'));
 const sync=e=>{if([null,satPrefix+skill.id].includes(studyKey(e.key)))paint();};
 window.addEventListener('storage',sync);
 return ()=>window.removeEventListener('storage',sync);
}

function picture(kind,q,label){
 return '<div class="sat-paper"><img alt="'+label+'" src="/sat/'+kind+'/'+q.id+'.png"></div>';
}
function fitPictures(root){
 all('.sat-paper img',root).forEach(img=>{
  img.onload=()=>{img.style.width=img.naturalWidth/1.5+'px';img.classList.add('ready');};
  img.onerror=()=>{img.closest('.sat-paper').innerHTML='<p role="alert">Rasm ochilmadi. Sahifani yangilab ko‘ring.</p>';};
 });
}
function room(shell,skill,q){
 let list=inLevel(skill,levelOf(skill));
 if(!list.includes(q)){savePlace(placeKey(skill.id),{level:0});list=skill.questions;}
 const at=list.indexOf(q),before=list[at-1],after=list[at+1];
 openedFrom('sat',skill.id);openedFrom(placeKey(skill.id),q.id);
 document.title=(at+1)+'-savol · '+skill.title+' · SAT · Mutolaa';
 const step=(item,label,art,left)=>item?'<a class="plain" href="'+link(skill,item)+'">'+(left?icon(art,16):'')+label+(left?'':icon(art,16))+'</a>':'<span></span>';
 $('#app').innerHTML=shell('sat','<div class="sat-page sat-room"><div class="sat-top"><a class="sat-back" href="'+link(skill)+'">'+icon('prev',16)+' <span lang="en">'+esc(skill.title)+'</span></a>'+
  '<span class="sat-level level-'+q.level+'">'+levels[q.level]+'</span><b>'+(at+1)+' / '+list.length+'</b></div><h1 class="sat-hidden">'+(at+1)+'-savol</h1>'+
  picture('q',q,'Savol matni va javob variantlari')+'<form class="sat-answer"></form><div class="sat-result" role="status"></div><div data-rationale></div>'+
  '<nav class="sat-steps" aria-label="Savolni almashtirish">'+step(before,'Oldingi','prev',true)+(after?step(after,'Keyingi savol','next'):'<a class="plain" href="'+link(skill)+'">Mavzuga qaytish</a>')+'</nav></div>');
 const host=$('.sat-room'),form=$('.sat-answer',host);
 function paint(focus){
  const saved=results(skill.id)[q.id],off=saved?' disabled':'';
  form.innerHTML=(isChoice(q)?'<fieldset'+off+'><legend>Javobingiz</legend>'+['A','B','C','D'].map(v=>'<label class="'+(saved?(v===q.answer?'right':v===saved[0]?'wrong':''):'')+'"><input type="radio" name="answer" value="'+v+'" required'+(saved?.[0]===v?' checked':'')+'><span>'+v+'</span></label>').join('')+'</fieldset>':
   '<label class="sat-number">Javobingiz <input name="answer" autocomplete="off" maxlength="12" required placeholder="3.5 yoki 7/2" value="'+esc(saved?.[0]||'')+'"'+off+'></label>')+
   (saved?'<button type="button" class="plain" data-again>'+icon('redo',15)+' Qayta ishlash</button>':'<button class="primary">Tekshirish</button>');
  const result=$('.sat-result',host),why=$('[data-rationale]',host);
  result.className='sat-result'+(saved?saved[1]?' right':' wrong':'');
  result.textContent=saved?(saved[1]?'To‘g‘ri!':'Xato. ')+(saved[1]?'':'To‘g‘ri javob: '+(isChoice(q)?q.answer:q.answer.join(' yoki '))):'';
  why.innerHTML=saved?'<h2>Izoh</h2>'+picture('r',q,'Javob izohi'):'';
  fitPictures(why);
  const again=$('[data-again]',form);
  if(again)again.onclick=()=>{saveResult(skill.id,q.id,null);paint(true);};
  if(focus)(saved?$('.sat-steps a:last-child',host):$('input',form)).focus({preventScroll:true});
  $('.sat-steps a:last-child',host).className=saved&&after?'primary':'plain';
 }
 form.onsubmit=e=>{
  e.preventDefault();
  const given=String(new FormData(form).get('answer')||'').trim();
  if(!readable(q,given)){$('.sat-result',host).textContent='Javobni son yoki kasr ko‘rinishida yozing: 12, -3.5, 7/2.';return;}
  saveResult(skill.id,q.id,[given,isRight(q,given)?1:0]);paint(true);
 };
 fitPictures(host);paint();
}

export function satPage(shell,data,segments){
 const [skillId,id]=segments,skill=data.skills.find(s=>s.id===skillId);
 if(!skillId)return home(shell,data);
 const q=skill&&id&&skill.questions.find(x=>x.id===id);
 if(!skill||segments.length>2||id&&!q){location.replace(skill?link(skill):base);return;}
 return q?room(shell,skill,q):topic(shell,skill);
}
