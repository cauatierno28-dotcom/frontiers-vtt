import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {PORTABLE_MAX} from './backup-portatil.mjs';

const MAX_PER_ROOM=5;
const MAX_TOTAL=200;
const TOTAL_BYTES=240*1024*1024;
const HEADER_LIMIT=2048;
const ROOM=/^[A-Z0-9]{6}$/;
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const FILE=/^([0-9a-f-]{36})\.checkpoint$/;
const OWNER=/^[A-Za-z0-9_-]{8,96}$/;
const SHA=/^[a-f0-9]{64}$/;
const fail=(status,code)=>{throw Object.assign(new Error(code),{status,code});};
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const folded=text=>text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
function safeLabel(input){
  const str=typeof input==='string'?input.normalize('NFC').trim().replace(/ {2,}/g,' '):'';
  if(str.length<2||str.length>64||/[\p{Cc}\p{Cf}]/u.test(str))fail(400,'checkpoint_name');
  return str;
}
const view=({id,name,createdAt,book,ownSheetPdf,playerPdfsOmitted,size})=>({id,name,createdAt,book,ownSheetPdf,playerPdfsOmitted,size});
async function list(dir){
  try{return await fs.readdir(dir,{withFileTypes:true});}
  catch(e){if(e.code==='ENOENT')return [];throw e;}
}
async function syncDir(dir){
  if(process.platform==='win32')return;
  const h=await fs.open(dir,'r');
  try{await h.sync();}finally{await h.close();}
}
async function header(h,id){
  const st=await h.stat();
  if(!st.isFile()||st.size<100||st.size>PORTABLE_MAX+HEADER_LIMIT)fail(409,'checkpoint_damaged');
  const buffer=Buffer.alloc(Math.min(HEADER_LIMIT,st.size));
  const {bytesRead}=await h.read(buffer,0,buffer.length,0);
  const end=buffer.subarray(0,bytesRead).indexOf(10);
  if(end<1)fail(409,'checkpoint_damaged');
  let m;try{m=JSON.parse(buffer.subarray(0,end).toString('utf8'));}catch{fail(409,'checkpoint_damaged');}
  let clean;try{clean=safeLabel(m?.name);}catch{fail(409,'checkpoint_damaged');}
  if(m?.version!==1||m.id!==id||m.name!==clean||!OWNER.test(m.owner||'')||
     typeof m.createdAt!=='string'||!Number.isFinite(Date.parse(m.createdAt))||
     typeof m.book!=='boolean'||typeof m.ownSheetPdf!=='boolean'||
     !Number.isSafeInteger(m.playerPdfsOmitted)||m.playerPdfsOmitted<0||m.playerPdfsOmitted>1000||
     !Number.isSafeInteger(m.size)||m.size!==st.size-end-1||m.size<2||
     !SHA.test(m.sha256||''))fail(409,'checkpoint_damaged');
  return {m,offset:end+1,bytes:st.size};
}
export function createCheckpoints(dir){
  const store=path.join(dir,'frontiers-checkpoints-v1');
  let queue=Promise.resolve();
  const serial=run=>{const result=queue.then(run);queue=result.catch(()=>{});return result;};
  function locate(room,id){
    if(!ROOM.test(room)||id!==undefined&&!UUID.test(id))fail(404,'checkpoint_unknown');
    const folder=path.join(store,room);
    return {folder,file:id===undefined?null:path.join(folder,id+'.checkpoint')};
  }
  function sameOwner(m,owner){
    if(m.owner!==owner)fail(404,'checkpoint_unknown');
  }
  async function open(file,task){
    let h;
    try{h=await fs.open(file,constants.O_RDONLY|(constants.O_NOFOLLOW||0));return await task(h);}
    catch(e){if(e.code==='ENOENT')fail(404,'checkpoint_unknown');throw e;}
    finally{await h?.close();}
  }
  async function roomRows(room){
    const {folder}=locate(room);
    return (await list(folder)).filter(e=>e.isFile()&&FILE.test(e.name)&&UUID.test(e.name.slice(0,-11)));
  }
  async function readRoom(room,owner){
    const {folder}=locate(room);
    const versions=[];let unavailable=0;
    for(const x of await roomRows(room)){
      const id=x.name.slice(0,-11);
      try{
        const {m}=await open(path.join(folder,x.name),h=>header(h,id));
        if(m.owner===owner)versions.push(m);
      }catch(e){if(e.code==='checkpoint_damaged')unavailable++;else if(e.code!=='checkpoint_unknown')throw e;}
    }
    versions.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||b.id.localeCompare(a.id));
    return {versions,unavailable};
  }
  async function capacity(){
    let count=0,bytes=0;
    for(const d of await list(store)){
      if(!d.isDirectory()||!ROOM.test(d.name))continue;
      const pd=path.join(store,d.name);
      for(const f of await roomRows(d.name)){
        let stat;try{stat=await fs.lstat(path.join(pd,f.name));}
        catch(e){if(e.code==='ENOENT')continue;throw e;}
        if(!stat.isFile())continue;
        count++;bytes+=stat.size;
      }
    }
    return {count,bytes};
  }
  async function save({room,owner,name,payload,meta,validate}){
    name=safeLabel(name);
    if(!OWNER.test(owner))fail(403,'portable_auth');
    const size=Buffer.byteLength(payload);
    if(size>PORTABLE_MAX)fail(413,'portable_size');
    return serial(async()=>{
      validate();
      const rows=await roomRows(room);
      if(rows.length>=MAX_PER_ROOM)fail(409,'checkpoint_room_full');
      const {versions}=await readRoom(room,owner);
      if(versions.some(v=>folded(v.name)===folded(name)))fail(409,'checkpoint_duplicate');
      const cap=await capacity(),id=randomUUID();
      const m={version:1,id,owner,name,createdAt:new Date().toISOString(),size,sha256:digest(payload),
        book:!!meta.book,ownSheetPdf:!!meta.ownSheetPdf,playerPdfsOmitted:meta.playerPdfsOmitted||0};
      const line=JSON.stringify(m)+'\n';
      if(cap.count>=MAX_TOTAL || cap.bytes+size+Buffer.byteLength(line)>TOTAL_BYTES)fail(409,'checkpoint_disk_full');
      const {folder,file}=locate(room,id), tmp=path.join(folder,'write-'+id+'.part');
      let h;
      try{
        await fs.mkdir(folder,{recursive:true,mode:0o700});
        h=await fs.open(tmp,'wx',0o600);
        await h.writeFile(line);await h.writeFile(payload);await h.sync();await h.close();h=null;
        validate();await fs.rename(tmp,file);
        await syncDir(folder);await syncDir(store);await syncDir(dir);
        return view(m);
      }finally{if(h)await h.close().catch(()=>{});await fs.unlink(tmp).catch(()=>{});}
    });
  }
  async function values(room,owner){const {versions,unavailable}=await readRoom(room,owner);
    return {items:versions.map(view),maxPerRoom:MAX_PER_ROOM,unavailable:unavailable>0};}
  async function load(room,owner,id,validate){
    const {file}=locate(room,id);
    return open(file,async h=>{
      const {m,offset}=await header(h,id);sameOwner(m,owner);validate();
      const out=Buffer.allocUnsafe(m.size);let pos=0;
      while(pos<out.length){
        const {bytesRead}=await h.read(out,pos,out.length-pos,offset+pos);
        if (bytesRead<=0)fail(409,'checkpoint_damaged');
        pos+=bytesRead;
      }
      if(digest(out)!==m.sha256)fail(409,'checkpoint_damaged');
      let data;try{data=JSON.parse(out.toString('utf8'));}catch{fail(409,'checkpoint_damaged');}
      validate();return {data,meta:view(m)};
    });
  }
  async function remove(room,owner,id,validate){
    const {folder,file}=locate(room,id);
    return serial(async()=>{
      const {m}=await open(file,h=>header(h,id));
      sameOwner(m,owner);validate();
      await fs.unlink(file);await syncDir(folder);
      return {removed:id};
    });
  }
  return {values,save,load,remove};
}
