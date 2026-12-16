import {$,esc,icon,notify} from './common.js';
import {studyStorage} from './profile-storage.js';
import {transcriptPrefix} from './vocab-sources.js';
import {decorateVocabulary,editSavedWord,openWord,positionBar,selectedRanges} from './vocabulary.js';

export const wordButton=(title='Vocabulary')=>'<button type="button" class="plain source-word" data-vocab-picker>'+icon('bookmark',16)+' '+esc(title)+'</button>';
const ignored='button,select,option,input,textarea,script,style,[data-vocab-ignore],.gap-number,.q-number';
const blockSelector='[data-word-question],.tf-question-text,.multi-choice-option,label:not(.inline-gap):not(.gap),li,td,th,p,legend,h3,h4,.q-instruction,[data-item],.q-group';

function questionLabel(el) {
  const explicit=el.closest('[data-word-question]')?.dataset.wordQuestion;
  if(explicit)return explicit==='intro'?'Savol ko‘rsatmasi':explicit+'-savol';
  const numbered=el.closest('[data-item]')||el.querySelector('[data-item],[data-n]')||el.closest('tr')?.querySelector('[data-n]');
  const n=numbered?.dataset.item||numbered?.dataset.n;
  if(n)return n+'-savol';
  const heading=el.closest('.q-group')?.querySelector('.q-group-header,h3')?.textContent.trim();
  return heading||'Savol matni';
}

// Index the displayed wording without replacing answer controls or their event handlers.
export function questionSource(panel,p,onlyMarked=false) {
  const groups=new Map(),walker=document.createTreeWalker(panel,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);
  function groupFor(owner) {
    if(!groups.has(owner))groups.set(owner,{text:'',label:questionLabel(owner),pieces:[]});
    return groups.get(owner);
  }
  while(walker.nextNode()){
    const node=walker.currentNode,element=node.nodeType===Node.ELEMENT_NODE?node:node.parentElement;
    if(onlyMarked&&!element.closest('[data-word-question]'))continue;
    if(node.nodeType===Node.ELEMENT_NODE){
      if(!element.matches('input[type=text][data-n],select[data-n]'))continue;
      const owner=element.parentElement.closest('li,td,p,[data-word-question]')||element.closest('[data-item]');
      if(owner&&panel.contains(owner))groupFor(owner).text+='___';
      continue;
    }
    if(element.closest(ignored))continue;
    const owner=element.closest(blockSelector);
    if(!owner||!panel.contains(owner)||(!node.data.trim()&&element===panel))continue;
    const group=groupFor(owner);
    group.pieces.push({node,offset:group.text.length});
    group.text+=node.data;
  }
  const paragraphs=[];
  for(const {text,label,pieces} of groups.values()){
    if(!/\p{L}/u.test(text))continue;
    const i=paragraphs.length;
    paragraphs.push({text,label});
    for(const {node,offset} of pieces){
      const span=document.createElement('span');
      span.dataset.vpiece=i;span.dataset.voffset=offset;node.replaceWith(span);span.append(node);
    }
  }
  if(!onlyMarked)for(const select of panel.querySelectorAll('select[data-n]')){
    for(const option of select.options){
      const text=option.textContent.trim();
      if(option.value&&text.length>1&&/\p{L}/u.test(text))paragraphs.push({text,label:select.dataset.n+'-savol'});
    }
  }
  return {id:p.id,title:p.title,part:p.part,skill:'reading',source:'question',paragraphs};
}

export function bindWordSource(panel,button,source,onSaved) {
  if(!panel||!button||!source.paragraphs.length){if(button)button.hidden=true;return ()=>{};}
  const bar=document.createElement('div');bar.className='word-float';bar.hidden=true;
  bar.innerHTML='<button type="button">'+icon('bookmark',16)+' Vocabulary</button>';document.body.append(bar);
  const selector=source.source==='question'?'[data-vpiece]':'.pbody';
  const refresh=()=>decorateVocabulary(panel,source);
  const changed=()=>{if(panel.isConnected)refresh();onSaved?.();};
  let last=[];
  function capture(){
    if(!panel.isConnected||$('#modal')?.open){bar.hidden=true;return;}
    last=selectedRanges(panel,selector);
    if(last.length===1)positionBar(bar);else bar.hidden=true;
  }
  function pick(ranges){bar.hidden=true;openWord(source,ranges,changed);}
  const keep=e=>e.preventDefault();
  const fromButton=()=>pick(selectedRanges(panel,selector));
  const fromBar=()=>pick(last);
  function openSaved(e){
    if(e.target.closest('label')&&!getSelection()?.isCollapsed&&selectedRanges(panel,selector).length){e.preventDefault();return;}
    const t=e.target.closest('[data-vocab-id]');
    if(t&&t.closest(selector)&&getSelection()?.isCollapsed){e.preventDefault();e.stopPropagation();editSavedWord(t.dataset.vocabId,changed);}
  }
  refresh();
  button.addEventListener('pointerdown',keep);button.addEventListener('click',fromButton);
  bar.onpointerdown=keep;bar.onclick=fromBar;panel.addEventListener('click',openSaved);
  document.addEventListener('selectionchange',capture);document.addEventListener('scroll',capture,true);
  return ()=>{
    bar.remove();button.removeEventListener('pointerdown',keep);button.removeEventListener('click',fromButton);
    panel.removeEventListener('click',openSaved);document.removeEventListener('selectionchange',capture);document.removeEventListener('scroll',capture,true);
  };
}

export function transcriptSource(p,text) {
  const blocks=String(text||'').replace(/\r\n?/g,'\n').split(/\n[ \t]*\n+|\n(?=[A-Za-z][A-Za-z0-9 .’'-]{0,28}:\s)/);
  const paragraphs=blocks.map(s=>s.replace(/[^\S\n]*\n[^\S\n]*/g,' ').trim()).filter(Boolean).map(text=>({text,label:''}));
  return {id:p.id,title:p.title,part:p.part,skill:'listening',source:'transcript',paragraphs};
}
export const sourceTextHtml=source=>source.paragraphs.map((v,i)=>'<p data-para="'+i+'"><span class="pbody">'+esc(v.text)+'</span></p>').join('');

export function mountTranscript(host,p,original,{expanded=false,attach,onSaved}={}) {
  let release=()=>{},personal='';
  if(!original&&!attach)try{personal=studyStorage.getItem(transcriptPrefix+p.id)||'';}catch{}
  function paint(open,editing=false){
    release();
    const source=transcriptSource(p,original||personal);
    const hasText=source.paragraphs.length>0;
    host.innerHTML='<details class="vocab-script" '+(open?'open':'')+'><summary>Part '+p.part+' · Transkript</summary><div class="script-interior">'+
      (hasText&&!editing?'<div class="script-tools">'+wordButton('Transkriptdan so‘z olish')+(!original&&!attach?'<button type="button" class="cam-small-link" data-script-edit>Transkriptni tahrirlash</button>':'')+'</div><div class="script-text" lang="en">'+sourceTextHtml(source)+'</div>':
        attach?'<p>Bu qismga transkript ulanmagan.</p><button type="button" class="plain" data-attach-script>Transkript ulash</button>':
        '<form data-script-form><label>O‘z transkriptingizni kiriting<textarea rows="5" required lang="en" placeholder="Shu qismning inglizcha matni">'+esc(personal)+'</textarea></label><button class="plain" type="submit">Transkriptni saqlash</button></form>')+'</div></details>';
    const body=$('.script-text',host);
    if(body)release=bindWordSource(body,$('[data-vocab-picker]',host),source,onSaved);
    const edit=$('[data-script-edit]',host);if(edit)edit.onclick=()=>paint(true,true);
    const add=$('[data-attach-script]',host);if(add)add.onclick=attach;
    const form=$('[data-script-form]',host);
    if(form)form.onsubmit=e=>{
      e.preventDefault();const field=$('textarea',form),text=field.value.trim();
      if(!text){field.focus();return;}
      try{studyStorage.setItem(transcriptPrefix+p.id,text);}catch{notify('Transkript saqlanmadi. Brauzerdagi bo‘sh joyni tekshiring.');return;}
      personal=text;paint(true);notify('Transkript saqlandi.');
    };
  }
  paint(expanded);return ()=>release();
}
