import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {makeBackup} from './backup.mjs';
import {storage} from './storage.mjs';

test('offline backup copies both databases without replacing a working database',async()=>{
 const folder=mkdtempSync(join(tmpdir(),'Mutolaa local test ')),data=join(folder,'data'),dest=join(folder,'backups');
 try{
  await assert.rejects(makeBackup(data,dest));
  const app=storage(data);
  try{
    app.DB.prepare('INSERT INTO learners(device_hash,first_name,last_name,search_name,created_at) VALUES (?,?,?,?,?)').bind('sample','Sample','User','sample user',1).all();
    app.BUCKET.put('clip',Buffer.from('test-audio'),{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'audio/wav'}});
  }finally{app.close()}
  const path=await makeBackup(data,dest);
  assert.equal(readFileSync(join(path,'SHA256SUMS.txt'),'utf8').trim().split('\n').length,2);
  const copy=storage(path);
  try{
   assert.equal(copy.DB.prepare('select count(*) as n from learners').first().n,1);
   assert.equal(Buffer.from(copy.BUCKET.get('clip').body).toString(),'test-audio');
   copy.BUCKET.delete('clip');
  }finally{copy.close()}
  const original=storage(data);
  try{assert.ok(original.BUCKET.head('clip'))}finally{original.close()}
 }finally{rmSync(folder,{recursive:true,force:true})}
})
