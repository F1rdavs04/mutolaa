import {$,all,esc,icon,notify,modal,closeModal} from './common.js';
import {content,isAttemptChange,records} from './store.js';
import {studyKey,studyScope} from './profile-storage.js';
import {removedFolderPrefix} from './study-keys.js';
import {practiceFolders,visibleFolders,visitedSources,visitPrefix} from './vocab-sources.js';
import {deleteWord,removeVocabularyFolder,editSavedWord,entries,existing,norm,quote,sourceLabel,validWord,wordPrefix,writeWord} from './vocabulary.js';
import {bindWordSource,mountTranscript,questionSource,wordButton} from './vocab-capture.js';
import {passageBody} from './exam.js';
import {loadMaterials,materialDialog} from './cambridge-materials.js';
import {numberedQuestions,passageFrom} from './cambridge-model.js';

const names={reading:'Reading',listening:'Listening'};
const icons={reading:'book',listening:'headphones'};
const route=(skill,id='')=>'#vocabulary/'+skill+(id?'/'+id:'');
const match=(query,...fields)=>!query||fields.some(v=>v&&norm(v).includes(query));
const wordMatches=(term,w)=>match(term,w.term,w.word,w.meaning,w.sentence,w.title,sourceLabel(w));
const sourceSort=(a,b)=>a.part-b.part||a.title.localeCompare(b.title);
function folderRow(f){
 const label=f.title+' lug‘atini o‘chirish';
 const origin=f.origin||[...f.parts.values()].sort(sourceSort).map(p=>'Part '+p.part).join(' · ');
 return '<div class="nb-folder"><a class="nb-row" href="'+route(f.skill,f.id)+'"><span class="nb-icon">'+icon(icons[f.skill],22)+'</span>'+
  '<span class="nb-row-caption"><strong>'+esc(f.title)+'</strong><small>'+esc(origin)+'</small></span>'+
  '<span class="nb-word-count">'+f.words.length+' ta so‘z</span>'+icon('next',17)+'</a>'+
  '<button type="button" class="nb-remove" data-remove-folder="'+esc(f.id)+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+icon('trash',17)+'<span>O‘chirish</span></button></div>';
}
function wordCard(w){
  const name=w.term||w.word;
  return '<article class="vocab-card"><p class="vocab-origin">'+esc(sourceLabel(w))+(w.skill==='listening'?' · '+esc(w.title):'')+'</p>'+
    '<div class="word-heading"><h2 lang="en">'+esc(name)+'</h2><div class="word-actions">'+
    '<button class="plain" type="button" data-edit="'+esc(w.id)+'" aria-label="'+esc(name)+' so‘zini tahrirlash">'+icon('pencil',15)+' Tahrirlash</button>'+
    '<button class="plain delete-vocab" type="button" data-delete="'+esc(w.id)+'" aria-label="'+esc(name)+' so‘zini o‘chirish">'+icon('trash',15)+' O‘chirish</button></div></div>'+
    '<p class="word-definition">'+esc(w.meaning)+'</p><blockquote class="vocab-example" lang="en">'+quote(w)+'</blockquote></article>';
}

function backupTools(refresh){
  $('#word-export').onclick=()=>{
    const words=entries();if(!words.length){notify('Nusxa olish uchun avval so‘z saqlang.');return;}
    const url=URL.createObjectURL(new Blob([JSON.stringify({format:'mutolaa-vocabulary-2',words},null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='mutolaa-vocabulary.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const input=$('#word-file');$('#word-import').onclick=()=>input.click();
  input.onchange=async()=>{
    const file=input.files[0];if(!file)return;
    try{
      const data=JSON.parse(await file.text());
      if(!['mutolaa-vocabulary-1','mutolaa-vocabulary-2'].includes(data.format)||!Array.isArray(data.words)||!data.words.every(validWord))throw Error();
      if(!input.isConnected)return;
      let count=0;
      for(const word of data.words){
        const saved=existing(word.id);
        if(!saved||Number(word.updated||0)>Number(saved.updated||0)){if(!writeWord(word))break;count++;}
      }
      refresh();notify(count+' ta so‘z tiklandi.');
    }catch{notify('Vocabulary bo‘limidan olingan JSON nusxasini tanlang.');}
    input.value='';
  };
}

function mountMaterials(host,parts,owner,onSaved){
  const available=parts.filter(p=>!p.archived).sort(sourceSort);
  if(!available.length){host.hidden=true;return ()=>{};}
  let token=0,release=[],active=false;
  const clean=()=>{for(const fn of release)fn();release=[];};
  host.innerHTML='<summary>Manbadan so‘z qo‘shish</summary><div class="nb-materials">'+
    (available.length>1?'<label>Listening qismi<select data-material-part>'+available.map((p,i)=>'<option value="'+i+'">Part '+p.part+' · '+esc(p.title)+'</option>').join('')+'</select></label>':'')+
    '<div data-material-content></div></div>';
  const area=$('[data-material-content]',host),choose=$('[data-material-part]',host);
  async function show(){
    clean();const run=++token,meta=available[Number(choose?.value)||0];
    area.textContent='Manba yuklanmoqda…';
    try{
      let p=meta,transcript='',questionHtml='',onlyMarked=false,materials={};
      if(meta.cam){
        materials=await loadMaterials(owner,meta.cam.book,meta.cam.test);
        const m=materials[meta.slot.id]||{};
        if(meta.skill==='reading'){
          const titles={reading:[]};titles.reading[meta.part-1]=meta.title;
          p=passageFrom(meta.cam,meta.slot,m,titles);onlyMarked=true;
          const qs=numberedQuestions(m.questions,meta.slot.first,meta.slot.last);
          questionHtml=(qs.intro?'<p data-word-question="intro">'+esc(qs.intro)+'</p>':'')+
            Object.entries(qs.prompts).map(([n,s])=>'<p><strong>'+n+'</strong> <span data-word-question="'+n+'">'+esc(s)+'</span></p>').join('');
        }else transcript=m.text||'';
      }else{
        p=await content(meta.id);questionHtml=p.questionHtml||'';transcript=p.transcript||'';
      }
      if(run!==token||!host.isConnected)return;
      const attach=meta.cam?()=>materialDialog(owner,meta.cam,meta.slot,materials,show):undefined;
      if(meta.skill==='listening'){
        area.replaceChildren();release.push(mountTranscript(area,meta,transcript,{expanded:true,attach,onSaved}));return;
      }
      area.innerHTML=(p.paragraphs?.length?'<section class="nb-source"><div class="nb-source-head"><h3>Passage matni</h3>'+wordButton('Matndan so‘z olish')+'</div><div data-passage class="nb-source-text">'+passageBody({...p,title:''})+'</div></section>':'')+
        (questionHtml?'<section class="nb-source"><div class="nb-source-head"><h3>Passage savollari</h3>'+wordButton('Savollardan so‘z olish')+'</div><div class="nb-source-text questions" data-question-source lang="en">'+questionHtml+'</div></section>':'')+
        (attach?'<button type="button" class="plain" data-manage>Material ulash</button>':'');
      const passage=$('[data-passage]',area),questions=$('[data-question-source]',area);
      if(passage)release.push(bindWordSource(passage,$('button',passage.parentElement),p,onSaved));
      if(questions){
        all('input,select,textarea',questions).forEach(el=>el.disabled=true);
        release.push(bindWordSource(questions,$('button',questions.parentElement),questionSource(questions,p,onlyMarked),onSaved));
      }
      const manage=$('[data-manage]',area);if(manage)manage.onclick=attach;
    }catch{if(run===token&&host.isConnected){area.innerHTML='<p>Manbani ochib bo‘lmadi.</p><button type="button" class="plain">Qayta urinish</button>';$('button',area).onclick=show;}}
  }
  host.ontoggle=()=>{if(host.open&&!active){active=true;show();}};
  if(choose)choose.onchange=show;
  return ()=>{token++;clean();host.ontoggle=null;};
}

export function vocabularyPage(shell,path,catalogue,owner){
  const skill=Object.hasOwn(names,path[0])?path[0]:'reading',id=path[1]||'';
  const folders=()=>visibleFolders(practiceFolders(catalogue,records(),visitedSources(),entries()).filter(f=>f.skill===skill));
  const group=()=>folders().find(f=>f.id===id);
  const first=id?group():null,name=names[skill],heading=first?.title||(id?'Mashq lug‘ati':'Vocabulary');
  document.title=heading+' · Mutolaa';
  const tabs=Object.keys(names).map(k=>'<a href="'+route(k)+'" '+(skill===k?'aria-current="page"':'')+'>'+icon(icons[k],17)+' '+names[k]+'</a>').join('');
  const searchLabel=id?'So‘z, ma’no yoki gapni qidiring':'Mashq, so‘z yoki ma’noni qidiring';
  $('#app').innerHTML=shell('vocabulary','<div class="notebook '+skill+'">'+
    (id?'<a class="back-link" href="'+route(skill)+'">‹ '+name+' lug‘atiga qaytish</a>':'')+
    '<header class="page-title"><h1>'+esc(heading)+'</h1><p>'+esc(first?(first.origin||'Listening qismlari bo‘yicha saqlangan so‘zlar.'):
      'Ishlagan mashqingizni ochib, so‘zlarni asl gaplari va yozgan ma’nolaringiz bilan takrorlang.')+'</p></header>'+
    '<nav class="nb-tabs" aria-label="Vocabulary bo‘limlari">'+tabs+'</nav>'+
    '<div class="nb-toolbar"><h2>'+(id?'Saqlangan so‘zlar':'Ishlangan '+name+' mashqlari')+'</h2><label class="search">'+icon('search',17)+'<input type="search" id="vocab-query" aria-label="'+searchLabel+'" placeholder="'+searchLabel+'"></label></div>'+
    '<div id="word-list"></div>'+(first?'<details class="nb-material-toggle" id="vocab-material"></details>':'')+
    '<div class="vocab-backup"><span>Lug‘at profilingizga saqlanadi.</span><button class="plain" id="word-export">Nusxa olish</button><button class="plain" id="word-import">Nusxadan tiklash</button><input type="file" accept=".json,application/json" id="word-file" hidden></div></div>');
  const list=$('#word-list'),query=$('#vocab-query'),materials=$('#vocab-material');
  let release=()=>{};
  function render(){
    const term=norm(query.value.trim()),allFolders=folders(),f=id?allFolders.find(x=>x.id===id):null;
    if(id&&f){
      const found=f.words.filter(w=>wordMatches(term,w));
      list.innerHTML=found.map(wordCard).join('')||'<div class="nb-empty"><h3>'+(term?'Mos so‘z topilmadi':'Hozircha saqlangan so‘z yo‘q')+'</h3><p>'+(term?'Boshqa so‘z yoki ma’no bilan qidiring.':'Quyidagi manbani oching, so‘z yoki iborani belgilang va ma’nosini yozing.')+'</p></div>';
    }else if(id){
      list.innerHTML='<div class="nb-empty"><h3>Bu mashq topilmadi</h3><a href="'+route(skill)+'">Ishlangan mashqlarga qaytish</a></div>';
    }else{
      const found=allFolders.filter(f=>match(term,f.title,f.origin,...[...f.parts.values()].map(p=>p.title))||f.words.some(w=>wordMatches(term,w)));
      list.innerHTML=found.map(folderRow).join('')||
        '<div class="nb-empty"><span class="nb-icon">'+icon(icons[skill],23)+'</span><h3>'+(term?'Mos mashq topilmadi':name+' lug‘atlari hozircha yo‘q')+'</h3><p>'+(term?'Mashq nomi yoki saqlangan so‘z bilan qayta qidiring.':'Mashqni ochganingizdan so‘ng uning lug‘ati shu yerda ko‘rinadi.')+'</p>'+(!term?'<a class="plain" href="'+(skill==='reading'?'#library':'#mocks/listening')+'">'+name+' mashqini tanlash</a>':'')+'</div>';
    }
  }
  function refreshMaterials(){
    if(!materials)return;
    const opened=materials.open,choice=$('select',materials)?.value;
    release();
    release=mountMaterials(materials,[...(group()?.parts.values()||[])],owner,render);
    if(choice&&$('select',materials))$('select',materials).value=choice;
    if(opened){materials.open=true;materials.ontoggle?.();}
  }
  function askRemove(folderId){
    const folder=folders().find(f=>f.id===folderId);
    if(!folder)return;
    const scope=studyScope(),count=folder.words.length;
    const detail=count?'Ushbu lug‘at va undagi <b>'+count+' ta so‘z</b> o‘chiriladi.':'Bu bo‘sh lug‘at ro‘yxatdan olib tashlanadi.';
    modal('<h2 id="modal-title">Lug‘atni o‘chirasizmi?</h2><p><strong>'+esc(folder.title)+'</strong></p><p>'+detail+
      ' Mashq va natijalaringiz saqlanadi.</p><div class="dialog-actions"><button class="plain" type="button" data-close autofocus>Bekor qilish</button>'+
      '<button class="danger" type="button" data-confirm-folder>O‘chirish</button></div>',dialog=>{
      $('[data-confirm-folder]',dialog).onclick=()=>{
        if(scope!==studyScope()||!list.isConnected){closeModal();return;}
        const latest=folders().find(f=>f.id===folderId);
        closeModal();
        if(!latest||JSON.stringify(latest.words)!==JSON.stringify(folder.words)){
          render();notify('Ro‘yxat yangilandi. So‘zlarni tekshirib, qayta urinib ko‘ring.');return;
        }
        try{removeVocabularyFolder(latest);notify('Lug‘at ro‘yxatdan olib tashlandi.');}
        catch{notify('O‘chirish yakunlanmadi. Qayta urinib ko‘ring.');}
        render();
      };
    });
  }
  list.onclick=e=>{
    const btn=e.target.closest('[data-remove-folder]');
    if(btn){askRemove(btn.dataset.removeFolder);return;}
    const edit=e.target.closest('[data-edit]'),remove=e.target.closest('[data-delete]');
    const updated=()=>{render();refreshMaterials();};
    if(edit)editSavedWord(edit.dataset.edit,updated);
    if(remove)deleteWord(remove.dataset.delete,updated);
  };
  query.oninput=render;backupTools(()=>{render();refreshMaterials();});
  const sync=e=>{const k=studyKey(e.key);if(k===null||k.startsWith(wordPrefix)||k.startsWith(visitPrefix)||k.startsWith(removedFolderPrefix)||isAttemptChange(e.key)){render();refreshMaterials();}};
  window.addEventListener('storage',sync);render();refreshMaterials();
  return ()=>{release();window.removeEventListener('storage',sync);};
}
