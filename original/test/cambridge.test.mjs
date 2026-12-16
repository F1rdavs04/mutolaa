import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {segments,scoreCambridge,parseKey,advanceReading,itemKey} from '../public/js/cambridge-model.js';
import {begin,read,update,finish,records,resume,pause,duration} from '../public/js/store.js';
import {setStudyProfile,studyStorage} from '../public/js/profile-storage.js';

test('each of the 28 books/tests has complete, separately numbered Reading and Listening sections',()=>{
  const titles=JSON.parse(readFileSync(new URL('../public/content/cambridge-titles.json',import.meta.url)));
  assert.deepEqual(Object.keys(titles).map(Number),[15,16,17,18,19,20,21]);
  for(const book of Object.values(titles)){
    assert.equal(book.length,4);
    for(const entry of book){assert.equal(entry.reading.length,3);assert.equal(entry.listening.length,4);assert.ok([...entry.reading,...entry.listening].every(Boolean));}
  }
  const all=segments('full');assert.equal(all.length,7);
  for(const skill of ['reading','listening']){
    assert.deepEqual(all.filter(s=>s.skill===skill).flatMap(s=>Array.from({length:s.last-s.first+1},(_,i)=>s.first+i)),Array.from({length:40},(_,i)=>i+1));
  }
  assert.deepEqual(segments('reading',2).map(s=>[s.first,s.last]),[[14,26]]);
});

test('partial and unordered keys produce honest scores for overlapping skill numbers',()=>{
  const attempt={cambridge:{book:15,test:1,kind:'full',part:0},answers:{'listening-1':'MarCH','reading-1':'FALSE','listening-11':'C','listening-12':'C'}};
  const mats={'reading-1':{keyText:'1. FALSE'},'listening-1':{keyText:'1. MARCH | March month\n2. 12 March'},'listening-2':{keyText:'11–12. B; C'}};
  const r=scoreCambridge(attempt,mats);
  assert.deepEqual([r.total,r.graded,r.right,r.answered],[80,5,3,4]);
  assert.equal(r.rows.find(row=>row.skill==='listening'&&row.n===12).status,'wrong');
  assert.equal(r.rows.find(row=>row.skill==='reading'&&row.n===2).status,'unknown');
  assert.equal(r.rows.find(row=>row.skill==='listening'&&row.n===2).status,'empty');
  assert.deepEqual(parseKey('12 March',1,13).answers[1],['12 March']);
  assert.throws(()=>parseKey('14. out',1,13));
  assert.throws(()=>parseKey('1. first\n1. second',1,13));
  assert.throws(()=>parseKey('1–2. A',1,13));
});

test('Listening follows playback and only timed Reading expires, including drafts saved before the change',()=>{
  const values={};
  globalThis.localStorage=new Proxy(values,{get(t,k){if(k==='getItem')return i=>t[i]??null;if(k==='setItem')return(i,v)=>{t[i]=String(v);};if(k==='removeItem')return i=>{delete t[i];};return t[k];}});
  setStudyProfile(18);
  const clock=Date.now;let now=1_700_000_000_000;Date.now=()=>now;
  const parts=segments('full').map(s=>({id:s.id,items:Array.from({length:s.last-s.first+1},(_,i)=>({n:s.first+i}))}));
  const newMock=mode=>begin({id:'combined',title:'Combined',subject:'combined',mock:true,cambridge:{book:15,test:1,part:0,kind:'full',stage:'listening',mode}},parts,0);
  const saveLegacy=a=>studyStorage.setItem('mutolaa.studio.v1.'+a.id,JSON.stringify(a));
  try{
    const a=newMock('timed');
    assert.equal(a.minutes,0);assert.equal(a.deadline,null);
    resume(a.id);update(a.id,x=>{x.answers[itemKey('listening',1)]='L';});
    now+=2*60_000;pause(a.id);
    now+=100*60_000;
    assert.equal(read(a.id).cambridge.stage,'listening');assert.equal(duration(read(a.id)),120);
    resume(a.id);now+=60_000;
    update(a.id,x=>advanceReading(x,now));const startedReading=now;
    assert.equal(read(a.id).deadline,startedReading+60*60_000);
    assert.equal(duration(read(a.id)),180);
    now+=4*60_000;update(a.id,x=>advanceReading(x,now)); // A duplicate media-ended event must not restart Reading.
    assert.equal(read(a.id).deadline,startedReading+60*60_000);
    update(a.id,x=>{x.answers[itemKey('reading',1)]='R';});
    now+=60*60_000;
    const result=read(a.id);
    assert.equal(result.finished,startedReading+60*60_000);
    assert.equal(duration(result),63*60);
    assert.deepEqual(result.answers,{'listening-1':'L','reading-1':'R'});
    assert.equal(records().length,1);

    const untimed=newMock('untimed');
    now+=200*60_000;assert.equal(read(untimed.id).cambridge.stage,'listening');
    update(untimed.id,x=>advanceReading(x,now));
    assert.equal(read(untimed.id).deadline,null);
    now+=75*60_000;assert.equal(read(untimed.id).finished,null);assert.ok(finish(untimed.id).finished);

    for(const kind of ['listening','full']){
      const past={...newMock('timed'),subject:kind==='full'?'combined':'listening',minutes:30,deadline:now+30*60_000,answers:{'listening-1':'kept'}};
      past.cambridge.kind=kind;
      saveLegacy(past);now+=90*60_000;
      const restored=read(past.id);
      assert.equal(restored.cambridge.stage,'listening');assert.equal(restored.minutes,0);assert.equal(restored.deadline,null);
      assert.equal(restored.cambridge.mode,kind==='full'?'timed':'audio');
      assert.equal(restored.finished,null);assert.equal(restored.answers['listening-1'],'kept');
    }
    const classic=begin({id:'listen-1',title:'Listening',mock:true,subject:'listening'},parts.slice(0,4),0);
    saveLegacy({...classic,reviewUntil:now+120000,answers:{1:'kept'}});
    now+=30*60_000;
    assert.equal(read(classic.id).audioFinished,true);assert.equal(read(classic.id).finished,null);assert.equal(read(classic.id).answers[1],'kept');
    assert.ok(finish(classic.id).finished);

    const done={...newMock('timed'),minutes:30,finished:now,deadline:now+60000};
    saveLegacy(done);assert.deepEqual(read(done.id),JSON.parse(JSON.stringify(done)));
    setStudyProfile(19);assert.equal(records().length,0);
  }finally{Date.now=clock;setStudyProfile(null);}
});
