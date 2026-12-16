import {kindOf} from './perfil.mjs';

export const SYSTEMS = Object.freeze(['open','dnd5e','tormenta20','ordem','pathfinder2e','custom']);
const clean=(value,limit)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,limit):'';
const coverLimit=115*1024;
function jpegDimensions(bytes){
  if(bytes.length<14||bytes[0]!==255||bytes[1]!==216||
     bytes.at(-2)!==255||bytes.at(-1)!==217)return null;
  for(let i=2;i+8<bytes.length;){
    if(bytes[i++]!==255)return null;
    while(bytes[i]===255)i++;
    const marker=bytes[i++];
    if([0xc0,0xc1,0xc2].includes(marker)){
      if(i+8>bytes.length)return null;
      return [bytes.readUInt16BE(i+5),bytes.readUInt16BE(i+3)];
    }
    if(marker===0xda||marker===0xd9||i+2>bytes.length)return null;
    const len=bytes.readUInt16BE(i);
    if(len<2||i+len>bytes.length)return null;
    i+=len;
  }
  return null;
}
export function decodeCover(value){
  if(typeof value!=='string'||value.length>16+Math.ceil(coverLimit/3)*4+8||
     !/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+={0,2}$/.test(value))return null;
  const text=value.slice(23);
  const bytes=Buffer.from(text,'base64');
  if(bytes.length>coverLimit||bytes.toString('base64')!==text)return null;
  const size=jpegDimensions(bytes);
  return size?.[0]===640&&size[1]===360?bytes:null;
}
export function setupOf(value){
  const v=value&&typeof value==='object'&&!Array.isArray(value)?value:{};
  const system=SYSTEMS.includes(v.system)?v.system:'open';
  const tags=[...new Set((Array.isArray(v.tags)?v.tags.slice(0,8):[]).map(x=>clean(x,22)).filter(Boolean))].slice(0,4);
  return {system,customSystem:system==='custom'?clean(v.customSystem,48):'',tags,
    cover:decodeCover(v.cover)?v.cover:null};
}
export function setupSummary(room){
  const s=room.tableSetup||{};
  return {system:s.system||'open',customSystem:s.customSystem||'',tags:s.tags||[],
    kind:kindOf(room.profileKind),hasCover:!!s.cover};
}
