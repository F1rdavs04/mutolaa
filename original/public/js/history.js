import {$,all,esc,icon,band,tile,modal,closeModal,notify,formatTime,dateLabel} from './common.js';
import {records,partsOf,grade,duration,deleteResult} from './store.js';

import {loadMaterials} from './cambridge-materials.js';
import {api,managedProfile} from './profile-session.js';
import {studyStorage,syncInfo,acceptRemote} from './profile-storage.js';
import {scoreCambridge,segments} from './cambridge-model.js';
const filters={all:'Barchasi',practice:'Passage',mock:'Reading mock',listening:'Listening'};
let filter='all';

export async function historyPage(shell,isCurrent,owner){
 const list=records(),scores=new Map(),tiles=new Map(),materialSets=new Map();
 await Promise.all(list.filter(a=>a.finished).map(async a=>{
  if(a.cambridge){
   const c=a.cambridge,key=c.book+'/'+c.test;
   if(!materialSets.has(key))materialSets.set(key,loadMaterials(owner,c.book,c.test).catch(()=>({})));
   const result=scoreCambridge(a,await materialSets.get(key));
   if(result.graded)tiles.set(a.id,[result.right,'/ '+result.graded]);
   scores.set(a.id,result.graded?result.right+' / '+result.graded+' to‘g‘ri'+(result.graded<result.total?' · qisman baholangan':''):'Kalit kutilmoqda');
   return;
  }
  try{const rows=grade(await partsOf(a),a.answers);
   const right=rows.filter(r=>r.status==='right').length;tiles.set(a.id,[right,'/ '+a.count]);
   scores.set(a.id,right+' / '+a.count+' to‘g‘ri');}
  catch{scores.set(a.id,'Savollar yuklanmadi');}
 }));
 if(!isCurrent())return;
 let managing=false;
 const selected=new Set(),host=$('#app');
 const visible=()=>list.filter(a=>filter==='all'||(filter==='listening'?a.subject==='listening':a.subject!=='listening'&&a.subject!=='combined'&&a.mock===(filter==='mock')));
 function askDelete(ids){
  const targets=list.filter(a=>ids.includes(a.id));if(!targets.length)return;
  const one=targets.length===1;
  modal('<h2 id="modal-title">'+(one?'Bu urinishni o‘chirasizmi?':'Tanlangan urinishlarni o‘chirasizmi?')+'</h2><p>'+(one?'<b>'+esc(targets[0].name)+'</b>':'<b>'+targets.length+' ta urinish</b>')+' uchun javoblar, qaydlar va natija tarixdan butunlay o‘chiriladi. Vocabulary bo‘limidagi so‘zlaringiz saqlanadi.</p><div class="dialog-actions"><button class="plain" data-close autofocus>Bekor qilish</button><button class="danger" id="delete-confirm">O‘chirish</button></div>',d=>{
   $('#delete-confirm',d).onclick=()=>{
    let count=0;
    for(const a of targets){
     if(!deleteResult(a.id))continue;
     selected.delete(a.id);
     list.splice(list.indexOf(a),1);count++;
    }
    closeModal();if(!list.length)managing=false;
    render();notify(count===targets.length?count+' ta urinish o‘chirildi.':'O‘chirilgan urinishlar: '+count+'. Brauzerda saqlash imkonini tekshiring.');
   };
  });
 }
 async function editResult(a){
  const options=[];
  if(a.cambridge){
   for(const s of segments(a.cambridge.kind,a.cambridge.part))for(let n=s.first;n<=s.last;n++)options.push({key:s.skill+'-'+n,label:(s.skill==='reading'?'Reading':'Listening')+' · '+n+'-savol'});
  }else{try{for(const p of await partsOf(a))for(const q of p.items)options.push({key:String(q.n),label:q.n+'-savol'});}catch{notify('Urinish savollarini yuklab bo‘lmadi.');return;}}
  if(!isCurrent()||!options.length)return;
  modal('<h2 id="modal-title">Javob va qaydni tahrirlash</h2><p>'+esc(a.name)+'</p><form class="result-edit"><label>Savol<select name="question">'+options.map(o=>'<option value="'+esc(o.key)+'">'+esc(o.label)+'</option>').join('')+'</select></label><label>Javob<input name="answer" type="text" maxlength="4000" lang="en"></label><label>Qayd<textarea name="note" rows="4" maxlength="8000"></textarea></label><p role="status" data-result-status></p><div class="dialog-actions"><button type="button" class="plain" data-close>Bekor qilish</button><button type="submit" class="primary">Saqlash</button></div></form>',d=>{
   const form=$('form',d),f=form.elements;
   const fill=()=>{f.answer.value=a.answers[f.question.value]||'';f.note.value=a.notes[f.question.value]||'';};
   fill();f.question.onchange=fill;form.onsubmit=async e=>{e.preventDefault();
    const key='mutolaa.studio.v1.'+a.id,button=$('[type=submit]',form),hint=$('[data-result-status]',form);
    button.disabled=true;hint.textContent='Saqlanmoqda…';
    try{const row=JSON.parse(studyStorage.getItem(key));
     if(!row)throw new Error('Urinish o‘chirilgan.');
     if((row.answers[f.question.value]||'')!==(a.answers[f.question.value]||'')||(row.notes[f.question.value]||'')!==(a.notes[f.question.value]||''))throw new Error('Bu javob boshqa qurilmada o‘zgargan. Yangilangan urinishni qayta oching.');
     row.answers[f.question.value]=f.answer.value.trim();row.notes[f.question.value]=f.note.value.trim();
     const {record}=await api('/api/study',{method:'PUT',withProfile:true,owner,body:{key,value:JSON.stringify(row),revision:syncInfo(key).revision}});
     if(isCurrent()&&managedProfile()===owner){acceptRemote(record);closeModal();historyPage(shell,isCurrent,owner);}
    }catch(err){hint.textContent=err.message;button.disabled=false;}
   };
  });
 }
 function row(a){
  const c=a.cambridge;
  const mode=c?'Cambridge · '+(c.kind==='listening'&&c.mode==='audio'?'Audio tempida':c.kind==='full'?'Listening + Reading':c.mode==='timed'?'Vaqtli':'Vaqtsiz'):a.subject==='listening'?'Listening':a.minutes?'Vaqtli':'Vaqtsiz';
  const answered=Object.values(a.answers).filter(x=>String(x).trim()).length;
  const score=a.finished?tiles.get(a.id):[answered,'/ '+a.count];
  const info=a.finished?scores.get(a.id)+' · '+formatTime(duration(a)):'Jarayonda · '+answered+' / '+a.count+' javob';
  const id=esc(a.id),title=esc(a.name),aria=title+' · '+dateLabel(a.finished||a.started);
  return '<article class="result-row">'+(managing?'<input type="checkbox" data-pick="'+id+'" aria-label="'+aria+' urinishini tanlash" '+(selected.has(a.id)?'checked':'')+'>':(score?tile(...score):tile('–')))+
   '<div class="result-info"><h3>'+title+'</h3><small>'+dateLabel(a.finished||a.started)+' · '+mode+(a.origin?' · '+esc(a.origin):'')+'</small><span class="muted">'+info+'</span></div>'+
   '<div class="result-actions"><a class="start" href="#'+(a.finished?'review/':'exam/')+id+'">'+(a.finished?'Tahlil':'Davom etish')+'</a>'+(managedProfile()?'<button class="plain" data-answer-edit="'+id+'">Tahrirlash</button>':'')+(!managing?'<button class="delete-one" data-delete="'+id+'" aria-label="'+aria+' urinishini o‘chirish">'+icon('trash',16)+'<span>O‘chirish</span></button>':'')+'</div></article>';
 }
 function updateSelection(){
  const bulk=$('#remove-picked');if(!bulk)return;
  bulk.disabled=!selected.size;bulk.textContent='Tanlanganlarni o‘chirish ('+selected.size+')';
  const pickAll=$('#pick-all'),count=visible().length;
  pickAll.checked=count>0&&count===selected.size;pickAll.indeterminate=selected.size>0&&selected.size<count;
 }
 function render(){
  const items=visible();
  host.innerHTML=shell('history',band('Natijalar tarixi','Urinishni ochib javoblaringizni tahlil qiling yoki tarixdan o‘chiring.')+
   '<div class="list-tools"><div class="tabs" role="group" aria-label="Natijalar turi">'+Object.entries(filters).map(([key,title])=>'<button data-filter="'+key+'" aria-pressed="'+(key===filter)+'">'+title+'</button>').join('')+'</div>'+(list.length?'<button class="plain" id="manage">'+(managing?'Tanlashni yakunlash':'Natijalarni boshqarish')+'</button>':'')+'</div>'+
   (managing&&items.length?'<div class="history-management"><label><input type="checkbox" id="pick-all"> Ko‘rsatilganlarning barchasi</label><button class="danger" id="remove-picked" disabled></button></div>':'')+
   '<div class="history-list">'+(items.map(row).join('')||'<div class="empty"><div class="empty-icon">'+icon('book',28)+'</div><h3>Hozircha urinish yo‘q</h3><p>'+(!list.length?'Birinchi mashqingizni Reading bo‘limidan tanlang.':'Bu bo‘limda saqlangan urinish yo‘q.')+'</p><a class="primary" href="#library">Reading bo‘limini ochish</a></div>')+'</div>');
  const manage=$('#manage');if(manage)manage.onclick=()=>{managing=!managing;selected.clear();render()};
  all('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;selected.clear();render()});
  all('[data-answer-edit]').forEach(b=>b.onclick=()=>editResult(list.find(a=>a.id===b.dataset.answerEdit)));
  all('[data-delete]').forEach(b=>b.onclick=()=>askDelete([b.dataset.delete]));
  all('[data-pick]').forEach(b=>b.onchange=()=>{if(b.checked)selected.add(b.dataset.pick);else selected.delete(b.dataset.pick);updateSelection()});
  const bulk=$('#remove-picked');
  if(bulk){
   $('#pick-all').onchange=e=>{selected.clear();if(e.target.checked)items.forEach(a=>selected.add(a.id));all('[data-pick]').forEach(b=>{b.checked=selected.has(b.dataset.pick)});updateSelection()};
   bulk.onclick=()=>askDelete([...selected]);updateSelection();
  }
 }
 render();
}
