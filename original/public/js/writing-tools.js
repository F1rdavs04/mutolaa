import {$,esc,icon,modal,closeModal} from './common.js';
import {activeOwner,assetRequest} from './profile-session.js';
import {faithfulSentence,sentenceUnits} from './writing-suggestions.js';
import {limits,markColors,paintMarks,rebaseMarks,validMarks} from './writing-text.js';

export function answerTools(task){
 const colors=['Sariq','Yashil','Pushti'];
 return '<div class="answer-tools"><div class="writing-answer-head"><label for="writing-answer">'+'Javobingiz</label><span id="writing-count"></span></div>'+
 '<div class="mark-tools" role="group" aria-label="Tanlangan matnni belgilash"><span>'+icon('mark',18)+' Belgilash</span>'+markColors.map((c,i)=>'<button type="button" class="ink-dot '+c+'" data-paint="'+c+'" aria-label="'+colors[i]+' bilan belgilash" title="'+colors[i]+' bilan belgilash"></button>').join('')+'<button type="button" class="mark-clear" data-paint="clear">Belgini olib tashlash</button></div>'+
 '<div class="mark-editor"><div class="mark-back" aria-hidden="true"><div></div></div><textarea id="writing-answer" class="writing-answer" rows="12" lang="en" maxlength="'+limits.body+'" aria-describedby="writing-count" placeholder="'+(task===1?'Hisobotingizni':'Inshoingizni')+' ingliz tilida yozing…"></textarea></div></div>';
}
export function mountMarks(host,seed,onChange,message){
 const input=$('#writing-answer',host),box=$('.mark-back',host),ink=$('div',box);
 let before=input.value,marks=validMarks(seed,before.length)?seed:[];
 function render(){
  ink.replaceChildren();let last=0;
  for(const [a,b,color] of marks){ink.append(before.slice(last,a));const mark=document.createElement('mark');mark.className=color;mark.textContent=before.slice(a,b);ink.append(mark);last=b;}
  ink.append(before.slice(last)+'\n');ink.style.width=input.clientWidth+'px';box.scrollTop=input.scrollTop;box.scrollLeft=input.scrollLeft;
 }
 input.addEventListener('input',()=>{marks=rebaseMarks(marks,before,input.value);before=input.value;render();});
 input.onscroll=()=>{box.scrollTop=input.scrollTop;box.scrollLeft=input.scrollLeft;};
 for(const b of host.querySelectorAll('[data-paint]')){
  b.onmousedown=e=>e.preventDefault();
  b.onclick=()=>{const a=input.selectionStart,end=input.selectionEnd;if(a===end){message('Avval javobingizdan so‘z yoki gapni tanlang.');input.focus();return;}
   const next=paintMarks(marks,a,end,b.dataset.paint);if(!validMarks(next,input.value.length)){message('Bitta versiyada 600 tagacha rangli belgi saqlanadi.',true);return;}
   marks=next;render();onChange();input.focus({preventScroll:true});input.setSelectionRange(end,end);
  };
 }
 const observer=new ResizeObserver(render);observer.observe(input);render();
 return {values:()=>marks,close:()=>observer.disconnect()};
}
export function imageField(){
 return '<section class="task-image"><div><strong>Topshiriq rasmi</strong><label class="plain image-picker">Rasm tanlash<input type="file" accept="image/png,image/jpeg,image/webp" aria-label="Task 1 rasmini tanlash"></label><small>PNG, JPG, WebP · 8 MB gacha</small></div><span role="status" data-image-status></span><div data-image-view hidden><button type="button" class="image-zoom" aria-label="Rasmni kattalashtirish"><img alt="Task 1 topshirig‘i"></button><button type="button" class="mark-clear" data-image-clear>Rasmni olib tashlash</button></div></section>';
}
export function chartImage(src){
 return '<button type="button" class="image-zoom chart-image" aria-label="Rasmni kattalashtirish"><img alt="Task 1 topshirig‘i rasmi" src="'+esc(src)+'"></button>';
}
const openImage=src=>modal('<h2 id="modal-title">Task 1 rasmi</h2><img class="full-task-image" alt="Topshiriq rasmi" src="'+esc(src)+'"><div class="dialog-actions"><button class="plain" data-close>Yopish</button></div>');
export function mountImage(host,initial,signal,changed,setBusy){
 const chart=$('.chart-image',host);if(chart)chart.onclick=()=>openImage($('img',chart).getAttribute('src'));
 const panel=$('.task-image',host);if(!panel)return {id:()=>'',close(){}};
 const input=$('input',panel),img=$('img',panel),view=$('[data-image-view]',panel),status=$('[data-image-status]',panel),owner=activeOwner();
 let id=initial||'',url='',seq=0;
 function show(blob){if(url)URL.revokeObjectURL(url);url=blob?URL.createObjectURL(blob):'';if(url)img.src=url;else img.removeAttribute('src');view.hidden=!url;}
 if(id){
  const v=seq;status.textContent='Rasm yuklanmoqda…';
  assetRequest('image',id,null,owner,signal).then(blob=>{if(!signal.aborted&&v===seq){show(blob);status.textContent='';}}).catch(()=>{if(!signal.aborted&&v===seq)status.textContent='Rasm ochilmadi. Yozuvni qayta oching yoki boshqa rasm tanlang.';});
 }
 input.onchange=async()=>{
  const file=input.files[0];input.value='';if(!file)return;
  if(!(file.type?['image/jpeg','image/webp','image/png'].includes(file.type):/\.(png|jpe?g|webp)$/i.test(file.name))||file.size>8*1048576){status.textContent='8 MB gacha JPG, PNG yoki WebP tanlang.';return;}
  seq++;const next=crypto.randomUUID();input.disabled=true;setBusy(true);status.textContent='Rasm profilga yuklanmoqda…';
  try{await assetRequest('image',next,file,owner,signal);if(signal.aborted)return;id=next;show(file);status.textContent='Rasm yuklandi.';setBusy(false);changed();}
  catch(err){if(!signal.aborted)status.textContent=err.message;}
  finally{if(!signal.aborted){input.disabled=false;setBusy(false);}}
 };
 $('[data-image-clear]',panel).onclick=()=>{if(input.disabled)return;seq++;id='';show(null);status.textContent='';changed();};
 $('.image-zoom',panel).onclick=()=>openImage(url);
 return {id:()=>id,close(){seq++;show(null);}};
}
function modelSuggestion(text,signal,progress){
 return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(new Error('Bekor qilindi.'));return;}
  const frame=document.createElement('iframe'),channel=new MessageChannel(),units=sentenceUnits(text);let timer;
  const stop=()=>finish(new Error('Bekor qilindi.'));
  const finish=(err,value)=>{clearTimeout(timer);channel.port1.close();frame.remove();signal.removeEventListener('abort',stop);if(err)reject(err);else resolve(value);};
  const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>finish(new Error('Modeldan javob kelmadi. Boshqa qurilmada qayta urining yoki ChatGPT usulidan foydalaning.')),120000);};
  frame.hidden=true;frame.title='Insho grammatikasini tekshirish';frame.setAttribute('sandbox','allow-scripts');frame.src='grammar-engine.html';
  channel.port1.onmessage=e=>{arm();const {type,value}=e.data||{};
   if(type==='status')progress(String(value));else if(type==='result'&&Array.isArray(value)&&value.length===units.length){
    const result=units.map((unit,i)=>{const original=unit.trim(),candidate=value[i];
      if(!original||typeof candidate!=='string'||!faithfulSentence(original,candidate))return unit;
      return unit.match(/^\s*/)[0]+candidate+unit.match(/\s*$/)[0];
    }).join('');
    finish(null,result);
   }else if(type==='error')finish(new Error(value));
  };
  frame.onload=()=>frame.contentWindow?.postMessage({kind:'proofread',units},'*',[channel.port2]);
  signal.addEventListener('abort',stop,{once:true});arm();document.body.append(frame);
 });
}
const instructions='Polish the following IELTS Academic Writing response in natural English. Preserve the student’s position, ideas, examples and paragraph structure. Fix grammar, word choice and cohesion. For Task 1 preserve every reported figure and comparison. Do not add data, claims, band scores or commentary. Return only the edited response.';
export function polishDialog(entry,onAccept){
 const prompt=instructions+'\n\nTask '+entry.task+'\n'+entry.prompt+'\n\nStudent response:\n'+entry.body;
 modal('<h2 id="modal-title">AI bilan tahrirlash</h2><p>Taklifni o‘qib, xohlasangiz o‘zgartiring. Qabul qilsangiz, u yangi versiyaga yoziladi.</p>'+
 '<button type="button" class="primary" data-native hidden>Qurilmadagi AI bilan tahrirlash</button><div class="ai-model-choice"><button type="button" class="plain" data-model>AI bilan grammatikani tekshirish</button><small>Model qurilmaga yuklanadi (taxminan 100 MB). Insho brauzerda tekshiriladi.</small></div><details class="ai-alternative"><summary>ChatGPT’da tahrirlash</summary><div class="ai-transfer"><button type="button" class="plain" data-copy>Topshiriq va inshoni nusxalash</button><a href="https://chatgpt.com/" class="plain" target="_blank" rel="noopener noreferrer">ChatGPT’ni ochish ↗</a></div>'+
 '<p class="ai-hint" data-hint>ChatGPT’ga nusxalangan matnni yuboring. Tahrirlangan javobni quyidagi maydonga qo‘ying.</p><textarea class="ai-manual" aria-label="Nusxalanadigan topshiriq va insho" hidden readonly></textarea></details>'+
 '<details class="ai-source"><summary>Asl matn · Versiya '+entry.edition+'</summary><p lang="en">'+esc(entry.body)+'</p></details><label class="ai-label" for="polish-proposal">Tahrirlangan variant</label><textarea id="polish-proposal" lang="en" rows="8" maxlength="'+limits.body+'" placeholder="AI taklifi shu yerda ko‘rinadi yoki uni shu yerga qo‘ying."></textarea><p data-ai-status role="status"></p>'+
 '<div class="dialog-actions"><button type="button" class="plain" data-close>Bekor qilish</button><button type="button" class="primary" data-accept disabled>Versiya '+(entry.edition+1)+' sifatida saqlash</button></div>',d=>{
  const output=$('#polish-proposal',d),status=$('[data-ai-status]',d),accept=$('[data-accept]',d),native=$('[data-native]',d);
  const abort=new AbortController(),options={tone:'more-formal',format:'plain-text',length:'as-is',outputLanguage:'en'};
  let session;
  d.addEventListener('close',()=>{abort.abort();session?.destroy();},{once:true});
  const engine=globalThis.Rewriter;
  if(engine?.availability)engine.availability(options).then(state=>{if(state!=='unavailable'&&!abort.signal.aborted){native.hidden=false;if(state==='downloadable')native.textContent='AI modelini yuklab tahrirlash';}}).catch(()=>{});
  const model=$('[data-model]',d);
  model.onclick=async()=>{
   model.disabled=native.disabled=true;output.readOnly=true;output.oninput();status.textContent='AI modeli ochilmoqda…';
   try{const proposed=await modelSuggestion(entry.body,abort.signal,s=>{status.textContent=s;});
    if(!abort.signal.aborted){output.value=proposed;status.textContent=proposed===entry.body?'Asl mazmunni saqlaydigan grammatik tuzatish topilmadi.':'Taklif tayyor. So‘zlar va raqamlarni asl matn bilan tekshiring.';}
   }catch(err){if(!abort.signal.aborted){status.textContent=err.message;$('.ai-alternative',d).open=true;}}
   finally{if(!abort.signal.aborted){model.disabled=native.disabled=false;output.readOnly=false;output.oninput();}}
  };
  native.onclick=async()=>{
   model.disabled=native.disabled=true;status.textContent='AI matnni tayyorlamoqda…';output.readOnly=true;
   try{session=await engine.create({...options,signal:abort.signal,sharedContext:instructions,monitor(m){m.addEventListener('downloadprogress',e=>{status.textContent='AI modeli yuklanmoqda · '+Math.round(e.loaded*100)+'%';});}});
    const proposed=await session.rewrite(entry.body,{signal:abort.signal,context:'IELTS Academic Writing Task '+entry.task+'. '+entry.prompt});
    if(!abort.signal.aborted){output.value=proposed.trim();status.textContent='Taklif tayyor. Matnni ko‘rib chiqing.';}
   }catch{if(!abort.signal.aborted)status.textContent='Qurilmadagi AI ishga tushmadi. Grammatik model yoki ChatGPT usulini tanlang.';}
   finally{if(!abort.signal.aborted){model.disabled=native.disabled=false;output.readOnly=false;output.oninput();}}
  };
  $('[data-copy]',d).onclick=async()=>{try{await navigator.clipboard.writeText(prompt);status.textContent='Nusxalandi. ChatGPT’ni ochib yuboring.';}catch{const t=$('.ai-manual',d);t.hidden=false;t.value=prompt;t.focus();t.select();status.textContent='Tanlangan matnni nusxalang.';}};
  output.oninput=()=>{accept.disabled=!output.value.trim()||output.readOnly;};
  accept.onclick=async()=>{const proposed=output.value.trim();if(!proposed)return;accept.disabled=true;native.disabled=true;
   try{await onAccept(proposed);if(d.open&&!abort.signal.aborted)closeModal();}
   catch(err){if(!abort.signal.aborted){status.textContent=err.message;accept.disabled=false;native.disabled=false;}}
  };
 });
}
