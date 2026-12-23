import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const MODE='frontiers-raster-blobs-v1';
const PREFIX='@frontiers-storage:';
const DATA=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/;
const REF=/^@frontiers-storage:blob:(png|jpeg|webp):([a-f0-9]{64})$/;
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');

async function syncDirectory(dir) {
  try { const f=await fsp.open(dir,'r');try {await f.sync();}finally {await f.close();} }
  catch(e) {
    // Windows cannot open/fsync some directories. Keep atomic rename + file fsync.
    if (process.platform!=='win32' && !['EINVAL','ENOTSUP'].includes(e.code)) throw e;
  }
}
export async function atomicWrite(file, content) {
  const dir=path.dirname(file);
  await fsp.mkdir(dir,{recursive:true});
  const temp=file+'.tmp-'+process.pid+'-'+crypto.randomBytes(6).toString('hex');
  try {
    const f=await fsp.open(temp,'wx',0o600);
    try {await f.writeFile(content);await f.sync();}finally {await f.close();}
    await fsp.rename(temp,file);
    await syncDirectory(dir);
  } catch(e) {await fsp.unlink(temp).catch(()=>{});throw e;}
}

/** Disk codec only. Public state/portable exports keep their original data URLs.
 * No blob path is served; hidden scenes/tokens are filtered before responses.
 * Existing JSON without mode is read verbatim; new blobs must be durable before
 * the manifest can reference them. Unknown/missing/corrupt blobs fail closed. */
export function rasterStore(dir) {
  const blobDir=path.join(dir,'frontiers-raster-blobs-v1');
  const verified=new Set();
  const cache=new Map(); let cacheBytes=0;
  const blob=hash=>path.join(blobDir,hash);
  function remember(s,hash) {
    if(cache.has(s)||s.length>16*1024*1024)return;
    cache.set(s,hash);cacheBytes+=s.length;
    while(cacheBytes>32*1024*1024||cache.size>64) {
      const k=cache.keys().next().value;cacheBytes-=k.length;cache.delete(k);
    }
  }
  function decode(raw) {
    const parsed=JSON.parse(raw);
    if(!Object.hasOwn(parsed,'assetStorage')) return parsed;
    if(parsed.assetStorage!==MODE)throw new Error('formato de ativos desconhecido');
    const memo=new Map();
    function visit(value) {
      if(typeof value==='string'&&value.startsWith(PREFIX)){
        if(value.startsWith(PREFIX+'text:'))return value.slice((PREFIX+'text:').length);
        const m=value.match(REF);if(!m)throw new Error('referência de imagem inválida');
        if(memo.has(value))return memo.get(value);
        const bytes=fs.readFileSync(blob(m[2]));
        if(digest(bytes)!==m[2])throw new Error('imagem persistida corrompida');
        const data='data:image/'+m[1]+';base64,'+bytes.toString('base64');
        verified.add(m[2]);remember(data,m[2]);memo.set(value,data);return data;
      }
      if(Array.isArray(value))return value.map(visit);
      if(value&&typeof value==='object')for(const k of Object.keys(value))value[k]=visit(value[k]);
      return value;
    }
    delete parsed.assetStorage;
    return visit(parsed);
  }
  async function encode(state) {
    const blobs=new Map();
    const raw=JSON.stringify({...state,assetStorage:MODE},(_k,v)=>{
      if(typeof v!=='string')return v;
      if(v.startsWith(PREFIX))return PREFIX+'text:'+v;
      if(!v.startsWith('data:image/')||v.length<1024)return v;
      // The stored text round trips byte-for-byte, including legacy malformed
      // or noncanonical dataURLs (which stay inline rather than being lost).
      const cached=cache.get(v);
      if(cached&&verified.has(cached))return PREFIX+'blob:'+v.slice(11,v.indexOf(';'))+':'+cached;
      const m=v.match(DATA);if(!m)return v;
      const bytes=Buffer.from(m[2],'base64');
      if(bytes.toString('base64')!==m[2])return v;
      const hash=digest(bytes);
      if(!verified.has(hash))blobs.set(hash,bytes);
      remember(v,hash);
      return PREFIX+'blob:'+m[1]+':'+hash;
    });
    if(blobs.size){
      await fsp.mkdir(blobDir,{recursive:true,mode:0o700});
      // Persist creation of the directory before committing references.
      await syncDirectory(dir);
      for(const [hash,bytes] of blobs) {
        try {
          const existing=await fsp.readFile(blob(hash));
          if(digest(existing)!==hash)throw new Error('imagem persistida corrompida');
        } catch(e) {
          if(e.code!=='ENOENT')throw e;
          await atomicWrite(blob(hash),bytes);
        }
        verified.add(hash);
      }
    }
    return raw;
  }
  return {encode,decode};
}

/** Each caller joins the currently open batch. A snapshot starts after a
 * bounded fixed window (not a sliding debounce), with the batch's promises
 * detached from new arrivals so no later mutation gets a false ACK. */
export function durableGroupCommit(write,{windowMs=25,onDirty=()=>{},onSaved=()=>{}}={}) {
  let pending=[],running=false,timer=null,last=null,commits=0;
  function schedule(delay=windowMs){
    if(running||timer||!pending.length)return;
    timer=setTimeout(()=>{timer=null;void commit();},delay);
  }
  async function commit(){
    if(running||!pending.length)return;
    const batch=pending;pending=[];running=true;
    try {
      await write();commits++;last=new Date().toISOString();
      onSaved(last);
      for(const p of batch)p.resolve();
    } catch(e){for(const p of batch)p.reject(e);onDirty(true);}
    finally {
      running=false;
      // Let rollback/error handlers in failed callers run before the next snapshot.
      if(pending.length){onDirty(true);schedule();}
      else if(last&&batch.every(p=>p.settled))onDirty(false);
    }
  }
  function request(){
    onDirty(true);
    return new Promise((resolve,reject)=>{
      const p={resolve:()=>{p.settled=true;resolve();},reject,settled:false};
      pending.push(p);schedule();
    });
  }
  return {request, stats:()=>({commits,pending:pending.length,running,last})};
}
