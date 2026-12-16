import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';

const MiB=1024*1024;
export const PORTABLE_MAX=100*MiB+64*1024;
const CAMPAIGN_MAX=72*MiB;
const MAX_BOOK=15*MiB,MAX_SHEET=5*MiB;
const ID=/^[a-zA-Z0-9_-]{8,80}$/;
const HEX=/^[a-f0-9]{64}$/;
const isObject=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function fail(status,code){throw Object.assign(new Error(code),{status,code});}
function pdf(bytes,max){
  if(bytes==null)return null;
  if(!Buffer.isBuffer(bytes)||bytes.length>max||
    !/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(bytes.subarray(0,16).toString('latin1'))||
    !/(?:^|[\r\n])%%EOF[\n\r\t\f ]*$/.test(bytes.subarray(-4096).toString('latin1')))fail(400,'portable_pdf');
  return bytes;
}
function decode(value,max){
  if(value==null)return null;
  if(typeof value!=='string'||value.length>Math.ceil(max/3)*4||value.length%4||
    !/^[a-zA-Z0-9+/]+={0,2}$/.test(value))fail(400,'portable_pdf');
  const bytes=Buffer.from(value,'base64');
  if(bytes.toString('base64')!==value)fail(400,'portable_pdf');
  return pdf(bytes,max);
}
function campaignOf(campaign){
  if(!isObject(campaign)||campaign.format!=='frontiers-campaign'||![1,2].includes(campaign.version)||
     !Array.isArray(campaign.members)||!Array.isArray(campaign.tokens)||!isObject(campaign.sheets))
    fail(400,'portable_invalid');
  if(Buffer.byteLength(JSON.stringify(campaign))>CAMPAIGN_MAX)fail(413,'portable_size');
  return campaign;
}
export function createPortableBackup(dir){
  const keyfile=path.join(dir,'frontiers-portable-signing-v1.key');
  let cached=null;
  async function key(write){
    if(cached)return cached;
    try{
      const st=await fs.lstat(keyfile);
      if(!st.isFile()||st.size!==32)fail(503,'portable_storage');
      cached=await fs.readFile(keyfile);
    }catch(e){
      if(e.code!=='ENOENT')throw e;
      if(!write)return null;
      await fs.mkdir(dir,{recursive:true});
      const fresh=randomBytes(32);
      const h=await fs.open(keyfile,'wx',0o600);
      try{await h.writeFile(fresh);await h.sync();}finally{await h.close();}
      if(process.platform!=='win32'){
        const d=await fs.open(dir,'r');
        try{await d.sync();}finally{await d.close();}
      }
      cached=fresh;
    }
    if(cached.length!==32)fail(503,'portable_storage');
    return cached;
  }
  const mac=(secret,...parts)=>createHmac('sha256',secret).update(parts.join('\0')).digest('hex');
  const pdfHash=buf=>createHash('sha256').update(buf).digest('hex');
  const equal=(a,b)=>typeof a==='string'&&HEX.test(a)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
  async function encode({snapshot,accountId,seat,setup,kind}){
    const secret=await key(true);
    const {campaign,rulebook,ownSheet,omitted}=snapshot;
    const book=pdf(rulebook,MAX_BOOK), own=pdf(ownSheet,MAX_SHEET);
    const envelope={format:'frontiers-portable',version:1,exportedAt:campaign.exportedAt,setup,kind,
      campaign:campaignOf(campaign),origin:{seat,seal:mac(secret,'origin',accountId,seat)},
      documents:{book:book?.toString('base64')||null,
        ownSheet:own?{data:own.toString('base64'),seal:mac(secret,'sheet',accountId,seat,pdfHash(own))}:null},
      omittedPlayerPdfs:omitted};
    const body=JSON.stringify(envelope);
    if(Buffer.byteLength(body)>PORTABLE_MAX)fail(413,'portable_size');
    return body;
  }
  async function decodePackage(raw,accountId){
    const portable=raw?.format==='frontiers-portable';
    if(portable&&raw.version!==1)fail(400,'portable_invalid');
    const campaign=campaignOf(portable?raw.campaign:raw);
    if(portable&&(!isObject(raw.origin)||!ID.test(raw.origin.seat||'')||typeof raw.origin.seal!=='string'||
       !HEX.test(raw.origin.seal)||!isObject(raw.documents)||!Object.hasOwn(raw.documents,'book')||
       !Object.hasOwn(raw.documents,'ownSheet')||!Number.isSafeInteger(raw.omittedPlayerPdfs)||
       raw.omittedPlayerPdfs<0||raw.omittedPlayerPdfs>1000))fail(400,'portable_invalid');
    const originSeat=portable?raw.origin.seat:null;
    // A valid same-account seal is anchored to the original GM seat, not a
    // name or the requester-supplied account identity. On another instance
    // or for a different GM, mapping stays empty and the PDF is not copied.
    const secret=portable?await key(false):null;
    const verified=!!secret&&equal(raw.origin.seal,mac(secret,'origin',accountId,originSeat));
    const applicants=verified?campaign.members.filter(m=>isObject(m)&&m.id===originSeat&&m.role==='mestre'):[];
    if(verified&&applicants.length!==1)fail(400,'portable_invalid');
    const book=portable?decode(raw.documents.book,MAX_BOOK):null;
    const source=portable?raw.documents.ownSheet:null;
    if(source!=null&&(!isObject(source)||!HEX.test(source.seal||'')||typeof source.data!=='string'))fail(400,'portable_invalid');
    const submitted=source?decode(source.data,MAX_SHEET):null;
    if(verified&&submitted&&!equal(source.seal,mac(secret,'sheet',accountId,originSeat,pdfHash(submitted))))
      fail(400,'portable_tampered');
    const ownSheet=verified?submitted:null;
    return {campaign:{...campaign,members:applicants},book,ownSheet,
      setup:portable?raw.setup:null,kind:portable?raw.kind:null,
      nativeSheetsOmitted:Object.keys(campaign.sheets).filter(id=>!verified||id!==originSeat).length,
      ownPdfOmitted:!!submitted&&!ownSheet,playerPdfsOmitted:portable?raw.omittedPlayerPdfs:0,legacy:!portable,
    };
  }
  return {encode,decodePackage};
}
