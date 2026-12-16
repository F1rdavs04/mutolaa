import {studyStorage} from './profile-storage.js';
import {removedFolderPrefix} from './study-keys.js';
import {segments,bookName,partLabel} from './cambridge-model.js';

export const visitPrefix='mutolaa.vocab-visit.1/';
export const transcriptPrefix='mutolaa.vocab-transcript.1/';
export const camSourceId=(c,s)=>'cambridge-'+c.book+'-'+c.test+'-'+s.skill+'-'+s.part;

export function rememberSource(id) {
  if(!id)return;
  try{studyStorage.setItem(visitPrefix+id,String(Date.now()));}catch{}
}
export function visitedSources() {
  try{return studyStorage.keys().filter(k=>k.startsWith(visitPrefix)).map(k=>[k.slice(visitPrefix.length),Number(studyStorage.getItem(k))||0]);}
  catch{return [];}
}

// Keep earlier attempts and transcripts accessible outside the notebook.
export function visibleFolders(folders){
  return folders.filter(f=>{
    if(f.words.length)return true;
    const removed=Number(studyStorage.getItem(removedFolderPrefix+f.key));
    return !removed||f.latest>removed;
  });
}

export function sourceCatalogue(reading,listening,books) {
  const sources=new Map();
  function add(id,title,part,skill,folder,folderTitle,origin,extra={}) {
    sources.set(id,{id,title,part,skill,folder,folderTitle,origin,...extra});
  }
  for(const p of reading.practice)add(p.id,p.title,p.part,'reading',p.id,p.title,'Passage '+p.part);
  for(const mock of reading.mocks)mock.passages.forEach((id,i)=>add(id,mock.titles[i],i+1,'reading',id,mock.titles[i],mock.title+' · Passage '+(i+1)));
  for(const test of listening.tests) {
    const name='Listening Test '+String(test.day).padStart(2,'0');
    for(const p of test.parts)add(p.id,p.title,p.part,'listening','listen-'+test.day,name,'Part '+p.part);
  }
  for(const [book,tests] of Object.entries(books))tests.forEach((titles,i)=>{
    const cam={book:Number(book),test:i+1},name=bookName(cam.book,cam.test);
    for(const s of segments('full')){
      const id=camSourceId(cam,s),title=titles[s.skill][s.part-1],reading=s.skill==='reading';
      add(id,title,s.part,s.skill,reading?id:'cambridge-'+book+'-'+cam.test+'-listening',reading?title:name+' · Listening',reading?name+' · Passage '+s.part:'Part '+s.part,{cam,slot:s});
    }
  });
  return sources;
}

// A full mock has two separately numbered skills. Only visited stages of a draft belong in the notebook.
export function practiceFolders(catalogue,attempts,visits,words) {
  const folders=new Map();
  function include(meta,time=0) {
    if(!meta)return;
    const key=meta.skill+'/'+meta.folder;
    if(!folders.has(key))folders.set(key,{key,skill:meta.skill,id:meta.folder,title:meta.folderTitle,origin:meta.skill==='reading'?meta.origin:'',parts:new Map(),words:[],latest:0});
    const f=folders.get(key);
    f.parts.set(meta.id,meta);f.latest=Math.max(f.latest,time||0);
    return f;
  }
  for(const [id,time] of visits)include(catalogue.get(id),time);
  for(const a of attempts) {
    const c=a.cambridge,time=a.finished||a.started;
    if(c) {
      for(const s of segments(c.kind,c.part)) {
        const stageDone=c.kind==='full'&&c.stage==='reading'&&s.skill==='listening';
        const stageOpen=s.skill===c.stage;
        const first=c.part||1,current=c.part||((a.part||0)+1);
        const answered=Object.keys(a.answers||{}).some(k=>k.startsWith(s.skill+'-')&&+k.split('-')[1]>=s.first&&+k.split('-')[1]<=s.last);
        if(a.finished||stageDone||answered||(stageOpen&&(s.part===first||s.part===current)))include(catalogue.get(camSourceId(c,s)),time);
      }
    }else{
      (a.passages||[]).forEach((id,i)=>{
        const p=catalogue.get(id);
        const segmentsForSkill=p?segments(p.skill):[];
        const s=segmentsForSkill.find(s=>s.part===p?.part);
        const answered=s&&Object.keys(a.answers||{}).some(n=>+n>=s.first&&+n<=s.last);
        if(a.finished||i===0||i===a.part||i===a.audioPart||answered)include(p,time);
      });
    }
  }
  for(const word of words){
    const skill=word.skill||'reading';
    const p=catalogue.get(word.pid)||{id:word.pid,skill,part:word.part,title:word.title,folder:word.pid,folderTitle:word.title,origin:partLabel(skill,word.part),archived:true};
    const f=include(p,word.updated||word.created);f.words.push(word);
  }
  return [...folders.values()].sort((a,b)=>b.latest-a.latest||a.title.localeCompare(b.title));
}
