import {$,all,esc,icon,band,backLink,formatTime,toggleFullscreen} from './common.js';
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
// One record per topic: checked answers and the questions marked for review.
function record(skill){
 let saved;
 try{saved=JSON.parse(studyStorage.getItem(satPrefix+skill));}catch{}
 const answers=saved?.answers;
 return {answers:answers&&typeof answers==='object'?answers:{},marks:Array.isArray(saved?.marks)?saved.marks:[]};
}
const results=skill=>record(skill).answers;
function store(skill,{answers,marks}){
 studyStorage.setItem(satPrefix+skill,JSON.stringify(marks.length?{answers,marks}:{answers}));
}
function saveResult(skill,id,entry){
 const saved=record(skill);
 if(entry)saved.answers[id]=entry;else delete saved.answers[id];
 store(skill,saved);
}
function toggleMark(skill,id){
 const saved=record(skill),on=!saved.marks.includes(id);
 saved.marks=on?[...saved.marks,id]:saved.marks.filter(x=>x!==id);
 store(skill,saved);return on;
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
 const place=readPlace('sat'),last=data.skills.find(s=>s.id===place.last);
 let subject=subjects.some(([key])=>key===place.subject)?place.subject:last?.subject||subjects[0][0];
 const row=skill=>{
  const {done,right,total}=tally(skill.questions,results(skill.id));
  return '<a class="sat-topic" href="'+link(skill)+'"'+(skill===last?' data-last title="Oxirgi ochilgan mavzu"':'')+'><span><strong lang="en">'+esc(skill.title)+'</strong>'+
   '<small>'+(done?done+' / '+total+' ishlandi · '+Math.round(100*right/done)+'% to‘g‘ri':total+' ta savol')+'</small>'+(done?'<progress max="'+total+'" value="'+done+'" aria-label="Ishlangan savollar"></progress>':'')+'</span>'+icon('next',18)+'</a>';
 };
 $('#app').innerHTML=shell('sat',band('SAT','Mavzuni tanlang. Har bir savoldan keyin javobingiz tekshiriladi va izoh ochiladi.',{lang:'en',
  side:last?'<a class="sat-last" href="'+link(last)+'"><span><small>Oxirgi ochilgan mavzu</small><strong lang="en">'+esc(last.title)+'</strong></span>'+icon('next',20)+'</a>':''})+
  '<div class="tabs sat-subjects" role="group" aria-label="SAT bo‘limlari" lang="en">'+subjects.map(([key,title])=>'<button type="button" data-subject="'+key+'">'+title+' <span>'+data.questions.filter(q=>data.skills.some(s=>s.id===q.skill&&s.subject===key)).length+'</span></button>').join('')+'</div><div class="sat-domains"></div>');
 function paint(){
  const own=data.skills.filter(s=>s.subject===subject);
  all('[data-subject]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.subject===subject)));
  $('.sat-domains').innerHTML=[...new Set(own.map(s=>s.domain))].map(domain=>'<section class="sat-domain"><h2 lang="en">'+esc(domain)+'</h2>'+own.filter(s=>s.domain===domain).map(row).join('')+'</section>').join('');
 }
 all('[data-subject]').forEach(b=>b.onclick=()=>{subject=b.dataset.subject;savePlace('sat',{subject});paint();});
 paint();
 if(isReturning('sat'))returnTo('sat',$('.sat-topic[data-last]'));
}

// The numbered squares of the topic page and of the list inside a question.
function cells(skill,list,{answers,marks},current){
 return list.map((q,i)=>{
  const a=answers[q.id],marked=marks.includes(q.id);
  return '<a href="'+link(skill,q)+'" class="'+(a?(a[1]?'right':'wrong'):'')+(marked?' marked':'')+'"'+(q.id===current?' data-last title="Oxirgi ochilgan savol"':'')+' aria-label="'+(i+1)+'-savol, '+levels[q.level]+(a?(a[1]?', to‘g‘ri':', xato'):'')+(marked?', belgilangan':'')+'">'+(i+1)+'<small aria-hidden="true">'+(a?(a[1]?'✓':'✕'):levels[q.level][0])+'</small>'+(marked?icon('bookmark',13):'')+'</a>';
 }).join('');
}
const legend='<p class="sat-legend"><span class="right">✓ to‘g‘ri</span><span class="wrong">✕ xato</span><span>'+icon('bookmark',15)+' qayta ko‘rish uchun belgilangan</span></p>';

function topic(shell,skill){
 document.title=skill.title+' · SAT · Mutolaa';
 openedFrom('sat',skill.id,{subject:skill.subject});
 const key=placeKey(skill.id),last=readPlace(key).last;
 $('#app').innerHTML=shell('sat',band(esc(skill.title),esc(skill.domain),{lang:'en',top:backLink(base,'SAT mavzulari'),side:'<div class="sat-start"><a class="primary" data-resume></a><span data-score></span></div>'})+
  '<nav class="tabs sat-levels" aria-label="Qiyinlik darajasi">'+levels.map((name,i)=>'<button type="button" data-level="'+i+'">'+name+' <span>'+inLevel(skill,i).length+'</span></button>').join('')+'</nav>'+
  '<div class="sat-grid"></div>'+legend);
 function paint(){
  const saved=record(skill.id),{answers}=saved,level=levelOf(skill),list=inLevel(skill,level),{done,right}=tally(list,answers);
  all('[data-level]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.level===level)));
  $('.sat-grid').innerHTML=cells(skill,list,saved,last);
  const at=list.findIndex(q=>q.id===last),next=nextOpen(list,answers,Math.max(0,at)),resume=$('[data-resume]');
  resume.hidden=!next;
  if(next){resume.href=link(skill,next);resume.innerHTML=icon('play',18)+(done||at>=0?' Davom etish: ':' Boshlash: ')+(list.indexOf(next)+1)+'-savol';}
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
  const hint=()=>{const paper=img.closest('.sat-paper');paper?.classList.toggle('wide',paper.scrollWidth>paper.clientWidth+2);};
  img.onload=()=>{img.style.width=img.naturalWidth/1.5+'px';img.classList.add('ready');hint();};
  img.onerror=()=>{img.closest('.sat-paper').innerHTML='<p role="alert">Rasm ochilmadi. Sahifani yangilab ko‘ring.</p>';};
 });
}
function room(shell,skill,q,person){
 let list=inLevel(skill,levelOf(skill));
 if(!list.includes(q)){savePlace(placeKey(skill.id),{level:0});list=skill.questions;}
 const at=list.indexOf(q),before=list[at-1],after=list[at+1],split=skill.subject==='english';
 openedFrom('sat',skill.id,{subject:skill.subject});openedFrom(placeKey(skill.id),q.id);
 document.title=(at+1)+'-savol · '+skill.title+' · SAT · Mutolaa';
 // Time, crossed-out letters and the chosen letter live only while the question is open.
 const opened=Date.now(),struck=new Set();
 let spent=null,striking=false,chosen='',error='';
 const timed=!results(skill.id)[q.id];
 $('#app').innerHTML=shell('sat-room','<header class="sat-head">'+backLink(link(skill),esc(skill.title),'en')+
  '<div class="sat-timer"'+(timed?'':' hidden')+'><strong role="timer" aria-label="Shu savolga ketgan vaqt"></strong>'+icon('clock',22)+'<button type="button" data-hide lang="en"></button></div>'+
  '<div class="sat-tools"><span class="sat-level" lang="en">'+levels[q.level]+'</span><button type="button" class="exam-icon fullscreen" data-full title="To‘liq ekran" aria-label="To‘liq ekran">'+icon('full')+'</button><a class="exam-icon" href="'+link(skill)+'" title="Mavzuga qaytish" aria-label="Mavzuga qaytish">'+icon('exit')+'</a></div></header>'+
  '<div class="sat-body'+(split?' split':'')+'"><h1 class="sr-only">'+(at+1)+'-savol</h1><div class="sat-question">'+picture('q',q,'Savol matni va javob variantlari')+'<p class="sat-swipe">Rasmni yon tomonga suring</p></div>'+
  '<div class="sat-work"><div class="sat-strip"><b>'+(at+1)+'</b><button type="button" class="sat-mark" data-mark lang="en">'+icon('bookmark',20)+' <span>Mark for Review</span></button>'+
  (isChoice(q)?'<button type="button" class="sat-abc" data-strike title="Variantlarni o‘chirib belgilash" aria-label="Variantlarni o‘chirib belgilash"><s>ABC</s></button>':'')+'</div>'+
  '<form class="sat-answer" id="sat-answer"></form><div class="sat-result" role="status"></div></div><div class="sat-why" data-rationale></div></div>'+
  '<footer class="sat-foot"><strong>'+esc(person)+'</strong><button type="button" class="sat-jump" data-jump aria-expanded="false" aria-controls="sat-list"><span lang="en">Question '+(at+1)+' of '+list.length+'</span>'+icon('up',18)+'</button><nav class="sat-steps" aria-label="Savolni almashtirish"></nav></footer>'+
  '<section class="sat-list" id="sat-list" aria-label="Savollar ro‘yxati" hidden><header><strong lang="en">'+esc(skill.title)+'</strong><button type="button" class="exam-icon" data-close-list aria-label="Yopish">'+icon('close')+'</button></header><div class="sat-grid"></div>'+legend+'</section>');
 const host=$('.sat-exam'),form=$('.sat-answer',host),panel=$('.sat-list',host),jumpButton=$('[data-jump]',host);
 const timer=$('.sat-timer',host),clock=$('strong',timer);
 function tick(){clock.textContent=formatTime(Math.floor(((spent??Date.now())-opened)/1000));}
 function showTimer(){
  const hidden=readPlace('sat').timerHidden===true;
  timer.classList.toggle('off',hidden);$('[data-hide]',timer).textContent=hidden?'Show':'Hide';
 }
 function paintMark(on){const b=$('[data-mark]',host);b.setAttribute('aria-pressed',String(on));}
 function paint(focus){
  const saved=results(skill.id)[q.id],off=saved?' disabled':'';
  if(saved&&spent===null)spent=Date.now();
  form.className='sat-answer'+(striking&&!saved?' striking':'');
  form.innerHTML=isChoice(q)?'<fieldset'+off+'><legend class="sr-only">Javobingiz</legend>'+['A','B','C','D'].map(v=>{
    const state=saved?(v===q.answer?'right':v===saved[0]?'wrong':''):struck.has(v)?'struck':'';
    return '<div class="sat-choice '+state+'"><label><input type="radio" name="answer" value="'+v+'" required'+((saved?.[0]??chosen)===v?' checked':'')+'><span>'+v+'</span></label>'+
     (striking&&!saved?'<button type="button" data-cross="'+v+'" aria-pressed="'+struck.has(v)+'" aria-label="'+v+' variantini '+(struck.has(v)?'qaytarish':'o‘chirib belgilash')+'">'+icon(struck.has(v)?'redo':'strike',18)+'</button>':'')+'</div>';
   }).join('')+'</fieldset>':
   '<label class="sat-number"><span>Javobingiz</span><input name="answer" autocomplete="off" maxlength="12" required placeholder="3.5 yoki 7/2" value="'+esc(saved?.[0]??chosen)+'"'+off+'></label>';
  const result=$('.sat-result',host),why=$('[data-rationale]',host);
  result.className='sat-result'+(saved?saved[1]?' right':' wrong':error?' note':'');
  result.innerHTML=saved?'<strong>'+(saved[1]?'To‘g‘ri!':'Xato. To‘g‘ri javob: '+esc(isChoice(q)?q.answer:q.answer.join(' yoki ')))+'</strong><button type="button" class="plain" data-again>'+icon('redo',18)+' Qayta ishlash</button>':esc(error);
  why.innerHTML=saved?'<h2>Izoh</h2>'+picture('r',q,'Javob izohi'):'';
  fitPictures(why);
  const strike=$('[data-strike]',host);
  if(strike){strike.hidden=Boolean(saved);strike.setAttribute('aria-pressed',String(striking));}
  $('.sat-steps',host).innerHTML=(before?'<a class="plain" href="'+link(skill,before)+'">Oldingi</a>':'')+
   (saved?'':'<button class="primary" type="submit" form="sat-answer">Tekshirish</button>')+
   (after?'<a class="'+(saved?'primary':'plain')+'" href="'+link(skill,after)+'">Keyingi</a>':'<a class="'+(saved?'primary':'plain')+'" href="'+link(skill)+'">Mavzuga qaytish</a>');
  $('.sat-grid',panel).innerHTML=cells(skill,list,record(skill.id),q.id);
  paintMark(record(skill.id).marks.includes(q.id));
  if(focus)(saved?$('.sat-steps a:last-child',host):$('input',form)).focus({preventScroll:true});
 }
 function openList(open){
  panel.hidden=!open;jumpButton.setAttribute('aria-expanded',String(open));
  if(open)$('.sat-grid [data-last]',panel)?.scrollIntoView({block:'nearest'});
 }
 form.oninput=e=>{chosen=e.target.value;if(error){error='';$('.sat-result',host).textContent='';}};
 form.onsubmit=e=>{
  e.preventDefault();
  const given=String(new FormData(form).get('answer')||'').trim();
  if(!readable(q,given)){error='Javobni son yoki kasr ko‘rinishida yozing: 12, -3.5, 7/2.';paint();$('input',form).focus();return;}
  error='';saveResult(skill.id,q.id,[given,isRight(q,given)?1:0]);paint(true);
 };
 host.onclick=e=>{
  const b=e.target.closest('button');
  if(!panel.hidden&&!panel.contains(e.target)&&b!==jumpButton)openList(false);
  if(!b)return;
  if(b===jumpButton)openList(panel.hidden);
  else if(b.hasAttribute('data-close-list')){openList(false);jumpButton.focus();}
  else if(b.hasAttribute('data-hide')){savePlace('sat',{timerHidden:!timer.classList.contains('off')});showTimer();}
  else if(b.hasAttribute('data-full'))toggleFullscreen();
  else if(b.hasAttribute('data-mark')){toggleMark(skill.id,q.id);paint();}
  else if(b.hasAttribute('data-strike')){striking=!striking;paint();}
  else if(b.dataset.cross){const v=b.dataset.cross;if(!struck.delete(v))struck.add(v);paint();$('[data-cross="'+v+'"]',form)?.focus();}
  else if(b.hasAttribute('data-again')){chosen='';struck.clear();saveResult(skill.id,q.id,null);paint(true);}
 };
 const keys=e=>{if(e.key==='Escape'&&!panel.hidden){openList(false);jumpButton.focus();}};
 const sync=e=>{if([null,satPrefix+skill.id].includes(studyKey(e.key)))paint();};
 document.addEventListener('keydown',keys);window.addEventListener('storage',sync);
 showTimer();paint();tick();fitPictures($('.sat-question',host));
 const beat=setInterval(tick,500);
 return ()=>{clearInterval(beat);document.removeEventListener('keydown',keys);window.removeEventListener('storage',sync);};
}

export function satPage(shell,data,segments,person=''){
 const [skillId,id]=segments,skill=data.skills.find(s=>s.id===skillId);
 if(!skillId)return home(shell,data);
 const q=skill&&id&&skill.questions.find(x=>x.id===id);
 if(!skill||segments.length>2||id&&!q){location.replace(skill?link(skill):base);return;}
 return q?room(shell,skill,q,person):topic(shell,skill);
}
