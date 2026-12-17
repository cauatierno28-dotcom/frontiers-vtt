export const LIMITE_ARQUIVO = 24 * 1024 * 1024;
export const LIMITE_IMAGEM_DATA = 8 * 1024 * 1024;
export const LADO_MAX = 2600;
const finite = Number.isFinite;
const round = n => Math.round(n*100)/100;

export function tipoRaster(b) {
  if (b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10) return 'image/png';
  if (b[0]===255&&b[1]===216&&b[2]===255) return 'image/jpeg';
  if (b[0]===82&&b[1]===73&&b[2]===70&&b[3]===70&&b[8]===87&&b[9]===69&&b[10]===66&&b[11]===80) return 'image/webp';
  return null;
}
function uvttRaster(encoded) {
  if (typeof encoded!=='string'||encoded.length>LIMITE_ARQUIVO) throw Error('O UVTT não trouxe uma imagem válida.');
  const raw=encoded.replace(/^data:image\/(?:png|jpeg|webp);base64,/i,'');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(raw)||raw.length<12||raw.length%4===1) throw Error('A imagem do UVTT está corrompida.');
  let b;try{b=atob(raw.slice(0,16));}catch{throw Error('A imagem do UVTT está corrompida.');}
  const mime=tipoRaster(Array.from(b,c=>c.charCodeAt(0)));
  if (!mime) throw Error('A imagem embutida precisa estar em PNG, JPEG ou WebP.');
  return 'data:'+mime+';base64,'+raw;
}
export function lerUvtt(raw) {
  const r=raw?.resolution;
  if (!r || !finite(r.pixels_per_grid) || r.pixels_per_grid<1 || r.pixels_per_grid>4096 ||
      !finite(r.map_size?.x)||!finite(r.map_size?.y)||r.map_size.x<=0||r.map_size.y<=0 ||
      r.map_size.x>1500||r.map_size.y>1500 ||
      (r.map_origin && !(finite(r.map_origin.x)&&finite(r.map_origin.y))))
    throw Error('Não encontrei a escala do mapa. Exporte como Universal VTT, não como projeto .ds.');
  const image=uvttRaster(raw.image);
  const size=r.map_size, origin=r.map_origin||{x:0,y:0}, ppg=r.pixels_per_grid;
  const lists=[raw.line_of_sight??[],raw.objects_line_of_sight??[]], portals=raw.portals??[];
  if (lists.some(x=>!Array.isArray(x))||!Array.isArray(portals)||portals.length>500) throw Error('O arquivo tem paredes ou portas em um formato não suportado.');
  const point=p=>{
    const x=p?.x-origin.x,y=p?.y-origin.y;
    if (!finite(p?.x)||!finite(p?.y)||x<-.25||x>size.x+.25||y<-.25||y>size.y+.25)
      throw Error('Há paredes ou portas fora do recorte exportado. Confira a prévia no editor e exporte de novo.');
    return {x,y};
  };
  const seg=(a,b)=>({x1:a.x,y1:a.y,x2:b.x,y2:b.y});
  const walls=[],doors=[];let translucent=0;
  for(const group of lists) for(const chain of group){
    if(!Array.isArray(chain)||chain.length>2001)throw Error('O UVTT contém uma parede inválida.');
    let prev=null;
    for(const rawPoint of chain){
      const p=point(rawPoint);
      if(prev&&(p.x!==prev.x||p.y!==prev.y)){
        walls.push(seg(prev,p));
        if(walls.length>2000)throw Error('O mapa tem mais de 2.000 trechos de parede. Exporte em partes.');
      }
      prev=p;
    }
  }
  for(const p of portals){
    if(!Array.isArray(p?.bounds)||p.bounds.length!==2)throw Error('O UVTT contém uma abertura sem dois pontos.');
    const a=point(p.bounds[0]),b=point(p.bounds[1]);
    if(a.x===b.x&&a.y===b.y)continue;
    if (p.closed===false) { translucent++; continue; }
    doors.push({...seg(a,b),open:p.open===true});
  }
  return {image,ppg,size,origin,walls,doors,translucent,lights:Array.isArray(raw.lights)?raw.lights.length:0};
}
export function ajustarUvtt(uv,width,height){
  const dx=width/uv.size.x,dy=height/uv.size.y;
  if(Math.abs(dx-dy)>Math.max(dx,dy)*.035 || dx<8 || dx>512)
    throw Error('A grade do UVTT não bate com a imagem. Tente exportar com mais resolução ou dividir o mapa.');
  const seg=d=>({x1:round(d.x1*dx),y1:round(d.y1*dy),x2:round(d.x2*dx),y2:round(d.y2*dy)});
  const doors=uv.doors.map(d=>({...seg(d),open:d.open}));
  if(doors.some(d=>Math.hypot(d.x2-d.x1,d.y2-d.y1)<12))
    throw Error('Uma porta ficou pequena demais para o Frontiers. Exporte o mapa em partes ou aumente a escala.');
  const gridSize=round((dx+dy)/2);
  const fase=n=>{const v=((-(n%1))%1+1)%1;return v<1e-10||1-v<1e-10?0:v;};
  return {gridSize,offsetX:round(fase(uv.origin?.x||0)*gridSize),offsetY:round(fase(uv.origin?.y||0)*gridSize),
    walls:uv.walls.map(seg),doors};
}

// Dungeon Scrawl includes the width and height in squares at the end of
// raster export names. Confirm that both image axes give the same tile size;
// a renamed, cropped or unrelated image must not silently get a bogus grid.
export function gradePeloNome(name, sourceW, sourceH, packedW, packedH) {
  const stem=String(name||'').replace(/\.(?:png|jpe?g|webp)$/i,'').replace(/\s+\(\d+\)$/,'');
  const match=stem.match(/(?:^|[\s_\-(\[])([1-9]\d{0,2})\s*[x×]\s*([1-9]\d{0,2})(?:[\s)\]]*)$/i);
  if(!match||![sourceW,sourceH,packedW,packedH].every(n=>finite(n)&&n>0))return null;
  const cols=Number(match[1]),rows=Number(match[2]);
  const fromOriginal=(sourceW+sourceH)/(cols+rows);
  if(Math.abs(sourceW-cols*fromOriginal)>1||Math.abs(sourceH-rows*fromOriginal)>1)return null;
  const n=(packedW+packedH)/(cols+rows);
  if(n<8||n>512||Math.abs(packedW-cols*n)>1||Math.abs(packedH-rows*n)>1)return null;
  return {gridSize:round(n),offsetX:0,offsetY:0,cols,rows};
}
