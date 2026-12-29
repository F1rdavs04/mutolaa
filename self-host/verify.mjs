import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
const sha256=data=>createHash('sha256').update(data).digest('hex');
// Git on Windows checks text files out with CRLF. Only that difference is accepted.
const isText=data=>!data.includes(0);
const withLf=data=>Buffer.from(data.toString('latin1').replaceAll('\r\n','\n'),'latin1');
function verify(folder) {
  const list=readFileSync(join(folder,'SHA256SUMS.txt'),'utf8').trim().split(/\r?\n/);
  let originals=0;
  for(const line of list) {
    const match=/^([a-f0-9]{64})  ([A-Za-z0-9_./() -]+)$/.exec(line);
    if(!match || match[2].startsWith('/') || match[2].split('/').includes('..')) throw Error('Bad checksum line');
    const [,expected,file]=match;
    const data=readFileSync(join(folder,file));
    if(sha256(data)!==expected && !(isText(data) && sha256(withLf(data))===expected))throw Error('Checksum mismatch for '+file);
    if(file.startsWith('original/'))originals++;
  }
  console.log('SHA-256 verified for '+list.length+' listed files in '+folder+(originals?' ('+originals+' original files)':''));
}
verify(fileURLToPath(new URL('../',import.meta.url)));
if(process.argv[2])verify(resolve(process.argv[2]));
