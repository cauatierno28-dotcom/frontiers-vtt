import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const require=createRequire(import.meta.url);
// Evaluate only the shipped, trusted first-party source, not any uploaded code.
const artModule={exports:{}};
runInNewContext(readFileSync(new URL('../public/js/assets.js',import.meta.url),'utf8'),{module:artModule},{timeout:500});
const art=artModule.exports;
const trustedSvg=new Set([
  ...art.ICONES.map(x=>art.dataUrl(art.svgIcone(x.id))),
  ...art.PROPS.flatMap(x=>art.ESTILOS_PROP.map(y=>art.dataUrl(art.svgProp(x.id,y.id))))
]);
const fields=new Set(['image','img','imagem','mapImage','cover','origem']);
const maxData=12*1024*1024,maxPixels=16_777_216,maxDimension=4096;
let active=0;
let sharp;
const fail=(message='Imagem inválida. Use PNG, JPG ou WebP.')=>Object.assign(new Error(message),{status:400,code:'imagem_invalida'});
function magic(bytes){
 if(bytes.length>=8&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'png';
 if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'jpeg';
 if(bytes.length>=12&&bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP')return 'webp';
 return null;
}
function urlOK(value){
 if(/^\/(?!\/)[A-Za-z0-9_./%~-]+$/.test(value)&&!value.includes('..')&&/^\/(art|assets)\//.test(value))return true;
 if(!/^https?:\/\//i.test(value)||/[\u0000-\u0020\\]/.test(value))return false;
 try{const u=new URL(value);return !u.username&&!u.password&&Boolean(u.hostname)&&value.length<=4096}catch{return false}
}
export async function cleanImage(value,{cover=false,allowUrl=true,allowSvg=true,maxLength=maxData}={}){
 if(typeof value!=='string'||value.length>maxLength)throw fail();
 if(allowSvg&&!cover&&trustedSvg.has(value))return value;
 if(allowUrl&&!cover&&urlOK(value))return value; // remote references, not uploads; never fetched server-side
 const m=value.match(/^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
 if(!m||m[2].length%4)throw fail();
 const bytes=Buffer.from(m[2],'base64'), format=m[1]==='jpg'?'jpeg':m[1];
 if(bytes.toString('base64')!==m[2]||magic(bytes)!==format||cover&&format!=='jpeg')throw fail();
 if(!sharp)try{sharp=require('sharp')}catch{throw Object.assign(new Error('Processador de imagens indisponível. Tente novamente mais tarde.'),{status:503,code:'imagem_indisponivel'})}
 if(active>=2)throw Object.assign(new Error('Processador de imagens ocupado. Tente novamente.'),{status:429,code:'imagem_ocupada'});
 active++;
 try{
  const pipeline=sharp(bytes,{failOn:'warning',limitInputPixels:maxPixels,sequentialRead:true});
  const info=await pipeline.metadata();
  if(info.format!==format||!info.width||!info.height||info.width>maxDimension||info.height>maxDimension||info.width*info.height>maxPixels||(info.pages??1)>1||
      cover&&(info.width!==640||info.height!==360))throw fail();
  // Decode pixels and rebuild container; default sharp strips EXIF, ICC, and arbitrary ancillary chunks.
  // Keep original dimensions (grid coordinates) and format. Avoid repeated JPEG resampling when possible via per-request dedup.
  let encoded=await (format==='png'?pipeline.png({compressionLevel:9}):format==='webp'?pipeline.webp({lossless:true}):pipeline.jpeg({quality:cover?85:94,mozjpeg:true})).timeout({seconds:8}).toBuffer();
  if(format==='webp'&&encoded.length*4/3+32>maxLength)encoded=await sharp(bytes,{failOn:'warning',limitInputPixels:maxPixels}).webp({quality:90}).timeout({seconds:8}).toBuffer();
  const result='data:image/'+format+';base64,'+encoded.toString('base64');
  if(result.length>maxLength||cover&&encoded.length>115*1024)throw fail('Imagem processada passa do limite. Exporte uma versão menor.');
  return result;
 }catch(e){if(e.status)throw e;throw fail()}finally{active--}
}
// Traverse approved upload-bearing payloads, including nested imported campaign and portrait fields.
export async function cleanImagesIn(value,{existing=[],maxLength=maxData,strictMap=false}={}){
 const seen=new Map(),unchanged=new Set(existing.filter(v=>typeof v==='string'&&v));
 async function walk(v,depth=0){
  if(depth>45)throw fail('Estrutura do arquivo profunda demais.');
  if(!v||typeof v!=='object')return;
  if(Array.isArray(v)){for(const item of v)await walk(item,depth+1);return}
  for(const k of Object.keys(v)){
   const x=v[k];
   // Expected previous portrait value in optimistic edits is a comparison, not an upload.
   if(k==='retrato'&&Array.isArray(x)&&x.length===2){await walk(x[1],depth+1);continue}
   if(typeof x==='string'&&x!==''&&(fields.has(k)||/^data:image\//i.test(x))){
    if(unchanged.has(x))continue;
    const cover=k==='cover',limit=cover?160*1024:maxLength;
    const key=(cover?'c:':strictMap?'m:':'i:')+x;
    if(!seen.has(key))seen.set(key,await cleanImage(x,{cover,maxLength:limit,allowUrl:!strictMap,allowSvg:!strictMap}));
    v[k]=seen.get(key);
   }else if(x&&typeof x==='object')await walk(x,depth+1);
  }
 }
 await walk(value);
 return value;
}
