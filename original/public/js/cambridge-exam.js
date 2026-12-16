import {$,all,esc,icon,modal,closeModal,formatTime,jump} from './common.js';
import {read,update,finish,resume,pause,duration} from './store.js';
import {passageBody} from './exam.js';
import {bindWordSource,mountTranscript,questionSource,wordButton} from './vocab-capture.js';
import {camSourceId,rememberSource} from './vocab-sources.js';
import {materialDialog,mountAudio} from './cambridge-materials.js';
import {sections,partLabel,bookName,segments,itemKey,numberedQuestions,advanceReading,passageFrom,scoreCambridge} from './cambridge-model.js';

const range=s=>s.first+'–'+s.last;
const statuses={right:'To‘g‘ri',wrong:'Xato',empty:'Javobsiz',unknown:'Kalit kutilmoqda'};

const label=s=>partLabel(s.skill,s.part);

export function cambridgeExam(owner,initial,titles,materials) {
  const id=initial.id, host=$('#app');
  let attempt=resume(id)||initial, c=attempt.cambridge, stage='',slots=[],index=0, current=1, audioIndex=0, mobile='tasks';
  let stopped=false, clearAudio=()=>{}, audio=null, mediaSlot=null, lastPosition=0;
  let wordBindings=[];
  function clearWords(){wordBindings.forEach(release=>release());wordBindings=[];}
  const active=()=>slots[index];
  function latest() {
    const a=read(id);
    if(!a||a.finished){if(!stopped){closeModal();location.replace(a?'#review/'+id:'#history');}return null;}
    return a;
  }
  function change(fn) {
    const a=latest();if(!a)return false;
    if(a.cambridge.stage!==stage){attempt=a;drawStage();return false;}
    const fresh=update(id,x=>{if(x.cambridge.stage===stage)fn(x);});
    if(!fresh||fresh.finished)return false;
    attempt=fresh;return true;
  }
  function storePosition(force) {
    if(!audio||!audio.readyState||!mediaSlot||!Number.isFinite(audio.currentTime))return;
    const seconds=Math.floor(audio.currentTime);
    if((force&&seconds===lastPosition)||(!force&&Math.abs(seconds-lastPosition)<4))return;
    const a=read(id);if(!a||a.finished||a.cambridge.stage!=='listening')return;
    const key=mediaSlot;lastPosition=seconds;
    update(id,x=>{x.camPositions??={};x.camPositions[key]=seconds;});
  }
  function detach() {
    storePosition(true);if(audio){audio.ontimeupdate=audio.onloadedmetadata=audio.onplay=audio.onerror=null;}
    clearAudio();clearAudio=()=>{};audio=null;mediaSlot=null;
  }
  function audioBar(i,autoplay=false) {
    detach();
    const bar=$('#cb-audio');if(!bar)return;
    if(stage!=='listening'){bar.hidden=true;return;}
    const s=slots[i],m=materials[s.id]||{};audioIndex=i;
    bar.hidden=false;
    bar.innerHTML='<strong>'+label(s)+' · Audio</strong>'+(m.audio?
      '<audio id="cb-player" aria-label="'+label(s)+' audiosi" controls controlslist="noplaybackrate" preload="metadata"></audio>':
      '<span>Kitobdagi yozuvni tinglang yoki shu qism audiosini ulang.</span>')+
      '<button class="plain" id="cb-audio-add">Audio ulash</button><span id="cb-audio-status" role="status"></span>';
    $('#cb-audio-add').onclick=()=>materialDialog(owner,c,s,materials,()=>{audioBar(i);if(i===index)drawPart();});
    audio=$('#cb-player');if(!audio)return;
    mediaSlot=s.id;lastPosition=autoplay?0:Number(attempt.camPositions?.[s.id])||0;
    const player=audio;
    const status=$('#cb-audio-status');
    if(attempt.camAudioDone===s.id)status.textContent='Audio tugadi. Javoblaringizni tekshirib topshiring.';
    const playback=()=>player.play().catch(()=>{if(player.isConnected)$('#cb-audio-status').textContent='Ijro tugmasini bosing.';});
    clearAudio=mountAudio(player,m,()=>{
      if(stopped||player!==audio)return;
      storePosition(true);
      if(i+1<slots.length){
        if(!change(x=>{x.camAudioIndex=i+1;x.part=i+1;x.current=slots[i+1].first;}))return;
        index=i+1;current=slots[index].first;drawPart();audioBar(i+1,true);
      }else if(c.kind==='full'){
        startReading();
      }else if(change(x=>{x.camAudioDone=s.id;})){
        status.textContent='Audio tugadi. Javoblaringizni tekshirib topshiring.';
      }
    });
    player.onplay=()=>{status.textContent='';if(attempt.camAudioDone===s.id)change(x=>{delete x.camAudioDone;});};
    player.onerror=()=>{if(player.isConnected)$('#cb-audio-status').textContent='Audio ochilmadi. Faylni qayta ulang.';};
    player.onloadedmetadata=()=>{if(lastPosition>0)player.currentTime=Math.min(lastPosition,Math.max(0,player.duration-.2));if(autoplay)playback();};
    player.ontimeupdate=()=>storePosition(false);
  }
  function navigate(i,n,focus=false) {
    if(!slots[i]||n<slots[i].first||n>slots[i].last)return;
    if(!change(x=>{x.part=i;x.current=n;}))return;
    const different=i!==index;index=i;current=n;
    if(different){drawPart();if(stage==='listening'&&!materials[slots[audioIndex].id]?.audio){change(x=>{x.camAudioIndex=i;});audioBar(i);}}
    else nav();
    if(focus){mobile='tasks';$('#cb-work').dataset.pane=mobile;const holder=$('#cb-item-'+n);holder?.scrollIntoView({block:'nearest'});holder?.querySelector('input')?.focus({preventScroll:true});setMobile();}
  }
  function nav() {
    const s=active();
    $('#cb-parts').innerHTML=slots.map((p,i)=>'<button data-slot="'+i+'" aria-pressed="'+(i===index)+'">'+label(p)+'</button>').join('');
    $('#cb-nums').innerHTML=Array.from({length:s.last-s.first+1},(_,i)=>{
      const n=s.first+i,key=itemKey(stage,n);
      return '<button class="num '+(attempt.answers[key]?'filled ':'')+(attempt.flags[key]?'flagged':'')+'" data-question="'+n+'" '+(n===current?'aria-current="step"':'')+' aria-label="'+n+'-savol">'+n+'</button>';
    }).join('');
  }
  function setMobile(){all('[data-pane-button]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.paneButton===mobile)));}
  function drawPart() {
    clearWords();const s=active(),m=materials[s.id]||{};
    const meta={id:camSourceId(c,s),part:s.part,title:titles[s.skill][s.part-1]};rememberSource(meta.id);
    $('#cb-section').textContent=label(s)+' · '+range(s)+'-savollar'+(stage==='listening'?' · '+titles.listening[s.part-1]:'');
    const pane=$('#cb-reading');pane.hidden=stage!=='reading';
    if(stage==='reading'){
      const p=passageFrom(c,s,m,titles);
      pane.innerHTML='<div class="cam-pane-tools"><h2>'+esc(p.title)+'</h2>'+(m.text?'<button class="plain" id="cb-word">'+icon('bookmark',15)+' Vocabulary</button>':'')+'</div>'+
        (m.text?'<div id="cb-source" class="cam-text">'+passageBody({...p,title:''})+'</div>':'<p class="cam-missing">Kitobingizdagi '+label(s)+' matnidan foydalaning yoki uni shu yerga ulang.</p>')+'<button class="cam-small-link" id="cb-text-add">Passage matnini ulash</button>';
      if(m.text)wordBindings.push(bindWordSource($('#cb-source'),$('#cb-word'),p));
      $('#cb-text-add').onclick=()=>materialDialog(owner,c,s,materials,drawPart);
    }
    const parsed=numberedQuestions(m.questions,s.first,s.last),tasks=$('#cb-tasks');
    tasks.innerHTML='<div class="cam-pane-tools"><h2>Savollar</h2>'+(stage==='reading'&&m.questions?wordButton('Savollardan so‘z olish'):'')+'<button class="cam-small-link" id="cb-q-add">Savollarni ulash</button></div>'+
      (parsed.intro?'<p class="cam-pre" data-word-question="intro">'+esc(parsed.intro)+'</p>':'')+
      (!m.questions?'<p class="cam-missing">Javoblarni kitobdagi savol raqamlari bo‘yicha kiriting.</p>':'')+
      Array.from({length:s.last-s.first+1},(_,i)=>{
        const n=s.first+i,k=itemKey(stage,n);
        return '<div class="cam-question" id="cb-item-'+n+'"><label for="cb-q-'+n+'"><b>'+n+'</b> <span class="cam-pre" '+(parsed.prompts[n]?'data-word-question="'+n+'"':'')+'>'+esc(parsed.prompts[n]||'Javob')+'</span></label><div><input id="cb-q-'+n+'" data-answer="'+n+'" type="text" lang="en" autocomplete="off" spellcheck="false" maxlength="320" value="'+esc(attempt.answers[k]||'')+'"><button class="cam-flag" data-flag="'+n+'" aria-pressed="'+(!!attempt.flags[k])+'" aria-label="'+n+'-savolni belgilash">'+icon('flag',16)+'</button></div></div>';
      }).join('')+(stage==='listening'?'<div id="cb-transcript"></div>':'');
    if(stage==='reading'&&m.questions)wordBindings.push(bindWordSource(tasks,$('[data-vocab-picker]',tasks),questionSource(tasks,meta,true)));
    if(stage==='listening')wordBindings.push(mountTranscript($('#cb-transcript'),meta,m.text,{attach:()=>materialDialog(owner,c,s,materials,drawPart)}));
    $('#cb-q-add').onclick=()=>materialDialog(owner,c,s,materials,drawPart);
    pane.scrollTop=tasks.scrollTop=0;nav();setMobile();
  }
  function tick(){
    if(stopped)return;
    const a=latest();if(!a)return;attempt=a;
    if(a.cambridge.stage!==stage){closeModal();drawStage();return;}
    if(stage==='reading')$('#cb-time').textContent=formatTime(a.minutes?Math.max(0,Math.ceil((a.deadline-Date.now())/1000)):duration(a));
  }
  function startReading(){
    storePosition(true);
    if(change(x=>advanceReading(x,Date.now()))){closeModal();drawStage();}
  }
  function finishStage(){
    const switching=c.kind==='full'&&stage==='listening';
    const answered=Object.keys(attempt.answers).filter(k=>k.startsWith(stage+'-')&&attempt.answers[k].trim()).length;
    const total=slots.reduce((v,s)=>v+s.last-s.first+1,0);
    modal('<h2 id="modal-title">'+(switching?'Listeningni yakunlaysizmi?':'Mashqni topshirasizmi?')+'</h2><p>'+answered+' / '+total+' ta javob kiritilgan. '+(switching?'Keyin 3 ta Reading passage ochiladi.':'Topshirgach javoblaringizni tahlil qilishingiz mumkin.')+'</p><div class="dialog-actions"><button class="plain" data-close>Qaytish</button><button class="primary" id="cb-confirm">'+(switching?'Readingga o‘tish':'Topshirish')+'</button></div>',d=>{
      $('#cb-confirm',d).onclick=()=>{closeModal();const fresh=latest();if(!fresh)return;
        if(fresh.cambridge.stage!==stage){drawStage();return;}
        if(switching)startReading();
        else{finish(id);location.replace('#review/'+id);}
      };
    });
  }
  function drawStage() {
    detach();const a=latest();if(!a)return;attempt=a;c=a.cambridge;
    stage=c.stage;slots=segments(stage,c.part);
    index=Math.min(Math.max(a.part||0,0),slots.length-1);
    current=a.current>=slots[index].first&&a.current<=slots[index].last?a.current:slots[index].first;
    mobile=stage==='reading'?'source':'tasks';
    const clock=stage==='reading'?'<div class="exam-clock">'+icon('timer',18)+'<strong id="cb-time"></strong><small>'+(a.minutes?'qoldi':'sarflandi')+'</small></div>':'';
    host.innerHTML='<main class="cam-run"><header class="cam-run-head"><div class="exam-brand"><b>IELTS</b><i></i><span>'+sections[stage]+'</span></div>'+clock+'<button class="plain" id="cb-exit" aria-label="Saqlab chiqish">'+icon('exit',16)+'<span>Saqlab chiqish</span></button></header>'+
      '<div class="cam-run-meta"><div><b>'+bookName(c.book,c.test)+'</b><span id="cb-section"></span></div>'+(c.kind==='full'?'<b>'+(stage==='listening'?'1/2 · Listening':'2/2 · Reading')+'</b>':'')+'</div><div id="cb-audio" class="cam-audio" hidden></div>'+
      (stage==='reading'?'<div class="cam-mobile-panes"><button data-pane-button="source">Matn</button><button data-pane-button="tasks">Savollar</button></div>':'')+
      '<div id="cb-work" class="cam-work '+stage+'" data-pane="'+mobile+'"><section id="cb-reading" class="cam-pane"></section><section id="cb-tasks" class="cam-pane" aria-label="Javoblar"></section></div>'+
      '<footer class="cam-run-foot"><div><nav id="cb-parts" aria-label="Qismlar"></nav><nav id="cb-nums" aria-label="Savollar"></nav></div><button class="finish" id="cb-finish">'+(c.kind==='full'&&stage==='listening'?'Readingga o‘tish':'Topshirish')+'</button></footer></main>';
    $('#cb-exit').onclick=()=>{storePosition(true);jump('history');};
    $('#cb-finish').onclick=finishStage;
    $('#cb-parts').onclick=e=>{const b=e.target.closest('[data-slot]');if(b)navigate(+b.dataset.slot,slots[+b.dataset.slot].first);};
    $('#cb-nums').onclick=e=>{const b=e.target.closest('[data-question]');if(b)navigate(index,+b.dataset.question,true);};
    all('[data-pane-button]').forEach(b=>b.onclick=()=>{mobile=b.dataset.paneButton;$('#cb-work').dataset.pane=mobile;setMobile();});
    const tasks=$('#cb-tasks');
    tasks.oninput=e=>{const n=Number(e.target.dataset.answer);if(!n)return;
      if(change(x=>{x.answers[itemKey(stage,n)]=e.target.value;x.current=n;})){current=n;nav();}
    };
    tasks.onfocusin=e=>{const n=Number(e.target.dataset.answer);if(n&&n!==current&&change(x=>{x.current=n;})){current=n;nav();}};
    tasks.onclick=e=>{const b=e.target.closest('[data-flag]');if(!b)return;const n=+b.dataset.flag,k=itemKey(stage,n);
      if(change(x=>{x.flags[k]=!x.flags[k];})){b.setAttribute('aria-pressed',String(attempt.flags[k]));nav();}
    };
    drawPart();audioBar(Math.min(a.camAudioIndex??index,slots.length-1));tick();
  }
  const onHide=()=>{storePosition(true);pause(id);};
  const onVisibility=()=>{if(document.hidden)onHide();else{resume(id);tick();}};
  window.addEventListener('pagehide',onHide);document.addEventListener('visibilitychange',onVisibility);
  drawStage();const timer=setInterval(tick,500);
  return ()=>{stopped=true;clearWords();clearInterval(timer);detach();pause(id);window.removeEventListener('pagehide',onHide);document.removeEventListener('visibilitychange',onVisibility);};
}

export function cambridgeReview(owner,attempt,titles,materials,shell) {
  const c=attempt.cambridge,slots=segments(c.kind,c.part);
  let selected=slots[0],filter='all',releaseAudio=()=>{},releaseWords=[];
  const host=$('#app');
  function render() {
    releaseAudio();releaseWords.forEach(fn=>fn());releaseWords=[];const report=scoreCambridge(attempt,materials);
    const part=selected,m=materials[part.id]||{},k=numberedQuestions(m.questions,part.first,part.last),ev=numberedQuestions(m.evidence,part.first,part.last);
    const rows=report.rows.filter(r=>r.slot===part.id);
    const visible=rows.filter(r=>filter==='all'||r.status===filter||(filter==='flag'&&attempt.flags[itemKey(part.skill,r.n)]));
    const stats=Object.keys(sections).filter(skill=>skill!=='full'&&report.rows.some(r=>r.skill===skill)).map(skill=>{
      const subset=report.rows.filter(r=>r.skill===skill),graded=subset.filter(r=>r.status!=='unknown');
      return '<div><span>'+sections[skill]+'</span><strong>'+(graded.length?graded.filter(r=>r.status==='right').length+' / '+graded.length:'Kalit kutilmoqda')+'</strong></div>';
    }).join('');
    host.innerHTML=shell('history','<div class="cam-page-top"><a class="back-link" href="#history">‹ Natijalar tarixi</a></div><div class="cam-title"><div><p class="cam-eyebrow">'+bookName(c.book,c.test)+'</p><h1>'+sections[c.kind]+' tahlili</h1></div></div>'+
      '<div class="cam-scores"><div><span>Javob berilgan</span><strong>'+report.answered+' / '+report.total+'</strong></div>'+stats+'<div><span>Sarflangan vaqt</span><strong>'+formatTime(duration(attempt))+'</strong></div></div>'+
      (report.graded<report.total?'<p class="cam-missing">Kaliti ulangan '+report.graded+' ta savol baholandi. Qolganlari uchun tegishli qismning javob kalitini kiriting.</p>':'')+
      '<section class="cam-review"><nav class="cam-pills" aria-label="Tahlil qismlari">'+slots.map(s=>'<button data-rpart="'+s.id+'" aria-pressed="'+(s.id===part.id)+'">'+label(s)+'</button>').join('')+'</nav>'+
      '<div class="cam-pane-tools"><h2>'+esc(titles[part.skill][part.part-1])+'</h2><button class="plain" id="cb-key">Kalit va materiallar</button></div>'+
      (part.skill==='listening'&&m.audio?'<audio id="cb-review-player" controls></audio>':'')+
      '<div id="cb-review-source"></div>'+(part.skill==='reading'&&m.questions?wordButton('Savollardan so‘z olish'):'')+
      '<label class="cam-filter-select">Javoblar <select id="cb-filter">'+Object.entries({all:'Barchasi',...statuses,flag:'Belgilangan'}).map(([v,n])=>'<option value="'+v+'" '+(v===filter?'selected':'')+'>'+n+'</option>').join('')+'</select></label>'+
      (visible.map(r=>{
        const quote=(ev.prompts[r.n]||'').trim(),source=m.text||'',at=quote?source.indexOf(quote):-1;
        const start=at<0?0:Math.max(0,source.lastIndexOf('\n',at-1)+1),end=at<0?-1:source.indexOf('\n',at+quote.length);
        const context=at>=0?'<details><summary>Dalilni '+(part.skill==='reading'?'passageda':'transkriptda')+' ko‘rish</summary><blockquote class="cam-pre">'+esc(source.slice(start,at))+'<mark>'+esc(quote)+'</mark>'+esc(source.slice(at+quote.length,end===-1?source.length:end))+'</blockquote></details>':'';
        return '<article class="cam-review-row"><header><b>'+r.n+'-savol</b><span class="status '+r.status+'">'+statuses[r.status]+'</span></header>'+(k.prompts[r.n]?'<p class="cam-pre" data-word-question="'+r.n+'">'+esc(k.prompts[r.n])+'</p>':'')+'<dl><div><dt>Sizning javobingiz</dt><dd>'+esc(r.answer||'—')+'</dd></div><div><dt>Javob kaliti</dt><dd>'+esc(r.correct||'Kiritilmagan')+'</dd></div></dl>'+context+'</article>';
      }).join('')||'<p class="cam-missing">Bu filtrga mos savol yo‘q.</p>')+'</section>');
    const meta={id:camSourceId(c,part),part:part.part,title:titles[part.skill][part.part-1]},source=$('#cb-review-source');
    if(part.skill==='listening')releaseWords.push(mountTranscript(source,meta,m.text,{attach:()=>materialDialog(owner,c,part,materials,render)}));
    else{
      const area=$('.cam-review'),questionButton=$('[data-vocab-picker]',area);
      if(questionButton)releaseWords.push(bindWordSource(area,questionButton,questionSource(area,meta,true)));
      if(m.text){const p=passageFrom(c,part,m,titles);source.innerHTML='<details class="vocab-script"><summary>Passage matni</summary><div class="script-interior">'+wordButton('Matndan so‘z olish')+'<div class="script-text">'+passageBody({...p,title:''})+'</div></div></details>';releaseWords.push(bindWordSource($('.script-text',source),$('button',source),p));}
    }
    all('[data-rpart]').forEach(b=>b.onclick=()=>{selected=slots.find(s=>s.id===b.dataset.rpart);render();});
    $('#cb-key').onclick=()=>materialDialog(owner,c,part,materials,render);
    $('#cb-filter').onchange=e=>{filter=e.target.value;render();};
    releaseAudio=mountAudio($('#cb-review-player'),m);
  }
  render();return ()=>{releaseAudio();releaseWords.forEach(fn=>fn());};
}
