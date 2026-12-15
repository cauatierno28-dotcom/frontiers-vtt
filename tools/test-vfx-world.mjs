import assert from 'node:assert/strict';
import {createContext,runInContext} from 'node:vm';
import {readFileSync} from 'node:fs';
const model = process.env.VFX_MOLDS || new URL('../public/js/vfx-moldes.js',import.meta.url);
const effect={family:'fogo',color:'#ff7243',power:1.5,hue:0,icon:'*'};
const points=[],segments=[];
const store={FrontiersVfx:{paint(c,e,x,y){points.push([x,y]);}}};
createContext(store);runInContext(readFileSync(model,'utf8'),store);
const molds=store.FrontiersVfxMoldes;
const ctx={globalAlpha:1,path:[],stack:[],save(){this.stack.push(this.globalAlpha)},restore(){this.globalAlpha=this.stack.pop();},
 beginPath(){this.path=[]},moveTo(x,y){this.path.push([x,y])},lineTo(x,y){this.path.push([x,y])},stroke(){segments.push(this.path.slice());}};
const near=(p,x,y)=>Math.hypot(p[0]-x,p[1]-y)<.0001;
const hasSegment=(a,b)=>segments.some(s=>s.length===2&&near(s[0],a.x,a.y)&&near(s[1],b.x,b.y));
for(const layout of ['disparo','feixe','cone','barreira','varredura']){
 for(const scale of [.06,.5,1,3.5]){
  const a={x:51+9*scale,y:-282+112*scale},b={x:51+2003*scale,y:-282+1477*scale};
  const style={layout,tint:'original',angle:123,reach:.8,scale:1.12};
  segments.length=points.length=0;
  molds.render(ctx,effect,a.x,a.y,Math.min(150,Math.max(23,63*scale)),.46,{reducedMotion:true},style,b);
  assert.ok(hasSegment(a,b),layout+' preserves both exact endpoints at zoom '+scale);
  assert.ok(points.some(p=>near(p,b.x,b.y)));
  assert.equal(ctx.stack.length,0);
 }
}
for(const layout of ['disparo','feixe','barreira']){
 const origin={x:-850,y:137},dest={x:1190,y:-180};
 segments.length=points.length=0;
 molds.render(ctx,effect,origin.x,origin.y,28,.72,{},molds.valid({layout}),dest);
 assert.ok(points.some(p=>near(p,dest.x,dest.y)),layout+' reaches precise destination under full animation');
 if(layout!=='disparo')assert.ok(hasSegment(origin,dest),layout+' paints from exact origin to exact destination');
}
for(const layout of ['impacto','aura','onda']){
 segments.length=points.length=0;
 molds.render(ctx,effect,40,60,25,.4,{reducedMotion:true},molds.valid({layout}),{x:892,y:-1010});
 assert.equal(segments.length,0);
 assert.ok(points.some(p=>near(p,40,60)));
}
assert.equal(molds.modes.length,8);
assert.equal(molds.recipes.length,12);
console.log('PASS: 5 directional layouts × 4 camera zooms; full and reduced motion preserve exact endpoints.');
