import crypto from 'node:crypto';
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const secret=()=>crypto.randomBytes(24).toString('base64url');
const tokenOK=t=>typeof t==='string'&&/^[a-zA-Z0-9_-]{32}$/.test(t);
const TTL=12*60_000;
export const ACCESS_HOURS=[1,6,24,72,168];
export function accessOf(raw){
  const digest=typeof raw?.digest==='string'&&/^[a-f0-9]{64}$/.test(raw.digest)?raw.digest:null;
  return {approval:raw?.approval===true,digest,expiresAt:digest&&Number.isInteger(raw.expiresAt)?raw.expiresAt:0};
}
export const privateSeatRequired=room=>Boolean(room.entryAccess?.approval||room.entryAccess?.digest);
export function accessSummary(room){
  const s=room.entryAccess;
  return {approval:s?.approval===true,inviteOnly:!!s?.digest,expiresAt:s?.expiresAt||0};
}
export function isInvited(room,token){
  const s=room.entryAccess;
  if(!s?.digest)return true;
  return tokenOK(token)&&s.expiresAt>Date.now()&&Buffer.from(s.digest,'hex').equals(Buffer.from(hash(token),'hex'));
}
export function rotateInvite(room,hours){
  if(!ACCESS_HOURS.includes(hours))return null;
  const token=secret();
  room.entryAccess={approval:room.entryAccess?.approval===true,digest:hash(token),expiresAt:Date.now()+hours*3_600_000};
  room.public=false;
  return token;
}
const queues=new WeakMap();
function queue(room){
  let q=queues.get(room);if(!q){q=new Map();queues.set(room,q);}
  const now=Date.now();
  for(const [key,r] of q)if(r.expires<=now&&!r.claiming)q.delete(key);
  return q;
}
export function newRequest(room,{name,spectator,ownerId}){
  const q=queue(room);if(q.size>=40)return null;
  const token=secret(),id=crypto.randomUUID();
  q.set(hash(token),{id,name,spectator,ownerId,expires:Date.now()+TTL,created:Date.now(),
    gate:room.entryAccess?.digest||null,status:'pending',claiming:false,claimed:null});
  return token;
}
export function getRequest(room,token,ownerId){
  if(!tokenOK(token))return null;
  const r=queue(room).get(hash(token));
  if(!r||r.ownerId!==ownerId||r.gate!==(room.entryAccess?.digest||null)||
     !r.claimed&&r.gate&&room.entryAccess.expiresAt<=Date.now())return null;
  return r;
}
export function cancelRequest(room,token,ownerId){
  const r=getRequest(room,token,ownerId);
  if(r&&!r.claiming&&!r.claimed)queue(room).delete(hash(token));
}
export function decideRequest(room,id,approved){
  const r=[...queue(room).values()].find(x=>x.id===id&&x.gate===(room.entryAccess?.digest||null));
  if(!r||r.status!=='pending'||r.claiming||r.claimed)return false;
  r.status=approved?'approved':'denied';return true;
}
export function pendingRequests(room){
  const s=room.entryAccess;
  return [...queue(room).values()].filter(r=>r.status==='pending'&&r.gate===(s?.digest||null)&&(!r.gate||s.expiresAt>Date.now()))
    .map(({id,name,spectator,created})=>({id,name,spectator,created}));
}
export function discardRequests(room){
  for(const [key,r] of queue(room))if(!r.claiming&&!r.claimed)queue(room).delete(key);
}
