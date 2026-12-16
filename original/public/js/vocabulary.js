import {studyStorage} from './profile-storage.js';
import {$,all,esc,icon,modal,closeModal,notify} from './common.js';
import {rememberSource} from './vocab-sources.js';
import {removedFolderPrefix} from './study-keys.js';

export const wordPrefix='mutolaa.vocabulary.1/';
const prefix=wordPrefix;
export const norm=value=>String(value).toLocaleLowerCase().normalize('NFKC');
const segmenter=typeof Intl.Segmenter==='function' ? new Intl.Segmenter('en',{granularity:'sentence'}) : null;

export function sentenceAt(text,start,end){
 const ranges=segmenter ? Array.from(segmenter.segment(text),v=>[v.index,v.index+v.segment.length]) : [];
 if(!ranges.length){
  let left=0;
  for(const m of text.matchAll(/[.!?]+["'”’)]*(?=\s+|$)/g)){
   const right=m.index+m[0].length;
   ranges.push([left,right]);left=right;
  }
  if(left<text.length)ranges.push([left,text.length]);
 }
 const merged=[];
 for(const [left,right] of ranges){
  const prev=merged.at(-1);
  if(prev&&/(?:\b(?:Mr|Mrs|Ms|Dr|Prof|St|Sr|Jr|vs|e\.g|i\.e)|\b[A-Z])\.\s*$/i.test(text.slice(prev[0],prev[1])))prev[1]=right;
  else merged.push([left,right]);
 }
 const inside=merged.filter(([l,r])=>l<end&&r>start);
 let left=inside[0]?.[0]??0, right=inside.at(-1)?.[1]??text.length;
 while(left<start&&/\s/.test(text[left]))left++;
 while(right>end&&/\s/.test(text[right-1]))right--;
 return {sentence:text.slice(left,right),inSentence:start-left};
}

export function blockKey(label,text){
 let hash=2166136261;
 for(const ch of label+'\n'+text)hash=Math.imul(hash^ch.codePointAt(0),16777619);
 return (hash>>>0).toString(36);
}
export function entryFrom(p,pi,start,end){
 const text=p.paragraphs[pi]?.text;
 if(!text||!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>text.length||start>=end)return null;
 while(start<end&&/\s/.test(text[start]))start++;
 while(end>start&&/\s/.test(text[end-1]))end--;
 const word=text.slice(start,end);
 if(!/[\p{L}\p{N}]/u.test(word))return null;
 const source=p.source||'passage',skill=p.skill||'reading',label=p.paragraphs[pi].label||'';
 const context=sentenceAt(text,start,end),anchor=blockKey(label,text);
 let id=(source==='passage'?[p.id,pi,start,end]:[p.id,source,anchor,start,end]).join('~');
 if(source==='passage'){
  const saved=existing(id);
  if(saved&&(saved.word!==word||saved.sentence!==context.sentence))id+='~'+anchor;
 }
 return {id,pid:p.id,title:p.title,part:p.part,skill,source,pi,label,anchor,start,end,word,...context};
}

export function validWord(e){
 if(!e)return false;
 const skill=e.skill??'reading',source=e.source??'passage';
 if(!((skill==='reading'&&['passage','question'].includes(source))||(skill==='listening'&&source==='transcript')))return false;
 const base=[e.pid,e.pi,e.start,e.end].join('~');
 const anchored=typeof e.anchor==='string'&&/^[a-z0-9]{1,7}$/.test(e.anchor);
 return typeof e.pid==='string'&&/^[a-z0-9-]+$/.test(e.pid)&&Number.isInteger(e.part)&&e.part>=1&&e.part<=(skill==='reading'?3:4)&&
  [e.pi,e.start,e.end,e.inSentence].every(v=>Number.isSafeInteger(v)&&v>=0)&&typeof e.word==='string'&&e.word.trim()&&
  e.end-e.start===e.word.length&&typeof e.sentence==='string'&&e.sentence.slice(e.inSentence,e.inSentence+e.word.length)===e.word&&
  typeof e.title==='string'&&typeof e.label==='string'&&typeof e.meaning==='string'&&e.meaning.trim()&&
  (e.term===undefined||(typeof e.term==='string'&&e.term.trim()))&&
  (source==='passage'?(e.id===base||(anchored&&e.id===base+'~'+e.anchor)):anchored&&e.id===[e.pid,source,e.anchor,e.start,e.end].join('~'));
}
export function existing(id){try{const e=JSON.parse(studyStorage.getItem(prefix+id));return validWord(e)?e:null}catch{return null}}
export function entries(){
 const result=[];
 try{for(const key of studyStorage.keys()){if(key.startsWith(prefix)){const e=existing(key.slice(prefix.length));if(e)result.push(e)}}}catch{}
 return result.sort((a,b)=>(b.created||0)-(a.created||0)||a.id.localeCompare(b.id));
}
export function writeWord(e){
 if(!validWord(e))return false;
 try{studyStorage.setItem(prefix+e.id,JSON.stringify(e));return true}
 catch{notify('So‘z saqlanmadi. Brauzerdagi saqlash joyini tekshiring.');return false}
}
export function sourceLabel(e){
 if(e.source==='transcript')return 'Part '+e.part+' · Transkript';
 if(e.source==='question')return 'Passage '+e.part+' · '+(e.label||'Savol matni');
 return 'Passage '+e.part+' · '+(e.label?e.label+' paragraf':(e.pi+1)+'-paragraf');
}
export const quote=e=>esc(e.sentence.slice(0,e.inSentence))+'<mark>'+esc(e.word)+'</mark>'+esc(e.sentence.slice(e.inSentence+e.word.length));
export function removeVocabularyFolder(folder){
 const marker=removedFolderPrefix+folder.key;
 const time=String(Math.max(Date.now(),folder.latest||0));
 // Removing the words writes ordinary per-word sync tombstones, including for all parts of a Listening test.
 for(const word of folder.words)studyStorage.removeItem(prefix+word.id);
 studyStorage.setItem(marker,time);
}

export function deleteWord(id,afterSave){
 const word=existing(id);if(!word)return;
 modal('<h2 id="modal-title">So‘zni o‘chirasizmi?</h2><p><b lang="en">'+esc(word.term||word.word)+'</b> · '+esc(word.title)+'</p><div class="dialog-actions"><button class="plain" data-close autofocus>Bekor qilish</button><button class="danger" id="word-delete-confirm">O‘chirish</button></div>',d=>{
  $('#word-delete-confirm',d).onclick=()=>{
   try{studyStorage.removeItem(prefix+id);}catch{notify('So‘z o‘chirilmadi. Qayta urinib ko‘ring.');return;}
   rememberSource(word.pid);closeModal();afterSave?.();notify('So‘z o‘chirildi.');
  };
 });
}
function edit(entry,afterSave){
 const old=existing(entry.id);
 modal('<h2 id="modal-title">'+(old?'So‘zni tahrirlash':'So‘zni saqlash')+'</h2>'+
  '<p class="vocab-origin">'+esc(entry.title)+' · '+esc(sourceLabel(entry))+'</p><blockquote class="vocab-example" lang="en">'+quote(entry)+'</blockquote>'+
  '<form id="word-form"><label class="note-label" for="word-term">So‘z yoki ibora</label><input id="word-term" lang="en" required value="'+esc(old?.term||entry.word)+'"><label class="note-label" for="word-meaning">Siz yozgan ma’no</label><textarea id="word-meaning" rows="3" required placeholder="Bu gapda qanday ma’noda kelgan?">'+esc(old?.meaning||'')+'</textarea>'+
  '<div class="dialog-actions"><button type="button" data-close class="plain">Bekor qilish</button><button type="submit" class="primary">'+icon('bookmark',16)+' Saqlash</button></div></form>',d=>{
   const field=$('#word-meaning',d),term=$('#word-term',d);field.focus();term.oninput=()=>term.setCustomValidity('');
   field.oninput=()=>field.setCustomValidity('');
   $('#word-form',d).onsubmit=ev=>{
    ev.preventDefault();
    const meaning=field.value.trim();
    if(!meaning){field.setCustomValidity('Ma’nosini yozing.');field.reportValidity();return}
    if(!term.value.trim()){term.setCustomValidity('So‘z yoki iborani kiriting.');term.reportValidity();return;}
    if(old&&!existing(entry.id)){closeModal();afterSave?.();notify('Bu yozuv boshqa oynada o‘chirilgan.');return;}
    if(!writeWord({...entry,term:term.value.trim(),meaning,created:old?.created||Date.now(),updated:Date.now()}))return;
    rememberSource(entry.pid);
    closeModal();getSelection()?.removeAllRanges();afterSave?.();notify('Vocabulary bo‘limiga saqlandi.');
   };
  });
}

function findWord(p,afterSave){
 let matches=[];
 const title=p.source==='question'?'Savollardan so‘z tanlash':p.source==='transcript'?'Transkriptdan so‘z tanlash':'Passagedan so‘z tanlash';
 modal('<h2 id="modal-title">'+title+'</h2><p class="muted">'+esc(p.title)+'</p><label class="note-label">So‘z yoki ibora<input type="search" id="find-word" placeholder="Inglizcha so‘zni yozing" autocomplete="off"></label><div id="word-matches" class="word-matches" aria-live="polite"></div>',d=>{
  const input=$('#find-word',d),list=$('#word-matches',d);input.focus();
  input.oninput=()=>{
   matches=[];const term=input.value.trim();list.replaceChildren();
   if(!term)return;
   const pattern=new RegExp(term.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,'\\$&'),'giu');
   p.paragraphs.forEach((para,pi)=>{for(const hit of para.text.matchAll(pattern)){const e=entryFrom(p,pi,hit.index,hit.index+hit[0].length);if(e)matches.push(e)}});
   list.innerHTML=matches.length?matches.map((e,i)=>'<button type="button" data-match="'+i+'"><small>'+esc(sourceLabel(e))+'</small><span lang="en">'+quote(e)+'</span></button>').join(''):'<p>Bu matnda mos so‘z topilmadi.</p>';
  };
  list.onclick=e=>{const b=e.target.closest('[data-match]');if(b)edit(matches[+b.dataset.match],afterSave)};
 });
}
export function openWord(p,selection,afterSave){
 if(selection?.length===1){const s=selection[0],entry=entryFrom(p,s.pi,s.start,s.end);if(entry){edit(entry,afterSave);return}}
 findWord(p,afterSave);
}

export function selectedRanges(panel,selector='.pbody'){
 const sel=getSelection();
 if(!panel||!sel?.rangeCount||sel.isCollapsed)return [];
 const r=sel.getRangeAt(0);
 if(!panel.contains(r.startContainer)||!panel.contains(r.endContainer))return [];
 const spans=[];
 for(const el of all(selector,panel)){
  if(!r.intersectsNode(el))continue;
  let start=0,end=el.textContent.length;
  const sub=document.createRange();sub.selectNodeContents(el);
  if(el.contains(r.startContainer)){sub.setEnd(r.startContainer,r.startOffset);start=sub.toString().length}
  if(el.contains(r.endContainer)){sub.setEnd(r.endContainer,r.endOffset);end=sub.toString().length}
  if(end>start){
   const pi=Number(el.dataset.vpiece??el.parentElement.dataset.para),base=Number(el.dataset.voffset)||0;
   const prev=spans.at(-1);if(prev?.pi===pi)prev.end=base+end;
   else spans.push({pi,start:base+start,end:base+end});
  }
 }
 return spans;
}
export function positionBar(bar){
 const sel=getSelection();if(!bar||!sel?.rangeCount)return;
 const r=sel.getRangeAt(0).getBoundingClientRect();bar.hidden=false;
 const width=bar.offsetWidth,height=bar.offsetHeight;
 bar.style.left=Math.max(6,Math.min(innerWidth-width-6,r.left))+'px';
 const above=r.top-height-8,below=r.bottom+8;
 bar.style.top=Math.max(6,Math.min(innerHeight-height-6,below+height>innerHeight&&above>5?above:below))+'px';
}

export function decorateVocabulary(panel,p){
 if(!panel)return;
 const selector=p.source==='question'?'[data-vpiece]':'.pbody';
 for(const tag of all(selector+' span.vocab-term',panel))tag.replaceWith(document.createTextNode(tag.textContent));
 const saved=entries().filter(v=>v.pid===p.id&&(v.source||'passage')===(p.source||'passage'));if(!saved.length)return;
 for(const parent of all(selector,panel)){
  const pi=Number(parent.dataset.vpiece??parent.parentElement.dataset.para),para=p.paragraphs[pi];
  if(!para)continue;
  const anchor=blockKey(para.label||'',para.text);
  const terms=saved.filter(e=>(e.anchor?e.anchor===anchor:e.pi===pi)&&para.text.slice(e.start,e.end)===e.word);
  if(!terms.length)continue;
  const walk=document.createTreeWalker(parent,NodeFilter.SHOW_TEXT),nodes=[];
  while(walk.nextNode())nodes.push(walk.currentNode);
  let offset=Number(parent.dataset.voffset)||0;
  for(const node of nodes){
   const text=node.data,limit=offset+text.length;
   const hits=terms.filter(e=>e.start<limit&&e.end>offset);
   if(hits.length){
    const cuts=[...new Set([offset,limit,...hits.flatMap(e=>[Math.max(offset,e.start),Math.min(limit,e.end)])])].sort((a,b)=>a-b);
    const frag=document.createDocumentFragment();
    for(let i=1;i<cuts.length;i++){
     const l=cuts[i-1],r=cuts[i],hit=hits.find(e=>e.start<=l&&e.end>=r);
     const value=text.slice(l-offset,r-offset);
     if(hit){const tag=document.createElement('span');tag.className='vocab-term';tag.dataset.vocabId=hit.id;tag.title=hit.meaning;tag.textContent=value;frag.append(tag)}
     else frag.append(value);
    }
    node.replaceWith(frag);
   }
   offset=limit;
  }
 }
}
export function editSavedWord(id,afterSave){const entry=existing(id);if(entry)edit(entry,afterSave)}
