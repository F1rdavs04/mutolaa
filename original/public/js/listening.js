import {$,all,esc,icon,backLink,notify,jump,formatTime,mockHeader} from './common.js';
import {begin,records,content,grade} from './store.js';

import {listeningExam,enlargeFigure} from './listening-exam.js';
import {mountTranscript} from './vocab-capture.js';
import {listeningQuestions} from './listening-questions.js';

let partFilter=0;
const testName=day=>'Listening Test '+String(day).padStart(2,'0');
const unitId=(day,part)=>'listen-'+day+(part?'-p'+part:'');
const range=p=>p.items[0].n+'–'+p.items.at(-1).n;
const tracks=(set)=>formatTime(set.reduce((total,p)=>total+p.duration,0));
const statusLabel={right:'To‘g‘ri',wrong:'Xato',empty:'Javobsiz'};


export function listeningPage(catalogue,shell){
 const tests=catalogue.tests;
 const history=records().filter(a=>a.subject==='listening');
 const totalParts=tests.reduce((n,t)=>n+t.parts.length,0);
 const host=$('#app');
 host.innerHTML=shell('mocks',mockHeader('listening','To‘liq testni yoki bitta qismni tanlang. Savollarni audio tempida ishlaysiz.')+
 '<div class="listening-catalog"><div class="list-tools"><div class="listening-filter" role="group" aria-label="Qism tanlash"></div><span>'+tests.length+' ta test · '+totalParts+' ta audio</span></div><div class="listen-grid" id="listen-cards"></div></div>');
 function paint(){
  $('.listening-filter').innerHTML=['To‘liq test','Part 1','Part 2','Part 3','Part 4'].map((v,i)=>'<button class="plain" data-lfilter="'+i+'" aria-pressed="'+(i===partFilter)+'">'+v+'</button>').join('');
  $('#listen-cards').innerHTML=tests.filter(t=>!partFilter||t.parts.some(p=>p.part===partFilter)).map(test=>{
   const ps=partFilter?test.parts.filter(p=>p.part===partFilter):test.parts;
   const prev=history.find(a=>a.unit===unitId(test.day,partFilter));
   const label=prev?(prev.finished?'Qayta ishlash':'Davom etish'):'Boshlash';
   return '<article class="listen-card"><div class="listen-card-top"><h2>'+testName(test.day)+'</h2><span>'+tracks(ps)+' · '+(ps.length*10)+' savol</span></div>'+
    (partFilter?'<h3 lang="en">'+esc(ps[0].title)+'</h3>':'<ol>'+ps.map(p=>'<li lang="en">'+esc(p.title)+'</li>').join('')+'</ol>')+
    '<div class="listen-card-foot"><button class="start" data-listen-day="'+test.day+'" aria-label="'+testName(test.day)+(partFilter?' Part '+partFilter:'')+' — '+label+'">'+icon('play',14)+label+'</button></div></article>';
  }).join('');
 }
 $('.listening-filter').onclick=e=>{const b=e.target.closest('[data-lfilter]');if(b){partFilter=Number(b.dataset.lfilter);paint()}};
 $('#listen-cards').onclick=async e=>{
  const b=e.target.closest('[data-listen-day]');if(!b)return;
  const day=Number(b.dataset.listenDay),part=partFilter,test=tests.find(t=>t.day===day),id=unitId(day,part);
  const old=records().find(a=>a.unit===id&&!a.finished);if(old){jump('exam/'+old.id);return}
  b.disabled=true;
  try{
   const selected=part?test.parts.filter(p=>p.part===part):test.parts;
   const parts=await Promise.all(selected.map(p=>content(p.id)));if(!b.isConnected)return;
   const draft=records().find(a=>a.unit===id&&!a.finished);
   if(draft){jump('exam/'+draft.id);return}
   const title=testName(day)+(part?' · Part '+part:'');
   const attempt=begin({id,title,mock:!part,subject:'listening',day},parts,0);
   jump('exam/'+attempt.id);
  }catch{notify('Test yuklanmadi. Qayta urinib ko‘ring.');b.disabled=false}
 };
 paint();
}
function toolBar(parts,idx){
 return parts.length===1?'<span class="single-part">Part '+parts[0].part+'</span>':parts.map((p,i)=>'<button data-track="'+i+'" aria-pressed="'+(i===idx)+'">Part '+p.part+'</button>').join('');
}
function readable(q,answer){return q.options?.[answer]&&q.options[answer]!==answer?answer+' · '+q.options[answer]:answer}
function reviewedQuestions(lines,filter,attempt){
 const filtered=lines.filter(line=>filter==='all'||line.status===filter||(filter==='flag'&&attempt.flags?.[line.q.n]));
 if(!filtered.length)return '<p class="empty">Bu qismda bunday javoblar yo‘q.</p>';
 return filtered.map(({q,evidence,keys,answer,status})=>{
  const accepted=q.pool?keys.map(key=>readable(q,key)):q.answers.map(s=>readable(q,s));
  return '<article class="listen-answer-review"><div class="listen-q-title"><b>'+q.n+'</b><span class="status '+status+'">'+statusLabel[status]+'</span></div><p lang="en">'+esc(q.prompt)+'</p><dl><div><dt>Sizning javobingiz</dt><dd>'+esc(answer?readable(q,answer):'—')+'</dd></div><div><dt>'+(q.pool?'Guruh javoblari · istalgan tartibda':'Qabul qilinadigan javob')+'</dt><dd>'+esc(accepted.join(q.pool?' + ':' / '))+'</dd></div></dl>'+
  (evidence.evidence?'<p class="vocab-origin">Transkriptda javob ishlatilgan gap</p><blockquote class="vocab-example" lang="en">'+esc(evidence.evidence)+'</blockquote>':'')+(attempt.notes?.[q.n]?'<p class="own-note"><b>Qaydingiz</b><br>'+esc(attempt.notes[q.n])+'</p>':'')+'</article>';
 }).join('');
}
export function listeningAttempt(a,parts,catalogue,shell){
 if(!a.finished)return listeningExam(a,parts);
 const test=catalogue.tests.find(t=>t.day===a.day);
 const lines=grade(parts,a.answers),right=rows=>rows.filter(r=>r.status==='right').length;
 let idx=0,filter='all',releaseTranscript=()=>{};
 const host=$('#app');
 host.innerHTML=shell('history','<div class="listen-attempt"><header class="band"><div class="band-top">'+backLink('#history','Natijalar tarixi')+'</div><div class="band-row"><div class="page-title"><h1>'+esc(a.name)+'</h1><p>Javoblar tahlili</p></div><strong class="listen-score">'+right(lines)+' / '+a.count+'</strong></div></header>'+
 (parts.length>1?'<div class="part-scores">'+parts.map(p=>'<span>Part '+p.part+' <b>'+right(lines.filter(l=>l.p===p))+' / '+p.items.length+'</b></span>').join('')+'</div>':'')+
 '<div class="listen-track-bar"><div id="track-tabs" class="track-tabs"></div><div class="listen-now"><b id="track-name"></b><span id="track-range"></span></div><audio id="listen-player" controls preload="metadata" aria-label="Qayta tinglash"></audio><p id="audio-state" role="status" hidden></p></div>'+
 '<section class="listen-answers listening-review"><div class="listen-answer-head"><h2>Javoblar</h2><span id="answered-count"></span></div><label class="listen-status">Ko‘rsatish <select id="listen-filter"><option value="all">Barcha savollar</option><option value="wrong">Xatolar</option><option value="empty">Javobsiz</option><option value="right">To‘g‘ri javoblar</option><option value="flag">Belgilangan savollar</option></select></label><div id="listen-form"></div></section>'+
 '<div id="listen-extra"></div><div class="listen-finish"><a class="plain" href="#history">Natijalar tarixi</a><a class="primary" href="#mocks/listening">Listening Mock Test</a></div></div>');
 const player=$('#listen-player');
 function paintRows(){
  const rows=lines.filter(l=>l.p===parts[idx]);
  $('#answered-count').textContent=right(rows)+' / '+rows.length+' to‘g‘ri';
  $('#listen-form').innerHTML=reviewedQuestions(rows,filter,a);
 }
 function change(i){
  releaseTranscript();idx=i;const p=parts[i];
  $('#track-tabs').innerHTML=toolBar(parts,idx);$('#track-name').textContent=p.title;$('#track-range').textContent=range(p)+'-savollar';
  player.pause();player.src=p.audio;$('#audio-state').hidden=true;
  paintRows();
  const notes=test?.notes||[];
  $('#listen-extra').innerHTML='<details class="listen-source-notes" id="original-task"><summary>Topshiriqni CDI ko‘rinishida ochish</summary><div id="review-task" class="cdi-sheet" lang="en"></div></details>'+
   '<section class="listen-transcript" id="review-script"></section>'+
   (notes.length?'<details class="listen-source-notes"><summary>Bu test kalitiga izohlar</summary><ul>'+notes.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul>'+(a.day===11?'<p><a href="https://ib8english.com/part-4-study-of-fossil-park/1882/" target="_blank" rel="noopener noreferrer">Study of Fossil Park · transkript</a></p>':'')+'</details>':'');
  releaseTranscript=mountTranscript($('#review-script'),p,p.transcript);
  $('#original-task').ontoggle=e=>{const box=$('#review-task');if(e.target.open&&box&&!box.childElementCount){box.innerHTML=listeningQuestions(p,a.answers,true);box.onclick=e=>{const b=e.target.closest('[data-enlarge]');if(b)enlargeFigure(p,b.dataset.enlarge)}}};
 }
 $('#track-tabs').onclick=e=>{const b=e.target.closest('[data-track]');if(b&&+b.dataset.track!==idx)change(+b.dataset.track)};
 $('#listen-filter').onchange=e=>{filter=e.target.value;paintRows()};
 player.onerror=()=>{const box=$('#audio-state');if(box){box.textContent='Audio yuklanmadi. Internet aloqasini tekshiring.';box.hidden=false}};
 change(idx);
 return ()=>{releaseTranscript();player.onerror=null;player.pause();player.removeAttribute('src');player.load()};
}
