// Offline copy only. No network calls. Always write a new folder.
import {DatabaseSync,backup} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {createReadStream,existsSync,mkdirSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {dataDir} from './storage.mjs';
const backups=fileURLToPath(new URL('../backups/',import.meta.url));

export async function makeBackup(source=dataDir,destination=backups){
  const names=['mutolaa.sqlite','media.sqlite'];
  if(!names.every(n=>existsSync(join(source,n))))throw new Error('Avval saytni kamida bir marta ishga tushiring. Ikkala baza ham kerak.');
  mkdirSync(destination,{recursive:true,mode:0o700});
  const target=join(destination,'Mutolaa-'+new Date().toISOString().replace(/[:.]/g,'-'));
  const staging=target+'.tmp';
  mkdirSync(staging,{mode:0o700});
  const locks=[];
  try{
    // Keep both databases unchanged for the duration of the snapshot.
    for(const name of names){
      const db=new DatabaseSync(join(source,name));
      locks.push(db);
      db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=2000; BEGIN IMMEDIATE');
    }
    const checks=[];
    for(const name of names){
      const to=join(staging,name);
      const reader=new DatabaseSync(join(source,name),{readOnly:true});
      try{await backup(reader,to)}finally{reader.close()}
      const copy=new DatabaseSync(to,{readOnly:true});
      try{
        copy.exec('PRAGMA trusted_schema=OFF');
        if(copy.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||copy.prepare('PRAGMA foreign_key_check').all().length)throw new Error(name+' tekshiruvdan o‘tmadi.');
      }finally{copy.close()}
      const hash=createHash('sha256');
      for await(const part of createReadStream(to))hash.update(part);
      checks.push(hash.digest('hex')+'  '+name);
    }
    writeFileSync(join(staging,'SHA256SUMS.txt'),checks.join('\n')+'\n');
    renameSync(staging,target);
    return target;
  }catch(error){
    rmSync(staging,{recursive:true,force:true});
    throw error;
  }finally{for(const db of locks)db.close()}
}
if(import.meta.main){
  try{console.log('Nusxa tayyor.\n'+await makeBackup()+'\nPapkani alohida, ishonchli joyga olib qo‘ying.')}
  catch(error){console.error('Nusxa olinmadi. Serverni to‘xtating va diskdagi joyni tekshiring.\n'+error.message);process.exitCode=1}
}
