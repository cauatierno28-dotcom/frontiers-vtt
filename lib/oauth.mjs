import {randomBytes,createHash,createPublicKey,verify,timingSafeEqual} from 'node:crypto';
const random=()=>randomBytes(32).toString('base64url');
const sha=s=>createHash('sha256').update(s);
const digest=s=>sha(s).digest('hex');
const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const safeToken=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{43}$/.test(s);
const list={
 google:{authorize:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token',scope:'openid'},
 discord:{authorize:'https://discord.com/oauth2/authorize',token:'https://discord.com/api/v10/oauth2/token',scope:'identify'}
};
export const normalizarOAuth=value=>Object.fromEntries(Object.keys(list).filter(p=>idOk(p,value?.[p])).map(p=>[p,value[p]]));
const idOk=(provider,id)=>typeof id==='string'&&(provider==='google'?/^[a-zA-Z0-9_-]{1,128}$/:/^[0-9]{16,22}$/).test(id);
const WINDOW=600, COOKIE='fvtt_oauth_flow';
const limited=(m)=>{const t=Date.now();for(const [k,v] of m)if(v.until<=t)m.delete(k);if(m.size>=1000)throw Error('O login está ocupado. Tente novamente em breve.');};
const bad=()=>Error('Não deu para confirmar sua identidade. Comece o login de novo.');
const safePath=p=>typeof p==='string'&&/^\/sala\/[A-Z0-9]{6}$/.test(p)?p:'/';
function decodePart(v){return JSON.parse(Buffer.from(v,'base64url').toString('utf8'));}
async function json(url,options={}){
 const r=await fetch(url,{...options,signal:AbortSignal.timeout(8000),redirect:'error'});
 if(!r.ok)throw bad();
 const raw=await r.text();
 if(raw.length>180000)throw bad();
 return JSON.parse(raw);
}
export function createOAuth(env=process.env){
 let origin=null;
 try{
   const u=new URL(env.FRONTIERS_OAUTH_ORIGIN||'');
   if((u.protocol==='https:'||u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname))&&u.pathname==='/'&&!u.search&&!u.hash&&!u.username&&!u.password)origin=u;
 }catch{}
 const settings=Object.fromEntries(Object.entries(list).flatMap(([p,d])=>{
   const id=env['FRONTIERS_'+p.toUpperCase()+'_CLIENT_ID']?.trim(),secret=env['FRONTIERS_'+p.toUpperCase()+'_CLIENT_SECRET']?.trim();
   return origin&&id&&secret?[[p,{...d,id,secret,callback:origin.origin+'/api/account/oauth/'+p+'/callback'}]]:[];
 }));
 const flows=new Map(),pending=new Map();
 let keys=null,keysAt=0;
 function setCookie(res,s,max=WINDOW){
   const old=res.getHeader('Set-Cookie');
   res.setHeader('Set-Cookie',[...(Array.isArray(old)?old:old?[old]:[]),COOKIE+'='+s+'; Path=/api/account/oauth; HttpOnly; SameSite=Lax; '+(origin?.protocol==='https:'?'Secure; ':'')+'Max-Age='+max]);
 }
 function read(req){return String(req.headers.cookie||'').match(/(?:^|;\s*)fvtt_oauth_flow=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1]||null;}
 const hostMatches=req=>Boolean(origin&&String(req.headers.host||'').toLowerCase()===origin.host.toLowerCase());
 const allowedPost=req=>hostMatches(req)&&req.headers.origin===origin.origin&&/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'');
 function start(req,res,{provider,mode,returnTo,owner,sessionHash}){
   if(typeof provider!=="string"||!Object.hasOwn(settings,provider)||!allowedPost(req))throw Error('Esse login ainda não está configurado neste endereço.');
   if(!['link','login','register'].includes(mode))throw bad();
   if(mode==='link'&&!owner)throw Error('Entre na sua conta do Frontiers antes de conectar outro login.');
   if(mode!=='link'&&owner)throw Error('Você já está numa conta. Use Meu perfil para conectar outro login.');
   limited(flows);
   const previous=read(req);if(previous)pending.delete(digest(previous));
   const browser=random(),state=random(),nonce=random(),verifier=random(),d=settings[provider];
   flows.set(digest(state),{browser:digest(browser),provider,mode,nonce,verifier,returnTo:safePath(returnTo),owner:owner||null,sessionHash:sessionHash||null,until:Date.now()+WINDOW*1000});
   setCookie(res,browser);
   const u=new URL(d.authorize);
   u.search=new URLSearchParams({client_id:d.id,redirect_uri:d.callback,response_type:'code',scope:d.scope,
    state,code_challenge:sha(verifier).digest('base64url'),code_challenge_method:'S256',...(provider==='google'?{nonce,prompt:'select_account'}:{prompt:'consent'})});
   return u.href;
 }
 async function google(d,token,nonce){
   if(typeof token!=='string'||token.length>18000||!/^[-_\w]+\.[-_\w]+\.[-_\w]+$/.test(token))throw bad();
   const [h,c,s]=token.split('.'), head=decodePart(h),claims=decodePart(c);
   const now=Math.floor(Date.now()/1000);
   if(head.alg!=='RS256'||typeof head.kid!=='string'||
      !['https://accounts.google.com','accounts.google.com'].includes(claims.iss)||claims.aud!==d.id||
      (claims.azp!==undefined&&claims.azp!==d.id)||!idOk('google',claims.sub)||claims.nonce!==nonce||
      !Number.isFinite(claims.iat)||claims.iat>now+60||!Number.isFinite(claims.exp)||claims.exp<=now)throw bad();
   if(!keys||Date.now()-keysAt>3600000||(!keys.some(k=>k.kid===head.kid)&&Date.now()-keysAt>60000)){
     const doc=await json('https://www.googleapis.com/oauth2/v3/certs');
     if(!Array.isArray(doc.keys))throw bad();
     keys=doc.keys;keysAt=Date.now();
   }
   const key=keys.find(k=>k.kid===head.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig'));
   if(!key||!verify('RSA-SHA256',Buffer.from(h+'.'+c),createPublicKey({key,format:'jwk'}),Buffer.from(s,'base64url')))throw bad();
   return claims.sub;
 }
 async function callback(req,res,url,provider){
   const browser=read(req),state=url.searchParams.get('state'),code=url.searchParams.get('code');
   if(!hostMatches(req)||!Object.hasOwn(settings,provider)||!browser||!safeToken(state))return '/?login-social=expirado';
   const key=digest(state),flow=flows.get(key);
   if(!flow||flow.until<=Date.now()||flow.provider!==provider||!same(flow.browser,digest(browser)))return '/?login-social=expirado';
   flows.delete(key);
   if(url.searchParams.has('error'))return flow.returnTo+'?login-social=cancelado';
   if(!code||code.length>2048)return flow.returnTo+'?login-social=expirado';
   try{
     const d=settings[provider];
     const token=await json(d.token,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({
       client_id:d.id,client_secret:d.secret,grant_type:'authorization_code',code,redirect_uri:d.callback,code_verifier:flow.verifier
     })});
     let subject;
     if(provider==='google')subject=await google(d,token.id_token,flow.nonce);
     else {
       if(typeof token.access_token!=='string'||!/^[-._~+/=A-Za-z0-9]{1,4096}$/.test(token.access_token))throw bad();
       const user=await json('https://discord.com/api/v10/users/@me',{headers:{authorization:'Bearer '+token.access_token}});
       if(!idOk(provider,user.id))throw bad();
       subject=user.id;
     }
     limited(pending);
     const ticket=random();
     pending.set(digest(ticket),{provider,mode:flow.mode,owner:flow.owner,sessionHash:flow.sessionHash,subject,until:Date.now()+WINDOW*1000});
     setCookie(res,ticket);
     return flow.returnTo+'?login-social=voltar';
   }catch{return flow.returnTo+'?login-social=falhou';}
 }
 function get(req){
   const token=read(req);
   if(!hostMatches(req)||!token)return null;
   const k=digest(token),rec=pending.get(k);
   if(!rec||rec.until<=Date.now()){pending.delete(k);return null;}
   return {k,rec};
 }
 function clear(res,k){if(k)pending.delete(k);setCookie(res,'',0);}
 return {available:req=>hostMatches(req)?Object.keys(settings):[],allowedPost,start,callback,get,clear};
}
