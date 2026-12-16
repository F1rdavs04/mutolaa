const functionWords=new Set('a an the this that these those to of in at for on as with by from and or then it its there their his her our was were is are be been being am has have had do does did i we they you he she'.split(' '));
const roots={rose:'rise',risen:'rise',rises:'rise',rising:'rise',grew:'grow',grown:'grow',fell:'fall',fallen:'fall',went:'go',gone:'go',goes:'go',children:'child',wrote:'write',written:'write',made:'make',took:'take',taken:'take',better:'good',countries:'country',people:'person'};
function contentWords(s){
 return (s.toLowerCase().match(/[a-z]+/g)||[]).filter(t=>!functionWords.has(t)).map(t=>roots[t]||t.replace(/ies$/,'y').replace(/(?:ing|ed|s)$/,'').replace(/e$/,''));
}
function features(s){
 const patterns=[/\b(?:rise|rises|rising|risen|rose|grow|grows|grew|grown|growth|increase\w*|higher|upward\w*)\b/i,/\b(?:fall|falls|fallen|fell|drop\w*|declin\w*|decreas\w*|lower|downward\w*)\b/i,/\b(?:not|no|never|neither|without|cannot)\b|n['’]t\b/i];
 return patterns.map(re=>Number(re.test(s))).join('')+'|'+(s.match(/\d+(?:[.,]\d+)*(?:\s*%|\s*percent\b)?/gi)||[]).map(v=>v.toLowerCase().replace(/\s*percent\b/,'%').replace(/\s/g,'')).join('|');
}
export function faithfulSentence(original,candidate){
 if(!candidate||candidate.length<original.length*.55||candidate.length>original.length*1.7+10||features(original)!==features(candidate))return false;
 const src=contentWords(original),dst=contentWords(candidate),left=[...dst];
 let matches=0;
 for(const word of src){const i=left.indexOf(word);if(i!==-1){matches++;left.splice(i,1);}}
 return matches>=Math.max(src.length,dst.length)*.76;
}
export function sentenceUnits(text){
 const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('en',{granularity:'sentence'}):null;
 return text.split(/(\n+)/).flatMap(block=>/^\s*$/.test(block)?[block]:segmenter?Array.from(segmenter.segment(block),s=>s.segment):block.match(/[^.!?]+[.!?]+\s*|[^.!?]+$|[.!?]+/g)||[block]);
}
