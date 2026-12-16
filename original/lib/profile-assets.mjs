import {error,json,resourceAccess} from './profile-api.mjs';
import {writingId} from '../public/js/writing-text.js';

const limits={image:8*1024*1024,audio:48*1024*1024};
export const assetKey=(owner,kind,id)=>'profiles/'+owner+'/'+kind+'/'+id;
function mediaType(bytes,kind){
  const head=String.fromCharCode(...bytes.slice(0,24));
  if(kind==='image'){
    if([137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return 'image/png';
    if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
    if(head.startsWith('RIFF')&&head.slice(8,12)==='WEBP')return 'image/webp';
  }else{
    if(head.startsWith('OggS'))return 'audio/ogg';
    if(head.startsWith('RIFF')&&head.slice(8,12)==='WAVE')return 'audio/wav';
    if(head.startsWith('fLaC'))return 'audio/flac';
    if(head.slice(4,8)==='ftyp')return 'audio/mp4';
    if(bytes[0]===255&&[0xf0,0xf1,0xf8,0xf9].includes(bytes[1]))return 'audio/aac';
    if(head.startsWith('ID3')||(bytes[0]===255&&(bytes[1]&0xe0)===0xe0))return 'audio/mpeg';
    if(bytes[0]===26&&bytes[1]===69&&bytes[2]===223&&bytes[3]===163)return 'audio/webm';
  }
  return '';
}
export async function profileAsset(request,env){
  try{
    const {learner,failure}=await resourceAccess(request,env);if(failure)return failure;
    const params=new URL(request.url).searchParams,kind=params.get('kind'),id=params.get('id');
    if(!Object.hasOwn(limits,kind)||!writingId.test(id))return error(400,'Fayl manzili xato.');
    const key=assetKey(learner.id,kind,id);
    if(request.method==='GET'){
      const obj=await env.BUCKET.get(key);if(!obj)return error(404,'Fayl topilmadi.');
      return new Response(obj.body,{headers:{'Content-Type':obj.httpMetadata.contentType,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
    }
    return await saveProfileMedia(request,env,key,kind,id);
  }catch{return error(503,'Faylni ochish yoki saqlash amalga oshmadi. Qayta urinib ko‘ring.');}
}

export async function saveProfileMedia(request,env,key,kind,id){
  const origin=request.headers.get('origin');
  if((origin&&origin!==new URL(request.url).origin)||request.headers.get('sec-fetch-site')==='cross-site')return error(403,'Faylni sayt ichidan yuklang.');
  const max=limits[kind],length=Number(request.headers.get('content-length'));
  if(length>max)return error(413,'Fayl hajmi '+(max/1048576)+' MB dan oshmasin.');
  const reader=request.body?.getReader();if(!reader)return error(400,'Faylni tanlang.');
  let size=0,first=new Uint8Array(),chunks=[];
  while(first.length<16){
    const {value,done}=await reader.read();if(done)break;
    if(value){size+=value.length;if(size>max){await reader.cancel();return error(413,'Fayl juda katta.');}
      chunks.push(value);const joined=new Uint8Array(Math.min(16,first.length+value.length));joined.set(first);joined.set(value.subarray(0,joined.length-first.length),first.length);first=joined;}
  }
  const type=mediaType(first,kind);
  if(!type){await reader.cancel();return error(415,kind==='image'?'JPG, PNG yoki WebP rasm tanlang.':'Audio fayl formati tanilmadi.');}
  // A platform request has a known length. Spool only bodies without one.
  if(!length){
    for(;;){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();return error(413,'Fayl juda katta.');}chunks.push(value);}
    const bytes=new Uint8Array(size);let at=0;for(const c of chunks){bytes.set(c,at);at+=c.length;}
    const obj=await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:type},onlyIf:{etagDoesNotMatch:'*'}});
    return obj?json({id}):error(409,'Fayl manzili band. Rasm yoki audioni qayta tanlang.');
  }
  if(await env.BUCKET.head(key)){await reader.cancel();return error(409,'Fayl manzili band. Faylni qayta tanlang.');}
  const stream=new FixedLengthStream(length);
  const source=new ReadableStream({
    async pull(controller){
      if(chunks.length){controller.enqueue(chunks.shift());return;}
      const {value,done}=await reader.read();if(done){controller.close();return;}
      size+=value.length;if(size>length||size>max){await reader.cancel();controller.error(new Error('Invalid size'));return;}controller.enqueue(value);
    },cancel(reason){return reader.cancel(reason);}
  });
  const [obj]=await Promise.all([env.BUCKET.put(key,stream.readable,{httpMetadata:{contentType:type},onlyIf:{etagDoesNotMatch:'*'}}),source.pipeTo(stream.writable)]);
  return obj?json({id}):error(409,'Fayl manzili band. Faylni qayta tanlang.');
}
