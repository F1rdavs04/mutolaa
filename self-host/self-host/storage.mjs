// New portable bindings for the original v18 handlers. No remote connections.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const dataDir = fileURLToPath(new URL('../data/', import.meta.url));
const migrations = fileURLToPath(new URL('../original/drizzle/', import.meta.url));
export const tables = ['learners','study_records','writing_entries','writing_editions','speaking_recordings'];

export function openDatabase(file) {
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA trusted_schema=OFF;');
    const files = readdirSync(migrations).filter(n => n.endsWith('.sql')).sort();
    const {user_version: version} = db.prepare('PRAGMA user_version').get();
    if (files.length !== 4 || version > files.length) throw Error('Unexpected schema version. Use the matching release.');
    if (version < files.length) {
      db.exec('BEGIN IMMEDIATE');
      for (const name of files.slice(version)) db.exec(readFileSync(join(migrations,name),'utf8'));
      db.exec('PRAGMA user_version='+files.length+'; COMMIT;');
    }
    for (const table of tables) db.prepare('SELECT * FROM '+table+' LIMIT 0').all();
    return db;
  } catch (err) { db.close(); throw err; }
}

export function storage(folder = dataDir) {
  mkdirSync(folder,{recursive:true,mode:0o700});
  const db = openDatabase(join(folder,'mutolaa.sqlite'));
  const media = new DatabaseSync(join(folder,'media.sqlite'));
  media.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS objects (name TEXT PRIMARY KEY, mime TEXT NOT NULL, payload BLOB NOT NULL);');
  // The application only needs this subset of D1's interface.
  function prepare(sql,params=[]) {
    return {
      bind(...args){return prepare(sql,args)},
      first(){return db.prepare(sql).get(...params) || null},
      all(){return {results:db.prepare(sql).all(...params)}}
    };
  }
  const DB = {prepare,batch(stmts){
    db.exec('BEGIN IMMEDIATE');
    try {
      const results=stmts.map(s=>s.all());
      db.exec('COMMIT');
      return results;
    } catch (err) { db.exec('ROLLBACK'); throw err; }
  }};
  const BUCKET = {
    head(key){return media.prepare('SELECT mime FROM objects WHERE name=?').get(key) || null},
    get(key){
      const row=media.prepare('SELECT mime,payload FROM objects WHERE name=?').get(key);
      return row ? {httpMetadata:{contentType:row.mime},body:row.payload} : null;
    },
    put(key,bytes,options){
      if (!(bytes instanceof Uint8Array) || options?.onlyIf?.etagDoesNotMatch!=='*') throw Error('Unsupported upload');
      const change=media.prepare('INSERT INTO objects(name,mime,payload) VALUES(?,?,?) ON CONFLICT(name) DO NOTHING')
        .run(key,options.httpMetadata.contentType,bytes);
      return change.changes ? {key} : null;
    },
    delete(key){media.prepare('DELETE FROM objects WHERE name=?').run(key)},
    deletePrefix(prefix){media.prepare('DELETE FROM objects WHERE substr(name,1,?)=?').run(prefix.length,prefix)}
  };
  return {DB,BUCKET,close(){db.close();media.close()}};
}
