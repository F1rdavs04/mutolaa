export const maxAudioBytes=48*1024*1024;

export function recordStream(stream,{finished,failed},Recorder=MediaRecorder){
 const types=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus','audio/webm'];
 const mimeType=types.find(type=>Recorder.isTypeSupported?.(type));
 let recorder,started=performance.now(),parts=[],size=0,discarded=false,settled=false;
 const release=()=>stream.getTracks().forEach(track=>track.stop());
 function fail(message){
  if(settled)return;settled=true;release();parts=[];failed(message);
 }
 function stop(discard=false){
  discarded=discarded||discard;
  if(recorder?.state==='recording'||recorder?.state==='paused')recorder.stop();
  release();
 }
 try{
  recorder=new Recorder(stream,mimeType?{mimeType}:undefined);
  recorder.ondataavailable=event=>{
   if(settled||discarded||!event.data?.size)return;
   size+=event.data.size;
   if(size>maxAudioBytes){stop(true);fail('Yozuv 48 MB dan oshdi. Qisqaroq javob yozing.');return;}
   parts.push(event.data);
  };
  recorder.onerror=()=>{stop(true);fail('Yozuv uzildi. Mikrofonni tekshirib, qayta yozing.');};
  recorder.onstop=()=>{
   release();if(settled)return;
   if(!discarded&&!size){fail('Mikrofondan ovoz yozilmadi. Qayta urinib ko‘ring.');return;}
   settled=true;
   const blob=discarded?null:new Blob(parts,{type:recorder.mimeType||parts[0]?.type||mimeType});
   parts=[];finished(blob,Math.max(1,Math.round(performance.now()-started)));
  };
  for(const track of stream.getAudioTracks())track.addEventListener('ended',()=>stop(),{once:true});
  recorder.start(500);started=performance.now();
  return {stop,elapsed:()=>performance.now()-started};
 }catch(err){release();throw err;}
}

export function microphoneMessage(err){
 if(err?.name==='NotAllowedError'||err?.name==='SecurityError')return 'Brauzer sozlamalarida bu saytga mikrofondan foydalanishga ruxsat bering.';
 if(err?.name==='NotFoundError')return 'Mikrofon topilmadi. Mikrofonni ulab, qayta urinib ko‘ring.';
 if(err?.name==='NotReadableError')return 'Mikrofon band. Uni ishlatayotgan ilovani yopib, qayta urinib ko‘ring.';
 return 'Mikrofonni ishga tushirib bo‘lmadi. Qayta urinib ko‘ring.';
}
