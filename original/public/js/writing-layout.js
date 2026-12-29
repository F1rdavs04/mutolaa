import {esc,icon} from './common.js';
import {studyStorage} from './profile-storage.js';
import {challengeReturn,dayPath} from './writing-challenge.js';
import {limits} from './writing-text.js';
import {answerTools,chartImage,imageField} from './writing-tools.js';

export function backToWriting(task,lesson){
 const label=lesson?'Challenge kunlari':'Yozuvlarim';
 const href=lesson?challengeReturn(lesson.set,lesson.day):'#writing/'+task;
 return '<a class="room-back" href="'+href+'" aria-label="'+label+'" title="'+label+'">'+icon('prev',18)+'<span>'+label+'</span></a>';
}

const noteTabs=[['notes','Xatolarim'],['words','Mavzu lug‘ati'],['chunks','Chunklar']];
const layoutKey=id=>'mutolaa.writing-layout.1/'+id;
export function readRoomLayout(id,lesson){
 const layout={prompt:true,tab:'notes',notes:!lesson?.image};
 try{
  const saved=JSON.parse(studyStorage.getItem(layoutKey(id)));
  for(const key of ['prompt','notes'])if(typeof saved?.[key]==='boolean')layout[key]=saved[key];
  if(noteTabs.some(([key])=>key===saved?.tab))layout.tab=saved.tab;
 }catch{}
 return layout;
}

function fold(key,label,art,open,body,bodyClass,summary='',nav=''){
 return '<section class="room-fold" data-open="'+open+'"><div class="room-fold-head">'+
  '<button type="button" class="room-fold-toggle" data-fold="'+key+'" aria-label="'+label+'" aria-expanded="'+open+'" aria-controls="fold-'+key+'">'+icon(art,17)+
  '<span>'+label+'</span>'+(summary?'<small class="room-subject" lang="en">'+esc(summary)+'</small>':'')+'<span class="fold-symbol" aria-hidden="true"></span></button>'+nav+'</div>'+
  '<div class="room-fold-body '+bodyClass+'" id="fold-'+key+'" role="region" aria-label="'+label+'"'+(key==='prompt'?'':' tabindex="0"')+(open?'':' hidden')+'>'+body+'</div></section>';
}

function taskPrompt(task,lesson,layout){
 if(!lesson){
  const fields='<label for="writing-title-input">Sarlavha <small>(ixtiyoriy)</small></label><input id="writing-title-input" type="text" maxlength="'+limits.title+'" autocomplete="off" placeholder="Yozuvga nom bering">'+
   '<label for="writing-prompt">Topshiriq matni <small>(ixtiyoriy)</small></label><textarea id="writing-prompt" rows="4" lang="en" maxlength="'+limits.prompt+'" placeholder="Savolni shu yerga kiriting"></textarea>'+
   (task===1?imageField():'');
  return fold('prompt','Topshiriq','book',layout.prompt,fields,'room-task-scroll');
 }
 const {day,set}=lesson;
 const nearby=(n,art,label)=>'<a href="'+dayPath(set,n)+'" aria-label="'+label+' ('+n+'-kun)" title="'+label+'">'+icon(art,16)+'</a>';
 const nav='<nav class="room-days" aria-label="Challenge kunini almashtirish">'+(day>1?nearby(day-1,'prev','Oldingi kun'):'')+'<span>'+day+' / '+set.length+'</span>'+(day<set.length?nearby(day+1,'next','Keyingi kun'):'')+'</nav>';
 const prompt='<h3 lang="en">'+esc(lesson.title)+'</h3><p lang="en">'+esc(lesson.prompt)+'</p>'+(lesson.image?chartImage(lesson.image):'');
 return fold('prompt','Topshiriq','book',layout.prompt,prompt,'room-lesson',lesson.title,nav);
}

export function referencePanel(kind,label,art,layout){
 const addLabel=kind==='words'?'So‘z qo‘shish':'Chunk qo‘shish';
 const actions='<span class="room-ref-count" data-ref-count="'+kind+'" hidden></span><button type="button" class="room-ref-add" data-ref-add="'+kind+'" aria-label="'+addLabel+'">Qo‘shish</button>';
 return fold(kind,label,art,layout[kind],'<div data-ref-list="'+kind+'"></div>','room-ref-list','',actions);
}

function referenceTab(kind,title,layout){
 return '<div class="room-note-panel" data-note-panel="'+kind+'" role="region" aria-label="'+title+'"'+(layout.tab===kind?'':' hidden')+'><div class="room-ref-top"><strong>'+title+'</strong><button type="button" class="room-ref-add" data-ref-add="'+kind+'">'+(kind==='words'?'So‘z qo‘shish':'Chunk qo‘shish')+'</button></div><div class="room-ref-list" data-ref-list="'+kind+'"></div></div>';
}
const notesAction=large=>large?'Kichraytirish':'Kengaytirish';
export function writingForm(task,lesson,edition,latest,initialPane,layout){
 const versions=Array.from({length:latest},(_,i)=>'<option value="'+(i+1)+'"'+(edition===i+1?' selected':'')+'>Versiya '+(i+1)+'</option>').join('');
 const panes=[['task','Topshiriq'],['answer','Javob'],['notes','Qaydlar']];
 const switches=panes.map(([key,label])=>'<button type="button" data-show-pane="'+key+'" aria-controls="room-'+key+'" aria-pressed="'+(key===initialPane)+'">'+label+'</button>').join('');
 return '<form class="exam-form" data-pane="'+initialPane+'"><header class="room-head">'+backToWriting(task,lesson)+
  '<h1>Writing Task '+task+(lesson?' · '+lesson.day+'-kun':'')+'</h1><div class="room-versions"><select id="version-picker" aria-label="Insho versiyasi">'+versions+'</select>'+
  '<button type="button" class="plain room-new" id="next-version" aria-label="Yangi versiya" title="Yangi versiya"><span>Yangi versiya</span><span aria-hidden="true">+</span></button></div></header>'+
  '<div class="part-banner" lang="en"><div><strong>Writing Task '+task+'</strong><span>Write at least '+(task===1?150:250)+' words.</span></div></div>'+
  '<div class="room-switches" role="group" aria-label="Ish maydoni">'+switches+'</div>'+
  '<div class="room-panes"><aside class="room-sidebar" aria-label="Topshiriq va xatolar"><div id="room-task" class="room-materials">'+taskPrompt(task,lesson,layout)+'</div>'+
  '<section id="room-notes" class="room-notes" aria-label="Qaydlar" data-large="'+layout.notes+'"><div class="room-note-tabs" role="group" aria-label="Qaydlar">'+
  noteTabs.map(([key,label])=>'<button type="button" data-note-tab="'+key+'" aria-pressed="'+(key===layout.tab)+'">'+label+(key==='notes'?'':' <span class="room-ref-count" data-ref-count="'+key+'" hidden></span>')+'</button>').join('')+'</div>'+
  '<div class="room-note-panel" data-note-panel="notes"'+(layout.tab==='notes'?'':' hidden')+'><textarea id="edition-notes" aria-label="Xatolarim" maxlength="16000" placeholder="Qayerda xato qildim? Keyingi versiyada nimani tuzataman?"></textarea>'+
  '<div class="room-notes-foot"><small>Versiya '+edition+' uchun qaydlar</small><button class="room-size" type="button" aria-controls="edition-notes">'+icon('full',15)+'<span>'+notesAction(layout.notes)+'</span></button></div></div>'+
  referenceTab('words','Mavzu lug‘ati',layout)+referenceTab('chunks','Chunklar',layout)+'</section></aside>'+
  '<section id="room-answer" aria-label="Javob yozish maydoni">'+answerTools(task)+'</section></div>'+
  '<footer class="room-foot"><span role="status" id="writing-state"></span><div class="room-actions"><button class="plain" id="writing-copy" type="button" hidden>Alohida nusxa saqlash</button>'+
  '<button type="button" class="plain" id="ai-polish">AI bilan tahrirlash</button><button class="primary" type="submit">'+icon('bookmark',16)+' Saqlash</button>'+
  (lesson&&lesson.day<lesson.set.length?'<a class="primary room-next-day" id="next-day" href="'+dayPath(lesson.set,lesson.day+1)+'" hidden>Keyingi kun '+icon('next',16)+'</a>':'')+'</div></footer></form>';
}

export function bindRoomPanes(form,id,layout){
 const notes=form.querySelector('#room-notes'),size=notes.querySelector('.room-size');
 const folds=[...form.querySelectorAll('[data-fold]')];
 function remember(key,value){
  layout[key]=value;
  try{studyStorage.setItem(layoutKey(id),JSON.stringify(layout));}catch{}
 }
 function setFold(button,open){
  button.setAttribute('aria-expanded',String(open));
  button.closest('.room-fold').dataset.open=String(open);
  form.querySelector('#'+button.getAttribute('aria-controls')).hidden=!open;
  remember(button.dataset.fold,open);
 }
 for(const button of folds)button.onclick=()=>setFold(button,!layout[button.dataset.fold]);
 function sizeNotes(large){
  notes.dataset.large=String(large);
  size.querySelector('span').textContent=notesAction(large);
  remember('notes',large);
 }
 size.onclick=()=>sizeNotes(!layout.notes);
 function chooseTab(key){
  for(const button of form.querySelectorAll('[data-note-tab]'))button.setAttribute('aria-pressed',String(button.dataset.noteTab===key));
  for(const panel of form.querySelectorAll('[data-note-panel]'))panel.hidden=panel.dataset.notePanel!==key;
  remember('tab',key);
 }
 for(const button of form.querySelectorAll('[data-note-tab]'))button.onclick=()=>chooseTab(button.dataset.noteTab);
 function choosePane(key){
  form.dataset.pane=key;
  for(const button of form.querySelectorAll('[data-show-pane]'))button.setAttribute('aria-pressed',String(button.dataset.showPane===key));
 }
 form.addEventListener('focusin',event=>{
  const pane=event.target.closest('#room-task,#room-notes,#room-answer');
  if(pane&&matchMedia('(min-width:701px)').matches)choosePane(pane.id.slice(5));
 });
 for(const button of form.querySelectorAll('[data-show-pane]'))button.onclick=()=>{
  const key=button.dataset.showPane;
  choosePane(key);
  if(key==='task'&&!layout.prompt)setFold(folds[0],true);
  if(key==='notes'){
   if(!layout.notes)sizeNotes(true);
   notes.scrollIntoView({block:'nearest'});
  }
 };
 return key=>{
  chooseTab(key);choosePane('notes');
 };
}

export function fitWritingViewport(room,signal){
 const viewport=window.visualViewport;
 if(!viewport)return;
 function fit(){
  if(Math.abs(viewport.scale-1)>.01)return;
  room.style.setProperty('--room-height',viewport.height+'px');
  room.style.setProperty('--room-top',viewport.offsetTop+'px');
 }
 viewport.addEventListener('resize',fit,{signal});
 viewport.addEventListener('scroll',fit,{signal});
 fit();
}
