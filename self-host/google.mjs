// Google sign-in (OpenID Connect authorization code flow with PKCE).
// Only the "openid profile" scopes are requested, so the server never receives an e-mail address.
import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';

const lifetime=30*24*60*60, attemptLifetime=10*60;
const hash=(value,encoding)=>createHash('sha256').update(value).digest(encoding);
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const short=value=>typeof value==='string'?Array.from(value).slice(0,64).join(''):'';

// Both values or neither. A half-finished setup must not silently disable sign-in.
export function googleSettings(values) {
  const clientId=values.GOOGLE_CLIENT_ID?.trim(),clientSecret=values.GOOGLE_CLIENT_SECRET?.trim();
  if(!clientId&&!clientSecret)return null;
  if(!clientId||!clientSecret)throw Error('GOOGLE_CLIENT_ID va GOOGLE_CLIENT_SECRET ikkalasi ham kerak.');
  return {clientId,clientSecret};
}

export function googleSignIn({clientId,clientSecret,fetch:request=fetch},origin) {
  const secure=origin.startsWith('https:'),prefix=secure?'__Host-':'';
  const names={session:prefix+'mutolaa_google',attempt:prefix+'mutolaa_google_attempt'};
  const callback=origin+'/auth/google/callback';
  const signingKey=hash('mutolaa-google-session-v1/'+clientSecret);
  const sign=(kind,text)=>createHmac('sha256',signingKey).update(kind+'|'+text).digest('base64url');
  const seal=(kind,value,seconds)=>{
    const text=Buffer.from(JSON.stringify({...value,until:Date.now()+seconds*1000})).toString('base64url');
    return text+'.'+sign(kind,text);
  };
  function open(kind,header) {
    const raw=(header||'').split(/;\s*/).find(v=>v.startsWith(names[kind]+'='))?.slice(names[kind].length+1);
    const [text,mark,extra]=(raw||'').split('.');
    if(!text||extra!==undefined||!same(mark,sign(kind,text)))return null;
    const value=JSON.parse(Buffer.from(text,'base64url').toString());
    return value.until>Date.now()?value:null;
  }
  const cookie=(kind,value,seconds)=>names[kind]+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+seconds+(secure?'; Secure':'');
  const back=(result,cookies=[])=>({status:303,headers:{Location:'/'+(result?'?signin='+result:''),'Set-Cookie':[cookie('attempt','',0),...cookies]}});

  function begin() {
    const attempt={state:randomBytes(24).toString('base64url'),nonce:randomBytes(24).toString('base64url'),verifier:randomBytes(32).toString('base64url')};
    const query=new URLSearchParams({client_id:clientId,redirect_uri:callback,response_type:'code',scope:'openid profile',state:attempt.state,nonce:attempt.nonce,
      code_challenge:hash(attempt.verifier,'base64url'),code_challenge_method:'S256',prompt:'select_account'});
    return {status:303,headers:{Location:'https://accounts.google.com/o/oauth2/v2/auth?'+query,'Set-Cookie':[cookie('attempt',seal('attempt',attempt,attemptLifetime),attemptLifetime)]}};
  }
  async function complete(params,header) {
    const attempt=open('attempt',header);
    if(!attempt||!same(params.get('state'),attempt.state))return back('expired');
    if(params.get('error')||!params.get('code'))return back('cancelled');
    let claims;
    try {
      const response=await request('https://oauth2.googleapis.com/token',{method:'POST',signal:AbortSignal.timeout(10000),
        body:new URLSearchParams({grant_type:'authorization_code',code:params.get('code'),client_id:clientId,client_secret:clientSecret,redirect_uri:callback,code_verifier:attempt.verifier})});
      if(!response.ok)throw Error('Google token exchange: HTTP '+response.status);
      // The token comes straight from Google over TLS, so its signature needs no separate check.
      claims=JSON.parse(Buffer.from((await response.json()).id_token.split('.')[1],'base64url').toString());
      if(!['https://accounts.google.com','accounts.google.com'].includes(claims.iss)||claims.aud!==clientId||!(claims.exp*1000>Date.now())
        ||!same(claims.nonce,attempt.nonce)||typeof claims.sub!=='string'||!/^[\x21-\x7e]{1,255}$/.test(claims.sub))throw Error('Google ID token rejected');
    } catch(e) { console.error('Google sign-in failed: '+e.message);return back('failed'); }
    // The Google account number itself is not kept, only its hash.
    const session={account:hash('mutolaa-google-v1/'+claims.sub,'hex'),firstName:short(claims.given_name||claims.name),lastName:short(claims.family_name)};
    return back('',[cookie('session',seal('session',session,lifetime),lifetime)]);
  }
  return {
    cookieNames:Object.values(names),
    session:header=>open('session',header),
    signOut:()=>({status:200,headers:{'Content-Type':'application/json; charset=utf-8','Set-Cookie':cookie('session','',0)},body:'{}'}),
    // Returns null for any address that is not part of the sign-in redirect.
    async navigate(path,params,header) {
      if(path==='/auth/google')return begin();
      if(path==='/auth/google/callback')return complete(params,header);
      return null;
    }
  };
}
