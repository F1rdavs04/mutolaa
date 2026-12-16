import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {expand} from './restore.mjs';
test('only matching versions and complete fields can be restored',()=>{
  const table='writing_entries';
  const source=[{table,rawIndex:0,field:'body',row:{learner_id:1,revision:1,words:3,body:'Complete… [truncated for model]'}}];
  const download={format:'mutolaa-v15-recovery-1',fields:[{table,rawIndex:0,owner:1,revision:1,text:'Complete the response.'}]};
  assert.equal(expand(source,download)[0].row.body,'Complete the response.');
  for(const patch of [{revision:0},{owner:2},{rawIndex:1},{text:'Other short text.'},{text:'Complete only.'},{text:source[0].row.body}]){
    assert.throws(()=>expand(source,{...download,fields:[{...download.fields[0],...patch}]}));
  }
});
