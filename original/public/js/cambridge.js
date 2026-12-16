import {$,all,esc,icon,jump,notify} from './common.js';
import {begin,records} from './store.js';
import {bookName,bookPath,bookSources,sections,validBook,segments,readingMinutes,partLabel,passageFrom} from './cambridge-model.js';
import {loadMaterials,materialDialog,mountAudio} from './cambridge-materials.js';
import {passageBody} from './exam.js';
import {bindWordSource,mountTranscript} from './vocab-capture.js';
import {camSourceId,rememberSource} from './vocab-sources.js';

const icons={reading:'book',listening:'headphones',full:'sheets'};
const desc={reading:'Passage 1, 2, 3 yoki to‘liq Reading.',listening:'Part 1–4 yoki to‘liq Listening.',full:'Avval Listening, so‘ng Reading. Jami 80 savol.'};
function trail(book,test) {
  const items=['<a href="#cambridge">Cambridge</a>'];
  if(book)items.push('<a href="#cambridge/'+book+'">Cambridge '+book+'</a>');
  if(test)items.push('<a href="#'+bookPath(book,test)+'">Test '+test+'</a>');
  return '<nav class="cam-trail" aria-label="Cambridge sahifalari">'+items.join('<span aria-hidden="true">/</span>')+'</nav>';
}
function publisher(c) {
  const link=(url,label)=>'<a class="cam-source-link" href="'+url+'" target="_blank" rel="noopener noreferrer">'+label+' ↗</a>';
  const links=[link(bookSources[c.book],'Cambridge '+c.book+' · kitob haqida')];
  if(c.book===19&&c.test===1)links.push(link('https://assets.cambridge.org/97810094/54735/excerpt/9781009454735_excerpt.pdf','Rasmiy namuna · Listening va Passage 1'));
  if(c.book>=19)links.push(link('https://www.cambridgeone.org/','Cambridge One'));
  return '<div class="cam-source-links">'+links.join('')+'</div>';
}
function cataloguePage(titles,shell) {
  document.title='Cambridge 15–21 · IELTS Listening and Reading';
  const rows=Object.entries(titles).map(([book,tests])=>{
    const links=tests.map((_,i)=>'<a href="#'+bookPath(book,i+1)+'" aria-label="Cambridge '+book+' · Test '+(i+1)+'">Test '+(i+1)+'<span aria-hidden="true">›</span></a>').join('');
    return '<tr><th scope="row"><a class="cam-book-name" href="#cambridge/'+book+'"><span class="cam-book-icon" aria-hidden="true">'+icon('book',19)+'</span>Cambridge '+book+'</a></th><td><div class="cam-test-links">'+links+'</div></td></tr>';
  }).join('');
  $('#app').innerHTML=shell('cambridge','<section class="cam-hero"><div><p class="cam-eyebrow">IELTS Academic · 15–21</p><h1>Cambridge materiallari</h1><p>Kitobni oching yoki jadvaldan testni tanlang.</p></div><img src="assets/reading-illustration.webp" alt=""></section>'+
    '<div class="cam-table-wrap"><table class="cam-book-table"><caption class="sr-only">Cambridge IELTS Academic kitoblari va testlari</caption><thead><tr><th scope="col">Kitob</th><th scope="col">Testlar</th></tr></thead><tbody>'+rows+'</tbody></table></div>');
}
function bookPage(book,tests,shell) {
  document.title='Cambridge '+book+' · IELTS Listening and Reading';
  const list=tests.map((t,i)=>'<a href="#'+bookPath(book,i+1)+'"><strong>Test '+(i+1)+'</strong><span lang="en">'+esc(t.reading[0])+'</span><span aria-hidden="true">→</span></a>').join('');
  $('#app').innerHTML=shell('cambridge',trail()+'<div class="cam-title"><h1>Cambridge '+book+'</h1>'+publisher({book})+'</div><div class="cam-test-list">'+list+'</div>');
}
function testPage(c,shell) {
  $('#app').innerHTML=shell('cambridge',trail(c.book)+'<div class="cam-title"><h1>'+bookName(c.book,c.test)+'</h1>'+publisher(c)+'</div>'+
    '<div class="cam-cards">'+Object.keys(sections).map(k=>'<a class="cam-card '+k+'" href="#'+bookPath(c.book,c.test,k)+'"><span class="cam-icon">'+icon(icons[k],26)+'</span><h2>'+sections[k]+'</h2><p>'+desc[k]+'</p><span class="cam-card-link">Ochish <span aria-hidden="true">→</span></span></a>').join('')+'</div>'+
    '<div class="cam-guidance"><p>Javoblarni kitobingiz bilan kiriting yoki matn, savollar, audio va kalitni profilingizga ulang.</p></div>');
}
function titleOf(c,s,titles){return titles[s.skill][s.part-1];}
function focusPage(owner,c,titles,materials,shell) {
  const slots=segments(c.kind,c.part);
  let idx=0,stopAudio=()=>{},releaseWords=()=>{};
  const host=$('#app');
  function paint(autoplay=false) {
    stopAudio();releaseWords();const s=slots[idx],m=materials[s.id]||{},reading=s.skill==='reading';
    const meta={id:camSourceId(c,s),title:titleOf(c,s,titles),part:s.part};rememberSource(meta.id);
    document.title=(reading?'Savollarsiz o‘qish':'Faqat tinglash')+' · '+bookName(c.book,c.test);
    host.innerHTML=shell('cambridge','<div class="cam-page-top"><a class="back-link" href="#'+bookPath(c.book,c.test,c.kind)+'/'+c.part+'">‹ Mashq rejimlari</a><p>'+bookName(c.book,c.test)+'</p></div>'+
      '<section class="cam-focus"><div class="cam-focus-head"><div><p class="cam-eyebrow">'+(reading?'Savollarsiz o‘qish':'Faqat tinglash')+' · '+partLabel(s.skill,s.part)+'</p><h1>'+esc(titleOf(c,s,titles))+'</h1></div><button class="plain" id="cam-attach">Material ulash</button></div>'+
      (slots.length>1?'<nav class="cam-pills cam-part-pills" aria-label="Qismlar">'+slots.map((v,i)=>'<button data-page="'+i+'" aria-pressed="'+(i===idx)+'">'+partLabel(v.skill,v.part)+'</button>').join('')+'</nav>':'')+
      (!reading&&m.audio?'<audio id="cam-player" aria-label="Listening audiosi" controls controlslist="noplaybackrate" preload="metadata"></audio>':'')+
      (reading&&m.text?'<button class="plain" id="cam-word">'+icon('bookmark',16)+' Vocabulary</button><div class="cam-text" id="cam-source"></div>':
        (!reading&&!m.audio?'<p class="cam-missing">Shu part audiosini «Material ulash» orqali tanlang yoki kitobingizdagi yozuvni tinglang.</p>':'')+
        (!reading?'<div id="cam-transcript"></div>':'')+
        (reading?'<p class="cam-missing">Bu passage matni hali ulanmagan. «Material ulash» orqali matnni kiriting yoki kitobingizdan o‘qing.</p>':''))+'</section>');
    $('#cam-attach').onclick=()=>materialDialog(owner,c,s,materials,()=>paint());
    all('[data-page]',host).forEach(b=>b.onclick=()=>{idx=Number(b.dataset.page);paint();});
    if(reading&&m.text){
      const p=passageFrom(c,s,m,titles),panel=$('#cam-source');panel.innerHTML=passageBody({...p,title:''});
      releaseWords=bindWordSource(panel,$('#cam-word'),p);
    }else if(!reading){
      releaseWords=mountTranscript($('#cam-transcript'),meta,m.text,{attach:()=>materialDialog(owner,c,s,materials,()=>paint())});
    }
    const player=$('#cam-player');
    stopAudio=mountAudio(player,m,()=>{if(idx+1<slots.length){idx++;paint(true);}});
    if(autoplay&&player)player.play().catch(()=>{});
  }
  paint();return ()=>{releaseWords();stopAudio();};
}
function optionsPage(owner,c,titles,materials,shell,storageError,preferredMode) {
  const allSlots=segments(c.kind), selected=segments(c.kind,c.part);
  const unit='cambridge-'+c.book+'-'+c.test+'-'+c.kind+'-'+c.part;
  const labelPart=s=>esc(titleOf(c,s,titles));
  const count=selected.reduce((n,s)=>n+s.last-s.first+1,0);
  const readingLimit=readingMinutes(c.part);
  const materialAction=s=>Object.values(materials[s.id]||{}).some(Boolean)?'Materialni tahrirlash':'Material ulash';
  const materialRows=selected.map(s=>'<div class="cam-material-row"><div><b>'+partLabel(s.skill,s.part)+'</b><span>'+esc(titleOf(c,s,titles))+'</span></div><button class="plain" data-attach="'+s.id+'">'+materialAction(s)+'</button></div>').join('');
  const available=records().filter(a=>!a.finished&&a.unit===unit);
  const modes=c.kind==='listening'?{audio:'Audio bilan ishlash',focus:'Faqat tinglash'}:
    c.kind==='full'?{timed:'Reading · 60 daqiqa',untimed:'Reading · vaqtsiz'}:
    {timed:'Vaqtli · '+readingLimit+' daqiqa',untimed:'Vaqtsiz',focus:'Savollarsiz o‘qish'};
  const preferred=preferredMode||available[0]?.cambridge?.mode;
  const defaultMode=Object.hasOwn(modes,preferred)?preferred:Object.keys(modes)[0];
  const current=bookPath(c.book,c.test,c.kind);
  let mode=defaultMode;
  $('#app').innerHTML=shell('cambridge',trail(c.book,c.test)+'<div class="cam-title"><h1>'+sections[c.kind]+'</h1>'+publisher(c)+'</div>'+
    '<div class="cam-setup"><section class="cam-choose"><h2>'+(c.kind==='full'?'Test tartibi':'Qaysi qismni ishlaysiz?')+'</h2>'+
    (c.kind==='full'?'<div class="cam-order"><p><b>1. Listening</b><span>4 qism · 40 savol · audio tempida</span></p><p><b>2. Reading</b><span>3 passage · 40 savol</span></p></div>':
      '<div class="cam-slots"><a href="#'+current+'/0" '+(!c.part?'aria-current="true"':'')+'><b>Hammasini ishlash</b><span>'+allSlots.length+' qism · 40 savol</span></a>'+allSlots.map(s=>'<a href="#'+current+'/'+s.part+'" '+(s.part===c.part?'aria-current="true"':'')+'><b>'+partLabel(s.skill,s.part)+'</b><span>'+labelPart(s)+'</span></a>').join('')+'</div>')+
    '</section><section class="cam-start"><h2>Mashq rejimi</h2><fieldset class="cam-modes"><legend class="sr-only">Mashq rejimi</legend>'+Object.entries(modes).map(([k,name])=>'<label><input type="radio" name="cam-mode" value="'+k+'" '+(k===defaultMode?'checked':'')+'><span>'+name+'</span></label>').join('')+'</fieldset>'+
    '<p id="cam-hint"></p><button class="primary" id="cam-begin"></button></section></div>'+
    '<details class="cam-attachments"><summary>Matn, audio va kalitlarni ulash</summary><p>O‘z nusxangizdagi materiallarni mos qismga saqlang. Javob kaliti ulangan savollar avtomatik tekshiriladi.</p>'+materialRows+'</details>'+
    (storageError?'<p class="cam-missing">Profilga ulangan materiallar yuklanmadi. Javob varag‘ini kitob bilan ishlatishingiz mumkin.</p>':''));
  const start=$('#cam-begin'),hint=$('#cam-hint');
  function refresh() {
    const focus=mode==='focus',draft=available.find(a=>a.cambridge.mode===mode);
    start.textContent=focus?(c.kind==='reading'?'O‘qishni boshlash':'Tinglashni boshlash'):draft?'Davom etish':'Boshlash';
    hint.textContent=focus?(c.kind==='listening'?'Faqat tanlangan yozuvni tinglaysiz.':'Passage matnini savollarsiz o‘qiysiz.'):
      count+' ta savol. '+(c.kind==='full'?'Oxirgi audio tugagach Reading ochiladi.':c.kind==='listening'?'Yozuvni tinglab javob bering.':mode==='timed'?'Vaqt tugaganda javoblar topshiriladi.':'Javoblarni o‘z tezligingizda kiriting.');
  }
  all('[name=cam-mode]').forEach(input=>input.onchange=()=>{mode=input.value;refresh();});
  refresh();
  all('[data-attach]').forEach(b=>b.onclick=()=>{
    const s=allSlots.find(x=>x.id===b.dataset.attach);
    materialDialog(owner,c,s,materials,()=>optionsPage(owner,c,titles,materials,shell,false,mode));
  });
  start.onclick=()=>{
    if(mode==='focus'){jump(current+'/'+c.part+'/focus');return;}
    const old=records().find(a=>!a.finished&&a.unit===unit&&a.cambridge?.mode===mode);
    if(old){jump('exam/'+old.id);return;}
    const cambridge={...c,mode,stage:c.kind==='full'?'listening':c.kind};
    const unitInfo={id:unit,title:bookName(c.book,c.test)+' · '+sections[c.kind]+(c.part?' · '+partLabel(c.kind,c.part):''),
      mock:!c.part,subject:c.kind==='full'?'combined':c.kind,cambridge};
    const parts=selected.map(s=>({id:s.id,items:Array.from({length:s.last-s.first+1},(_,i)=>({n:s.first+i}))}));
    const a=begin(unitInfo,parts,c.kind==='reading'&&mode==='timed'?readingLimit:0);
    if(a)jump('exam/'+a.id);else notify('Mashq ochilmadi. Qayta urinib ko‘ring.');
  };
}
export async function cambridgePage(owner,path,titles,shell,isCurrent) {
  const [b,t,k,p,view]=path;
  if(!b){cataloguePage(titles,shell);return;}
  const book=Number(b),test=t===undefined?1:Number(t);
  if(!validBook(book,test)||(k&&!Object.hasOwn(sections,k))){location.replace('#cambridge');return;}
  if(t===undefined){bookPage(book,titles[book],shell);return;}
  const kind=k||'', part=p===undefined?0:Number(p);
  const max=kind==='full'?0:kind==='reading'?3:4;
  if(!Number.isInteger(part)||part<0||part>max||(view&&view!=='focus')||(view==='focus'&&kind==='full')){
    location.replace('#'+bookPath(book,test,kind));return;
  }
  const c={book,test,kind,part};document.title=(kind?sections[kind]+' · ':'')+bookName(book,test);
  if(!kind){testPage(c,shell);return;}
  let data={},storageError=false;try{data=await loadMaterials(owner,book,test);}catch{storageError=true;}
  if(!isCurrent())return;
  if(view==='focus')return focusPage(owner,c,titles[book][test-1],data,shell);
  optionsPage(owner,c,titles[book][test-1],data,shell,storageError);
}
