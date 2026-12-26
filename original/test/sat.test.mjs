import test from 'node:test';
import assert from 'node:assert/strict';
import {isRight,readable} from '../public/js/sat-answer.js';
import {environment} from './support/d1.mjs';
import {editProfile} from '../lib/profile-api.mjs';
import {studyRecords} from '../lib/study-api.mjs';

test('SAT answers accept equal numbers, fractions and properly cut decimals',()=>{
 const yes=(answer,...given)=>given.forEach(g=>assert.ok(isRight({answer},g),answer+' = '+g));
 const no=(answer,...given)=>given.forEach(g=>assert.ok(!isRight({answer},g),answer+' <> '+g));
 yes('C','C');no('C','A','');
 yes(['8.6','43/5'],'8.6','8.60','43/5','86/10');no(['8.6','43/5'],'8.5','9','8,6');
 yes(['1/6'],'1/6','.1666','.1667','0.1667');no(['1/6'],'.16','.17','.1665','1.6');
 yes(['10/3','15/4'],'3.333','3.75');no(['10/3'],'3.3','3.33');
 yes(['15','-5'],'-5','−5','15');no(['15'],'-15');
 yes(['3540'],'3540','3,540');
 for(const bad of ['','abc','1/0','1/2/3','--1','2x'])assert.ok(!readable({answer:['1']},bad),bad);
});
test('SAT results are stored per profile and malformed results are rejected',async()=>{
 const env=await environment(),origin='https://fixture.test',key='a'.repeat(64);
 const send=(path,body)=>new Request(origin+path,{method:'PUT',headers:{'X-Mutolaa-Profile':key,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)});
 await editProfile(send('/api/profile',{firstName:'Sat',lastName:'Learner',revision:0}),env);
 const put=async(answers,k='mutolaa.sat.1/linear-functions')=>(await studyRecords(send('/api/study',{key:k,value:JSON.stringify({answers}),revision:0}),env)).status;
 assert.equal(await put({'3d1070c9':['C',2]}),422);
 assert.equal(await put({'../x':['C',1]}),422);
 assert.equal(await put({'3d1070c9':['x'.repeat(13),1]}),422);
 assert.equal(await put({'3d1070c9':['C',1]},'mutolaa.sat.1/../x'),422);
 assert.equal(await put({'3d1070c9':['C',1],fa80893a:['17.0',0]}),200);
 const raw=async value=>(await studyRecords(send('/api/study',{key:'mutolaa.sat.1/percentages',value:JSON.stringify(value),revision:0}),env)).status;
 assert.equal(await raw({answers:{},marks:['../x']}),422);
 assert.equal(await raw({answers:{},marks:['3d1070c9','3d1070c9']}),422);
 assert.equal(await raw({answers:{},extra:1}),422);
 assert.equal(await raw({answers:{'3d1070c9':['C',1]},marks:['3d1070c9']}),200);
});
