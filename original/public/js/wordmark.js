// The Zinama-Zina lettering, drawn on a grid: five rows of three units, runs as [from,to].
const glyphs={
 Z:[13,[[0,13]],[[8,13]],[[4,9]],[[0,5]],[[0,13]]],
 I:[9,[[0,9]],[[3,6]],[[3,6]],[[3,6]],[[0,9]]],
 i:[3,[[0,3]],[[0,3]],[[0,3]],[[0,3]],[[0,3]]],
 N:[14,[[0,4],[11,14]],[[0,6],[11,14]],[[0,3],[5,9],[11,14]],[[0,3],[8,14]],[[0,3],[10,14]]],
 A:[15,[[5,10]],[[2,6],[9,13]],[[0,3],[12,15]],[[0,15]],[[0,3],[12,15]]],
 M:[17,[[0,4],[13,17]],[[0,7],[10,17]],[[0,3],[6,11],[14,17]],[[0,3],[14,17]],[[0,3],[14,17]]],
 '-':[6,[],[],[[0,6]],[],[]]
};
const name='Zinama-Zina';
function letters(text,step){
 let x=0,d='';const starts=[];
 [...text].forEach((c,i)=>{
  const [width,...rows]=glyphs[c],top=(text.length-1-i)*step;starts.push(x);
  rows.forEach((runs,row)=>runs.forEach(([a,b])=>{d+='M'+(x+a)+' '+(top+row*3)+'h'+(b-a)+'v3h'+(a-b)+'z';}));
  x+=width+3;
 });
 return {d,starts,width:x-3};
}
const draw=(cls,width,height,body)=>'<svg class="'+cls+'" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+name+'" shape-rendering="geometricPrecision">'+body+'</svg>';
// One line, for the page header.
export function wordmark(){
 const {d,width}=letters('ZiNAMA-ZiNA',0);
 return draw('wordmark',width,15,'<path fill="currentColor" d="'+d+'"/>');
}
// Letters climbing a staircase, for the entry page.
export function stairs(){
 const {d,starts,width}=letters('ZINAMA-ZINA',3),half=.65;
 let line='M0 '+(48+half);
 starts.slice(1).forEach((x,i)=>{line+='H'+(x-1-half)+'V'+(48+half-3*(i+1));});
 return draw('stairs',width,49.3,'<path fill="currentColor" d="'+d+'"/><path class="stair-line" fill="none" stroke-width="1.3" d="'+line+'H'+width+'"/>');
}
