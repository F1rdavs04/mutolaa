import {$,esc,icon,band,backLink,tile} from './common.js';
import {watchProgress,questionReferences} from './speaking-tools.js';
import {referencePanel} from './writing-layout.js';
import {speakUpPage,bookCard} from './speakup.js';
import {mountSample} from './speaking-sample.js';
import {mountSpeakingAudio} from './speaking-audio.js';
import {isReturning,openedFrom,readPlace,resumeDay,returnTo,savedDay,savedGroup,savePlace,showResume} from './list-place.js';

const base='#speaking',placeKey='speaking-challenge';
const groupPath=n=>base+'/group/'+n;
const dayPath=day=>base+'/'+day;
const questionPath=(day,q)=>dayPath(day)+'/'+q.part+'/'+Number(q.id.slice(-2));
const partNames=['','Suhbat','Cue card','Muhokama'];
const progressFor=(day,done)=>day.questions.filter(q=>done.has(q.id)).length;

function library(shell,days,group){
 const abort=new AbortController(),range=days.slice((group-1)*10,group*10),last=savedDay(readPlace(placeKey).last);
 savePlace(placeKey,{group});
 document.title='50 kunlik Speaking Challenge · Zinama-Zina';
 const groups=Array.from({length:5},(_,i)=>'<a href="'+groupPath(i+1)+'"'+(i+1===group?' aria-current="page"':'')+'>'+String(i*10+1)+'–'+String(i*10+10)+'</a>').join('');
 $('#app').innerHTML=shell('speaking','<div class="writing-desk challenge-library sp-library">'+band('50 kunlik Speaking Challenge','Kunni tanlang. Har bir savolga matn yozishingiz, ovozingizni yozib olishingiz va audio versiyalarni solishtirishingiz mumkin.',
   {side:bookCard(),after:'<p class="challenge-resume"><a class="primary" data-resume hidden>'+icon('play',18)+' <span></span></a></p>'})+
  '<div class="challenge-picker"><nav aria-label="O‘nta kunlik guruhlar">'+groups+'</nav><span data-overall role="status"></span></div>'+
  '<div class="challenge-cards">'+range.map(day=>{
   const cue=day.questions.find(q=>q.part===2);
   return '<article class="challenge-card"'+(day.day===last?' data-last title="Oxirgi ochilgan kun"':'')+'><a class="challenge-day" href="'+dayPath(day.day)+'">'+tile(day.day,'kun')+
    '<span class="challenge-caption"><strong lang="en">'+esc(day.topic)+'</strong><span class="sp-cue-teaser" lang="en">'+esc(cue.text)+'</span><small data-progress="'+day.day+'">'+day.questions.length+' ta savol</small></span>'+icon('next',18)+'</a></article>';
  }).join('')+'</div><p data-progress-issue class="sp-feedback" role="status"></p></div>');
 if(isReturning(placeKey))returnTo(placeKey,$('.challenge-card[data-last]'));
 watchProgress($('[data-progress-issue]'),abort.signal,done=>{
  const completed=days.filter(d=>progressFor(d,done)===d.questions.length).length;
  $('[data-overall]').textContent=completed+' / '+days.length+' kun yakunlandi';
  const started=days.filter(d=>progressFor(d,done)).map(d=>d.day),finished=new Set(days.filter(d=>progressFor(d,done)===d.questions.length).map(d=>d.day));
  const next=days[resumeDay(days.length,last,started,finished)-1];
  showResume($('[data-resume]'),next?.day,next&&questionPath(next.day,next.questions.find(q=>!done.has(q.id))),!last&&!started.length);
  for(const day of range){
   const count=progressFor(day,done),label=$('[data-progress="'+day.day+'"]');
   label.textContent=count?count+' / '+day.questions.length+' ta ovozli javob':day.questions.length+' ta savol';
  }
 });
 return ()=>abort.abort();
}

function room(shell,day,q,nextDay){
 openedFrom(placeKey,day.day,{group:Math.ceil(day.day/10)});
 const abort=new AbortController(),signal=abort.signal;
 const samePart=day.questions.filter(x=>x.part===q.part),n=Number(q.id.slice(-2)),at=day.questions.indexOf(q),group=Math.ceil(day.day/10);
 const panel=(type,title,art)=>referencePanel(type,title,art,{words:false,chunks:false});
 const link=(href,label,art)=>'<a class="sp-nav-link" href="'+href+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+(art==='prev'?icon(art,18):'')+'<span>'+esc(label)+'</span>'+(art==='next'?icon(art,18):'')+'</a>';
 const dayLinks=(day.day>1?link(dayPath(day.day-1),'Oldingi kun','prev'):'')+(day.day<50?link(dayPath(day.day+1),'Keyingi kun','next'):'');
 const partLinks=[1,2,3].map(p=>'<a href="'+questionPath(day.day,day.questions.find(x=>x.part===p))+'"'+(p===q.part?' aria-current="page"':'')+'>Part '+p+'</a>').join('');
 document.title=day.day+'-kun · Part '+q.part+' · Speaking · Zinama-Zina';
 $('#app').innerHTML=shell('speaking','<div class="sp-room sp-challenge">'+band(esc(day.topic),day.day+'-kun / 50',{lang:'en',top:backLink(groupPath(group),'Challenge kunlari')+
  '<nav class="sp-days" aria-label="Challenge kunini almashtirish">'+dayLinks+'</nav>'})+
  '<section class="sp-picker" aria-label="Kun savollari"><nav class="sp-parts" aria-label="Speaking qismi">'+partLinks+'</nav>'+
  '<nav class="sp-question-grid" aria-label="Part '+q.part+' savollari">'+samePart.map((item,i)=>'<a data-question="'+item.id+'" aria-label="'+(i+1)+'-savol" title="'+esc(item.text)+'" href="'+questionPath(day.day,item)+'"'+(item===q?' aria-current="page"':'')+'>'+(i+1)+'</a>').join('')+'</nav></section>'+
  '<button type="button" class="sp-ref-shortcut" data-goto-refs>'+icon('bookmark',18)+' Lug‘at va chunklar</button><div class="sp-work"><aside class="sp-side"><section class="sp-day-progress"><div><span>Kun bo‘yicha ovozli javoblar</span><b data-day-progress></b></div><progress aria-label="Kun bo‘yicha ovozli javoblar" max="'+day.questions.length+'" value="0"></progress></section>'+
  '<section class="sp-refs" aria-label="Shu savol uchun lug‘at va chunklar"><h2>Shaxsiy daftar</h2>'+
  panel('words','Lug‘atim','bookmark')+panel('chunks','Chunklar','stack')+'</section></aside>'+
  '<div class="sp-main"><section class="sp-prompt"><div class="sp-question-label"><span>Part '+q.part+' · '+partNames[q.part]+'</span><span>'+n+' / '+samePart.length+'</span></div>'+
  '<h2 lang="en">'+esc(q.text)+'</h2>'+(q.cues?'<p class="sp-cue-intro" lang="en">You should say</p><ul lang="en">'+q.cues.map(c=>'<li>'+esc(c)+'</li>').join('')+'</ul>':'')+
  '<div class="sp-audio" role="group" aria-label="Audio javob" data-audio></div></section>'+
  '<nav class="sp-step" aria-label="Savolni almashtirish">'+(day.questions[at-1]?'<a class="plain" href="'+questionPath(day.day,day.questions[at-1])+'">'+icon('prev',18)+' Oldingi savol</a>':'')+(day.questions[at+1]?'<a class="primary" href="'+questionPath(day.day,day.questions[at+1])+'">Keyingi savol '+icon('next',18)+'</a>':nextDay?'<a class="primary sp-next-day" href="'+dayPath(nextDay.day)+'" title="'+esc(nextDay.topic)+'">Keyingi kun '+icon('next',18)+'</a>':'')+'</nav>'+
  '<section class="sp-sample" aria-label="Matnli javob" data-sample></section></div></div><p class="sp-feedback" data-progress-issue role="status"></p></div>');
 const host=$('.sp-room'),refs=$('.sp-refs',host);
 $('[data-goto-refs]',host).onclick=()=>{refs.scrollIntoView({block:'start'});$('[data-fold]',refs).focus({preventScroll:true});};
 questionReferences(refs,q.id,signal);
 const refresh=watchProgress($('[data-progress-issue]',host),signal,done=>{
  const answeredCount=progressFor(day,done);
  $('.sp-day-progress progress',host).value=answeredCount;
  $('[data-day-progress]',host).textContent=answeredCount+' / '+day.questions.length;
  host.querySelectorAll('[data-question]').forEach(a=>{
   const answered=done.has(a.dataset.question);a.classList.toggle('answered',answered);
   a.setAttribute('aria-label',Number(a.dataset.question.slice(-2))+'-savol'+(answered?', javob yozilgan':''));
  });
 });
 mountSpeakingAudio($('[data-audio]',host),q.id,signal,refresh);
 mountSample(host,q.id,signal);
 return ()=>abort.abort();
}

export function speakingPage(shell,days,segments){
 const [first,part,number]=segments;
 if(first==='speakup')return speakUpPage(shell,days,segments.slice(1));
 if(!first||first==='group'){
  const group=first==='group'?Number(part):savedGroup(readPlace(placeKey).group);
  if(segments.length>(first==='group'?2:1)||!Number.isInteger(group)||group<1||group>5){location.replace(base);return;}
  return library(shell,days,group);
 }
 const day=days.find(d=>String(d.day)===first);
 if(!day||segments.length>3){location.replace(base);return;}
 const q=part?day.questions.find(item=>String(item.part)===part&&String(Number(item.id.slice(-2)))===(number||'1')):day.questions[0];
 if(!q){location.replace(dayPath(day.day));return;}
 return room(shell,day,q,days[days.indexOf(day)+1]);
}
