import {$,all,icon} from './common.js';
import {positionBar} from './vocabulary.js';

export function questionHighlights(form,getPart,getAttempt,save){
 let selection=null,existing=null;
 const bar=document.createElement('div');
 bar.className='word-float cdi-highlight-tools';bar.hidden=true;
 const button=document.createElement('button');bar.append(button);
 $('#listening-exam').append(bar);
 const hide=()=>{selection=null;existing=null;bar.hidden=true};
 const groupNumber=group=>Number($('h2',group).id.slice(6));
 function paint(){
  hide();
  for(const group of all('.cdi-group',form)){
   const marks=(getAttempt().marks||[]).filter(m=>m.pid===getPart().id&&m.group===groupNumber(group));
   for(const el of all('mark[data-listening-mark]',group))el.replaceWith(document.createTextNode(el.textContent));
   if(!marks.length)continue;
   const walker=document.createTreeWalker(group,NodeFilter.SHOW_TEXT),nodes=[];
   while(walker.nextNode())nodes.push(walker.currentNode);
   let pos=0;
   for(const node of nodes){
    const text=node.data,left=pos,right=left+text.length;pos=right;
    if(node.parentElement.closest('select,button'))continue;
    const hits=marks.filter(m=>m.start<right&&m.end>left);
    if(!hits.length)continue;
    const cuts=[...new Set([left,right,...hits.flatMap(m=>[Math.max(left,m.start),Math.min(right,m.end)])])].sort((a,b)=>a-b);
    const frag=document.createDocumentFragment();
    for(let i=1;i<cuts.length;i++){
     const offset=cuts[i-1],end=cuts[i],value=text.slice(offset-left,end-left);
     const m=hits.find(m=>m.start<=offset&&m.end>=end);
     if(!m){frag.append(value);continue}
     const tag=document.createElement('mark');tag.dataset.listeningMark=m.id;tag.textContent=value;frag.append(tag);
    }
    node.replaceWith(frag);
   }
  }
 }
 function capture(){
  if($('#modal').open)return;
  const sel=getSelection();
  if(!sel?.rangeCount||sel.isCollapsed){if(!existing&&!bar.contains(document.activeElement))hide();return}
  const r=sel.getRangeAt(0);
  const element=node=>node.nodeType===1?node:node.parentElement;
  const group=element(r.startContainer)?.closest('.cdi-group');
  if(!group||!form.contains(group)||!group.contains(r.endContainer)||!r.toString().trim()){hide();return}
  const before=document.createRange();before.selectNodeContents(group);before.setEnd(r.startContainer,r.startOffset);
  const start=before.toString().length;
  existing=null;selection={pid:getPart().id,group:groupNumber(group),start,end:start+r.toString().length};
  button.innerHTML=icon('mark',15)+' Highlight';positionBar(bar);
 }
 function showExisting(e){
  const m=e.target.closest('[data-listening-mark]');
  if(!m||!getSelection()?.isCollapsed)return;
  e.preventDefault();existing=m.dataset.listeningMark;selection=null;
  button.innerHTML=icon('mark',15)+' Remove highlight';bar.hidden=false;
  const rect=m.getBoundingClientRect();
  bar.style.left=Math.max(5,Math.min(innerWidth-bar.offsetWidth-5,rect.left))+'px';
  bar.style.top=Math.max(5,Math.min(innerHeight-bar.offsetHeight-5,rect.bottom+4))+'px';
 }
 bar.onpointerdown=e=>e.preventDefault();
 button.onclick=()=>{
  const old=existing,range=selection;
  if(!old&&!range)return;
  save(a=>{a.marks??=[];if(old)a.marks=a.marks.filter(m=>m.id!==old);else a.marks.push({...range,id:crypto.randomUUID()})});
  getSelection()?.removeAllRanges();paint();
 };
 function reset(e){if(!bar.contains(e.target))hide()}
 document.addEventListener('selectionchange',capture);
 form.addEventListener('click',showExisting);document.addEventListener('pointerdown',reset);
 const scroll=$('.cdi-scroll');scroll.addEventListener('scroll',hide);
 return {paint,close(){document.removeEventListener('selectionchange',capture);document.removeEventListener('pointerdown',reset);form.removeEventListener('click',showExisting);scroll.removeEventListener('scroll',hide);bar.remove()}};
}
