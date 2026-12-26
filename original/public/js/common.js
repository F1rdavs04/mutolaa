export const $ = (s, root=document) => root.querySelector(s);
export const all = (s, root=document) => Array.from(root.querySelectorAll(s));
export const esc = v => String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths = {
 mic:'M9 3h6v11H9zM5 11v7h14v-7M12 18v3',
 stop:'M6 6h12v12H6z',upload:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
 lock:'M5 11h14v10H5zM8 11V4h8v7',
 trash:'M4 6h16M9 6V3h6v3M6 6v15h12V6M10 10v7M14 10v7',
 volume:'M4 9h4l5-5v16l-5-5H4zM17 8v8',
 pause:'M7 4h3v16H7zM14 4h3v16h-3z',
 headphones:'M4 20v-9l4-6h8l4 6v9M4 14h4v6H4zM16 14h4v6h-4z',
 book:'M3 5h7l2 2 2-2h7v14h-7l-2 2-2-2H3zM12 7v14',
 stack:'M3 7l9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4',sheets:'M8 3h12v14H8zM4 7v14h12M11 8h6M11 12h6',
 clock:'M4 4h16v16H4zM12 7v5h4',flag:'M5 21V4h7v2h7v9h-7v-2H5',
 check:'m4.5 12 4.5 4.5L19.5 6',search:'M4 4h12v12H4zM16 16l5 5',
 chart:'M4 4v16h17M8 15l4-5 3 2 5-7',bars:'M4 4v16h17M8 16v-3m5 3V9m5 7V5',
 play:'m8 4.5 11 7.5-11 7.5z',clip:'M8 5H5v16h14V5h-3M8.5 3h7v4h-7zM9 12h6m-6 4h5',
 close:'m6 6 12 12M18 6 6 18',full:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5',notes:'M5 3h14v12l-6 6H5zM13 21v-6h6M8 8h8M8 12h5',
 pencil:'m4 16-1 5 5-1L20 8l-4-4zM13.5 6.5l4 4',mark:'m5 13 9-9 6 6-9 9zm-1 1 5 5-4 1-3 1 1-3zM12 21h9',exit:'M11 4H5v16h6m-1-8h11m-4-4 4 4-4 4',
 prev:'m14.5 5-7 7 7 7',next:'m9.5 5 7 7-7 7',timer:'M5 7h14v14H5zM12 11v4M9 3h6',
 panel:'M3 4h18v16H3zM11 4v16',target:'M4 4h16v16H4zM9 9h6v6H9z',
 down:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',bookmark:'M6 4h12v16l-6-5-6 5z',lamp:'M9 17c0-2-3-3.5-3-7a6 6 0 1 1 12 0c0 3.5-3 5-3 7zM9.5 20h5',
 redo:'M5 4v5h5M5 9l3-4h11v14H6',more:'M4 7h16M4 12h16M4 17h16',
 strike:'M4 12h16M8 5h8M8 19h8',
 up:'m5 15.5 7-7 7 7',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'
};
export const icon=(name,size=18)=>'<svg class="icon" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="'+(paths[name]||'')+'"/></svg>';
export const logo=size=>'<img width="'+size+'" height="'+size+'" src="assets/mark.svg" alt="">';
export const brand=()=>'<a class="brand" href="#library">'+logo(32)+'<span>Mutolaa</span></a>';
// The white strip under the menu: page title, one line of help, one main action.
export function band(title,text='',{lang='',top='',side='',after=''}={}){
 return '<header class="band">'+(top?'<div class="band-top">'+top+'</div>':'')+'<div class="band-row"><div class="page-title"><h1'+(lang?' lang="'+lang+'"':'')+'>'+title+'</h1>'+(text?'<p>'+text+'</p>':'')+'</div>'+side+'</div>'+after+'</header>';
}
export const backLink=(href,label,lang='')=>'<a class="back-link" href="'+href+'">'+icon('prev',18)+'<span'+(lang?' lang="'+lang+'"':'')+'>'+label+'</span></a>';
export const tile=(value,label)=>'<span class="tile"><b>'+value+'</b>'+(label?'<small>'+label+'</small>':'')+'</span>';
export function toggleFullscreen(){
 (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.())?.catch(()=>notify('Bu oynada to‘liq ekran cheklangan.'));
}
export function mockHeader(active,text){
 const choices=[['reading','book','Reading Mock Tests'],['listening','headphones','Listening Mock Test']];
 const links=choices.map(([skill,art,label])=>'<a href="#mocks/'+skill+'" '+(active===skill?'aria-current="page"':'')+'>'+icon(art,18)+label+'</a>').join('');
 return band('Mock tests',text,{lang:'en',after:'<nav class="mock-sections" aria-label="Mock test turi">'+links+'</nav>'});
}
export function closeModal(){if($('#modal').open)$('#modal').close()}
export function modal(html,bind){
 const d=$('#modal');closeModal();d.onchange=null;d.innerHTML='<button class="square closer" data-close aria-label="Yopish">'+icon('close')+'</button>'+html;
 all('[data-close]',d).forEach(b=>b.onclick=closeModal);d.showModal();bind?.(d);
}
let timer;
export function notify(text){const n=$('#notice');n.textContent=text;n.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>n.classList.remove('show'),3500)}
export function formatTime(s){s=Math.max(0,Math.floor(s));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
export function dateLabel(v){const d=new Date(v);return d.getDate()+' '+['yan','fev','mar','apr','may','iyun','iyul','avg','sen','okt','noy','dek'][d.getMonth()]+' '+d.getFullYear()}
export function jump(path){location.hash=path}

