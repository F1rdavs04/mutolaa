import {$,all,esc,icon,logo,toggleFullscreen,modal,closeModal,notify,formatTime,jump} from './common.js';
import {read,update,resume,pause,finish} from './store.js';
import {listeningQuestions} from './listening-questions.js';
import {mountTranscript} from './vocab-capture.js';
import {rememberSource} from './vocab-sources.js';
import {questionHighlights} from './listening-highlights.js';

const filled=(value)=>String(value??'').trim().length>0;
export function enlargeFigure(part,from){
 const figure=part.groups.find(g=>g.from===Number(from))?.figure;
 if(figure)modal('<h2 id="modal-title">'+esc(part.title)+'</h2><div class="cdi-enlarged"><img src="'+esc(figure.src)+'" alt="'+esc(figure.alt)+'"></div><div class="dialog-actions"><button class="plain" data-close>Yopish</button></div>');
}

export function listeningExam(initial,parts){
 let releaseTranscript=()=>{};
 const id=initial.id,full=parts.length>1;
 let a=resume(id)||initial;
 const indices=parts.flatMap(p=>p.items.map(q=>q.n));
 const inBounds=i=>Number.isInteger(i)&&i>=0&&i<parts.length;
 let partIndex=inBounds(a.part)?a.part:0;
 let current=parts[partIndex].items.some(q=>q.n===a.current)?a.current:parts[partIndex].items[0].n;
 let audioIndex=inBounds(a.audioPart)?a.audioPart:partIndex;
 let lastSecond=-1,open=true,size=0,started=false,ready=false;
 const host=$('#app');
 const part=()=>parts[partIndex];
 const redirect=a=>{closeModal();location.replace(a?'#review/'+id:'#history')};
 function set(fn){
  const fresh=update(id,fn);
  if(!fresh||fresh.finished){if(open)redirect(fresh);return false}
  a=fresh;return true;
 }
 host.innerHTML='<main class="exam cdi-exam" id="listening-exam" lang="en"><header class="exam-bar"><div class="exam-brand">'+logo(32)+'<b>Listening</b></div><div class="exam-clock" id="cdi-clock" aria-label="Audio position"><strong id="clock-text"></strong><small>audio</small></div>'+
 '<div class="exam-tools"><button class="exam-icon" id="cdi-notes" aria-label="Notes" title="Notes">'+icon('notes')+'</button><button class="exam-icon" id="cdi-size" aria-label="Text size" title="Text size">Aa</button><button class="exam-icon fullscreen" id="cdi-full" aria-label="Full screen" title="Full screen">'+icon('full')+'</button><button class="exam-icon" id="cdi-exit" title="Save and exit" aria-label="Save and exit">'+icon('exit')+'</button></div></header>'+
 '<div class="cdi-audio"><div class="cdi-playback"><button id="cdi-play" class="audio-button"></button>'+(!full?'<button id="cdi-replay" class="audio-text" title="Replay this recording" aria-label="Replay this recording">'+icon('redo',16)+'</button>':'')+'<span id="audio-info"></span></div><progress id="cdi-progress" max="1" value="0" aria-label="Audio progress"></progress><label class="volume-control">'+icon('volume',18)+'<span>Volume</span><input id="cdi-volume" type="range" min="0" max="100" step="1" aria-label="Volume"></label><audio id="cdi-audio" preload="metadata"></audio></div>'+
 '<p id="cdi-audio-status" role="status" hidden></p><div class="part-banner"><div><strong id="part-name"></strong><span id="part-instruction"></span></div><button class="flag" id="cdi-flag"></button></div>'+
 '<div class="cdi-stage"><div class="cdi-scroll"><article class="cdi-sheet"><h1 id="cdi-topic"></h1><div id="listen-form"></div><div id="cdi-script"></div></article></div><div class="exam-steps"><button id="cdi-prev" aria-label="Previous question">'+icon('prev',24)+'</button><button id="cdi-next" aria-label="Next question">'+icon('next',24)+'</button></div></div>'+
 '<footer class="exam-foot cdi-footer"><nav class="parts-nav" aria-label="Question navigation"></nav><button class="finish" id="listen-finish">'+icon('check',18)+' Finish test</button></footer></main>';
 const player=$('#cdi-audio'),form=$('#listen-form'),scroller=$('.cdi-scroll'),play=$('#cdi-play');
 const highlights=questionHighlights(form,part,()=>a,set);
 const volume=$('#cdi-volume'),flag=$('#cdi-flag');
 player.volume=Number.isFinite(a.volume)?Math.max(0,Math.min(1,a.volume)):0.8;
 volume.value=Math.round(player.volume*100);
 function audioStatus(message=''){const el=$('#cdi-audio-status');el.textContent=message;el.hidden=!message}
 function storePosition(force=false){
  if(!ready||!open||a.audioFinished)return;
  const second=Math.floor(player.currentTime);
  if(!Number.isFinite(second)||second===lastSecond||(!force&&lastSecond>=0&&Math.abs(second-lastSecond)<3))return;
  const pid=parts[audioIndex].id;
  if(set(x=>{x.audioPart=audioIndex;x.positions??={};x.positions[pid]=second}))lastSecond=second;
 }
 function updateAudioBar(){
  const running=!player.paused&&!player.ended;
  const ended=!!a.audioFinished;
  const action=running?(full?'Audio playing':'Pause audio'):started||a.positions?.[parts[audioIndex].id]?'Resume audio':'Start audio';
  play.innerHTML=icon(running?(full?'headphones':'pause'):'play',18)+'<span>'+action+'</span>';
  play.disabled=full&&running;play.hidden=ended;
  $('#audio-info').textContent=ended?'Check your answers':'Audio · Part '+parts[audioIndex].part;
 }
 function tick(){
  if(!open)return;
  const fresh=read(id);if(!fresh||fresh.finished){redirect(fresh);return}a=fresh;
  const track=parts[audioIndex];
  const length=ready&&Number.isFinite(player.duration)?player.duration:track.duration;
  const position=a.audioFinished?length:ready?player.currentTime:(a.positions?.[track.id]||0);
  $('#clock-text').textContent=formatTime(position)+' / '+formatTime(length);
  $('#cdi-progress').value=length>0?Math.min(1,position/length):0;
 }
 function playAudio(){
  if(a.audioFinished)return;
  player.play().then(()=>{if(open){started=true;audioStatus();updateAudioBar()}}).catch(()=>{if(open){audioStatus('Audio boshlanmadi. Ijro tugmasini yana bosing.');updateAudioBar()}});
 }
 function loadTrack(i,autoplay=false,restart=false){
  player.onloadedmetadata=player.ontimeupdate=null;ready=false;player.pause();
  audioIndex=i;const recording=parts[i];
  set(x=>{x.audioPart=i});
  const at=restart?0:Number(a.positions?.[recording.id])||0;
  lastSecond=-1;started=at>0;
  player.onloadedmetadata=()=>{
   if(i!==audioIndex||!open)return;
   if(at>0&&Number.isFinite(player.duration))player.currentTime=Math.min(at,Math.max(0,player.duration-0.25));
   ready=true;player.ontimeupdate=()=>storePosition();updateAudioBar();tick();
  };
  audioStatus();player.src=recording.audio;updateAudioBar();
  if(autoplay)playAudio();
 }
 function nav(){
  $('.cdi-footer .parts-nav').innerHTML=parts.map((p,i)=>'<div class="part-nav '+(i===partIndex?'active':'')+'"><button class="part-link" data-track="'+i+'" '+(i===partIndex?'aria-current="step"':'')+'>Part '+p.part+(i===partIndex?'':' <small>'+p.items.filter(q=>filled(a.answers[q.n])).length+' of '+p.items.length+'</small>')+'</button>'+(i===partIndex?'<div class="numbers">'+p.items.map(q=>{
   const answered=filled(a.answers[q.n]),flagged=!!a.flags[q.n];
   return '<button class="num '+(answered?'filled ':'')+(flagged?'flagged':'')+'" data-go="'+q.n+'" '+(q.n===current?'aria-current="step"':'')+' aria-label="Question '+q.n+(answered?', answered':'')+(flagged?', flagged':'')+'">'+q.n+'</button>';
  }).join('')+'</div>':'')+'</div>').join('');
  flag.innerHTML=icon('flag',18)+' Flag '+current;
  flag.setAttribute('aria-pressed',String(!!a.flags[current]));
  $('#cdi-prev').disabled=current===indices[0];$('#cdi-next').disabled=current===indices.at(-1);
 }
 function showContent(){
  const p=part();releaseTranscript();rememberSource(p.id);
  releaseTranscript=mountTranscript($('#cdi-script'),p,p.transcript);
  $('#part-name').textContent='Part '+p.part;
  $('#part-instruction').textContent='Listen and answer questions '+p.items[0].n+'–'+p.items.at(-1).n+'.';
  $('#cdi-topic').textContent=p.title;
  form.innerHTML=listeningQuestions(p,a.answers);highlights.paint();
  scroller.scrollTop=0;nav();
 }
 function locate(n){
  const q=part().items.find(q=>q.n===n);
  const control=q.pool?form.querySelector('[data-pool="'+q.pool[0]+'"]'):form.querySelector('[data-lq="'+n+'"]');
  if(!control)return;
  const anchor=control.closest('[data-question]')||control;
  anchor.scrollIntoView({block:'center',inline:'nearest'});control.focus({preventScroll:true});
 }
 function go(n,focus=true){
  const i=parts.findIndex(p=>p.items.some(q=>q.n===n));if(i<0)return;
  const changed=i!==partIndex;
  if(!set(x=>{x.part=i;x.current=n}))return;
  current=n;partIndex=i;
  if(changed)showContent();else nav();
  if(focus)locate(n);
 }
 function syncCurrent(n){if(n!==current&&set(x=>{x.current=n})){current=n;nav()}}
 function editAnswer(input){
  const n=Number(input.dataset.lq);
  if(input.type==='radio'&&!input.checked)return;
  if(set(x=>{x.answers[n]=input.value;x.current=n})){current=n;nav()}
 }
 form.oninput=e=>{const input=e.target;if(input.matches('input[type=text][data-lq]'))editAnswer(input)};
 form.onchange=e=>{
  const input=e.target;
  if(input.matches('select[data-lq],input[type=radio][data-lq]')){editAnswer(input);return}
  if(!input.dataset.pool)return;
  const q=part().items.find(q=>q.n===Number(input.dataset.pool)),ns=q.pool;
  let choice=ns.find(n=>a.answers[n]===input.value);
  if(input.checked){
   choice=ns.find(n=>!filled(a.answers[n]));
   if(choice===undefined){input.checked=false;notify('Bu guruhda '+ns.length+' ta javob tanlash mumkin.');return}
  }else if(choice===undefined)return;
  if(set(x=>{x.answers[choice]=input.checked?input.value:'';x.current=choice})){current=choice;nav()}
 };
 form.onfocusin=e=>{
  const input=e.target;
  if(input.dataset.lq)syncCurrent(Number(input.dataset.lq));
  else if(input.dataset.pool){const q=part().items.find(q=>q.n===+input.dataset.pool);if(!q.pool.includes(current))syncCurrent(q.n)}
 };
 form.onclick=e=>{const b=e.target.closest('[data-enlarge]');if(b)enlargeFigure(part(),b.dataset.enlarge)};
 form.ondragstart=e=>{const b=e.target.closest('[data-letter]');if(b){e.dataTransfer.setData('text/plain',b.dataset.letter);e.dataTransfer.effectAllowed='copy'}};
 form.ondragover=e=>{if(e.target.closest('.cdi-match,.cdi-drop'))e.preventDefault()};
 form.ondrop=e=>{const row=e.target.closest('.cdi-match,.cdi-drop');if(!row)return;e.preventDefault();const field=$('select',row),v=e.dataTransfer.getData('text/plain');if([...field.options].some(o=>o.value===v)&&v){field.value=v;editAnswer(field)}};
 $('.cdi-footer').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-track'))go(parts[+b.dataset.track].items[0].n);
  if(b.dataset.go)go(+b.dataset.go);
 };
 $('#cdi-prev').onclick=()=>go(indices[indices.indexOf(current)-1]);
 $('#cdi-next').onclick=()=>go(indices[indices.indexOf(current)+1]);
 flag.onclick=()=>{if(set(x=>x.flags[current]=!x.flags[current]))nav()};
 $('#cdi-notes').onclick=()=>{
  const n=current;
  modal('<h2 id="modal-title">'+n+'-savol uchun qayd</h2><label class="note-label">Qaydingiz<textarea id="listening-note" rows="4" maxlength="3000">'+esc(a.notes[n]||'')+'</textarea></label><div class="dialog-actions"><button class="plain" data-close>Bekor qilish</button><button class="primary" id="save-note">Saqlash</button></div>',d=>{
   $('#save-note',d).onclick=()=>{const note=$('#listening-note',d).value.trim();set(x=>{x.notes[n]=note});closeModal()};
  });
 };
 $('#cdi-size').onclick=()=>{size=(size+1)%3;$('#listening-exam').style.setProperty('--exam-size',[1,1.13,1.27][size]+'rem')};
 $('#cdi-full').onclick=toggleFullscreen;
 $('#cdi-exit').onclick=()=>{storePosition(true);jump('mocks/listening')};
 play.onclick=()=>{if(!full&&!player.paused){player.pause();return}playAudio()};
 if(!full)$('#cdi-replay').onclick=()=>{player.currentTime=0;storePosition(true);playAudio()};
 volume.oninput=()=>{player.volume=Number(volume.value)/100;set(x=>{x.volume=player.volume})};
 player.onplay=player.onpause=updateAudioBar;
 player.onerror=()=>audioStatus('Audio yuklanmadi. Internet aloqasini tekshiring va ijro tugmasini bosing.');
 player.onended=()=>{
  storePosition(true);
  if(audioIndex+1<parts.length){const i=audioIndex+1;if(partIndex===audioIndex)go(parts[i].items[0].n,false);loadTrack(i,true,true);return}
  if(full){set(x=>{x.audioFinished=true});audioStatus('Audio tugadi. Javoblaringizni tekshirib topshiring.');tick()}
  else audioStatus('Audio tugadi. Javoblaringizni tekshirib topshiring yoki qayta tinglang.');
  updateAudioBar();
 };
 $('#listen-finish').onclick=()=>{
  const done=indices.filter(n=>filled(a.answers[n])).length,flags=indices.filter(n=>a.flags[n]);
  modal('<h2 id="modal-title">Listening testini topshirish</h2><p>'+a.count+' savoldan '+done+' tasiga javob berdingiz.</p>'+(flags.length?'<p>Tekshirish uchun belgilangan savollar</p><div class="flag-list">'+flags.map(n=>'<button class="plain" data-check="'+n+'">'+n+'</button>').join('')+'</div>':'')+
   '<div class="dialog-actions"><button class="plain" data-close>Testga qaytish</button><button class="primary" id="confirm-listen">Topshirish va tahlil</button></div>',d=>{
    all('[data-check]',d).forEach(b=>b.onclick=()=>{closeModal();go(+b.dataset.check)});
    $('#confirm-listen',d).onclick=()=>{storePosition(true);redirect(finish(id))};
   });
 };
 const onHide=()=>{storePosition(true);pause(id)};
 const visibility=()=>{if(document.hidden)onHide();else if(open){a=resume(id)||a;tick()}};
 window.addEventListener('pagehide',onHide);document.addEventListener('visibilitychange',visibility);
 showContent();if(current!==part().items[0].n)locate(current);
 if(a.audioFinished){updateAudioBar();audioStatus('Audio tugadi. Javoblaringizni tekshirib topshiring.')}else loadTrack(audioIndex);
 tick();const timer=setInterval(tick,500);
 return ()=>{const final=read(id);if(final&&!final.finished)onHide();open=false;releaseTranscript();highlights.close();clearInterval(timer);window.removeEventListener('pagehide',onHide);document.removeEventListener('visibilitychange',visibility);
  player.onplay=player.onpause=player.onended=player.onloadedmetadata=player.ontimeupdate=player.onerror=null;player.pause();player.removeAttribute('src');player.load();
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
 };
}
