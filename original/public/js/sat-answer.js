// A letter for multiple choice; otherwise a number typed the way the SAT accepts it.
const number=text=>{
 const s=String(text).trim().replace(/[−–]/g,'-').replace(/\s*\/\s*/,'/').replace(/^(-?\d{1,3})((?:,\d{3})+)(?=\.|$)/,(m,a,b)=>a+b.replaceAll(',',''));
 const m=/^(-?(?:\d+\.?\d*|\.\d+))(?:\/(\d+\.?\d*|\.\d+))?$/.exec(s);
 if(!m||m[2]!==undefined&&!Number(m[2]))return null;
 return {value:Number(m[1])/(m[2]===undefined?1:Number(m[2])),text:s,fraction:m[2]!==undefined};
};
export const isChoice=question=>typeof question.answer==='string';
export const readable=(question,given)=>isChoice(question)?/^[ABCD]$/.test(given):number(given)!==null;
export function isRight(question,given){
 if(isChoice(question))return given===question.answer;
 const g=number(given);if(!g)return false;
 const decimals=g.fraction?0:(g.text.split('.')[1]||'').length,digits=g.text.replace(/[-.]/g,'').replace(/^0+/,'').length;
 return question.answer.some(item=>{
  const a=number(item);if(!a)return false;
  if(Math.abs(a.value-g.value)<1e-9)return true;
  // A long decimal may be cut or rounded once it fills the answer box, e.g. .3333 for 1/3.
  return a.fraction&&decimals>=2&&(digits>=4||g.text.replace('-','').replace(/^0(?=\.)/,'').length>=5)&&Math.abs(a.value-g.value)<10**-decimals;
 });
}
