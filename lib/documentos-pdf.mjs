import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {pipeline} from 'node:stream/promises';

const MiB=1024*1024, SHEET=5*MiB, BOOK=15*MiB;
const ROOM=40*MiB, GLOBAL=250*MiB, MAX_UPLOADS=4;
const ROOM_ID=/^[A-Z0-9]{6}$/;
const SEAT_ID=/^[a-zA-Z0-9_-]{8,80}$/;
const FILE_ID=/^(?:book|sheet-[a-zA-Z0-9_-]{8,80})[.]pdf$/;
const firstLine=/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/;
const lastLine=/(?:^|[\n\r])%%EOF[\n\r\t\f ]*$/;
const info=st=>st?{available:true,size:st.size,updatedAt:new Date(st.mtimeMs).toISOString()}:{available:false};
class DocumentError extends Error {
  constructor(status,code){super(code);this.status=status;this.code=code;}
}
const fail=(status,code)=>{throw new DocumentError(status,code);};
async function stat(file){
  try {
    const st=await fs.lstat(file);
    if(!st.isFile())fail(503,'pdf_storage');
    return st;
  }catch(e){if(e.code==='ENOENT')return null;throw e;}
}
async function entries(dir) {
  try {return await fs.readdir(dir,{withFileTypes:true});}
  catch(e){if(e.code==='ENOENT')return [];throw e;}
}
async function syncDir(dir){
  // NTFS directory handles cannot be opened for fsync by Node; file fsync
  // and rename still protect normal restarts there.
  if(process.platform==='win32')return;
  const h=await fs.open(dir,'r');try{await h.sync();}finally{await h.close();}
}
async function writeAll(file,buf){
  for(let p=0;p<buf.length;){
    const {bytesWritten}=await file.write(buf,p,buf.length-p);
    if(bytesWritten<=0)fail(503,'pdf_storage');
    p+=bytesWritten;
  }
}

export function createRoomDocuments(dir) {
  const root=path.join(dir,'frontiers-documents-v1');
  let active=0, queue=Promise.resolve();
  function serial(run){const next=queue.then(run);queue=next.catch(()=>{});return next;}
  function fileNames(code,owner){
    if(!ROOM_ID.test(code) || (owner!==null && !SEAT_ID.test(owner))) fail(400,'pdf_invalid');
    const folder=path.join(root,code);
    return {folder,file:path.join(folder,owner===null?'book.pdf':'sheet-'+owner+'.pdf')};
  }
  async function quotas(folder){
    let room=0,total=0;
    for(const child of await entries(root)){
      if(!child.isDirectory()||!ROOM_ID.test(child.name))continue;
      const sub=path.join(root,child.name);
      let bytes=0;
      for(const entry of await entries(sub)){
        if(!entry.isFile()||!FILE_ID.test(entry.name))continue;
        bytes+=(await stat(path.join(sub,entry.name)))?.size||0;
      }
      total+=bytes;if(folder===sub)room=bytes;
    }
    return {room,total};
  }
  async function upload({req,code,owner,validate}){
    const cap=owner===null?BOOK:SHEET;
    if(String(req.headers['content-type']||'').trim().toLowerCase()!=='application/pdf')fail(415,'pdf_type');
    const raw=String(req.headers['content-length']||'');
    if(!/^\d{1,12}$/.test(raw))fail(411,'pdf_length');
    const length=Number(raw);
    if(length<18)fail(400,'pdf_invalid');
    if(length>cap){req.resume();fail(413,'pdf_size');}
    if(active>=MAX_UPLOADS){req.resume();fail(429,'pdf_busy');}
    const {folder,file}=fileNames(code,owner);
    const tmp=path.join(folder,'upload-'+randomUUID()+'.part');
    active++;
    let handle=null,published=false;
    try{
      await fs.mkdir(folder,{recursive:true,mode:0o700});
      handle=await fs.open(tmp,'wx',0o600);
      let size=0,head=Buffer.alloc(0),tail=Buffer.alloc(0);
      for await(const piece of req.iterator({destroyOnReturn:false})){
        const bytes=Buffer.from(piece);
        size+=bytes.length;
        if(size>length||size>cap){req.resume();fail(413,'pdf_size');}
        if(head.length<16){
          head=Buffer.concat([head,bytes.subarray(0,16-head.length)]);
          if(head.length>=10&&!firstLine.test(head.toString('latin1'))){req.resume();fail(400,'pdf_invalid');}
        }
        tail=bytes.length>=4096?Buffer.from(bytes.subarray(-4096)):Buffer.concat([tail,bytes]).subarray(-4096);
        await writeAll(handle,bytes);
      }
      if(size!==length||!firstLine.test(head.toString('latin1'))||!lastLine.test(tail.toString('latin1')))fail(400,'pdf_invalid');
      await handle.sync();await handle.close();handle=null;
      return await serial(async()=>{
        validate();
        const current=await stat(file),{room,total}=await quotas(folder),delta=size-(current?.size||0);
        if(room+delta>ROOM||total+delta>GLOBAL)fail(409,'pdf_quota');
        validate();
        await fs.rename(tmp,file);published=true;
        await syncDir(folder);await syncDir(root);await syncDir(dir);
        return info(await stat(file));
      });
    } finally {
      active--;
      if(handle)await handle.close().catch(()=>{});
      if(!published)await fs.unlink(tmp).catch(()=>{});
    }
  }
  async function remove({code,owner,validate}){
    const {folder,file}=fileNames(code,owner);
    return serial(async()=>{
      validate();
      if(await stat(file)){
        await fs.unlink(file);await syncDir(folder);
      }
      return info(null);
    });
  }
  async function download({req,res,code,owner,validate}){
    const {file}=fileNames(code,owner);
    let h;
    try{
      h=await fs.open(file,constants.O_RDONLY | (constants.O_NOFOLLOW||0));
      const st=await h.stat();
      if(!st.isFile()||st.size<18)fail(404,'pdf_not_found');
      validate();
      res.writeHead(200,{
        'Content-Type':'application/pdf','Content-Length':st.size,
        'Content-Disposition':`attachment; filename="frontiers-${owner===null?'rulebook':'sheet'}.pdf"`,
        'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff',
        'X-Frame-Options':'DENY','Cross-Origin-Resource-Policy':'same-origin',
        'Content-Security-Policy':"sandbox; default-src 'none'; frame-ancestors 'none'",
        'Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive',
      });
      if(req.method==='HEAD'){res.end();return;}
      const stream=h.createReadStream({autoClose:false});
      await pipeline(stream,res).catch(err=>{if(!res.destroyed)throw err;});
    }catch(e){if(e.code==='ENOENT')fail(404,'pdf_not_found');throw e;}
    finally{if(h)await h.close().catch(()=>{});}
  }
  async function handle(args){
    if(args.mode==='info')return info(await stat(fileNames(args.code,args.owner).file));
    if(args.mode==='upload')return upload(args);
    if(args.mode==='delete')return remove(args);
    if(args.mode==='download')return download(args);
    fail(405,'pdf_method');
  }
  // Internal, master-validated snapshot and new-room stage only. No new
  // public path or member-key shortcuts to the existing PDF API.
  async function snapshot({code,owner,book,sheet,validate,capture}) {
    return serial(async()=>{
      validate();
      const own=fileNames(code,owner), rule=fileNames(code,null);
      async function bytes(file,limit,enabled){
        if(!enabled)return null;
        const st=await stat(file);
        if(!st)return null;
        if(st.size>limit)fail(413,'pdf_size');
        return fs.readFile(file);
      }
      const rulebook=await bytes(rule.file,BOOK,book);
      const ownSheet=await bytes(own.file,SHEET,sheet);
      const omitted=(await entries(own.folder)).filter(e=>e.isFile()&&
        e.name.startsWith('sheet-')&&FILE_ID.test(e.name)&&e.name!==path.basename(own.file)).length;
      validate();
      return {rulebook,ownSheet,omitted,campaign:capture()};
    });
  }

  async function stagePortable({code,owner,rulebook,ownSheet,validate}){
    if(!rulebook&&!ownSheet)return async()=>{};
    const own=fileNames(code,owner), rule=fileNames(code,null);
    return serial(async()=>{
      validate();
      const temporary=path.join(root,'staging-'+randomUUID());
      let moved=false;
      const totalNew=(rulebook?.length||0)+(ownSheet?.length||0);
      const storage=await quotas(own.folder);
      if(totalNew>ROOM||storage.total+totalNew>GLOBAL)fail(409,'pdf_quota');
      if(await entries(own.folder).then(list=>list.length))fail(409,'pdf_storage');
      try{
        await fs.mkdir(root,{recursive:true,mode:0o700});
        await fs.mkdir(temporary,{mode:0o700});
        for(const [bytes,name,limit] of [[rulebook,rule.file,BOOK],[ownSheet,own.file,SHEET]]){
          if(!bytes)continue;
          if(!Buffer.isBuffer(bytes)||bytes.length>limit||!firstLine.test(bytes.subarray(0,16).toString('latin1'))||
             !lastLine.test(bytes.subarray(-4096).toString('latin1')))fail(400,'pdf_invalid');
          const h=await fs.open(path.join(temporary,path.basename(name)),'wx',0o600);
          try{await writeAll(h,bytes);await h.sync();}finally{await h.close();}
        }
        validate();await syncDir(temporary);await fs.rename(temporary,own.folder);moved=true;
        await syncDir(root);await syncDir(dir);
        return async()=>serial(()=>fs.rm(own.folder,{recursive:true,force:true}));
      }catch(err){
        if(moved)await fs.rm(own.folder,{recursive:true,force:true});
        throw err;
      }finally{if(!moved)await fs.rm(temporary,{recursive:true,force:true}).catch(()=>{});}
    });
  }
  async function copyPersonal({code,owner,source,sourceOwner,expected,validate}){
    if(code===source)fail(400,'pdf_source');
    const from=fileNames(source,sourceOwner),to=fileNames(code,owner);
    return serial(async()=>{
      validate();
      const sourceStat=await stat(from.file);
      if(!sourceStat||sourceStat.size<18||sourceStat.size>SHEET)fail(404,'pdf_source');
      const current=await stat(to.file), signature=current?info(current):null;
      if((!signature&&expected!==null)||(signature&&(!expected||
          signature.size!==expected.size||signature.updatedAt!==expected.updatedAt)))fail(409,'pdf_changed');
      const data=await fs.readFile(from.file);
      if(data.length!==sourceStat.size||!firstLine.test(data.subarray(0,16).toString('latin1'))||
          !lastLine.test(data.subarray(-4096).toString('latin1')))fail(409,'pdf_invalid');
      const {room,total}=await quotas(to.folder), delta=data.length-(current?.size||0);
      if(room+delta>ROOM||total+delta>GLOBAL)fail(409,'pdf_quota');
      const tmp=path.join(to.folder,'copy-'+randomUUID()+'.part');
      let h;
      try{
        await fs.mkdir(to.folder,{recursive:true,mode:0o700});
        h=await fs.open(tmp,'wx',0o600);
        await writeAll(h,data);await h.sync();await h.close();h=null;
        validate();await fs.rename(tmp,to.file);
        await syncDir(to.folder);await syncDir(root);await syncDir(dir);
        return info(await stat(to.file));
      } finally{
        if(h)await h.close().catch(()=>{});
        await fs.unlink(tmp).catch(()=>{});
      }
    });
  }
  return {handle,snapshot,stagePortable,copyPersonal};
}
