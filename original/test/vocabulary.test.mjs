import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setStudyProfile,studyStorage} from '../public/js/profile-storage.js';
import {sourceCatalogue,practiceFolders,rememberSource,visitedSources,visibleFolders} from '../public/js/vocab-sources.js';
import {entries,entryFrom,existing,quote,sourceLabel,validWord,wordPrefix,writeWord,removeVocabularyFolder} from '../public/js/vocabulary.js';
import {transcriptSource} from '../public/js/vocab-capture.js';

const load=name=>JSON.parse(readFileSync(new URL('../public/content/'+name+'.json',import.meta.url)));
const catalog=sourceCatalogue(load('catalogue'),load('listening-catalogue'),load('cambridge-titles'));
const memory=()=>Object.create({getItem(k){return this[k]??null;},setItem(k,v){this[k]=String(v);},removeItem(k){delete this[k];}});
const meta={id:'demo-passage',title:'A passage',part:1};
const text='She packed her bags. The display was reserved for the festival. They left.';
function source(kind='passage',label='A'){
  return {...meta,skill:'reading',source:kind,paragraphs:[{label,text}]};
}
function make(p,word='reserved'){
  const start=p.paragraphs[0].text.indexOf(word);
  return {...entryFrom(p,0,start,start+word.length),meaning:'ajratilgan',created:1,updated:2};
}

test('old reading words keep their original ID and context when the editable term changes',()=>{
  globalThis.localStorage=memory();setStudyProfile(11);
  const w=make(source());
  const {skill,source:kind,anchor,...old}=w;
  assert.ok(validWord(old));assert.ok(writeWord(old));assert.equal(entries().length,1);
  assert.equal(entryFrom(source(),0,old.start,old.end).id,old.id);
  const edited={...old,term:'reserve',meaning:'band qilib qo‘ymoq',updated:4};
  assert.ok(writeWord(edited));assert.equal(existing(w.id).term,'reserve');
  assert.equal(quote(edited),'The display was <mark>reserved</mark> for the festival.');
  setStudyProfile(12);assert.deepEqual(entries(),[]);
  setStudyProfile(11);studyStorage.removeItem(wordPrefix+w.id);assert.deepEqual(entries(),[]);
});

test('question and fourth-part transcript preserve separate precise sources and original sentences',()=>{
  globalThis.localStorage=memory();setStudyProfile(5);
  const passage=make(source()),q=make(source('question','8-savol'));
  const transcript=make(transcriptSource({id:'la01p4',title:'An interview',part:4},text));
  const wrapped=transcriptSource(meta,'Host: Welcome to our\nscience festival.\nAli: Many thanks.');
  assert.deepEqual(wrapped.paragraphs.map(p=>p.text),['Host: Welcome to our science festival.','Ali: Many thanks.']);
  assert.ok([passage,q,transcript].every(validWord));
  assert.notEqual(passage.id,q.id);
  assert.notEqual(q.id,make(source('question','9-savol')).id);
  assert.equal(transcript.sentence,'The display was reserved for the festival.');
  assert.equal(sourceLabel(q),'Passage 1 · 8-savol');
  assert.equal(sourceLabel(transcript),'Part 4 · Transkript');
  assert.equal(validWord({...transcript,skill:'reading'}),false);
  assert.equal(validWord({...q,word:'other'}),false);
  assert.ok([passage,q,transcript].every(writeWord));assert.equal(entries().length,3);
  rememberSource('la01p4');assert.equal(visitedSources()[0][0],'la01p4');
  setStudyProfile(6);assert.deepEqual(visitedSources(),[]);
});

test('folders include attempted work without words, group listening parts, and retain historical words',()=>{
  const first=load('catalogue').practice[0],archived={pid:'old-passage',title:'Old title',part:2,word:'wood'};
  const attempted=[{passages:[first.id],started:5},{passages:['la01p1','la01p2','la01p3','la01p4'],started:6,part:2}];
  const folders=practiceFolders(catalog,attempted,[['la01p4',10],['la01p1',11]], [archived]);
  assert.equal(folders.filter(f=>f.skill==='listening').length,1);
  const listen=folders.find(f=>f.id==='listen-1');
  assert.deepEqual([...listen.parts.keys()].sort(),['la01p1','la01p3','la01p4']);
  assert.equal(listen.words.length,0);assert.ok(folders.some(f=>f.id===first.id));
  assert.deepEqual(folders.find(f=>f.id==='old-passage').words,[archived]);
});

test('Cambridge combined attempts count each skill at its own stage and keep repeated tests together',()=>{
  const cambridge={book:15,test:1,kind:'full',stage:'listening',part:0};
  const current={cambridge,part:1,answers:{'listening-12':'A'},started:3};
  let folders=practiceFolders(catalog,[current],[],[]);
  assert.equal(folders.length,1);assert.equal(folders[0].skill,'listening');assert.equal(folders[0].parts.size,2);
  const completed={...current,cambridge:{...cambridge,stage:'reading'},finished:100};
  folders=practiceFolders(catalog,[current,completed],[],[]);
  assert.equal(folders.filter(f=>f.skill==='reading').length,3);
  assert.equal(folders.find(f=>f.skill==='listening').parts.size,4);
});

test('deleting a whole notebook removes its words, keeps the test and hides even an empty row until a new visit',()=>{
 globalThis.localStorage=memory();setStudyProfile(10);
 const first=load('catalogue').practice[0],attempt={passages:[first.id],started:123,finished:124};
 const list=()=>visibleFolders(practiceFolders(catalog,[attempt],visitedSources(),entries()));
 const w1=make({...source(),id:first.id}),w2=make({...source('question','Question 1'),id:first.id});
 const unrelated=make(source());
 assert.ok([w1,w2,unrelated].every(writeWord));
 const reading=list().find(f=>f.id===first.id);
 assert.equal(reading.words.length,2);
 removeVocabularyFolder(reading);
 assert.deepEqual(entries(),[unrelated]);
 assert.ok(!list().some(f=>f.id===first.id));
 assert.equal(attempt.finished,124);
 setStudyProfile(11);assert.ok(list().some(f=>f.id===first.id));
 setStudyProfile(10);
 const later=Date.now()+1000;
 studyStorage.setItem('mutolaa.vocab-visit.1/'+first.id,later);
 const empty=list().find(f=>f.id===first.id);
 assert.equal(empty.words.length,0);
 removeVocabularyFolder(empty);
 assert.ok(!list().some(f=>f.id===first.id));
 assert.ok(writeWord(w1));
 assert.equal(list().find(f=>f.id===first.id).words.length,1);
});

test('deleting a listening notebook covers all parts without touching a second test or transcripts',()=>{
 globalThis.localStorage=memory();setStudyProfile(30);
 const parts=['la01p1','la01p4','la02p2'];
 for(const id of parts){
  assert.ok(writeWord(make(transcriptSource({id,title:'Example',part:Number(id.at(-1))},text))));
  studyStorage.setItem('mutolaa.vocab-transcript.1/'+id,text);
 }
 const list=()=>visibleFolders(practiceFolders(catalog,[],parts.map(id=>[id,100]),entries()));
 const first=list().find(f=>f.id==='listen-1');
 assert.equal(first.words.length,2);
 removeVocabularyFolder(first);
 assert.deepEqual(list().map(f=>f.id),['listen-2']);
 assert.equal(studyStorage.getItem('mutolaa.vocab-transcript.1/la01p1'),text);
});
