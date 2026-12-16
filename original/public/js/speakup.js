import {$,all,esc,icon,formatTime,notify} from './common.js';
import {studyStorage,studyKey} from './profile-storage.js';
import {studyPrefixes} from './study-keys.js';
import {referencePanel} from './writing-layout.js';
import {mountSample} from './speaking-sample.js';
import {mountSpeakingAudio} from './speaking-audio.js';
import {watchProgress,questionReferences} from './speaking-tools.js';

const base='#speaking/speakup', recentKey='mutolaa.speakup-recent.1';
const titleFor=['','Introduction','Cue cards','Discussion'];
const pad=n=>String(n).padStart(2,'0');
const link=(t,i=0)=>base+'/'+t.id+'/'+(i+1);
const questionName=q=>(q.terms?'Savol ':'Mashq ')+Number(q.id.slice(-2));
const pdf=page=>`<a class="su-pdf" href="books/speakup.pdf#page=${page}" target="_blank" rel="noopener">${icon('sheets',17)} PDF · ${page}-sahifa</a>`;
function lastRead(){
 try{return studyStorage.getItem(recentKey)||''}catch{return ''}
}
function remember(q){
 try{studyStorage.setItem(recentKey,q.id)}catch{}
}
export function bookBanner(topics){
 const current=lastRead(),last=topics?.find(t=>t.questions.some(q=>q.id===current));
 const to=topics?(last?link(last,last.questions.findIndex(q=>q.id===current)):link(topics[0])):base;
 const label=topics?(last?'Davom etish':'Boshlash'):'Kitobni ochish';
 const h=topics?'h1':'h2';
 const desc=last?`Oxirgi mashq · ${pad(last.id)} &nbsp; ${esc(last.title)}`:
  topics?'89 ta mavzu va 503 ta savol. Javobingizni yozib oling va kitobdagi namuna bilan solishtiring.':
  '89 ta mavzu, namunaviy javoblar va o‘zbekcha izohli iboralar. Har bir savolga matn yozing yoki ovozingizni yozib oling.';
 return `<section class="su-banner">
  <div class="su-intro"><div class="su-overline">${icon('book',17)} IELTS Speaking · Parts 1–3</div>
  <${h} lang="en">SpeakUp<span>.</span></${h}><p>${desc}</p>
  <div class="su-actions"><a class="su-open" href="${to}">${icon(topics?'mic':'book',18)} ${label}</a></div></div>
  <a class="su-art" href="${to}" tabindex="-1" aria-hidden="true">
   <svg viewBox="0 0 470 200" fill="none" aria-hidden="true">${Array.from({length:12},(_,j)=>`<path d="M0 ${90+j*4} C 104 ${15-j*5}, 180 ${267-j*10}, 324 ${86-j*3} S 431 ${122-j*6}, 490 ${100+j*4}" stroke="currentColor" stroke-width="1.3"/>`).join('')}</svg>
   <span class="su-cover"><img src="assets/speakup-cover.png" alt="" width="410" height="580"></span>
  </a></section>`;
}
const normalized=text=>String(text).toLowerCase().replace(/[’‘'ʼʻ\p{Pd}]/gu,'').replace(/\s+/g,' ').trim();
const state={part:0,query:'',offset:0};
function contents(shell,topics){
 const abort=new AbortController();
 document.title='SpeakUp · Speaking · Mutolaa';
 $('#app').innerHTML=shell('speaking',`<div class="sp-library su-library">
  <nav class="su-nav"><a href="#speaking">${icon('mic',17)} Speaking</a><span>SpeakUp</span></nav>
  ${bookBanner(topics)}
  <div class="su-index-title"><h2>Mundarija</h2><span class="su-total" role="status"></span></div>
  <div class="su-tools"><nav aria-label="Kitob qismlari">${[0,1,2,3].map(n=>`<button type="button" data-filter="${n}" aria-pressed="${state.part===n}">${n?'Part '+n:'Barchasi'}</button>`).join('')}</nav>
  <label class="su-search">${icon('search',18)}<input type="search" maxlength="100" placeholder="Mavzu, savol yoki ibora" aria-label="Mavzu, savol yoki ibora qidirish"></label></div>
  <p data-progress-issue role="status" class="sp-feedback"></p>
  <div class="su-toc"></div></div>`);
 const host=$('.su-library'),input=$('.su-search input',host),list=$('.su-toc',host);
 const byTopic=topics.map(t=>({t,title:normalized(pad(t.id)+' '+t.title),
  corpus:t.questions.map(q=>normalized([q.text,...q.cues||[],...(q.terms?.flat()||t.bank)].join(' ')))}));
 let done=new Set();
 function paint(){
  const query=normalized(input.value);
  let output='';
  for(const part of [1,2,3]){
   if(state.part && part!==state.part)continue;
   let rows='';
   for(const {t,title,corpus} of byTopic){
    if(t.part!==part)continue;
    const i=!query||title.includes(query)?0:corpus.findIndex(s=>s.includes(query));
    if(i<0)continue;
    const count=t.questions.filter(q=>done.has(q.id)).length,total=t.questions.length;
    const status=count?count+' / '+total+' ta javob':total+' ta savol';
    rows+=`<a class="su-topic" href="${link(t,i)}" data-topic="${t.id}">
      <span class="su-number">${pad(t.id)}</span><span><strong lang="en">${esc(t.title)}</strong><small>${status} · ${t.page}-sahifa</small></span>
      <span class="su-ring" style="--su-progress:${Math.round(100*count/total)}%">${count===total?icon('check',14):''}</span></a>`;
   }
   if(rows)output+=`<section><h3>Part ${part}<span>${titleFor[part]}</span></h3><div class="su-rows">${rows}</div></section>`;
  }
  list.innerHTML=output||'<div class="su-empty" role="status"><p>Bu qismda mos mavzu topilmadi.</p><button type="button" class="plain">Qidiruvni tozalash</button></div>';
  const clear=$('.su-empty button',list);
  if(clear)clear.onclick=()=>{state.query=input.value='';paint();input.focus()};
 }
 input.value=state.query;
 input.oninput=()=>{state.query=input.value;paint()};
 all('[data-filter]',host).forEach(b=>b.onclick=()=>{
  state.part=Number(b.dataset.filter);
  all('[data-filter]',host).forEach(btn=>btn.setAttribute('aria-pressed',String(btn===b)));
  paint();
 });
 list.onclick=e=>{if(e.target.closest('a'))state.offset=window.scrollY};
 paint();
 if(state.offset){window.scrollTo(0,state.offset);state.offset=0}
 watchProgress($('[data-progress-issue]',host),abort.signal,ids=>{
  done=ids;
  const qs=topics.flatMap(t=>t.questions);
  $('.su-total',host).textContent=qs.filter(q=>done.has(q.id)).length+' / '+qs.length+' ta ovozli javob';
  const focus=document.activeElement?.closest('[data-topic]')?.dataset.topic;
  paint();if(focus)$('[data-topic="'+focus+'"]',host)?.focus({preventScroll:true});
 });
 return ()=>abort.abort();
}

function model(q){
 let text='',at=0;
 for(const [a,b] of q.marks){
  text+=esc(q.answer.slice(at,a))+'<mark>'+esc(q.answer.slice(a,b))+'</mark>';at=b;
 }
 text+=esc(q.answer.slice(at));
 return `<details class="su-model" ${q.terms?'open':''}>
  <summary>${icon('book',18)} Namunaviy javob</summary>
  <div lang="en">${text.split('\n\n').map(line=>'<p>'+line+'</p>').join('')}</div></details>`;
}
function vocabulary(terms){
 return `<section class="su-gloss"><h2>${icon('bookmark',18)} Kitob lug‘ati <small>${terms.length} ta ibora</small></h2><dl>${terms.map(([term,en,uz],i)=>`
 <div class="su-term"><dt lang="en">${esc(term)}</dt><dd><span>${esc(uz)}</span><span lang="en">${esc(en)}</span></dd>
 <dd class="su-keep"><button type="button" data-save-term="${i}" aria-label="${esc(term)} · Lug‘atga qo‘shish" title="Lug‘atga qo‘shish">${icon('bookmark',17)}</button>
 <button type="button" data-save-chunk="${i}" aria-label="${esc(term)} · Chunklarga qo‘shish" title="Chunklarga qo‘shish">${icon('stack',17)}</button></dd></div>`).join('')}</dl></section>`;
}
function prepTimer(host,signal){
 const stage=$('[data-prep]',host);if(!stage)return;
 let timer=0,remaining=60000,deadline;
 const start=$('button',stage),time=$('time',stage);
 function stop(){clearInterval(timer);timer=0}
 function tick(){
  remaining=Math.max(0,deadline-Date.now());
  time.textContent=formatTime(Math.ceil(remaining/1000));
  if(!remaining){stop();start.textContent='Qayta boshlash';notify('Tayyorgarlik tugadi. Endi gapiring.')}
 }
 start.onclick=()=>{
  if(timer){tick();stop();if(remaining)start.textContent='Davom etish';return}
  deadline=Date.now()+(remaining||60000);
  start.textContent='Pauza';timer=setInterval(tick,200);tick();
 };
 $('[data-reset]',stage).onclick=()=>{stop();remaining=60000;time.textContent='01:00';start.textContent='Tayyorlanish'};
 signal.addEventListener('abort',stop,{once:true});
}
function writingAid(topic,q){
 return `<div class="su aid">
  ${topic.part===2?`<div data-prep>${icon('timer',18)} <time>01:00</time><button type="button">Tayyorlanish</button><button type="button" data-reset aria-label="Taymerni tiklash">${icon('redo',17)}</button></div>`:''}
  ${q.terms?'':`<div class="su-bank"><h3>Iboralar <small data-used></small></h3>
  <div>${topic.bank.map((t,i)=>`<label><input type="checkbox" value="${i}"><span lang="en">${esc(t)}</span></label>`).join('')}</div></div>`}
  <details class="su-notes" ${!q.terms||topic.part===2?'open':''}><summary>${icon('notes',17)} Qaydlarim</summary>
  <textarea aria-label="Shu savol uchun qaydlar" maxlength="4000" rows="3" placeholder="Tayanch so‘zlar, misollar, fikrlar…"></textarea></details></div>`;
}
function notes(host,q,signal){
 const key=studyPrefixes[6]+q.id,field=$('.su-notes textarea',host),boxes=all('.su-bank input',host);
 function count(){
  const status=$('[data-used]',host);if(status)status.textContent=boxes.filter(x=>x.checked).length+' / '+boxes.length+' ishlatildi';
 }
 function read(){
  let state;
  try{state=JSON.parse(studyStorage.getItem(key))}catch{}
  field.value=state?.notes||'';
  boxes.forEach((box,i)=>box.checked=Boolean(state?.used?.includes(i)));
  count();
 }
 function save(){
  const used=boxes.filter(b=>b.checked).map(b=>Number(b.value));
  try{
   if(!used.length&&!field.value)studyStorage.removeItem(key);
   else studyStorage.setItem(key,JSON.stringify({notes:field.value,used}));
  }catch{notify('Qaydni saqlab bo‘lmadi. Brauzer xotirasini tekshiring.')}
  count();
 }
 read();field.oninput=save;boxes.forEach(b=>b.onchange=save);
 window.addEventListener('storage',e=>{if(studyKey(e.key)===key)read()},{signal});
}
function room(shell,topics,t,at){
 const abort=new AbortController(),signal=abort.signal,q=t.questions[at];
 const other=topics[t.id],previous=topics[t.id-2],practice=!q.terms;
 const prev=at?link(t,at-1):previous?link(previous,previous.questions.length-1):'';
 const next=at+1<t.questions.length?link(t,at+1):other?link(other):'';
 const allTerms=t.questions.flatMap(x=>x.terms||[]);
 const terms=q.terms||t.bank.map(item=>allTerms.find(e=>e[0].toLowerCase()===item.toLowerCase())).filter(Boolean);
 const jumps=type=>t.questions.map((x,i)=>Boolean(x.terms)===type?
  `<a data-question="${x.id}" aria-label="${questionName(x)}" title="${esc(x.text)}" href="${link(t,i)}" ${x===q?'aria-current="page"':''}>${Number(x.id.slice(-2))}</a>`:'').join('');
 const panel=(kind,title,art)=>referencePanel(kind,title,art,{words:false,chunks:false});
 document.title=`${t.title} · ${questionName(q)} · SpeakUp`;
 $('#app').innerHTML=shell('speaking',`<div class="sp-room su-room">
 <nav class="su-nav"><a href="#speaking">${icon('mic',17)} Speaking</a><a href="${base}">SpeakUp</a><span>Part ${t.part}</span>${pdf(q.page)}</nav>
 <div class="su-head"><h1 lang="en"><span>${pad(t.id)}</span>${esc(t.title)}</h1><a href="${base}">${icon('grid',16)} Mundarija</a></div>
 <div class="su-layout">
  <aside class="sp-picker su-picker">
    <div><h2>Savollar</h2><div class="sp-question-grid">${jumps(true)}</div></div>
    <div><h2>Mustaqil mashq</h2><div class="sp-question-grid">${jumps(false)}</div></div>
    <small data-count></small><p data-progress-issue class="sp-feedback" role="status"></p>
  </aside>
  <div class="sp-main su-body">
   <section class="sp-prompt">
    <div class="sp-question-label"><span>${questionName(q)} · ${titleFor[t.part]}</span><span>${at+1} / ${t.questions.length}</span></div>
    <h2 lang="en">${esc(q.text)}</h2>
    ${q.cues?`<p class="sp-cue-intro" lang="en">You should say</p><ul lang="en">${q.cues.map(c=>'<li>'+esc(c)+'</li>').join('')}</ul>`:''}
    ${practice?`<p lang="en" class="su-instruction">${esc(t.instruction)}</p>`:''}
    ${writingAid(t,q)}
    <nav class="su-step" aria-label="Savolni almashtirish">
     ${prev?`<a href="${prev}">${at?'Oldingi savol':'Oldingi mavzu'}</a>`:''}
     <a href="${next||base}">${!next?'Mundarijaga qaytish':at===t.questions.length-1?'Keyingi mavzu':q.terms&&!t.questions[at+1].terms?'Mashqqa o‘tish':'Keyingi savol'}</a>
    </nav>
   </section>
   <section class="sp-audio" data-audio aria-label="Audio javob"></section>
   <section class="sp-sample" aria-label="Matnli javob" data-sample></section>
   ${model(q)}
   ${terms.length?vocabulary(terms):''}
  </div>
  <aside class="sp-refs su-refs"><h2>Shaxsiy daftar</h2>
    ${panel('words','Lug‘atim','bookmark')+panel('chunks','Chunklar','stack')}
  </aside>
 </div></div>`);
 const host=$('.su-room'),refs=questionReferences($('.sp-refs',host),q.id,signal);
 for(const b of all('.su-keep button',host)){
  b.onclick=()=>{
   const kind=b.hasAttribute('data-save-term')?'words':'chunks';
   const entry=terms[Number(b.dataset.saveTerm??b.dataset.saveChunk)];
   const [term,,meaning]=entry;
   // Inflected terms such as “took a gap year” have a source sentence in the book.
   const source=t.questions.find(item=>item.terms?.includes(entry));
   const span=source.examples[source.terms.indexOf(entry)];
   const context=span==='prompt'?source.text:span?source.answer.slice(...span):'';
   const sentence=q.answer.split(/(?<=[.!?])\s+/).find(line=>line.toLowerCase().includes(term.toLowerCase()));
   refs.add(kind,{term,meaning,example:sentence||context});
  };
 }
 prepTimer(host,signal);notes(host,q,signal);
 const refresh=watchProgress($('[data-progress-issue]',host),signal,done=>{
  $('[data-count]',host).textContent=t.questions.filter(x=>done.has(x.id)).length+' / '+t.questions.length+' ta ovozli javob';
  all('[data-question]',host).forEach((a,i)=>{
   const ok=done.has(a.dataset.question);
   a.classList.toggle('answered',ok);
   a.setAttribute('aria-label',questionName(t.questions[i])+(ok?', javob yozilgan':''));
  });
 });
 mountSpeakingAudio($('[data-audio]',host),q.id,signal,refresh);
 mountSample(host,q.id,signal);
 remember(q);
 return ()=>abort.abort();
}
export function speakUpPage(shell,topics,segments){
 if(!segments.length)return contents(shell,topics);
 const [number,item='1']=segments;
 const topic=topics.find(t=>String(t.id)===number),at=Number(item)-1;
 if(!topic||segments.length>2||!Number.isInteger(at)||!topic.questions[at]){location.replace(base);return}
 return room(shell,topics,topic,at);
}
