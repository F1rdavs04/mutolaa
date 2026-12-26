import {$,esc,icon} from './common.js';
import {api} from './profile-session.js';
import {studyKey} from './profile-storage.js';
import {draftPrefix,draftsFor} from './writing-drafts.js';
import {challengeDay,challengeId,wordCount} from './writing-text.js';
import {isReturning,keepInPlace,readPlace,resumeDay,returnTo,savedDay,savePlace,showResume} from './list-place.js';

const base='#writing/challenge',enoughWords=250;
export const challengePlace='writing-challenge';
const groups=['Ikki qarash va sizning fikringiz','Fikrga qo‘shilish yoki qo‘shilmaslik','Ijobiy yoki salbiy o‘zgarish','Sabablar, muammolar va yechimlar','Afzallik va kamchiliklarni solishtirish'];
export const dayPath=(day,variant='')=>base+'/'+day+(variant?'/'+variant:'');
const groupPath=group=>base+'/group/'+group;
export const groupFor=day=>Math.ceil(day/10);
const dayLabel=day=>day+'-kun';
export function writingTabs(active){
  const pages=[[1,'Task 1','#writing/1'],[2,'Task 2','#writing/2'],['challenge','50 kunlik Task 2 Challenge',base]];
  return '<nav class="writing-tabs" aria-label="Writing topshiriqlari">'+pages.map(([id,label,url])=>
    '<a href="'+url+'"'+(id===active?' aria-current="page"':'')+'>'+label+'</a>').join('')+'</nav>';
}

export function challengeList(shell,lessons,group){
  document.title='50 kunlik Task 2 Challenge · Mutolaa';
  const last=savedDay(readPlace(challengePlace).last);
  savePlace(challengePlace,{group});
  const rangeNav=groups.map((name,i)=>{
    const first=i*10+1,last=(i+1)*10;
    return '<a href="'+groupPath(i+1)+'" aria-label="'+first+'–'+last+'-kunlar: '+esc(name)+'"'+
      (i+1===group?' aria-current="page"':'')+'>'+first+'–'+last+'</a>';
  }).join('');
  $('#app').innerHTML=shell('writing','<div class="writing-desk challenge-library"><header class="page-title"><h1>50 kunlik Task 2 Challenge</h1>'+
    '<p>Har kuni insho yozing va shu mavzuda ishlatmoqchi bo‘lgan so‘z hamda iboralaringizni saqlang.</p></header>'+
    writingTabs('challenge')+'<p class="challenge-resume"><a class="primary" data-resume hidden>'+icon('play',15)+' <span></span></a></p>'+'<div class="challenge-picker"><nav aria-label="Challenge kunlari">'+rangeNav+'</nav><span id="challenge-progress" role="status"></span></div>'+
    '<h2 class="challenge-group-title">'+esc(groups[group-1])+'</h2><div class="challenge-cards" id="challenge-days"></div>'+
    '<div class="writing-message" id="challenge-list-issue" role="status"></div></div>');
  const grid=$('#challenge-days'),progress=$('#challenge-progress'),issue=$('#challenge-list-issue'),abort=new AbortController();
  const saved=new Map();let loaded=false;
  const render=()=>keepInPlace(grid,'[data-last]',paint);
  function paint(){
    const byDay=new Map();
    for(const d of draftsFor(2).sort((a,b)=>b.updatedAt-a.updatedAt)){
      const day=challengeDay(d.id);
      if(day){if(!byDay.has(day))byDay.set(day,[]);byDay.get(day).push(d);}
    }
    progress.textContent=loaded?'Profilga saqlangan insholar: '+[...saved.values()].filter(e=>e.words>0).length+' / '+lessons.length:'';
    grid.innerHTML=lessons.filter(l=>groupFor(l.day)===group).map(lesson=>{
      const {day,title}=lesson,versions=byDay.get(day)||[],draft=versions[0],entry=saved.get(challengeId(day));
      const words=draft?wordCount(draft.body):entry?.words;
      const hasNotes=draft?Boolean(draft.notes?.trim()):Boolean(entry?.hasNotes);
      const status=words>0?(draft?'Qoralama':'Saqlangan')+' · '+words+' ta so‘z':hasNotes?(draft?'Xato qaydi · qoralama':'Xato qaydi saqlangan'):entry?.revision===0?'Shaxsiy lug‘at saqlangan':'';
      const more=versions.length>1?'<details class="challenge-versions"><summary>Boshqa qoralamalar ('+(versions.length-1)+')</summary>'+
        versions.slice(1).map(d=>'<a href="'+dayPath(day,d.key)+'">'+esc(new Date(d.updatedAt).toLocaleString('uz-UZ'))+' · '+wordCount(d.body)+' ta so‘z</a>').join('')+'</details>':'';
      return '<div class="challenge-card"'+(day===last?' data-last title="Oxirgi ochilgan kun"':'')+'><a class="challenge-day" href="'+dayPath(day,draft?.key)+'"><span class="challenge-date">'+dayLabel(day)+'</span>'+
        '<span class="challenge-caption"><strong lang="en">'+esc(title)+'</strong>'+(status?'<small>'+esc(status)+'</small>':'')+'</span>'+icon(status?'pencil':'next',16)+'</a>'+more+'</div>';
    }).join('');
    if(!loaded)return;
    const words=new Map(lessons.map(({day})=>[day,Math.max(saved.get(challengeId(day))?.words||0,...(byDay.get(day)||[]).map(d=>wordCount(d.body)))]));
    const started=[...words.keys()].filter(day=>words.get(day)>0),finished=new Set(started.filter(day=>words.get(day)>=enoughWords));
    const next=resumeDay(lessons.length,last,started,finished);
    showResume($('[data-resume]'),next,next&&dayPath(next,byDay.get(next)?.[0].key),!last&&!started.length);
  }
  async function load(){
    issue.textContent='';progress.textContent='Yozuvlar tekshirilmoqda…';
    try{
      const data=await api('/api/writing?collection=challenge',{withProfile:true,signal:abort.signal});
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
  if(isReturning(challengePlace))returnTo(challengePlace,$('[data-last]',grid));
  load();
  return ()=>{abort.abort();window.removeEventListener('storage',sync);};
}

export const challengeReturn=day=>groupPath(groupFor(day));
