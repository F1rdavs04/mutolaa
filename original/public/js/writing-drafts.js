import {studyStorage} from './profile-storage.js';
import {sameWriting,writingId,validMarks} from './writing-text.js';

export const draftPrefix='mutolaa.writing-draft.1/';
export function readDraft(key) {
  if(!writingId.test(key))return null;
  try{
    const d=JSON.parse(studyStorage.getItem(draftPrefix+key));
    return d&&d.key===key&&writingId.test(d.id)&&[1,2].includes(d.task)
      &&(d.edition===undefined||Number.isSafeInteger(d.edition)&&d.edition>0&&d.edition<=10000)&&Number.isFinite(d.updatedAt)
      &&(d.notes===undefined||typeof d.notes==='string')&&validMarks(d.marks??[],d.body?.length||0)&&(!d.imageId||d.task===1&&writingId.test(d.imageId))
      &&Number.isSafeInteger(d.revision)&&d.revision>=0&&['title','prompt','body'].every(k=>typeof d[k]==='string')?d:null;
  }catch{return null;}
}
export function draftsFor(task) {
  try{
    return studyStorage.keys().filter(k=>k.startsWith(draftPrefix)).map(k=>readDraft(k.slice(draftPrefix.length))).filter(d=>d?.task===task);
  }catch{return [];}
}
export function writeDraft(draft) {
  try{studyStorage.setItem(draftPrefix+draft.key,JSON.stringify(draft));return true;}catch{return false;}
}
// Each open editor gets a distinct recovery key. Removing its predecessor must not remove later edits.
export function clearDraft(snapshot) {
  if(!snapshot)return;
  try{
    const current=readDraft(snapshot.key);
    if(current&&current.id===snapshot.id&&current.revision===snapshot.revision&&sameWriting(current,snapshot))studyStorage.removeItem(draftPrefix+snapshot.key);
  }catch{}
}
