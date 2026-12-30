// Synthetic textures simulate cropped maps, light lines, thick strokes and
// a narrow corridor; explicit gridless/one-axis/rectangular negatives matter.
import assert from 'node:assert/strict';
import {sugerirGradeVisual} from '../public/js/grade-visual.mjs';
import {gradePeloNome,ajustarUvtt} from '../public/js/mapas-formato.mjs';
import sharp from 'sharp';
function fixture(w,h,p,x0,y0,opts={}) {
  let seed=1234;const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  const data=new Uint8ClampedArray(w*h*4);
  const {alpha=.25,thick=1,noise=16,grid=true,obstruct=false,minor=false,verticalOnly=false,rectangular=false,checker=false}=opts;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let v=150+Math.sin(x*.04)*20+Math.sin(y*.06)*24+Math.sin((x+y)*.04)*30+(random()-.5)*noise;
    if(obstruct&&x>.2*w&&x<.6*w&&y>.15*h&&y<.65*h)v=45+noise*random();
    const q=rectangular?p*.75:p;
    const dx=Math.abs(x+.5-x0-Math.round((x+.5-x0)/p)*p),dy=verticalOnly?Infinity:Math.abs(y+.5-y0-Math.round((y+.5-y0)/q)*q);
    if(grid)v*=1-alpha*Math.max(0,1-Math.min(dx,dy)/thick);
    if(checker)v*=((Math.floor(x/p)+Math.floor(y/q))%2)?1:.8;
    if(minor&&(Math.round((x+.5-x0)/p)%5===0&&dx<1||Math.round((y+.5-y0)/q)%5===0&&dy<1))v*=.8;
    let i=(y*w+x)*4;data[i]=v;data[i+1]=v*.8;data[i+2]=v*.5;data[i+3]=255;
  }
  return {data,width:w,height:h};
}
const phaseError=(a,b,p)=>Math.abs(a-b-Math.round((a-b)/p)*p);
function validate(r,p,x,y,tol=.9){
  assert(r,'grid expected');assert(Math.abs(r.gridSize-p)<=.2,JSON.stringify({r,p}));assert(phaseError(r.offsetX,x,p)<=tol,JSON.stringify({r,x}));assert(phaseError(r.offsetY,y,p)<=tol,JSON.stringify({r,y}));
}
const positives=[
  [500,420,50,12,19,{}],
  [800,500,43.7,17,24,{alpha:.1,noise:40}],
  [450,260,80,35,40,{}],
  [800,800,40,17,24,{alpha:.07,noise:43,obstruct:true}],
  [850,400,72,0,0,{alpha:.12,noise:20,thick:.8}],
  [1152,768,24.5,12,17,{alpha:.08,noise:22}],
  [500,420,64,31,15,{thick:4}],
  [700,230,140,44,30,{}],
  [1000,700,40,12,19,{minor:true}],
  [1800,1300,35.5,8.5,15.5,{alpha:.09,noise:50,obstruct:true}],
];
let worst=0;
for(const args of positives){
  const raster=fixture(...args),start=performance.now(),r=sugerirGradeVisual(raster);
  worst=Math.max(worst,performance.now()-start);validate(r,...args.slice(2,5));
}
for(const opts of [{grid:false},{grid:false,checker:true},{verticalOnly:true},{rectangular:true}]){
  assert.equal(sugerirGradeVisual(fixture(800,600,42,11,15,opts)),null,JSON.stringify(opts));
}
// 4K source (cropped by x/y), actual downscaled raster as imported by browser.
const high=fixture(4096,2832,104,37,59,{alpha:.25,thick:2.3,noise:24});
const packed=await sharp(high.data,{raw:{width:high.width,height:high.height,channels:4}}).resize({width:2600}).webp({quality:92}).toBuffer();
const scanned=await sharp(packed).resize({width:1800}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
const original=await sharp(packed).metadata();
const r=sugerirGradeVisual({data:scanned.data,width:scanned.info.width,height:scanned.info.height},original.width,original.height);
validate(r,104*2600/4096,37*2600/4096,59*2600/4096,1.1);
assert.deepEqual(gradePeloNome('Dungeon Scrawl 20x10.png',1000,500,1000,500),{gridSize:50,offsetX:0,offsetY:0,cols:20,rows:10});
assert.equal(gradePeloNome('Dungeon Scrawl 20x10.png',1000,550,1000,550),null);
const uv=ajustarUvtt({size:{x:20,y:10},origin:{x:.5,y:.25},walls:[{x1:0,y1:0,x2:1,y2:1}],doors:[]},1000,500);
assert.deepEqual(uv,{gridSize:50,offsetX:25,offsetY:37.5,walls:[{x1:0,y1:0,x2:50,y2:50}],doors:[]});
console.log('PASS grade v123: 10 grades, 4 negativos, 4K WebP reduzido, nome Dungeon Scrawl e UVTT. Maior detecção direta:',Math.round(worst),'ms');
