// Step 1: node tools/sat/catalogue.mjs <text folder> <data/sat folder>
// Reads English.txt and Math.txt (pdftotext -layout) and writes catalogue.json and jobs.txt.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
const [,,from,to]=process.argv;
const topics={
 English:{
  'Information and Ideas':['Central Ideas and Details','Command of Evidence','Inferences'],
  'Craft and Structure':['Words in Context','Text Structure and Purpose','Cross-Text Connections'],
  'Expression of Ideas':['Rhetorical Synthesis','Transitions'],
  'Standard English Conventions':['Boundaries','Form, Structure, and Sense']},
 Math:{
  'Algebra':['Linear equations in one variable','Linear functions','Linear equations in two variables','Systems of two linear equations in two variables','Linear inequalities in one or two variables'],
  'Advanced Math':['Equivalent expressions','Nonlinear equations in one variable and systems of equations in two variables','Nonlinear functions'],
  'Problem-Solving and Data Analysis':['Ratios, rates, proportional relationships, and units','Percentages','One-variable data: Distributions and measures of center and spread','Two-variable data: Models and scatterplots','Probability and conditional probability','Inference from sample statistics and margin of error','Evaluating statistical claims: Observational studies and experiments'],
  'Geometry and Trigonometry':['Area and volume','Lines, angles, and triangles','Right triangles and trigonometry','Circles']}};
const words=s=>s.toLowerCase().match(/[a-z]+/g)||[];
const slug=s=>words(s).join('-');
// Printed only as pictures of fractions, read from the pages.
const byEye={a391ed22:'5/2','8193e8cd':'1/5',d1b66ae6:'3/2','466b87e3':'1/2','40c09d66':'7/6',eeb4143c:'10/3, 15/4, 25/6',fb58c0db:'1/6'};
// The explanation names the wrong letter; the printed answer was checked by solving them.
const checked=new Set(['bf5f80c6','1e11190a']);
const skills=[],questions=[],jobs=[],doubts=[];
for(const [subject,domains] of Object.entries(topics)){
 const own=[];
 for(const [domain,list] of Object.entries(domains))for(const title of list)own.push({id:slug(title),subject:subject.toLowerCase(),domain,title});
 skills.push(...own);
 const pages=readFileSync(from+'/'+subject+'.txt','utf8').split('\f');if(!pages.at(-1).trim())pages.pop();
 for(let i=0;i<pages.length;){
  const id=pages[i].match(/^\s*Question ID:\s*([0-9a-f]{6,8})\b/)?.[1];
  if(!id)throw Error(subject+' page '+(i+1)+' does not start a question');
  let end=i+1;while(end<pages.length&&!pages[end].includes('Question ID:'))end++;
  const text=pages.slice(i,end).join('\n'),head=text.slice(0,text.search(/\n\s*Question\b/)),bag=words(head);
  const skill=own.filter(s=>{const left=[...bag];return words(s.title).every(w=>{const k=left.indexOf(w);if(k<0)return false;left.splice(k,1);return true;});}).sort((a,b)=>b.title.length-a.title.length)[0];
  const level=['Easy','Medium','Hard'].indexOf(head.match(/\b(Easy|Medium|Hard)\b/)?.[1])+1;
  if(!skill||!level)throw Error(id+' has no topic or level');
  const raw=(text.match(/Correct Answer:[ \t]*([^\n]*)/)?.[1]||'').trim(),rationale=text.slice(text.search(/Rationale/));
  const said=rationale.match(/Choice ([ABCD]) is (?:the best answer|correct|the correct)/)?.[1];
  const listed=/^\s*A\./m.test(text)||/Choice [ABCD] is/.test(rationale);
  let answer=/^[ABCD](\s{2,}.*)?$/.test(raw)?raw[0]:raw.split(/\s{3,}/)[0];
  if(!answer&&!listed)answer=byEye[id]||rationale.replace(/\s+/g,' ').match(/The correct answer is (?:either )?((?:-?(?:\d[\d.,/]*\d|\d)(?:, or | or |, )?)+)/)?.[1]?.replace(/,? or /g,', ').replace(/[.,\s]+$/,'')||'';
  if(!answer&&listed&&said)answer=said;
  if(!answer||listed!==/^[ABCD]$/.test(answer)||said&&said!==answer&&!checked.has(id)||!listed&&!/^[-−\d./, ]+$/.test(answer))doubts.push([id,subject,i+1,JSON.stringify(raw),said||'-',listed].join(' '));
  questions.push({id,skill:skill.id,level,answer:/^[ABCD]$/.test(answer)?answer:answer.replace(/(\d),(?=\d{3}(?!\d))/g,'$1').split(/,\s*/)});
  jobs.push([subject,id,i+1,end-i].join(' '));
  i=end;
 }
}
mkdirSync(to,{recursive:true});
writeFileSync(to+'/catalogue.json',JSON.stringify({skills,questions}));
writeFileSync(from+'/jobs.txt',jobs.join('\n')+'\n');
console.log(questions.length,'questions,',skills.length,'topics; check by hand:',doubts.length);
console.log(doubts.join('\n'));
