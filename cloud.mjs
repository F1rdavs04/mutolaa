// Personal HTTPS entry point. The unmodified Windows application stays on loopback.
import {createServer, request as httpRequest} from 'node:http';
import {createHmac, randomBytes, timingSafeEqual} from 'node:crypto';
import {pipeline} from 'node:stream';
import {isAbsolute} from 'node:path';
import {statSync} from 'node:fs';
import {start} from './self-host/server.mjs';
import {googleSettings} from './self-host/google.mjs';

const age = 7 * 24 * 60 * 60;
const cookieName = '__Host-mutolaa';
const loginPage = message => `<!doctype html>
<html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mutolaa · Kirish</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;background:#f7f7fb;color:#29263e;font:16px/1.5 system-ui,sans-serif;padding:20px}
main{width:min(100%,410px);background:white;border:1px solid #e3e1ef;padding:clamp(23px,5vw,38px);border-radius:18px;box-shadow:0 16px 46px #35296b0b}
header{font:700 31px Georgia,serif;letter-spacing:-1px;display:flex;gap:9px;align-items:center}header span{color:#bc9333}
h1{font:400 27px Georgia,serif;margin:32px 0 18px}label{font-weight:600;font-size:15px}input,button{font:inherit;display:block;width:100%;border-radius:9px;padding:12px 14px}
input{margin:7px 0 18px;border:1px solid #c9c6d8}button{cursor:pointer;background:#5646a5;color:white;font-weight:600;border:0}button:hover{background:#453588}
:focus-visible{outline:3px solid #ab9de8;outline-offset:3px}p{color:#9c2639;margin:0 0 16px;font-size:15px}
</style></head><body><main><header><svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true"><rect width="36" height="36" rx="10" fill="#5646a5"/><path d="M18 12q-5-3-10-2v15q6-1 10 2 5-3 10-2V10q-5-1-10 2v15" stroke="white" stroke-linejoin="round" fill="none" stroke-width="1.8"/></svg><div>Mutolaa<span>.</span></div></header>
<h1>Shaxsiy kabinetga kirish</h1>
<form method="post" action="/_enter"><label for="key">Kirish kodi</label>
<input id="key" type="password" name="key" required autocomplete="current-password" maxlength="160" autofocus>
${message ? '<p role="alert">'+message+'</p>' : ''}<button type="submit">Kirish</button></form></main></body></html>`;

function send(res, status, text='', headers={}) {
  res.writeHead(status, {'Content-Type':'text/plain; charset=utf-8','Cache-Control':'private, no-store', ...headers});
  res.end(text);
}

export async function startCloud({domain, folder, key, google, port=8080, bind='0.0.0.0'}) {
  if(!domain || !/^[a-z0-9.-]+$/i.test(domain) || new URL('https://'+domain).hostname!==domain) throw Error('Set RAILWAY_PUBLIC_DOMAIN or MUTOLAA_HOST to the public hostname');
  if(!folder || !isAbsolute(folder) || folder==='/' || !statSync(folder).isDirectory()) throw Error('Attach persistent storage at /data');
  if(!key || !/^[\x21-\x7e]{24,160}$/.test(key)) throw Error('Set a random 24–160 character MUTOLAA_ACCESS_KEY in the service variables');
  if(!google) throw Error('Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. Every learner signs in with Google. See GOOGLE-KIRISH.md');
  if(!Number.isInteger(port)||port<0||port>65535) throw Error('Invalid PORT');
  const external='https://'+domain;
  const app=await start({port:0, folder, google, publicOrigin:external});
  const closeLocal=()=>new Promise(resolve=>app.server.close(resolve));
  const sign=value=>createHmac('sha256',key).update(domain+'|'+value).digest('base64url');
  const valid=(left,right)=>left.length===right.length&&timingSafeEqual(Buffer.from(left),Buffer.from(right));
  function authenticated(req) {
    const ticket=req.headers.cookie?.split(/;\s*/).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
    const match=/^(\d{13})\.([\w-]{22})\.([\w-]{43})$/.exec(ticket||'');
    return !!match && Number(match[1])>Date.now() && valid(sign(match[1]+'.'+match[2]),match[3]);
  }
  const cookie=(ticket,ttl)=>cookieName+'='+ticket+'; Max-Age='+ttl+'; Path=/; Secure; HttpOnly; SameSite=Lax';
  const attempts=new Map();
  const showLogin=(res,status,message='')=>send(res,status,loginPage(message),{
    'Content-Type':'text/html; charset=utf-8',
    'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
  });
  async function enter(req,res) {
    if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(req.headers['content-type']||''))return send(res,415);
    const ip=req.headers['x-real-ip']||req.socket.remoteAddress;
    const now=Date.now();
    for(const [address, v] of attempts) if(v.until<=now)attempts.delete(address);
    const hits=attempts.get(ip)||{until:now+60000,count:0};
    if(hits.count>=8||attempts.size>=4096)return showLogin(res,429,'Bir daqiqadan so‘ng qayta urinib ko‘ring.');
    hits.count++; attempts.set(ip,hits);
    let data='';
    for await(const part of req){data+=part;if(data.length>1024)return send(res,413)}
    const provided=new URLSearchParams(data).get('key')||'';
    if(!valid(sign('login:'+provided),sign('login:'+key)))return showLogin(res,401,'Kirish kodi xato. Qayta tekshiring.');
    attempts.delete(ip);
    const payload=String(now+age*1000)+'.'+randomBytes(16).toString('base64url');
    return send(res,303,'',{'Set-Cookie':cookie(payload+'.'+sign(payload),age),'Location':'/'});
  }
  // Only this single-owner proxy can obtain the local admin session. Its cookie
  // never crosses the HTTPS boundary. Refresh before the local eight-hour expiry.
  let ownerSession, refresh;
  async function ownerCookie(){
    if(ownerSession && ownerSession.until>Date.now())return ownerSession.value;
    if(!refresh)refresh=(async()=>{
      const r=await fetch(app.origin+'/signin-with-chatgpt',{method:'POST',redirect:'manual',headers:{origin:app.origin},body:new URLSearchParams({code:app.ownerCode})});
      if(r.status!==303||!r.headers.has('set-cookie'))throw Error('Owner sign-in failed');
      const value=r.headers.get('set-cookie').split(';')[0];
      ownerSession={value,until:Date.now()+7*60*60*1000};
      return value;
    })().finally(()=>{refresh=undefined});
    return refresh;
  }
  async function route(req,res) {
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','SAMEORIGIN');
    res.setHeader('Referrer-Policy','same-origin');
    const method=req.method;
    const safe=method==='GET'||method==='HEAD';
    if(safe && req.url==='/healthz')return send(res,200,'OK');
    if(req.headers.host!==domain || req.headers['x-forwarded-proto']!=='https' || !req.url.startsWith('/') || req.url.startsWith('//'))return send(res,403);
    res.setHeader('Strict-Transport-Security','max-age=31536000');
    const url=new URL(req.url,external);
    if(url.origin!==external||(!safe && req.headers.origin!==external)||(req.headers.origin&&req.headers.origin!==external))return send(res,403);
    const path=url.pathname;
    if(path==='/_enter'&&method==='POST')return enter(req,res);
    if(path==='/signout-with-chatgpt'&&method==='GET')return send(res,303,'',{'Set-Cookie':cookie('',0),Location:'/'});
    const owner=authenticated(req);
    if(!owner&&safe&&(path==='/_enter'||path==='/signin-with-chatgpt'))return showLogin(res,200);
    if(path==='/signin-with-chatgpt')return send(res,303,'',{Location:'/?panel=admin'});
    if(!safe&&!path.startsWith('/api/')&&path!=='/auth/signout')return send(res,405);
    const headers={};
    for(const name of ['content-type','content-length','accept','range','x-mutolaa-profile','x-mutolaa-manage','x-mutolaa-expected-profile'])if(req.headers[name]!==undefined)headers[name]=req.headers[name];
    if(!safe)headers.origin=app.origin;
    // Pass on only the learner's Google cookies. The local admin cookie is always our own.
    const cookies=(req.headers.cookie||'').split(/;\s*/).filter(x=>app.googleCookies.some(name=>x.startsWith(name+'=')));
    if(owner)cookies.push(await ownerCookie());
    if(cookies.length)headers.cookie=cookies.join('; ');
    const upstream=httpRequest(app.origin,{method,path:url.pathname+url.search,headers},reply=>{
      const output={'Cache-Control':'private, no-store'};
      for(const name of ['content-type','content-length','content-range','accept-ranges','allow','vary'])if(reply.headers[name]!==undefined)output[name]=reply.headers[name];
      if(path.startsWith('/auth/'))for(const name of ['location','set-cookie'])if(reply.headers[name]!==undefined)output[name]=reply.headers[name];
      res.writeHead(reply.statusCode,output);
      pipeline(reply,res,()=>{});
    });
    upstream.on('error',()=>{if(!res.headersSent)send(res,502);else res.destroy()});
    res.on('close',()=>{if(!res.writableEnded)upstream.destroy()});
    req.on('error',()=>upstream.destroy());
    req.pipe(upstream);
  }
  const web=createServer((req,res)=>route(req,res).catch(()=>{if(!res.headersSent)send(res,500);else res.destroy()}));
  try{await new Promise((resolve,reject)=>{web.once('error',reject);web.listen(port,bind,resolve)})}
  catch(e){await closeLocal();throw e}
  return {web,close:async()=>{await new Promise(resolve=>web.close(resolve));await closeLocal()}};
}

if(import.meta.main){
  const e=process.env;
  const folder=e.RAILWAY_VOLUME_MOUNT_PATH || (!e.RAILWAY_SERVICE_ID && e.MUTOLAA_DATA_DIR);
  const cloud=await startCloud({domain:e.MUTOLAA_HOST||e.RAILWAY_PUBLIC_DOMAIN,folder,key:e.MUTOLAA_ACCESS_KEY,google:googleSettings(e),port:Number(e.PORT||8080)});
  console.log('Mutolaa ready on port '+cloud.web.address().port);
  for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>cloud.close().then(()=>process.exit(0)));
}
