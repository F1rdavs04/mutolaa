// Run with the server stopped. Uses data only, never executes imported SQL or code.
import {readFileSync,existsSync,mkdirSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {dataDir,openDatabase,tables} from './storage.mjs';
import {wordCount} from '../original/public/js/writing-text.js';
import {isDeepStrictEqual} from 'node:util';

const load=file=>JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''));
const check=(condition,message)=>{if(!condition)throw Error(message)};
export function expand(partials,download) {
  check(download.format==='mutolaa-v15-recovery-1' && Array.isArray(download.fields),'Unrecognized recovery file');
  const valid=[];
  for (const field of download.fields) {
    const {table,rawIndex,owner,revision,text}=field;
    const part=partials.find(p=>p.table===table&&p.rawIndex===rawIndex);
    const draft=table==='study_records', col=draft?'value':'body';
    check(part && ['study_records','writing_entries','writing_editions'].includes(table) && part.field===col,'Unexpected row');
    const row={...part.row},marker='… [truncated for model]';
    check(row.learner_id===owner && row.revision===revision && row[col].endsWith(marker),'Mismatched owner or revision');
    const prefix=row[col].slice(0,-marker.length);
    check(typeof text==='string' && text.length>prefix.length && text.startsWith(prefix) && !text.endsWith(marker),'The recovered text does not match the exported prefix');
    if (draft) {
      const d=JSON.parse(text);
      check(d && typeof d.body==='string' && row.resource_key==='mutolaa.writing-draft.1/'+d.key,'Invalid draft');
    } else check(wordCount(text)===row.words,'Essay word count changed');
    row[col]=text;
    valid.push({table,row});
  }
  return valid;
}
export function restore(directory,downloadFile,folder=dataDir) {
  const rows=load(join(directory,'complete.json')), partial=load(join(directory,'partial.json'));
  const add=downloadFile ? expand(partial,load(downloadFile)) : [];
  check(Array.isArray(rows.learners) && rows.learners.length===7 && partial.length===8,'Expected the v15 snapshot');
  mkdirSync(folder,{recursive:true,mode:0o700});
  const file=join(folder,'mutolaa.sqlite'),existing=existsSync(file);
  check(!existing || downloadFile,'A local database already exists. It has not been replaced. See README.md.');
  let db,done=false;
  try{
    db=openDatabase(file);
    const columns=new Map(tables.map(t=>[t,db.prepare('PRAGMA table_info('+t+')').all()]));
    function insert(table,row) {
      const schema=columns.get(table), names=schema.map(c=>c.name);
      check(names.length===Object.keys(row).length && names.every(k=>Object.hasOwn(row,k)),'Unexpected row fields');
      const keys=schema.filter(c=>c.pk).map(c=>c.name);
      const before=db.prepare('SELECT * FROM '+table+' WHERE '+keys.map(k=>k+'=?').join(' AND ')).get(...keys.map(k=>row[k]));
      if(before) {
        if(!isDeepStrictEqual({...before},row))throw Error('Local edits conflict with a recovered '+table+' row. No changes committed.');
        return false;
      }
      db.prepare('INSERT INTO '+table+' ('+names.join(',')+') VALUES ('+names.map(()=>'?').join(',')+')').run(...names.map(k=>row[k]));
      return true;
    }
    let inserted=0, restored=0, backup;
    if(existing){
      for(const learner of rows.learners) {
        const source=db.prepare('SELECT device_hash FROM learners WHERE id=?').get(learner.id);
        check(source?.device_hash===learner.device_hash,'This database does not match the snapshot. No records imported.');
      }
      backup=join(folder,'before-recovery-'+Date.now()+'.sqlite');
      db.prepare('VACUUM INTO ?').run(backup);
    }
    db.exec('BEGIN IMMEDIATE');
    if(!existing) {
      for(const table of tables)for(const row of rows[table])if(insert(table,row))inserted++;
      check(inserted===29,'Unexpected base row count');
    }
    for(const item of add)if(insert(item.table,item.row))restored++;
    check(db.prepare('PRAGMA integrity_check').get().integrity_check==='ok' && !db.prepare('PRAGMA foreign_key_check').all().length,'Integrity check failed');
    db.exec('COMMIT');done=true;
    return {baseInserted:inserted,recoveredInserted:restored,fieldsInRecoveryFile:add.length,backup};
  } finally {
    if(db)db.close();
    if(!existing && !done)rmSync(file,{force:true});
  }
}
if(import.meta.main) {
  const [directory,download]=process.argv.slice(2);
  if(!directory)throw Error('Usage: node self-host/restore.mjs PATH_TO_PRIVATE_FOLDER [PATH_TO_RECOVERY_JSON]');
  const status=restore(resolve(directory),download&&resolve(download));
  console.log('Local SQLite integrity and foreign keys OK.',status);
  if(status.fieldsInRecoveryFile<8)console.log('The private archive includes 8 partial fields. Only validated complete rows were eligible for import.');
}
