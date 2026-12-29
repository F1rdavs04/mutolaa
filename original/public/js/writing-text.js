export const writingId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const limits = {title:160, prompt:12000, body:50000};
// A day has one canonical essay per learner. The database key includes learner_id.
export const challengeLength=50;
// Task 1 charts have their own series, so both sets can be written side by side.
export const chartLength=51;
function daySeries(prefix,length){
  const idFor=day=>Number.isInteger(day)&&day>=1&&day<=length?prefix+day.toString(16).padStart(12,'0'):null;
  const dayFor=id=>{
    if(typeof id!=='string'||!id.startsWith(prefix))return null;
    const day=Number.parseInt(id.slice(prefix.length),16);
    return idFor(day)===id?day:null;
  };
  return [idFor,dayFor];
}
export const [challengeId,challengeDay]=daySeries('d5c40e11-19ee-48db-93c2-',challengeLength);
export const [chartId,chartDay]=daySeries('d5c40e11-19ee-48db-93c3-',chartLength);
// The task a reserved day belongs to, or null for an ordinary entry.
export const reservedTask=id=>challengeDay(id)?2:chartDay(id)?1:null;
export function wordCount(text) {
  const words=String(text||'').replace(/(\p{N})[.,](?=\p{N})/gu,'$1');
  return words.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’ʼ‐‑-][\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*/gu)?.length || 0;
}
export const markColors=['yellow','mint','rose'];
export function validMarks(marks,length){
  if(!Array.isArray(marks)||marks.length>600)return false;
  let end=0;
  for(const m of marks){
    if(!Array.isArray(m)||m.length!==3||!Number.isSafeInteger(m[0])||!Number.isSafeInteger(m[1])||m[0]<end||m[1]<=m[0]||m[1]>length||!markColors.includes(m[2]))return false;
    end=m[1];
  }
  return true;
}
export function paintMarks(marks,start,end,color){
  if(end<=start)return marks;
  const pieces=[];
  for(const [a,b,c] of marks){
    if(b<=start||end<=a){pieces.push([a,b,c]);continue;}
    if(a<start)pieces.push([a,start,c]);
    if(b>end)pieces.push([end,b,c]);
  }
  if(markColors.includes(color))pieces.push([start,end,color]);
  const joined=[];
  for(const part of pieces.sort((a,b)=>a[0]-b[0])){
    const prev=joined.at(-1);
    if(prev&&prev[1]===part[0]&&prev[2]===part[2])prev[1]=part[1];else joined.push(part);
  }
  return joined;
}
export function rebaseMarks(marks,before,after){
  if(!marks.length||before===after)return marks;
  let start=0,oldEnd=before.length,newEnd=after.length;
  while(start<oldEnd&&start<newEnd&&before[start]===after[start])start++;
  while(oldEnd>start&&newEnd>start&&before[oldEnd-1]===after[newEnd-1]){oldEnd--;newEnd--;}
  const shift=newEnd-oldEnd,result=[];
  for(const [a,b,c] of marks){
    if(b<=start)result.push([a,b,c]);
    else if(a>=oldEnd)result.push([a+shift,b+shift,c]);
    else {
      const left=Math.min(b,start),right=Math.max(a,oldEnd)+shift;
      if(a<left)result.push([a,left,c]);
      if(b>oldEnd)result.push([right,b+shift,c]);
    }
  }
  return result;
}
export const sameWriting=(a,b)=>a&&b&&a.task===b.task&&a.title===b.title&&a.prompt===b.prompt&&a.body===b.body&&(a.edition??1)===(b.edition??1)&&(a.notes??'')===(b.notes??'')&&(a.imageId??'')===(b.imageId??'')&&JSON.stringify(a.marks??[])===JSON.stringify(b.marks??[]);
export function entryTitle(e) {
  const value=[e.title,e.prompt,e.body].find(s=>s?.trim());
  const line=value?.trim().split('\n')[0]||'';
  return line.length>88?line.slice(0,87)+'…':line||'Task '+e.task+' yozuvi';
}
