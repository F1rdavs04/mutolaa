import test from 'node:test';
import assert from 'node:assert/strict';
import {resumeDay,savedDay,savedGroup} from '../public/js/list-place.js';

test('resume picks the last unfinished day, then the next one, and wraps to skipped days',()=>{
 assert.equal(resumeDay(50,null,[],new Set()),1);
 assert.equal(resumeDay(50,27,[27],new Set()),27);
 assert.equal(resumeDay(50,27,[27],new Set([27,28])),29);
 assert.equal(resumeDay(50,null,[3,12],new Set([3,12])),13);
 assert.equal(resumeDay(50,50,[50],new Set([1,50])),2);
 assert.equal(resumeDay(3,2,[1,2,3],new Set([1,2,3])),null);
});
test('stored positions outside the lists are ignored',()=>{
 for(const bad of [0,51,2.5,'7',null,undefined])assert.equal(savedDay(bad),null);
 assert.equal(savedDay(50),50);
 assert.equal(savedGroup(5),5);assert.equal(savedGroup(6),1);assert.equal(savedGroup(undefined),1);
});
