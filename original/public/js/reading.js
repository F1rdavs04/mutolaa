import {$,all,esc,icon,modal,closeModal,notify,jump} from './common.js';
import {begin,records,content} from './store.js';
import {passageBody} from './exam.js';
import {rememberSource} from './vocab-sources.js';
import {openWord,selectedRanges,positionBar,decorateVocabulary,editSavedWord} from './vocabulary.js';

export function readingUnit(catalogue,id){
 const entry=catalogue.practice.find(p=>p.id===id)||catalogue.mocks.find(m=>m.id===id);
 if(entry)return entry;
 for(const mock of catalogue.mocks){
  const i=mock.passages.indexOf(id);
  if(i!==-1)return {id,title:mock.titles[i],part:i+1,count:mock.counts[i],origin:mock.title};
 }
}

export function prepareReading(catalogue,id){
 const unit=readingUnit(catalogue,id);
 if(!unit)return;
 const drafts=records().filter(a=>!a.finished);
 const choices=unit.mock?[unit,...unit.passages.map(pid=>readingUnit(catalogue,pid))]:[unit];
 let choice=unit;
 const picker=unit.mock?'<fieldset class="unit-pick"><legend>Qaysi qismini ishlaysiz?</legend>'+choices.map((p,i)=>
  '<label><input type="radio" name="unit" value="'+esc(p.id)+'" '+(i?'':'checked')+'><span><b>'+(p.mock?'To‘liq mock':'Passage '+p.part)+'</b><small '+(p.mock?'':'lang="en"')+'>'+esc(p.mock?'3 ta passage · '+p.count+' savol · 60 daqiqa':p.title)+'</small></span></label>'
 ).join('')+'</fieldset>':'';
 modal('<small class="dialog-label reading-label">'+(unit.mock?'READING MOCK':unit.origin?esc(unit.origin)+' · PASSAGE '+unit.part:'PASSAGE '+unit.part)+'</small><h2 id="modal-title" lang="en">'+esc(unit.title)+'</h2>'+picker+
 '<div id="reading-mode"></div><p class="mode-hint" id="mode-hint"></p><div class="dialog-actions"><button class="plain" data-close>Orqaga</button><button id="begin" class="primary"></button></div>',d=>{
  const panel=$('#reading-mode',d),start=$('#begin',d),hint=$('#mode-hint',d);
  const selected=()=>choice.mock?'60':$('input[name="time"]:checked',panel).value;
  const existing=(minutes)=>drafts.find(a=>a.unit===choice.id&&a.minutes===minutes);
  function labelStart(){
   const mode=selected(),draft=mode!=='read'&&existing(Number(mode));
   start.textContent=mode==='read'?'O‘qishni boshlash':draft?'Davom etish':choice.mock?'To‘liq mockni boshlash':'Mashqni boshlash';
   hint.textContent=mode==='read'?'Faqat matn ochiladi. So‘zlarni Vocabulary bo‘limiga saqlashingiz mumkin.':
    draft?'Saqlangan javoblaringiz bilan mashqni davom ettirasiz.':
    choice.mock?'60 daqiqa uchala passage uchun umumiy. Vaqt tugaganda javoblar topshiriladi.':
    choice.count+' ta savol. '+(mode==='20'?'20 daqiqa tugaganda javoblar topshiriladi.':'Taymer cheklanmagan. Mashqni yakunlaganda tahlil ochiladi.');
  }
  function modes(){
   if(choice.mock)panel.replaceChildren();
   else{
    const defaultMode=String(drafts.find(a=>a.unit===choice.id)?.minutes||0);
    panel.innerHTML='<fieldset class="mode-pick reading-modes"><legend>Mashq rejimi</legend>'+[['0','Vaqtsiz'],['20','20 daqiqa'],['read','Savollarsiz o‘qish']].map(([key,text])=>
     '<label><input type="radio" name="time" value="'+key+'" '+(key===defaultMode?'checked':'')+'>'+text+'</label>').join('')+'</fieldset>';
   }
   labelStart();
  }
  d.onchange=e=>{
   if(e.target.name==='unit'){choice=choices.find(p=>p.id===e.target.value);modes()}
   else if(e.target.name==='time')labelStart();
  };
  modes();
  start.onclick=async()=>{
   const mode=selected(),target=choice;
   if(mode==='read'){closeModal();jump('read/'+target.id);return}
   start.disabled=true;
   try{
    const parts=await Promise.all((target.passages||[target.id]).map(content));
    if(!d.open||!start.isConnected||choice!==target||selected()!==mode)return;
    const mins=Number(mode);
    const draft=records().find(a=>a.unit===target.id&&a.minutes===mins&&!a.finished);
    const attempt=draft||begin(target,parts,mins);
    closeModal();jump('exam/'+attempt.id);
   }catch{notify('Matn yuklanmadi. Qayta urinib ko‘ring.')}
   finally{start.disabled=false}
  };
 });
}

export function openReader(p,unit,shell){
 rememberSource(p.id);
 const back=unit.origin?'mocks/reading':'library';
 $('#app').innerHTML=shell(unit.origin?'mocks':'library','<div class="reader-wrap"><div class="reader-tools"><a class="back-link" href="#'+back+'">'+(unit.origin?'Reading Mock Tests bo‘limiga qaytish':'Reading bo‘limiga qaytish')+'</a><div><button class="plain" id="reader-size" aria-label="Matn o‘lchamini o‘zgartirish">Aa</button><button class="plain" id="reader-word">'+icon('bookmark',16)+' Vocabulary</button></div></div>'+
 '<section class="reader-sheet"><p class="reader-kicker">Passage '+p.part+' · Savollarsiz o‘qish</p><div id="reading-text">'+passageBody(p,undefined,true)+'</div></section></div>'+
 '<div class="word-float" id="reader-selection" hidden><button>'+icon('bookmark',16)+' Vocabulary</button></div>');
 const panel=$('#reading-text'),bar=$('#reader-selection');
 let spans=[],size=0;
 const refresh=()=>decorateVocabulary(panel,p);
 function capture(){
  if($('#modal').open)return;
  const selected=selectedRanges(panel);
  if(selected.length){spans=selected;positionBar(bar)}
  else if(!bar.contains(document.activeElement)){bar.hidden=true;spans=[]}
 }
 function save(selection){bar.hidden=true;openWord(p,selection,refresh)}
 $('#reader-word').onclick=()=>save(selectedRanges(panel));
 bar.onpointerdown=e=>e.preventDefault();
 $('button',bar).onclick=()=>save(spans);
 panel.onclick=e=>{const term=e.target.closest('[data-vocab-id]');if(term&&getSelection()?.isCollapsed)editSavedWord(term.dataset.vocabId,refresh)};
 $('#reader-size').onclick=()=>{size=(size+1)%3;panel.style.fontSize=[1.06,1.2,1.36][size]+'rem'};
 document.addEventListener('selectionchange',capture);
 window.addEventListener('scroll',capture,{passive:true});
 refresh();
 return ()=>{document.removeEventListener('selectionchange',capture);window.removeEventListener('scroll',capture)};
}
