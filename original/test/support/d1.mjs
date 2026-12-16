import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync} from 'node:fs';

export function environment(){
  const db=new DatabaseSync(':memory:'),directory=new URL('../../drizzle/',import.meta.url);
  for(const name of readdirSync(directory).filter(v=>v.endsWith('.sql')).sort()){
    db.exec(readFileSync(new URL(name,directory),'utf8'));
  }
  function prepare(sql,args=[]){
    return {
      bind(...values){return prepare(sql,values);},
      first(){return db.prepare(sql).get(...args)||null;},
      all(){return {results:db.prepare(sql).all(...args)};},
    };
  }
  return {MUTOLAA_ADMIN_EMAIL:'owner@example.test',DB:{
    prepare,batch(queries){
      db.exec('BEGIN');
      try{const result=queries.map(s=>s.all());db.exec('COMMIT');return result;}
      catch(err){db.exec('ROLLBACK');throw err;}
    }
  }};
}
