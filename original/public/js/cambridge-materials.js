import {$,esc,modal,closeModal,notify} from './common.js';
import {bookName,partLabel,parseKey} from './cambridge-model.js';
import {openPdfText,extractPages} from './cambridge-pdf.js';

import {api,activeOwner,managedProfile,assetRequest} from './profile-session.js';
import {materialKey} from './study-keys.js';
let connection;
function database() {
  if (!connection) connection = new Promise((resolve,reject)=>{
    if (!window.indexedDB) {reject(new Error('Bu brauzer fayllarni saqlay olmaydi.'));return;}
    const request = indexedDB.open('mutolaa-cambridge-materials',1);
    request.onupgradeneeded = ()=>request.result.createObjectStore('parts');
    request.onerror = ()=>reject(request.error);
    request.onsuccess = ()=>{const db=request.result;db.onversionchange=()=>{db.close();connection=null;};resolve(db);};
  }).catch(error=>{connection=null;throw error;});
  return connection;
}
const prefix=(owner,book,test)=>[owner,book,test].join('/')+'/';
async function localMaterials(owner,book,test) {
  const db=await database(), key=prefix(owner,book,test);
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('parts','readonly'), data={};
    const scan=tx.objectStore('parts').openCursor(IDBKeyRange.bound(key,key+'\uffff'));
    scan.onsuccess=()=>{const cursor=scan.result;if(cursor){data[cursor.key.slice(key.length)]=cursor.value;cursor.continue();}};
    tx.oncomplete=()=>resolve(data);
    tx.onabort=tx.onerror=()=>reject(tx.error||new Error('Materiallar ochilmadi.'));
  });
}
async function cacheMaterial(owner,c,slot,patch) {
  const db=await database(), key=prefix(owner,c.book,c.test)+slot.id;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('parts','readwrite'), table=tx.objectStore('parts');
    const read=table.get(key);let saved;
    read.onsuccess=()=>{saved={...read.result,...patch};table.put(saved,key);};
    tx.oncomplete=()=>resolve(saved);
    tx.onabort=tx.onerror=()=>reject(tx.error||new Error('Material saqlanmadi.'));
  });
}
const materialFields=['text','questions','keyText','evidence','seconds','audioName','audioId'];
function materialData(value,revision){return {...value,cloudRevision:revision,audio:value.audioId||value.audio||null};}
async function saveMaterial(owner,c,slot,patch,base={}){
  if(activeOwner()!==owner)throw new Error('Profil o‘zgardi. Materialni qayta oching.');
  const data={};for(const field of materialFields)if(base[field]!==undefined)data[field]=base[field];
  for(const field of materialFields)if(patch[field]!==undefined)data[field]=patch[field];
  const localAudio=patch.audio instanceof Blob?patch.audio:!data.audioId&&base.audio instanceof Blob?base.audio:null;
  if(localAudio){
    if(localAudio.size>48*1048576)throw new Error('Listening audiosi 48 MB dan oshmasin.');
    const id=crypto.randomUUID();await assetRequest('audio',id,localAudio,owner);data.audioId=id;
  }
  const {record}=await api('/api/study?collection=material',{withProfile:true,owner,method:'PUT',body:{key:materialKey(c.book,c.test,slot.id),value:JSON.stringify(data),revision:base.cloudRevision||0}});
  return materialData(data,record.revision);
}
export async function loadMaterials(owner,book,test){
  const remote={},pref=book+'/'+test+'/';let after='';
  try{do{
    const result=await api('/api/study?'+new URLSearchParams({collection:'material',prefix:pref,after}),{withProfile:true,owner});
    for(const record of result.items)if(record.value!==null)remote[record.key.slice(pref.length)]=materialData(JSON.parse(record.value),record.revision);
    after=result.next;
  }while(after);}catch(err){
    if(managedProfile()||activeOwner()!==owner||[401,403,409].includes(err.status))throw err;
    const cached=await localMaterials(owner,book,test).catch(()=>({}));
    if(!Object.keys(cached).length)throw err;
    notify('Profilga ulanish uzildi. Shu qurilmadagi Cambridge materiallari ochildi.');
    return Object.fromEntries(Object.entries(cached).map(([id,data])=>[id,materialData(data,data.cloudRevision||0)]));
  }
  if(managedProfile()||activeOwner()!==owner)return remote;
  const local=await localMaterials(owner,book,test).catch(()=>({}));
  for(const [id,value] of Object.entries(local)){
    if(value.cloudMigrated)continue;
    if(!remote[id]){
      const c={book,test},slot={id};
      try{remote[id]=await saveMaterial(owner,c,slot,value);await cacheMaterial(owner,c,slot,{...remote[id],audio:value.audio||null,cloudMigrated:true});}
      catch{remote[id]=value;notify('Cambridge materiali hozircha faqat shu qurilmada. Profilga yuklash uchun materialni ochib saqlang.');}
    }
  }
  return remote;
}
let migrationOwner=null;
export async function migrateMaterials(owner){
  if(!owner||managedProfile()||migrationOwner===owner)return;
  migrationOwner=owner;
  try{
    const db=await database(),prefix=String(owner)+'/';
    const groups=await new Promise((resolve,reject)=>{
      const tx=db.transaction('parts','readonly'),seen=new Set(),q=tx.objectStore('parts').openKeyCursor(IDBKeyRange.bound(prefix,prefix+'\uffff'));
      q.onsuccess=()=>{const cursor=q.result;if(cursor){seen.add(String(cursor.key).split('/').slice(1,3).join('/'));cursor.continue();}};
      tx.oncomplete=()=>resolve([...seen]);tx.onerror=()=>reject(tx.error);
    });
    for(const group of groups){if(activeOwner()!==owner||managedProfile())return;const [book,test]=group.split('/').map(Number);await loadMaterials(owner,book,test);}
  }catch{migrationOwner=null;}
}
export function materialDialog(owner,c,slot,materials,onSaved) {
  const data=materials[slot.id]||{}, reading=slot.skill==='reading', first=slot.first, last=slot.last;
  const field=(name,label,rows)=>'<label>'+label+'<textarea name="'+name+'" rows="'+rows+'" maxlength="220000">'+esc(data[name]||'')+'</textarea></label>';
  modal('<small class="dialog-label">'+bookName(c.book,c.test)+' · '+partLabel(slot.skill,slot.part)+'</small><h2 id="modal-title">Material ulash</h2>'+
    '<form id="cam-material" class="cam-material-form"><p>Material tanlangan profilga saqlanadi.</p>'+
    (!reading?'<label>Listening audiosi<input type="file" name="audio" accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac,.opus"></label>'+
    (data.audio?'<small>Ulangan audio · '+esc(data.audioName)+'</small>':''):'')+
    field('text',reading?'Passage matni':'Transkript',5)+
    '<details class="cam-file"><summary>PDF yoki TXT fayldan matn olish</summary><label>Manba fayli<input type="file" name="textFile" accept=".pdf,.txt,application/pdf,text/plain"></label>'+
    '<div id="cam-file-pages" class="cam-file-pages" hidden><label>Birinchi bet<input name="firstPage" type="number" value="1" min="1"></label><label>Oxirgi bet<input name="lastPage" type="number" value="1" min="1"></label><span id="cam-page-count"></span></div>'+
    '<label>Qayerga joylansin?<select name="destination"><option value="text">'+(reading?'Passage matni':'Transkript')+'</option><option value="questions">Savollar</option><option value="keyText">Javob kaliti</option><option value="evidence">Dalillar</option></select></label>'+
    '<button type="button" class="plain" name="extract" disabled>Matnni olish</button><p id="cam-file-state" role="status"></p></details>'+
    field('questions','Savollar va variantlar',4)+'<small>Har bir savolni o‘z raqamidan boshlang. Masalan, '+first+'. Question…</small>'+
    field('keyText','Javob kaliti · '+first+'–'+last,3)+'<small>Har qatorda bitta javob. Muqobil javoblar uchun | belgisini ishlating. Istalgan tartibdagi juftlik uchun '+first+'–'+(first+1)+'. A; C yozing.</small>'+
    field('evidence','Savol raqami va javobni tasdiqlovchi asl gap',2)+
    '<p data-msg role="alert" hidden></p><div class="dialog-actions"><button class="plain" type="button" data-close>Bekor qilish</button><button class="primary" type="submit">Saqlash</button></div></form>',d=>{
    const form=$('#cam-material',d), f=form.elements, button=$('[type=submit]',form), msg=$('[data-msg]',form);
    function show(message){msg.hidden=false;msg.textContent=message;}
    let pdf=null,seq=0;
    d.addEventListener('close',()=>{seq++;if(pdf){pdf.destroy().catch(()=>{});pdf=null;}},{once:true});
    const fileState=$('#cam-file-state',d),pages=$('#cam-file-pages',d);
    f.textFile.onchange=async()=>{
      const version=++seq,file=f.textFile.files[0];f.extract.disabled=true;pages.hidden=true;
      if(pdf){pdf.destroy().catch(()=>{});pdf=null;}fileState.textContent='';if(!file)return;
      try{
        if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){
          fileState.textContent='PDF ochilmoqda…';const opened=await openPdfText(file);
          if(seq!==version||!d.open){opened.destroy().catch(()=>{});return;}
          pdf=opened;f.firstPage.value=f.lastPage.value='1';f.firstPage.max=f.lastPage.max=String(pdf.numPages);
          $('#cam-page-count',d).textContent='Jami '+pdf.numPages+' bet';pages.hidden=false;
        }
        f.extract.disabled=false;fileState.textContent='Kerakli maydonni tanlang va matnni oling.';
      }catch(err){if(seq===version)fileState.textContent=err.name==='PasswordException'?'PDF parol bilan himoyalangan. Ochiq nusxa yoki TXT fayl tanlang.':'Fayl ochilmadi. TXT fayl yoki matndan foydalaning.';}
    };
    f.extract.onclick=async()=>{
      const version=seq,file=f.textFile.files[0],target=f[f.destination.value];if(!file)return;
      f.extract.disabled=true;fileState.textContent='Matn olinmoqda…';
      try{
        const text=pdf?await extractPages(pdf,Number(f.firstPage.value),Number(f.lastPage.value)):await file.text();
        if(seq!==version||!d.open)return;
        if(!text.trim()||text.length>220000)throw new Error('Fayldan faqat shu qism matnini tanlang.');
        const joined=target.value.trim()?target.value.trim()+'\n\n'+text:text;
        if(joined.length>220000)throw new Error('Maydonda faqat shu qism matnini qoldiring.');
        target.value=joined;fileState.textContent='Matn joylandi. Tartibini tekshirib, «Saqlash»ni bosing.';
      }catch(err){if(seq===version)fileState.textContent=err.message||'Matn olinmadi.';}
      finally{if(seq===version)f.extract.disabled=false;}
    };
    form.onsubmit=async e=>{
      e.preventDefault();if(button.disabled)return;button.disabled=true;msg.hidden=true;
      try {
        parseKey(f.keyText.value,first,last);
        const patch={};for(const name of ['text','questions','keyText','evidence'])if(f[name].value.trim()!==(data[name]||''))patch[name]=f[name].value.trim();
        const file=f.audio?.files[0];
        if(file) {
          if(!file.size || !(file.type.startsWith('audio/') || /\.(mp3|m4a|aac|ogg|opus|wav|flac)$/i.test(file.name)))throw new Error('Listening uchun audio fayl tanlang.');
          patch.audio=file;patch.audioName=file.name;
          patch.seconds=await audioDuration(file);
        }
        const saved=await saveMaterial(owner,c,slot,patch,data);
        if(!form.isConnected||!d.open)return;
        materials[slot.id]=saved;if(!managedProfile())cacheMaterial(owner,c,slot,{...saved,audio:file||data.audio||null,cloudMigrated:true}).catch(()=>{});closeModal();notify('Material saqlandi.');onSaved();
      } catch(err) {show(err.name==='QuotaExceededError'?'Qurilmada audio uchun yetarli joy yo‘q.':err.message||'Qayta urinib ko‘ring.');}
      finally{button.disabled=false;}
    };
  });
}
function audioDuration(blob) {
  return new Promise((resolve,reject)=>{
    const media=new Audio(), url=URL.createObjectURL(blob);
    const done=ok=>{
      clearTimeout(timer);const seconds=media.duration;
      media.onloadedmetadata=media.onerror=null;media.removeAttribute('src');media.load();URL.revokeObjectURL(url);
      if(ok)resolve(Number.isFinite(seconds)?seconds:0);else reject(new Error('Audio ochilmadi. MP3 yoki M4A formatini sinab ko‘ring.'));
    };
    const timer=setTimeout(()=>done(false),12000);
    media.preload='metadata';media.onloadedmetadata=()=>done(true);media.onerror=()=>done(false);media.src=url;
  });
}
export function mountAudio(element,material,onEnded) {
  if(!element||!material?.audio)return ()=>{};
  let url='',closed=false;const abort=new AbortController();
  const mount=blob=>{if(closed)return;url=URL.createObjectURL(blob);element.src=url;element.onended=onEnded||null;};
  if(material.audio instanceof Blob)mount(material.audio);
  else assetRequest('audio',material.audioId,null,activeOwner(),abort.signal).then(mount).catch(()=>{if(!closed)notify('Audioni yuklab bo‘lmadi. Qayta oching.');});
  return ()=>{closed=true;abort.abort();element.onended=null;element.pause();element.removeAttribute('src');element.load();if(url)URL.revokeObjectURL(url);};
}
