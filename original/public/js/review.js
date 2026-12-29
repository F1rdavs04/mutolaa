import {$,all,esc,icon,backLink,formatTime,dateLabel,notify} from './common.js';
import {openWord,positionBar,selectedRanges,decorateVocabulary,editSavedWord} from './vocabulary.js';
import {bindWordSource,questionSource,wordButton} from './vocab-capture.js';
import {grade,duration} from './store.js';
import {passageBody} from './exam.js';
const labels={right:'To‘g‘ri',wrong:'Xato',empty:'Javobsiz'};
export function openReview(a,parts,shell){
 const lines=grade(parts,a.answers), score=lines.filter(x=>x.status==='right').length;
 let selected=[],releaseQuestion=()=>{},releaseOriginal=()=>{};
 let filter='all',current=lines.find(x=>x.status==='wrong')||lines.find(x=>x.status==='empty')||lines[0];
 $('#app').innerHTML=shell('history','<header class="band"><div class="band-top">'+backLink('#history','Natijalar tarixi')+'</div><div class="band-row review-heading"><div class="page-title"><h1>'+esc(a.name)+'</h1><p class="muted">'+dateLabel(a.finished)+' · '+(a.minutes?'Vaqtli':'Vaqtsiz')+' · '+formatTime(duration(a))+(a.expired?' · Vaqt yakunlandi':'')+'</p></div><button class="start" data-start="'+esc(a.unit)+'">'+icon('redo',16)+' Qayta ishlash</button></div></header>'+
 '<div class="review-stats"><div><span>Natija</span><b>'+score+' / '+lines.length+'</b></div>'+Object.entries(labels).map(([key,title])=>'<div class="'+key+'"><span>'+title+'</span><b>'+lines.filter(x=>x.status===key).length+'</b></div>').join('')+'</div>'+
 '<section class="q-picker"><div class="picker-head"><h2>Savollar tahlili</h2><select id="status" aria-label="Savollarni holat bo‘yicha filtrlash"><option value="all">Barcha savollar</option><option value="wrong">Xato javoblar</option><option value="empty">Javobsiz savollar</option><option value="right">To‘g‘ri javoblar</option><option value="flag">Belgilangan savollar</option></select></div><div id="result-numbers"></div></section><div id="analysis"></div><div id="review-word-tools" class="word-float" hidden><button id="review-save-word">'+icon('bookmark',16)+' Vocabulary</button></div>');
 function eligible(){return lines.filter(x=>filter==='all'||(filter==='flag'?a.flags[x.q.n]:x.status===filter))}
 function paint(scroll=false){
  releaseQuestion();releaseOriginal();selected=[];$('#review-word-tools').hidden=true;
  const options=eligible();if(!options.includes(current))current=options[0];
  $('#result-numbers').innerHTML=parts.map(p=>{
   const subset=options.filter(x=>x.p===p);if(!subset.length)return '';
   return '<div class="review-num-line"><span>Passage '+p.part+'</span><div>'+subset.map(x=>'<button class="review-num '+x.status+'" data-select="'+x.q.n+'" aria-label="'+x.q.n+'-savol · '+labels[x.status]+'" '+(x===current?'aria-current="true"':'')+'>'+x.q.n+'</button>').join('')+'</div></div>';
  }).join('')||'<p class="muted">Bu holatdagi savollar yo‘q.</p>';
  if(!current){$('#analysis').innerHTML='';return}
  const {q,p,evidence,answer,keys,status}=current;
  const para=p.paragraphs[evidence.para],index=para.text.indexOf(evidence.quote);
  const context=evidence.answers.some(s=>s.toUpperCase()==='NOT GIVEN');
  const location=para.label?para.label+' paragraf':(evidence.para+1)+'-paragraf';
  const note=a.notes[q.n];
  $('#analysis').innerHTML='<div class="analysis-grid"><section class="review-detail"><div class="detail-top"><span class="overline">PASSAGE '+p.part+'</span><span class="status '+status+'">'+labels[status]+'</span></div><h2>'+q.n+'-savol</h2><div id="review-question"><p class="review-prompt" data-word-question="'+q.n+'" lang="en">'+esc(q.prompt)+'</p>'+wordButton('Savoldan so‘z olish')+'</div><div class="answer-grid"><div><small>Sizning javobingiz</small><b>'+esc(answer||'—')+'</b></div><div><small>'+(q.pool?'Guruh javoblari':'Qabul qilinadigan javob')+'</small><b>'+esc(keys.join(q.pool?', ':' / '))+'</b></div></div>'+(evidence.explain?'<h3>Izoh</h3><p>'+esc(evidence.explain)+'</p>':'')+
   (!evidence.quote?'':'<blockquote><strong>'+esc(location)+(context?' · yaqin kontekst':' · matndagi dalil')+'</strong><p lang="en">'+esc(evidence.quote)+'</p></blockquote><button class="plain" id="show-evidence">'+icon('mark',16)+' Matnda ko‘rish</button>')+
   (note?'<p class="own-note"><b>Qaydingiz</b><br>'+esc(note)+'</p>':'')+
   '<details class="original-q"><summary>Asl savol va variantlar</summary><div id="original-content" lang="en"></div></details></section>'+
   '<section class="review-source"><div class="source-bar">'+icon('book')+'<b>Passage matni</b><button id="review-word-picker" class="plain" aria-label="Passagedan so‘z saqlash">'+icon('bookmark',15)+' Vocabulary</button><span>'+(evidence.quote?esc(location):'')+'</span></div><div class="review-scroll" id="review-passage">'+passageBody(p,(i,text)=>!evidence.quote||i!==evidence.para?esc(text):esc(text.slice(0,index))+'<mark id="evidence">'+esc(evidence.quote)+'</mark>'+esc(text.slice(index+evidence.quote.length)))+'</div></section></div>';
  const question=$('#review-question');
  releaseQuestion=bindWordSource(question,$('[data-vocab-picker]',question),questionSource(question,p,true));
  const reader=$('#review-passage');
  const refresh=()=>decorateVocabulary(reader,p);
  refresh();
  reader.onclick=e=>{const term=e.target.closest('[data-vocab-id]');if(term&&getSelection()?.isCollapsed)editSavedWord(term.dataset.vocabId,refresh)};
  $('#review-word-picker').onclick=()=>openWord(p,selectedRanges(reader),refresh);
  function center(){const pane=$('#review-passage'),mark=$('#evidence');if(!pane||!mark)return;
   pane.scrollTop+=mark.getBoundingClientRect().top-pane.getBoundingClientRect().top-Math.max(30,(pane.clientHeight-Math.min(pane.clientHeight,mark.getBoundingClientRect().height))/2);}
  requestAnimationFrame(center);
  if($('#show-evidence'))$('#show-evidence').onclick=()=>{const target=$('.review-source');target.scrollIntoView({block:'center',behavior:'smooth'});center();$('#evidence').classList.remove('pulse');requestAnimationFrame(()=>$('#evidence')?.classList.add('pulse'))};
  const details=$('.original-q');details.ontoggle=()=>{
   const host=$('#original-content');if(!details.open||host.childElementCount)return;
   const template=document.createElement('template');template.innerHTML=p.questionHtml;
   const control=template.content.querySelector('[data-n="'+q.n+'"]');
   if(!control)return;
   const group=control.closest('section')||control.parentElement;host.innerHTML=wordButton('Asl savollardan so‘z olish');host.append(group.cloneNode(true));
   releaseOriginal=bindWordSource(host,$('[data-vocab-picker]',host),questionSource(host,p));
   all('[data-n]',host).forEach(c=>{c.disabled=true;if(c.type==='radio')c.checked=c.value===a.answers[c.dataset.n];else c.value=a.answers[c.dataset.n]||''});
   const anchor=$('[data-item="'+q.n+'"]',host)||$('[data-n="'+q.n+'"]',host);anchor?.classList.add('original-focus');
  };
  if(scroll&&matchMedia('(max-width: 750px)').matches)$('#analysis').scrollIntoView({block:'start',behavior:'smooth'});
 }
 $('#status').onchange=e=>{filter=e.target.value;paint()};
 $('#result-numbers').onclick=e=>{const b=e.target.closest('[data-select]');if(!b)return;current=lines.find(x=>x.q.n===+b.dataset.select);paint(true)};
 const bar=$('#review-word-tools');
 function capture(){
  if($('#modal').open)return;
  const spans=selectedRanges($('#review-passage'));
  if(spans.length){selected=spans;positionBar(bar)}
  else if(!bar.contains(document.activeElement))bar.hidden=true;
 }
 bar.onpointerdown=e=>e.preventDefault();
 $('#review-save-word').onclick=()=>{bar.hidden=true;if(current)openWord(current.p,selected,()=>decorateVocabulary($('#review-passage'),current.p))};
 document.addEventListener('selectionchange',capture);
 paint();return ()=>{releaseQuestion();releaseOriginal();document.removeEventListener('selectionchange',capture);};
}
