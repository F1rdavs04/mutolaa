import {$,all,esc,icon,logo,toggleFullscreen,modal,closeModal,notify,formatTime,jump} from './common.js';
import {rememberSource} from './vocab-sources.js';
import {bindWordSource,questionSource,wordButton} from './vocab-capture.js';
import {selectedRanges,positionBar,openWord,decorateVocabulary,editSavedWord} from './vocabulary.js';
import {read,update,finish,pause,resume,duration} from './store.js';

function markedText(text,spans){
 const cuts=[...new Set([0,text.length,...spans.flatMap(m=>[m.start,m.end])])].sort((a,b)=>a-b);
 return cuts.slice(1).map((last,i)=>{
  const first=cuts[i],m=spans.find(s=>s.start<=first&&s.end>=last);
  const fragment=esc(text.slice(first,last));
  return m?'<mark data-mark="'+esc(m.id)+'" title="'+esc(m.note||'Highlight')+'">'+fragment+'</mark>':fragment;
 }).join('');
}
export function passageBody(p,renderText=(_,text)=>esc(text),primaryTitle=false){
 const heading=primaryTitle?'h1':'h2';
 const figure=p.figure;
 const illustration=figure
  ? '<figure class="source-figure"><img src="'+esc(figure.src)+'" alt="'+esc(figure.alt)+'"><figcaption>'+esc(figure.caption)+'</figcaption></figure>'
  : '';
 return '<article class="source-text" lang="en">'+(p.title?'<'+heading+'>'+esc(p.title)+'</'+heading+'>':'')+(p.subtitle?'<p class="source-sub">'+esc(p.subtitle)+'</p>':'')+
 illustration+p.paragraphs.map((para,i)=>'<p class="source-para '+esc(para.role||'')+'" data-para="'+i+'">'+(para.label?'<strong class="para-label">'+esc(para.label)+'</strong> ':'')+'<span class="pbody">'+renderText(i,para.text)+'</span></p>').join('')+'</article>';
}
export function openExam(attempt,parts){
 let a=resume(attempt.id)||attempt, idx=a.part||0, question=a.current, mobilePane='text', size=1, selected=[], interval;
 let stopped=false,releaseQuestions=()=>{};const root=$('#app'),id=a.id;
 const part=()=>parts[idx],order=parts.flatMap(p=>p.items.map(q=>q.n));
 const readOnly=()=>{closeModal();location.replace('#review/'+id)};
 const set=fn=>{a=update(id,fn)||a;if(a.finished&&!stopped){readOnly();return false}return true};
 const findControl=n=>$('#questions [data-n="'+n+'"]');
 function reader(){
  const p=part(), annotations=a.marks.filter(m=>m.pid===p.id);
  return passageBody(p,(i,text)=>markedText(text,annotations.filter(m=>m.pi===i)));
 }
 function drawPassage(){
  const panel=$('#passage');panel.innerHTML=reader();decorateVocabulary(panel,part());
 }
 function footer(){
  return '<div class="parts-nav">'+parts.map((p,i)=>{
   const done=p.items.filter(q=>String(a.answers[q.n]||'').trim()).length;
   return '<div class="part-nav '+(i===idx?'active':'')+'"><button class="part-link" data-part="'+i+'" aria-pressed="'+(i===idx)+'">Part '+p.part+(i===idx?'':' <small>'+done+' of '+p.items.length+'</small>')+'</button>'+
    (i===idx?'<div class="numbers">'+p.items.map(q=>'<button data-go="'+q.n+'" aria-label="Question '+q.n+'" '+(q.n===question?'aria-current="step"':'')+' class="num '+(String(a.answers[q.n]||'').trim()?'filled ':'')+(a.flags[q.n]?'flagged':'')+'">'+q.n+'</button>').join('')+'</div>':'')+'</div>';
  }).join('')+'</div><button class="finish" data-act="finish">'+icon('check',18)+' Finish test</button>';
 }
 function setMobile(which){
  mobilePane=which;$('#exam').dataset.mobile=which;
  all('[data-pane]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pane===which)));
 }
 function refreshNav(){
  $('#exam-foot').innerHTML=footer();
  const b=$('#flag');b.setAttribute('aria-pressed',String(!!a.flags[question]));b.innerHTML=icon('flag',18)+' Flag '+question;
  $('[data-act="prev"]').disabled=question===order[0];$('[data-act="next"]').disabled=question===order.at(-1);
 }
 function paintPart(target,scroll=false){
  const p=part();question=target||p.items[0].n;
  $('#part-instructions').innerHTML='<strong>Part '+p.part+'</strong><span>Read the text and answer questions '+p.items[0].n+'–'+p.items.at(-1).n+'.</span>';
  rememberSource(p.id);releaseQuestions();drawPassage();
  const questions=$('#questions');questions.innerHTML='<div class="question-word-tools">'+wordButton('Savollardan so‘z olish')+'</div>'+p.questionHtml;
  releaseQuestions=bindWordSource(questions,$('[data-vocab-picker]',questions),questionSource(questions,p));
  $('#passage').scrollTop=0;$('#questions').scrollTop=0;
  all('input[data-n],select[data-n]',$('#questions')).forEach(c=>{
   const value=a.answers[c.dataset.n]||'';
   if(c.type==='radio')c.checked=c.value===value;else c.value=value;
   // The gap shows its own question number until it is filled, as in the computer test.
   if(c.type==='text')c.placeholder=c.dataset.n;else if(c.tagName==='SELECT'&&c.options[0]?.value==='')c.options[0].textContent=c.dataset.n;
  });
  selected=[];hideTools();refreshNav();if(scroll)locate(question);
 }
 function locate(n){
  const c=findControl(n);if(!c)return;
  const target=c.closest('[data-item]')||c;
  requestAnimationFrame(()=>{target.scrollIntoView({block:'center',inline:'nearest'});c.focus({preventScroll:true})});
 }
 function goTo(n,manual=true){
  const i=parts.findIndex(p=>p.items.some(q=>q.n===n));if(i<0)return;
  if(!set(x=>{x.part=i;x.current=n}))return;
  if(i!==idx){idx=i;paintPart(n)}else{question=n;refreshNav()}
  if(manual){setMobile('questions');locate(n);const chosen=$('#exam-foot [aria-current="step"]');chosen?.scrollIntoView({block:'nearest',inline:'nearest'})}
 }
 function hideTools(){const t=$('#selection-tools');if(t)t.hidden=true}
 function capture(){
  if($('#modal').open)return;
  const spans=selectedRanges($('#passage'));
  if(!spans.length){if(!$('#selection-tools').contains(document.activeElement))hideTools();return}
  selected=spans;
  positionBar($('#selection-tools'));
 }
 function addMark(note=''){
  if(!selected.length)return;const markId=crypto.randomUUID(),pid=part().id;
  if(!set(x=>x.marks.push(...selected.map(range=>({...range,pid,note,id:markId})))))return;
  selected=[];hideTools();getSelection()?.removeAllRanges();drawPassage();
 }
 function showNotes(markId=null,forSelection=false){
  const selectedMark=a.marks.find(m=>m.id===markId);
  const p=part();
  const markList=[...new Set(a.marks.filter(m=>m.pid===p.id).map(m=>m.id))];
  const value=forSelection?'':selectedMark?.note??a.notes[question]??'';
  const label=forSelection||selectedMark?'Tanlangan matnga qayd':question+'-savol uchun qayd';
  modal('<h2 id="modal-title">Qaydlar</h2><label class="note-label">'+label+'<textarea id="note-text" rows="4" maxlength="3000" placeholder="Qaydingiz…">'+esc(value)+'</textarea></label><div class="dialog-actions">'+(selectedMark?'<button id="unmark" class="plain">Belgini olib tashlash</button>':'')+'<button id="save-note" class="primary">Saqlash</button></div>'+
   (!markId&&!forSelection&&markList.length?'<h3 class="mini-head">Matndagi belgilar</h3>'+markList.map(mid=>{const m=a.marks.find(v=>v.id===mid);return '<button class="saved-note" data-viewmark="'+mid+'">'+icon('mark',16)+'<span>'+esc(p.paragraphs[m.pi].text.slice(m.start,m.end))+'</span></button>'}).join(''):''),
   d=>{
    $('#save-note',d).onclick=()=>{const txt=$('#note-text',d).value.trim();closeModal();
     if(forSelection)addMark(txt);
     else if(selectedMark){set(x=>x.marks.filter(m=>m.id===markId).forEach(m=>m.note=txt));drawPassage()}
     else set(x=>{x.notes[question]=txt});notify('Qayd saqlandi.')};
    const remove=$('#unmark',d);if(remove)remove.onclick=()=>{closeModal();set(x=>x.marks=x.marks.filter(m=>m.id!==markId));drawPassage()};
    all('[data-viewmark]',d).forEach(b=>b.onclick=()=>showNotes(b.dataset.viewmark));
   });
 }
 function endPrompt(){
  const answered=Object.values(a.answers).filter(v=>String(v).trim()).length,flags=Object.values(a.flags).filter(Boolean).length;
  modal('<div class="dialog-icon">'+icon('clip',24)+'</div><h2 id="modal-title">Testni yakunlaysizmi?</h2><p>'+a.count+' ta savoldan <strong>'+answered+' tasiga</strong> javob berdingiz.'+(answered<a.count?' Bo‘sh qoldirilgan savollar: '+(a.count-answered)+' ta.':'')+(flags?' Qayta tekshirish uchun belgilangan: '+flags+' ta.':'')+'</p><div class="dialog-actions"><button data-close class="plain">Testga qaytish</button><button id="submit-attempt" class="primary">Topshirish va tahlil</button></div>',
   d=>$('#submit-attempt',d).onclick=()=>{finish(id);readOnly()});
 }
 function tick(){
  if(stopped)return;
  const latest=read(id);if(!latest){stopped=true;location.replace('#history');return}if(latest.finished){stopped=true;readOnly();return}a=latest||a;
  const seconds=a.minutes?Math.ceil((a.deadline-Date.now())/1000):duration(a);
  $('#timer-val').textContent=formatTime(seconds);$('#clock').classList.toggle('urgent',!!a.minutes&&seconds<300);
 }
 root.innerHTML='<main id="exam" class="exam" data-mobile="text"><header class="exam-bar"><div class="exam-brand">'+logo(32)+'<b>Reading practice</b></div><div id="clock" class="exam-clock"><strong id="timer-val"></strong><small>'+(a.minutes?'remaining':'elapsed')+'</small></div><div class="exam-tools"><button class="exam-icon" data-act="word-picker" title="Passagedan so‘z saqlash" aria-label="Passagedan so‘z saqlash">'+icon('bookmark')+'</button><button class="exam-icon" data-act="notes" title="Notes" aria-label="Notes">'+icon('notes')+'</button><button class="exam-icon" data-act="size" title="Text size" aria-label="Text size">Aa</button><button class="exam-icon fullscreen" data-act="full" title="Full screen" aria-label="Full screen">'+icon('full')+'</button><button class="exam-icon" data-act="leave" aria-label="Save and exit" title="Save and exit">'+icon('exit')+'</button></div></header>'+
 '<div class="part-banner"><div id="part-instructions"></div><button class="flag" id="flag" data-act="flag"></button></div><div class="mobile-tabs"><button data-pane="text">Passage</button><button data-pane="questions">Questions</button></div>'+
 '<div class="workspace"><section id="passage" class="test-pane" aria-label="Reading passage"></section><div id="splitter" role="separator" tabindex="0" aria-label="Resize panels" aria-orientation="vertical" aria-valuemin="30" aria-valuemax="70" aria-valuenow="50"><span></span></div><section id="questions" class="test-pane" lang="en" aria-label="Questions"></section><div class="exam-steps"><button data-act="prev" aria-label="Previous question">'+icon('prev',24)+'</button><button data-act="next" aria-label="Next question">'+icon('next',24)+'</button></div></div><footer id="exam-foot" class="exam-foot"></footer></main><div id="selection-tools" hidden><button data-act="highlight">'+icon('mark',16)+' Highlight</button><button data-act="addnote">'+icon('pencil',16)+' Note</button><button data-act="word">'+icon('bookmark',16)+' Vocabulary</button></div>';
 paintPart(question,question!==part().items[0].n);setMobile('text');tick();interval=setInterval(tick,500);
 function onAnswer(e){
  const c=e.target.closest('[data-n]');if(!c||!$('#questions').contains(c)||(c.type==='radio'&&!c.checked))return;
  const n=Number(c.dataset.n);
  // "change" repeats the last "input"; redrawing the footer then would swallow the click that caused it.
  if(n===question&&(a.answers[n]||'')===c.value)return;
  if(set(x=>{x.answers[n]=c.value;x.current=n})){question=n;refreshNav()}
 }
 function focused(e){
  const c=e.target.closest('[data-n]');if(!c||!$('#questions').contains(c))return;
  const n=Number(c.dataset.n);if(n!==question&&set(x=>x.current=n)){question=n;refreshNav()}
 }
 function clicked(e){
  const term=e.target.closest('[data-vocab-id]');
  if(term&&!e.target.closest('[data-mark]')&&getSelection()?.isCollapsed){editSavedWord(term.dataset.vocabId,drawPassage);return}
  const b=e.target.closest('button,[data-mark]');if(!b)return;
  if(b.dataset.pane){setMobile(b.dataset.pane);hideTools();return}
  if(b.dataset.go){goTo(+b.dataset.go);return}
  if(b.dataset.part!==undefined){const i=+b.dataset.part;if(idx!==i&&set(x=>{x.part=i;x.current=parts[i].items[0].n})){idx=i;paintPart(a.current);setMobile('text')}return}
  if(b.dataset.mark&&getSelection()?.isCollapsed){showNotes(b.dataset.mark);return}
  switch(b.dataset.act){
   case 'flag': if(set(x=>x.flags[question]=!x.flags[question]))refreshNav();break;
   case 'prev':goTo(order[order.indexOf(question)-1]);break;
   case 'next':goTo(order[order.indexOf(question)+1]);break;
   case 'finish':endPrompt();break;
   case 'notes':showNotes();break;
   case 'word':case 'word-picker':{
    const selection=b.dataset.act==='word'?selected:selectedRanges($('#passage'));
    hideTools();openWord(part(),selection,drawPassage);break;
   }
   case 'highlight':addMark();break;
   case 'addnote':hideTools();showNotes(null,true);break;
   case 'size':size=size>=1.28?1:size+.14;$('#exam').style.setProperty('--exam-size',size+'rem');notify('Matn o‘lchami: '+Math.round(size*100)+'%');break;
   case 'full':toggleFullscreen();break;
   case 'leave':modal('<h2 id="modal-title">Mashqdan chiqish</h2><p>Javoblaringiz saqlandi. '+(a.minutes?'Vaqtli test taymeri davom etadi.':'Keyin shu savoldan davom etishingiz mumkin.')+'</p><div class="dialog-actions"><button data-close class="plain">Testga qaytish</button><button class="primary" id="leave-now">Saqlab chiqish</button></div>',d=>$('#leave-now',d).onclick=()=>{closeModal();jump(a.mock||a.origin?'mocks/reading':'library')});break;
  }
 }
 const panel=$('#passage'),tools=$('#selection-tools'),split=$('#splitter'),workspace=$('.workspace');
 let width=50;
 function resize(v){width=Math.min(70,Math.max(30,v));workspace.style.setProperty('--left',width+'%');split.setAttribute('aria-valuenow',Math.round(width))}
 split.onpointerdown=e=>{split.setPointerCapture(e.pointerId);split.onpointermove=ev=>{const rect=workspace.getBoundingClientRect();resize((ev.clientX-rect.left)/rect.width*100)}};
 split.onpointerup=split.onpointercancel=()=>split.onpointermove=null;
 split.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();resize(width+(e.key==='ArrowLeft'?-2:2))}};
 tools.onpointerdown=e=>e.preventDefault();
 panel.onpointerup=()=>setTimeout(()=>{if(!stopped)capture()},0);
 panel.onkeyup=capture;
 panel.onpointerdown=()=>hideTools();
 const visibility=()=>{if(document.hidden)pause(id);else if(!stopped){a=resume(id)||a;tick()}};
 const onHide=()=>pause(id);
 root.addEventListener('input',onAnswer);root.addEventListener('change',onAnswer);root.addEventListener('focusin',focused);root.addEventListener('click',clicked);
 document.addEventListener('selectionchange',capture);document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',onHide);
 return ()=>{stopped=true;releaseQuestions();clearInterval(interval);pause(id);root.removeEventListener('input',onAnswer);root.removeEventListener('change',onAnswer);root.removeEventListener('focusin',focused);root.removeEventListener('click',clicked);document.removeEventListener('selectionchange',capture);document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',onHide);if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})};
}
