import {$,esc,icon,band,tile} from './common.js';
import {api} from './profile-session.js';
import {studyKey} from './profile-storage.js';
import {draftPrefix,draftsFor} from './writing-drafts.js';
import {challengeDay,challengeId,challengeLength,chartDay,chartId,chartLength,wordCount} from './writing-text.js';
import {isReturning,keepInPlace,readPlace,resumeDay,returnTo,savedDay,savePlace,showResume} from './list-place.js';

const ranges=ends=>ends.map((last,i)=>[(ends[i-1]||0)+1,last]);
// Each set is a run of numbered days for one task; `extra` adds a day outside its group's run.
export const daySets={
 charts:{key:'charts',task:1,length:chartLength,enoughWords:150,place:'writing-charts',file:'writing-task1',idFor:chartId,dayFor:chartDay,
  name:'50 kunlik Task 1 Challenge',about:'Har kuni bitta grafik, jadval, xarita yoki jarayon bo‘yicha hisobot yozing.',written:'hisobotlar',
  spans:ranges([10,19,28,34,40,47,50]),extra:{51:1},
  groups:['Line graph','Bar chart','Pie chart','Map','Process','Table','Mixed']},
 challenge:{key:'challenge',task:2,length:challengeLength,enoughWords:250,place:'writing-challenge',file:'writing-challenge',idFor:challengeId,dayFor:challengeDay,
  name:'50 kunlik Task 2 Challenge',about:'Har kuni insho yozing va shu mavzuda ishlatmoqchi bo‘lgan so‘z hamda iboralaringizni saqlang.',written:'insholar',
  spans:ranges([10,20,30,40,50]),
  groups:['Ikki qarash va sizning fikringiz','Fikrga qo‘shilish yoki qo‘shilmaslik','Ijobiy yoki salbiy o‘zgarish','Sabablar, muammolar va yechimlar','Afzallik va kamchiliklarni solishtirish']},
};
export const dayPath=(set,day,variant='')=>'#writing/'+set.key+'/'+day+(variant?'/'+variant:'');
const groupPath=(set,group)=>'#writing/'+set.key+'/group/'+group;
export const groupFor=(set,day)=>set.extra?.[day]||set.spans.findIndex(([,last])=>day<=last)+1;
const dayLabel=day=>day+'-kun';
export function writingTabs(active){
  const pages=[[1,'Task 1','#writing/1'],[2,'Task 2','#writing/2'],...Object.values(daySets).map(s=>[s.key,s.name,'#writing/'+s.key])];
  return '<nav class="writing-tabs" aria-label="Writing topshiriqlari">'+pages.map(([id,label,url])=>
    '<a href="'+url+'"'+(id===active?' aria-current="page"':'')+'>'+label+'</a>').join('')+'</nav>';
}

export function challengeList(shell,set,lessons,group){
  const {groups,place}=set;
  document.title=set.name+' · Zinama-Zina';
  const last=savedDay(readPlace(place).last,set.length);
  savePlace(place,{group});
  const rangeNav=groups.map((name,i)=>{
    const [first,last]=set.spans[i];
    return '<a href="'+groupPath(set,i+1)+'" aria-label="'+first+'–'+last+'-kunlar: '+esc(name)+'"'+
      (i+1===group?' aria-current="page"':'')+'>'+(set.task===1?esc(name):first+'–'+last)+'</a>';
  }).join('');
  $('#app').innerHTML=shell('writing','<div class="writing-desk challenge-library">'+band(set.name,set.about,{side:'<a class="primary" data-resume hidden>'+icon('play',18)+' <span></span></a>'})+
    writingTabs(set.key)+'<div class="list-tools"><h2 class="challenge-group-title">'+esc(groups[group-1])+'</h2><span id="challenge-progress" role="status"></span></div>'+
    '<div class="challenge-picker"><nav aria-label="Challenge kunlari">'+rangeNav+'</nav></div><div class="challenge-cards" id="challenge-days"></div>'+
    '<div class="writing-message" id="challenge-list-issue" role="status"></div></div>');
  const grid=$('#challenge-days'),progress=$('#challenge-progress'),issue=$('#challenge-list-issue'),abort=new AbortController();
  const saved=new Map();let loaded=false;
  const render=()=>keepInPlace(grid,'[data-last]',paint);
  function paint(){
    const byDay=new Map();
    for(const d of draftsFor(set.task).sort((a,b)=>b.updatedAt-a.updatedAt)){
      const day=set.dayFor(d.id);
      if(day){if(!byDay.has(day))byDay.set(day,[]);byDay.get(day).push(d);}
    }
    progress.textContent=loaded?'Profilga saqlangan '+set.written+': '+[...saved.values()].filter(e=>e.words>0).length+' / '+lessons.length:'';
    grid.innerHTML=lessons.filter(l=>groupFor(set,l.day)===group).map(lesson=>{
      const {day,title}=lesson,versions=byDay.get(day)||[],draft=versions[0],entry=saved.get(set.idFor(day));
      const words=draft?wordCount(draft.body):entry?.words;
      const hasNotes=draft?Boolean(draft.notes?.trim()):Boolean(entry?.hasNotes);
      const status=words>0?(draft?'Qoralama':'Saqlangan')+' · '+words+' ta so‘z':hasNotes?(draft?'Xato qaydi · qoralama':'Xato qaydi saqlangan'):entry?.revision===0?'Shaxsiy lug‘at saqlangan':'';
      const more=versions.length>1?'<details class="challenge-versions"><summary>Boshqa qoralamalar ('+(versions.length-1)+')</summary>'+
        versions.slice(1).map(d=>'<a href="'+dayPath(set,day,d.key)+'">'+esc(new Date(d.updatedAt).toLocaleString('uz-UZ'))+' · '+wordCount(d.body)+' ta so‘z</a>').join('')+'</details>':'';
      return '<div class="challenge-card"'+(day===last?' data-last title="Oxirgi ochilgan kun"':'')+'><a class="challenge-day" href="'+dayPath(set,day,draft?.key)+'">'+tile(day,'kun')+'<span class="sr-only">'+dayLabel(day)+'</span>'+
        '<span class="challenge-caption"><strong lang="en">'+esc(title)+'</strong>'+(status?'<small>'+esc(status)+'</small>':'')+'</span>'+icon('next',18)+'</a>'+more+'</div>';
    }).join('');
    if(!loaded)return;
    const words=new Map(lessons.map(({day})=>[day,Math.max(saved.get(set.idFor(day))?.words||0,...(byDay.get(day)||[]).map(d=>wordCount(d.body)))]));
    const started=[...words.keys()].filter(day=>words.get(day)>0),finished=new Set(started.filter(day=>words.get(day)>=set.enoughWords));
    const next=resumeDay(lessons.length,last,started,finished);
    showResume($('[data-resume]'),next,next&&dayPath(set,next,byDay.get(next)?.[0].key),!last&&!started.length);
  }
  async function load(){
    issue.textContent='';progress.textContent='Yozuvlar tekshirilmoqda…';
    try{
      const data=await api('/api/writing?collection='+set.key,{withProfile:true,signal:abort.signal});
      if(abort.signal.aborted)return;
      saved.clear();for(const entry of data.items)saved.set(entry.id,entry);
      loaded=true;render();
    }catch(e){
      if(abort.signal.aborted)return;
      progress.textContent='';issue.innerHTML=esc(e.message)+' <button type="button" class="plain">Qayta urinish</button>';
      $('button',issue).onclick=load;
    }
  }
  const sync=e=>{const key=studyKey(e.key);if(key===null||key.startsWith(draftPrefix))render();};
  window.addEventListener('storage',sync);render();
  if(isReturning(place))returnTo(place,$('[data-last]',grid));
  load();
  return ()=>{abort.abort();window.removeEventListener('storage',sync);};
}

export const challengeReturn=(set,day)=>groupPath(set,groupFor(set,day));
