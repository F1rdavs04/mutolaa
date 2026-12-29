import {reservedTask,writingId} from './writing-text.js';

export const referenceLimits={term:240,meaning:1200,example:2000};
export const referencePrefix=(task,id)=>task+'/'+id+'/';

export function parseReferenceKey(key,prefix=false){
 if(typeof key!=='string')return null;
 const [task,id,kind,item,...extra]=key.split('/');
 if(!['1','2'].includes(task)||!writingId.test(id)||(reservedTask(id)??Number(task))!==Number(task)||extra.length)return null;
 if(prefix){
  if(kind!==''||item!==undefined)return null;
 }else if(!['words','chunks'].includes(kind)||!writingId.test(item))return null;
 return {task:Number(task),id,kind,item};
}

export function validReference(value){
 return value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===3&&
  Object.entries(referenceLimits).every(([field,max])=>typeof value[field]==='string'&&value[field].length<=max)&&
  Boolean(value.term.trim());
}

export function parseSpeakingRef(key,prefix=false){
 if(typeof key!=='string')return null;
 const [question,kind,item,...rest]=key.split('/');
 if(!/^(?:d(?:0[1-9]|[1-4]\d|50)-p[1-3]-q(?:0[1-9]|[1-9]\d)|su(?:0[1-9]|[1-8]\d)-[qp]0[1-9])$/.test(question)||rest.length)return null;
 if(prefix?kind!==''||item!==undefined:!['words','chunks'].includes(kind)||!writingId.test(item))return null;
 return {question,kind,item};
}
