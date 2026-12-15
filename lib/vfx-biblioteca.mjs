import {createHash,randomBytes} from 'node:crypto';
import {readScene} from '../public/js/estudio-cena.mjs';

export const ROOM_VFX_MAX=80, PERSONAL_VFX_MAX=200, PROFILES_MAX=5000;
const uuid=/^[a-f0-9-]{16,80}$/i;
export const digest=v=>createHash('sha256').update(v).digest('hex');
export const guestCookieName='fvtt_vfx_library';
export const sessionCookieName='fvtt_vfx_account';
export const cookieValue=(req,name)=>String(req.headers.cookie||'').match(new RegExp('(?:^|;[ \\t]*)'+name+'=([a-zA-Z0-9_-]{43})(?:;|$)'))?.[1]||null;
export const guestProfile=req=>{const token=cookieValue(req,guestCookieName);return token?'g:'+digest(token):null;};
export function appendCookie(res,name,token,max){
 const prior=res.getHeader('Set-Cookie');
 res.setHeader('Set-Cookie',[...(Array.isArray(prior)?prior:prior?[prior]:[]),name+'='+token+'; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age='+max]);
}
export function ensureStudioGuest(req,res){
 const profile=guestProfile(req);
 if(profile)return profile;
 const key=randomBytes(32).toString('base64url');appendCookie(res,guestCookieName,key,34560000);
 return 'g:'+digest(key);
}
export function normalizeVfxEntries(input,cap){
 if(!Array.isArray(input))return [];
 const valid=[],seen=new Set();
 for(const e of input.slice(0,cap)){
  if(!e||typeof e.id!=='string'||!uuid.test(e.id)||seen.has(e.id)||!Number.isFinite(e.createdAt))continue;
  try{const recipe=readScene(e.recipe);seen.add(e.id);valid.push({id:e.id,createdAt:e.createdAt,recipe,publishedAt:Number.isFinite(e.publishedAt)?e.publishedAt:null});}catch{}
 }
 return valid;
}
export function loadStudioProfiles(input,target){
 if(!Array.isArray(input))return;
 for(const row of input.slice(0,PROFILES_MAX)){
  if(!Array.isArray(row)||typeof row[0]!=='string'||!(/^(g:[a-f0-9]{64}|a:[a-f0-9-]{16,80})$/i).test(row[0]))continue;
  const entries=normalizeVfxEntries(row[1],PERSONAL_VFX_MAX);
  if(entries.length)target.set(row[0],entries);
 }
}
