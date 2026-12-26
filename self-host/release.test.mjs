import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {start} from './server.mjs';

async function sandbox(run){
 const folder=mkdtempSync(join(tmpdir(),'Mutolaa sinov '));
 let app;
 const close=()=>new Promise(resolve=>app.server.close(resolve));
 const reboot=async()=>{ if(app?.server.listening)await close();app=await start({port:0,folder}) };
 const request=(path,profile,body,opts={})=>fetch(app.origin+path,{
  method:body?'PUT':'GET',headers:{origin:app.origin,...profile,...(body?{'Content-Type':'application/json'}:{}),...opts},
  body:body?JSON.stringify(body):undefined});
 try{await reboot();await run(request,reboot)}
 finally{if(app?.server.listening)await close();rmSync(folder,{recursive:true,force:true})}
}
test('all v18 public assets and owner gate are served locally',()=>sandbox(async req=>{
 const dir=fileURLToPath(new URL('../original/public/',import.meta.url));
 let count=0;
 async function check(current,base=''){
  for(const entry of readdirSync(current,{withFileTypes:true})){
   const path=join(current,entry.name),url=base+'/'+encodeURIComponent(entry.name);
   if(entry.isDirectory()){await check(path,url);continue}
   const resp=await req(url);assert.equal(resp.status,200,url);
   const bytes=Buffer.from(await resp.arrayBuffer()),source=readFileSync(path);
   if(url==='/js/admin.js'){
     const text=bytes.toString();
     assert.ok(text.includes('Admin kodi bilan kirish')&&!text.includes('ChatGPT orqali kirish'));
     assert.equal(text.replace('Admin kodi bilan kirish','ChatGPT orqali kirish')
       .replace('Server oynasidagi joriy admin kodini kiriting.','O‘quvchilar ro‘yxatini ko‘rish uchun sayt egasining ChatGPT hisobi bilan kiring.')
       .replace('Mahalliy admin kodidan foydalaning.','Egasi sifatida kirish uchun tegishli ChatGPT hisobini tanlang.'),source.toString());
   }else assert.ok(bytes.equals(source),url);
   count++;
  }
 }
 await check(dir);assert.equal(count,348);
 const pdf=await req('/books/speakup.pdf',null,null,{Range:'bytes=0-4'});
 assert.equal(pdf.status,206);assert.equal(pdf.headers.get('Content-Type'),'application/pdf');
 assert.equal(await pdf.text(),'%PDF-');
 for(const url of ['/backups/','/.env.example','/self-host/backup.mjs','/README.md'])assert.equal((await req(url)).status,404);
}));
test('v18 text samples, book notes, chunks and deleted vocabulary folders persist by profile after restart',()=>sandbox(async(req,reboot)=>{
 const a={'X-Mutolaa-Profile':'a'.repeat(64)}, b={'X-Mutolaa-Profile':'b'.repeat(64)};
 for(const owner of [a,b])assert.equal((await req('/api/profile',owner,{firstName:'Local',lastName:'Test',revision:0})).status,200);
 const examples=[
  ['study','mutolaa.speaking-sample.1/su01-q01','First answer.'],
  ['study','mutolaa.speaking-sample.1/d01-p1-q01','Another answer.'],
  ['study','mutolaa.speakup.1/su01-q01',JSON.stringify({used:[0],notes:'Review.'})],
  ['study','mutolaa.vocab-removed.1/reading/p-a-brief-history-of-humans-and-food',String(Date.now())],
  ['study','mutolaa.vocab-removed.1/listening/listen-4',String(Date.now())],
  ['speaking','su01-q01/chunks/'+crypto.randomUUID(),JSON.stringify({term:'a gap year',meaning:'tanaffus yili',example:'I took a gap year.'})]];
 for(const [group,key,value] of examples){
  const result=await req('/api/study?collection='+group,a,{key,value,revision:0});
  assert.equal(result.status,200,key);
 }
 await reboot();
 for(const [group,key,value] of examples){
  const lookup='/api/study?collection='+group+'&key='+encodeURIComponent(key);
  assert.equal((await (await req(lookup,a)).json()).record.value,value);
  assert.ok(!(await (await req(lookup,b)).json()).record);
 }
 const key=examples[0][1];
 assert.equal((await req('/api/study',a,{key,value:null,revision:1})).status,200);
 assert.equal((await (await req('/api/study?key='+encodeURIComponent(key),a)).json()).record.value,null);
}));
