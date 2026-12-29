import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const script=fileURLToPath(new URL('./verify.mjs',import.meta.url));
const check=(stored,onDisk)=>{
  const folder=mkdtempSync(join(tmpdir(),'mutolaa-verify-'));
  try {
    writeFileSync(join(folder,'file'),onDisk);
    writeFileSync(join(folder,'SHA256SUMS.txt'),createHash('sha256').update(stored).digest('hex')+'  file\n');
    return spawnSync(process.execPath,[script,folder],{encoding:'utf8'});
  } finally {rmSync(folder,{recursive:true,force:true})}
};
test('the package verifies, and Windows line endings in text are accepted',()=>{
  const r=check('bir\nikki\n','bir\r\nikki\r\n');
  assert.equal(r.status,0,r.stderr);
});
test('changed text and changed binary files are still rejected',()=>{
  for(const [stored,onDisk] of [['bir\nikki\n','bir\r\nuch\r\n'],['a\0\n','a\0\r\n']]){
    const r=check(stored,onDisk);
    assert.equal(r.status,1);
    assert.match(r.stderr,/Checksum mismatch for file/);
  }
});
