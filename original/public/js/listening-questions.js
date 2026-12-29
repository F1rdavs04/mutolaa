import {esc,icon} from './common.js';

const range=(first,last)=>first===last?first:first+'–'+last;
const spoken=q=>q.prompt.replace(/\s*\((?:\d+ of \d+|(?:first|second|third) (?:choice|answer))\)\s*$/i,'');
function gap(q,answers,readOnly){
 if(q.options)return '<span class="cdi-gap cdi-drop"><select id="la-answer-'+q.n+'" data-lq="'+q.n+'" aria-label="Question '+q.n+'" '+(readOnly?'disabled':'')+'><option value="">'+q.n+'</option>'+Object.keys(q.options).map(letter=>'<option value="'+esc(letter)+'" '+(answers[q.n]===letter?'selected':'')+'>'+esc(letter)+'</option>').join('')+'</select></span>';
 return '<span class="cdi-gap"><span class="gap-number" aria-hidden="true">'+q.n+'</span><input id="la-answer-'+q.n+'" data-lq="'+q.n+'" aria-label="Question '+q.n+'" type="text" placeholder="'+q.n+'" autocomplete="off" spellcheck="false" autocapitalize="off" value="'+esc(answers[q.n]||'')+'" '+(readOnly?'readonly':'')+'></span>';
}
function choiceRow(q,prompt,answers,readOnly){
 return '<fieldset class="cdi-field" data-question="'+q.n+'" '+(readOnly?'disabled':'')+'><legend><b>'+q.n+'</b> '+esc(prompt)+'</legend>'+Object.entries(q.options).map(([letter,label])=>
  '<label class="cdi-choice"><input type="radio" name="q-'+q.n+'" data-lq="'+q.n+'" value="'+esc(letter)+'" '+(answers[q.n]===letter?'checked':'')+'><strong>'+esc(letter)+'</strong><span>'+esc(label!==letter?label:'')+'</span></label>'
 ).join('')+'</fieldset>';
}
function poolRow(q,prompt,answers,readOnly){
 const selected=q.pool.map(n=>answers[n]).filter(Boolean);
 return '<fieldset class="cdi-field cdi-pool" data-question="'+q.n+'" '+(readOnly?'disabled':'')+'><legend><b>'+range(q.pool[0],q.pool.at(-1))+'</b> '+esc(prompt)+'</legend>'+
  Object.entries(q.options).map(([letter,label])=>'<label class="cdi-choice"><input type="checkbox" data-pool="'+q.n+'" value="'+esc(letter)+'" '+(selected.includes(letter)?'checked':'')+'><strong>'+esc(letter)+'</strong><span>'+esc(letter!==label?label:'')+'</span></label>').join('')+'</fieldset>';
}
function matching(q,prompt,bank,answers,readOnly){
 const options=Object.entries(q.options||bank);
 return '<div class="cdi-match" data-question="'+q.n+'"><label for="la-answer-'+q.n+'"><b>'+q.n+'</b> '+esc(prompt)+'</label><select id="la-answer-'+q.n+'" data-lq="'+q.n+'" '+(readOnly?'disabled':'')+'><option value="">—</option>'+
 options.map(([letter])=>'<option value="'+esc(letter)+'" '+(answers[q.n]===letter?'selected':'')+'>'+esc(letter)+'</option>').join('')+'</select></div>';
}
function groupBody(p,g,items,answers,readOnly){
 if(g.notes){
  const byNumber=new Map(items.map(q=>[q.n,q]));
  return '<div class="cdi-notes">'+g.notes.map(([kind,text])=>{
   const line=esc(text).replace(/\{\{(\d+)\}\}/g,(_,n)=>gap(byNumber.get(+n),answers,readOnly));
   return kind==='h'?'<h4>'+line+'</h4>':'<p class="cdi-note '+esc(kind)+'">'+line+'</p>';
  }).join('')+'</div>';
 }
 if(g.rows){
  const byNumber=new Map(items.map(q=>[q.n,q]));
  const cell=value=>esc(value).replace(/\{\{(\d+)\}\}/g,(_,n)=>gap(byNumber.get(+n),answers,readOnly));
  return '<div class="cdi-table-scroll" tabindex="0" aria-label="Question table"><table>'+(g.columns.some(Boolean)?'<thead><tr>'+g.columns.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead>':'')+'<tbody>'+g.rows.map(row=>'<tr>'+row.map(value=>'<td>'+cell(value)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 }
 return items.map(q=>{
  const prompt=g.fields?.[q.n]||spoken(q);
  if(q.pool)return q.n===q.pool[0]?poolRow(q,prompt,answers,readOnly):'';
  if(q.options){
   if(g.bank||Object.entries(q.options).every(([k,v])=>k===v))return matching(q,prompt,g.bank,answers,readOnly);
   return choiceRow(q,prompt,answers,readOnly);
  }
  const input=gap(q,answers,readOnly);
  const sentence=esc(prompt);
  return '<p class="cdi-complete" data-question="'+q.n+'">'+(/_{2,}/.test(sentence)?sentence.replace(/_{2,}/,()=>input):sentence+' '+input)+'</p>';
 }).join('');
}
export function listeningQuestions(p,answers,readOnly=false){
 return p.groups.map(g=>{
  const items=p.items.filter(q=>q.n>=g.from&&q.n<=g.to);
  const figure=g.figure,bank=g.bank&&!items[0].pool;
  const options=bank?'<div class="cdi-bank" aria-label="Answer options">'+Object.entries(g.bank).map(([key,text])=>'<div '+(readOnly?'':'draggable="true" data-letter="'+esc(key)+'"')+'><strong>'+esc(key)+'</strong><span>'+esc(text)+'</span></div>').join('')+'</div>':'';
  const art=figure?'<figure class="cdi-figure"><img src="'+esc(figure.src)+'" width="'+figure.width+'" height="'+figure.height+'" alt="'+esc(figure.alt)+'"><button type="button" class="cdi-zoom" data-enlarge="'+g.from+'">'+icon('full',15)+' Enlarge figure</button></figure>':'';
  const shared='<div class="cdi-context">'+(g.title&&g.title.toLowerCase()!==p.title.toLowerCase()?'<h3>'+esc(g.title)+'</h3>':'')+(g.context?'<p>'+esc(g.context)+'</p>':'')+'</div>';
  return '<section class="cdi-group" aria-labelledby="group-'+g.from+'"><h2 id="group-'+g.from+'">'+(g.from===g.to?'Question ':'Questions ')+range(g.from,g.to)+'</h2><p class="cdi-instruction">'+esc(g.instruction)+'</p>'+shared+'<div class="cdi-task'+(art||options?' with-support':'')+'">'+(art||options?'<aside class="cdi-support">'+art+options+'</aside>':'')+'<div class="cdi-response">'+groupBody(p,g,items,answers,readOnly)+'</div></div></section>';
 }).join('');
}
