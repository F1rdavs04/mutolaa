export const $ = (s, root=document) => root.querySelector(s);
export const all = (s, root=document) => Array.from(root.querySelectorAll(s));
export const esc = v => String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths = {
 mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11v1a7 7 0 0 0 14 0v-1m-7 8v3m-4 0h8',
 stop:'M6 6h12v12H6z',upload:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
 trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 volume:'M3 9h4l5-5v16l-5-5H3zM15 8a5 5 0 0 1 0 8m3-11a9 9 0 0 1 0 14',
 pause:'M7 4h3v16H7zM14 4h3v16h-3z',
 headphones:'M3 15v-3a9 9 0 0 1 18 0v3M3 14a2 2 0 0 1 2-2h2v8H5a2 2 0 0 1-2-2zm18 0a2 2 0 0 0-2-2h-2v8h2a2 2 0 0 0 2-2z',
 book:'M3 4.5c3.4-.3 6.5.5 9 2.4 2.5-1.9 5.6-2.7 9-2.4v14.3c-3.4-.3-6.5.6-9 2.3-2.5-1.7-5.6-2.6-9-2.3zM12 7v14',
 stack:'M3 7l9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4',sheets:'M7 3h13v16H7zM4 7v14h12M10 8h7m-7 4h5',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 6.5v6l4 2',flag:'M5 21V4c5-3 9 3 14 0v10c-5 3-9-3-14 0',
 check:'m4.5 12 4.5 4.5L19.5 6',search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm-2 5 6 6',
 chart:'M4 4v16h17M8 15l4-5 3 2 5-7',bars:'M4 4v16h17M8 16v-3m5 3V9m5 7V5',
 play:'m8 4.5 11 7.5-11 7.5z',clip:'M8 5H5v16h14V5h-3M8.5 3h7v4h-7zM9 12h6m-6 4h5',
 close:'m6 6 12 12M18 6 6 18',full:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5',notes:'M5 3h14v13l-5 5H5zM14 21v-5h5M8 8h8m-8 4h6',
 pencil:'m4 16-1 5 5-1L20 8l-4-4zM13.5 6.5l4 4',mark:'m5 13 9-9 6 6-9 9zm-1 1 5 5-4 1-3 1 1-3zM12 21h9',exit:'M11 4H5v16h6m-1-8h11m-4-4 4 4-4 4',
 prev:'m14.5 5-7 7 7 7',next:'m9.5 5 7 7-7 7',timer:'M19.5 14a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0zM9 2h6m-3 0v4m6.5 2L21 5.8M12 14l3-3',
 panel:'M3 4h18v16H3zM11 4v16',target:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zm-5 0a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
 down:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',bookmark:'M6 3h12v18l-6-4-6 4z',lamp:'M9 17c0-2-3-3.5-3-7a6 6 0 1 1 12 0c0 3.5-3 5-3 7zM9.5 20h5',
 redo:'M4 5v5h5M4.6 10a8 8 0 1 1 .8 7',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'
};
export const icon=(name,size=18)=>'<svg class="icon" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(paths[name]||'')+'"/></svg>';
export const brand=()=>'<a class="brand" href="#library"><img width="36" height="36" src="assets/mark.svg" alt=""><span>Mutolaa<span class="brand-dot">.</span></span></a>';
export function mockHeader(active){
 const choices=[['reading','book','Reading Mock Tests'],['listening','headphones','Listening Mock Test']];
 const links=choices.map(([skill,art,label])=>'<a href="#mocks/'+skill+'" '+(active===skill?'aria-current="page"':'')+'>'+icon(art,18)+label+'</a>').join('');
 return '<div class="page-title mock-title"><h1 lang="en">Mock tests</h1></div><nav class="mock-sections" aria-label="Mock test turi">'+links+'</nav>';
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

