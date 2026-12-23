// Local transport only. All six API paths delegate to the original business logic.
import {spawn} from 'node:child_process';
import {parseEnv} from 'node:util';
import {readFileSync,existsSync} from 'node:fs';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createReadStream, readdirSync,statSync} from 'node:fs';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {extname,join,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {storage} from './storage.mjs';
import {googleSignIn,googleSettings} from './google.mjs';
import {myProfile,editProfile,linkProfile,listLearners,deleteLearner} from '../original/lib/profile-api.mjs';
import {studyRecords} from '../original/lib/study-api.mjs';
import {getWriting,putWriting,nextEdition} from '../original/lib/writing-api.mjs';
import {profileAsset} from '../original/lib/profile-assets.mjs';
import {speakingAudio} from '../original/lib/speaking-api.mjs';

const routes = new Map([
  ['/api/profile',{GET:myProfile,PUT:editProfile,POST:linkProfile}],
  ['/api/admin/learners',{GET:listLearners,PATCH:(r,e)=>editProfile(r,e,true),DELETE:deleteLearner}],
  ['/api/study',{GET:studyRecords,PUT:studyRecords}],
  ['/api/writing',{GET:getWriting,PUT:putWriting,POST:nextEdition}],
  ['/api/files',{GET:profileAsset,PUT:profileAsset}],
  ['/api/speaking',{GET:speakingAudio,PUT:speakingAudio,DELETE:speakingAudio}]
]);
const publicDir = fileURLToPath(new URL('../original/public/',import.meta.url));
const studio = fileURLToPath(new URL('../original/app/studio.html',import.meta.url));
const types = new Map(Object.entries({
 '.css':'text/css; charset=utf-8','.html':'text/html; charset=utf-8',
 '.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
 '.json':'application/json; charset=utf-8','.webp':'image/webp','.svg':'image/svg+xml',
 '.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.pdf':'application/pdf',
 '.woff2':'font/woff2','.m4a':'audio/mp4','.mp3':'audio/mpeg','.wasm':'application/wasm'
}));
// Exact file allowlist. No URL is ever joined to a server directory.
const files = new Map([['/',studio],['/index.html',studio]]);
function scan(dir) {
  for (const entry of readdirSync(dir,{withFileTypes:true})) {
    const p=join(dir,entry.name);
    if (entry.isDirectory()) scan(p);
    if (entry.isFile()) files.set('/'+relative(publicDir,p).split(sep).join('/'),p);
  }
}
scan(publicDir);
// Keep the original source tree intact. Only the local owner gate explains local sign-in.
const localAdmin=Buffer.from(readFileSync(files.get('/js/admin.js'),'utf8')
 .replace('ChatGPT orqali kirish','Admin kodi bilan kirish')
 .replace('O‘quvchilar ro‘yxatini ko‘rish uchun sayt egasining ChatGPT hisobi bilan kiring.','Server oynasidagi joriy admin kodini kiriting.')
 .replace('Egasi sifatida kirish uchun tegishli ChatGPT hisobini tanlang.','Mahalliy admin kodidan foydalaning.'));
function send(res,code,body='',headers={}) {
  res.writeHead(code,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store',...headers});
  res.end(body);
}
async function serveFile(req,res,file) {
  const {size}=statSync(file);
  let start=0,end=size-1;
  const headers={'Content-Type':types.get(extname(file))||'text/plain; charset=utf-8','Cache-Control':'no-cache','Accept-Ranges':'bytes'};
  const range=req.headers.range;
  if (range) {
    const m=/^bytes=(\d*)-(\d*)$/.exec(range);
    if (!m || (!m[1]&&!m[2])) return send(res,416,'',{'Content-Range':'bytes */'+size});
    start=m[1]? Number(m[1]) : Math.max(0,size-Number(m[2]));
    if (m[1]&&m[2]) end=Math.min(end,Number(m[2]));
    if (!(start<=end && start<size)) return send(res,416,'',{'Content-Range':'bytes */'+size});
    headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
  }
  headers['Content-Length']=end-start+1;
  res.writeHead(range?206:200,headers);
  if (req.method==='HEAD' || !size) return res.end();
  await pipeline(createReadStream(file,{start,end}),res);
}
const loginPage='<!doctype html><html lang="uz"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
 '<title>Mutolaa · Mahalliy admin</title><style>body{font:17px/1.55 system-ui;color:#26243e;max-width:28rem;padding:1.5rem;margin:8vh auto;background:#faf9fd}form{padding:1.6rem;border:1px solid #ddd8eb;border-radius:15px;background:#fff}input,button{display:block;font:inherit;box-sizing:border-box;width:100%;padding:.6rem;border:1px solid #aaa4c4;border-radius:8px;margin:12px 0}button{background:#5945aa;color:white}a{color:#5945aa}</style>'+
 '<h1>Mutolaa · Admin</h1><form method="post" action="/signin-with-chatgpt"><label>Server oynasidagi admin kodini kiriting.<input autofocus required type="password" name="code" autocomplete="off" maxlength="80"></label><button>Kirish</button><a href="/">Bosh sahifa</a></form><p>Bu mahalliy nusxa. ChatGPT parolingizni kiritmang.</p></html>';
const ownerIdentity='local-owner@mutolaa.invalid';
const cookieName='mutolaa_local_owner';
const lifetime=8*60*60;
// Study materials that need a signed-in learner once Google sign-in is configured.
const materials=/^\/(content|listening|books)\//;
export async function start({port=8787,folder,google,publicOrigin}={}) {
  const store=storage(folder);
  const env={DB:store.DB, BUCKET:store.BUCKET, MUTOLAA_ADMIN_EMAIL:ownerIdentity};
  const ownerCode=randomBytes(16).toString('base64url');
  const sessions=new Map();
  let accounts=null;
  async function handle(req,res) {
    const host='127.0.0.1:'+server.address().port, origin='http://'+host, method=req.method;
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','SAMEORIGIN');
    if (req.headers.host!==host || !req.url.startsWith('/') || req.url.startsWith('//')) return send(res,403);
    const url=new URL(req.url,origin);
    if(url.origin!==origin)return send(res,403);
    const path=url.pathname;
    if(path==='/js/admin.js' && (method==='GET'||method==='HEAD'))
      return send(res,200,method==='HEAD'?'':localAdmin,{'Content-Type':'text/javascript; charset=utf-8','Content-Length':localAdmin.length});
    for(const [token,until] of sessions) if(until<=Date.now()) sessions.delete(token);
    const session=(req.headers.cookie||'').split(/;\s*/).find(v=>v.startsWith(cookieName+'='))?.slice(cookieName.length+1);
    const owner=sessions.has(session);
    const account=accounts?.session(req.headers.cookie);
    if (files.has(path) && (method==='GET'||method==='HEAD')) {
      if(accounts&&!account&&!owner&&materials.test(path))return send(res,401,'Google hisobingiz bilan kiring.');
      return serveFile(req,res,files.get(path));
    }
    // Google returns the learner here from its own site, so this runs before the same-site check.
    const step=method==='GET'&&await accounts?.navigate(path,url.searchParams,req.headers.cookie);
    if(step)return send(res,step.status,'',step.headers);
    if ((req.headers.origin && req.headers.origin!==origin) || ['cross-site','same-site'].includes(req.headers['sec-fetch-site'])) return send(res,403);
    if (!['GET','HEAD'].includes(method) && req.headers.origin!==origin) return send(res,403);
    if(accounts&&path==='/auth/signout'&&method==='POST'){const out=accounts.signOut();return send(res,out.status,out.body,out.headers)}
    const cookie=(token,ttl)=>cookieName+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+ttl;
    if(path==='/signout-with-chatgpt' && method==='GET') {
      sessions.delete(session);
      return send(res,303,'',{'Set-Cookie':cookie('',0),Location:'/?panel=admin'});
    }
    if(path==='/signin-with-chatgpt') {
      if(method==='GET')return send(res,200,loginPage,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'"});
      if(method!=='POST')return send(res,405);
      let data='';
      for await (const chunk of req) {
        data+=chunk.toString('utf8');
        if(data.length>512)return send(res,413);
      }
      const given=Buffer.from(new URLSearchParams(data).get('code')||'');
      if (given.length!==ownerCode.length || !timingSafeEqual(given,Buffer.from(ownerCode)))return send(res,401,'Kod xato. Orqaga qayting va serverdagi joriy kodni kiriting.');
      const token=randomBytes(32).toString('hex');
      sessions.delete(session);sessions.set(token,Date.now()+1000*lifetime);
      return send(res,303,'',{'Set-Cookie':cookie(token,lifetime),Location:'/?panel=admin'});
    }
    const actions=routes.get(path);
    if(!actions)return send(res,404,'Not found');
    if(!Object.hasOwn(actions,method))return send(res,405,'',{'Allow':Object.keys(actions).join(', ')});
    // Accept only the fields the app uses. Owner identity comes exclusively from our session.
    // Deliberately omit Content-Length. The original bounded upload branch then accepts
    // a byte array without requiring the Workers-only FixedLengthStream implementation.
    const headers=new Headers();
    for(const h of ['origin','sec-fetch-site','accept','content-type','x-mutolaa-profile','x-mutolaa-manage','x-mutolaa-expected-profile']) {
      if(req.headers[h]!==undefined)headers.set(h,req.headers[h]);
    }
    if (owner) {
      headers.set('oai-authenticated-user-id','local-owner');
      headers.set('oai-authenticated-user-email',ownerIdentity);
    }
    const opts={method,headers};
    if(method!=='GET'){opts.body=Readable.toWeb(req);opts.duplex='half'}
    const response=await actions[method](new Request(url,opts),accounts?{...env,GOOGLE_SESSION:account||{}}:env);
    res.writeHead(response.status,Object.fromEntries(response.headers));
    if(!response.body)return res.end();
    await pipeline(Readable.fromWeb(response.body),res);
  }
  const server=createServer((req,res)=>{
    handle(req,res).catch(()=>{
      if(res.destroyed)return;
      if(res.headersSent)res.destroy();else send(res,500,'Local request failed.');
    });
  });
  server.once('close',()=>{sessions.clear();store.close()});
  try {await new Promise((ok,fail)=>{
    server.once('error',fail);
    server.listen(port,'127.0.0.1',()=>{server.removeListener('error',fail);ok()});
  });}catch(e){store.close();throw e;}
  const origin='http://127.0.0.1:'+server.address().port;
  if(google)accounts=googleSignIn(google,publicOrigin||origin);
  return {server,ownerCode,origin,googleCookies:accounts?.cookieNames||[]};
}
// The Windows launcher passes --open only after the local listener is ready.
if(import.meta.main) {
  try {
    const settings=fileURLToPath(new URL('../.env',import.meta.url));
    const values={...(existsSync(settings)?parseEnv(readFileSync(settings,'utf8')):{}),...process.env};
    const port=Number(values.MUTOLAA_PORT||8787),google=googleSettings(values);
    if(!Number.isInteger(port)||port<1024||port>65535)throw Error('MUTOLAA_PORT qiymati 1024–65535 oralig‘ida bo‘lsin.');
    const {server,ownerCode,origin}=await start({port,google});
    for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close());
    console.log('\n  MUTOLAA   /   18\n\n  Sayt          '+origin+'/\n  Admin         '+origin+'/#admin\n  Admin kodi    '+ownerCode+'\n  Google        '+(google?'yoqilgan':'sozlanmagan, ism bilan kiriladi (GOOGLE-KIRISH.md)')+'\n\n  Kodni hech kimga bermang. Har ishga tushirganda yangi kod yaratiladi.\n  Sayt ishlashi uchun bu oynani ochiq qoldiring. To‘xtatish uchun Ctrl+C ni bosing.\n');
    if(process.platform==='win32'&&process.argv.includes('--open')){
      // Only the locally generated numeric address is passed to the Windows shell.
      const exe=join(process.env.SystemRoot || 'C:\\Windows','System32','cmd.exe');
      const child=spawn(exe,['/d','/c','start','',origin+'/'],{stdio:'ignore',windowsHide:true});
      child.once('error',()=>console.log('Brauzerga sayt manzilini yozing.'));child.unref();
    }
  }catch(e){
    console.error(e.code==='EADDRINUSE'?'Bu port band. Avval ochilgan Mutolaa oynasini tekshiring yoki .env faylida boshqa portni tanlang.':
      'Mahalliy server ochilmadi. '+e.message);
    process.exitCode=1;
  }
}
