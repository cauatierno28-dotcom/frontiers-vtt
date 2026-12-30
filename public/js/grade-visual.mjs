// Conservative detector for visible square grids. Measurements are a
// suggestion for the import preview only; no scene is changed here.
const median=(xs)=>{const a=[...xs].sort((x,y)=>x-y);return a[Math.floor(a.length/2)]||0;};
const wrap=(x,p)=>(x%p+p)%p;
// Preserve thin and low-opacity lines when the uploaded map is compressed.
// Coherent signed strokes at several radii distinguish grid lines from textures.
function profile(data,width,height,vertical) {
  const n=vertical?width:height,m=vertical?height:width;
  const steps=Math.min(192,m-4), radii=[1,2,4,6];
  const sums=radii.map(()=>new Float64Array(n));
  const stride=vertical?1:width;
  const lum=i=>{const p=i*4;const a=data[p+3]/255;return (data[p]*.2126+data[p+1]*.7152+data[p+2]*.0722)*a+255*(1-a);};
  const scan=new Float32Array(n);
  for (let row=0;row<steps;row++) {
    const k=Math.min(m-3,2+Math.floor((row+.47)*(m-4)/steps));
    for(let j=0;j<n;j++)scan[j]=lum(vertical?k*width+j:j*width+k);
    for(let j=6;j<n-6;j++){
      const center=scan[j];
      for(let a=0;a<radii.length;a++){
        const r=radii[a],l=scan[j-r],v=scan[j+r];
        const lo=Math.min(l-center,v-center), hi=Math.min(center-l,center-v);
        if(lo>1)sums[a][j]+=Math.min(lo,40);
        else if(hi>1)sums[a][j]-=Math.min(hi,40);
      }
    }
  }
  // Radius-specific baselines keep broad natural texture from burying faint grids.
  const normalized=sums.map(row=>{
    const v=Float64Array.from(row,x=>Math.abs(x)/steps),base=median(v);
    return Float64Array.from(v,x=>Math.max(0,x-base));
  });
  return Float64Array.from(normalized[0],(_,j)=>Math.max(...normalized.map(v=>v[j])));
}
function collectPeaks(values) {
  const floor=median(values),spread=median(Array.from(values,x=>Math.abs(x-floor)));
  const gate=floor+Math.max(.8,spread*2.8);
  let raw=[];
  for(let j=6;j<values.length-6;j++){
    if(values[j]<gate||values[j]<values[j-1]||values[j]<values[j+1])continue;
    let end=j;
    while(end+1<values.length-6&&values[end+1]===values[j])end++;
    let w=0,wx=0;
    for(let k=Math.max(6,j-2);k<=Math.min(values.length-7,end+2);k++){
      if(values[k]<Math.max(gate,values[j]*.56))continue;
      const a=values[k]-floor;w+=a;wx+=(k+.5)*a;
    }
    raw.push({x:w?wx/w:(j+end)/2+.5,w:values[j]-floor});
    j=end;
  }
  raw.sort((a,b)=>b.w-a.w);
  const peaks=[];
  for(const p of raw){
    if(peaks.every(q=>Math.abs(p.x-q.x)>3))peaks.push(p);
    if(peaks.length>=100)break;
  }
  return peaks;
}
function findAxis(values,minPeriod,maxPeriod) {
  const peaks=collectPeaks(values);
  if(peaks.length<4)return [];
  const strongest=peaks[0].w;
  const seeds=peaks.slice(0,24), candidates=new Map();
  for(let i=0;i<seeds.length;i++)for(let j=i+1;j<seeds.length;j++){
    const d=Math.abs(seeds[i].x-seeds[j].x);
    for(let k=Math.max(1,Math.ceil(d/maxPeriod));k<=Math.min(28,Math.floor(d/minPeriod));k++){
      const size=d/k,key=Math.round(size*10);
      if(!candidates.has(key))candidates.set(key,size);
    }
  }
  const found=[];
  const total=peaks.reduce((a,p)=>a+Math.min(p.w,strongest*.75),0);
  const distance=(x,ph,step)=>Math.abs(x-ph-Math.round((x-ph)/step)*step);
  for(const step of candidates.values()){
    for(const seed of seeds.slice(0,7)){
      const tolerance=Math.min(2.35,Math.max(1.3,step*.038));
      const matched=peaks.filter(x=>distance(x.x,seed.x,step)<=tolerance);
      if(matched.length<4)continue;
      let sx=0,sy=0,sxx=0,sxy=0;
      for(const p of matched){
        const i=Math.round((p.x-seed.x)/step);
        sx+=i;sy+=p.x;sxx+=i*i;sxy+=i*p.x;
      }
      const n=matched.length, den=n*sxx-sx*sx;
      if(!den)continue;
      const size=(n*sxy-sx*sy)/den, offset=(sy-size*sx)/n;
      if(size<minPeriod-.1||size>maxPeriod+.1)continue;
      const m=peaks.filter(x=>distance(x.x,offset,size)<=tolerance);
      const coverage=(Math.max(...m.map(p=>p.x))-Math.min(...m.map(p=>p.x)))/values.length;
      const share=m.reduce((a,p)=>a+Math.min(p.w,strongest*.75),0)/total;
      const expected=coverage*values.length/size+1;
      if(m.length<4||coverage<.29||share<.40||m.length/expected<.68)continue;
      const deviation=m.reduce((a,p)=>a+distance(p.x,offset,size),0)/m.length;
      if(deviation>1.05)continue;
      const support=m.reduce((a,p)=>a+p.w,0)/m.length;
      const score=share*.40+Math.min(1,m.length/expected)*.25+coverage*.17+Math.min(1,support/4)*.10+Math.min(1,m.length/10)*.08-deviation*.05;
      found.push({size,offset:wrap(offset,size),score,coverage,share,count:m.length});
    }
  }
  found.sort((a,b)=>b.score-a.score);
  const best=[];
  for(const b of found){
    if(best.every(a=>Math.abs(a.size-b.size)>Math.max(.55,a.size*.012)))best.push(b);
    if(best.length>=8)break;
  }
  return best;
}
// If an image is a narrow corridor, one axis may show only a handful of lines.
// Infer its phase using a firmly detected period from the orthogonal axis.
function phaseAt(values,step) {
  const peaks=collectPeaks(values);
  if(peaks.length<2)return null;
  const strongest=peaks[0].w,total=peaks.reduce((a,p)=>a+Math.min(p.w,strongest*.75),0);
  const distance=(x,ph)=>x-ph-Math.round((x-ph)/step)*step;
  const tolerance=Math.min(2.4,Math.max(1.3,step*.036));
  let best=null;
  for(const seed of peaks.slice(0,15)){
    const near=peaks.filter(p=>Math.abs(distance(p.x,seed.x))<=tolerance);
    if(near.length<2)continue;
    const phase=seed.x+near.reduce((a,p)=>a+distance(p.x,seed.x),0)/near.length;
    const m=peaks.filter(p=>Math.abs(distance(p.x,phase))<=tolerance);
    const expected=Math.max(2,Math.floor((values.length-12)/step));
    const share=m.reduce((a,p)=>a+Math.min(p.w,strongest*.75),0)/total;
    const coverage=(Math.max(...m.map(p=>p.x))-Math.min(...m.map(p=>p.x)))/values.length;
    const support=m.reduce((a,p)=>a+p.w,0)/m.length;
    if(m.length/expected<.73||share<.53||coverage<.28||support<1.2)continue;
    const score=share*.56+Math.min(1,m.length/expected)*.28+coverage*.16;
    if(!best||score>best.score)best={size:step,offset:wrap(phase,step),score,count:m.length,share};
  }
  return best;
}
export function sugerirGradeVisual({data,width,height}, outputWidth=width,outputHeight=height) {
  if(!data||width<38||height<38||width>1800||height>1800||data.length!==width*height*4)return null;
  const sx=outputWidth/width,sy=outputHeight/height;
  if(!(sx>0&&sy>0))return null;
  const px=profile(data,width,height,true),py=profile(data,width,height,false);
  const ax=findAxis(px,Math.max(6,8/sx),Math.min(512/sx,width/3.2));
  const ay=findAxis(py,Math.max(6,8/sy),Math.min(512/sy,height/3.2));
  // Only narrow axes need the two-line fallback; otherwise require independent periods.
  for(const x of ax.slice(0,3)){
    if(x.score<.79||x.count<5||height/(x.size*sx/sy)>5.3)continue;
    const y=phaseAt(py,x.size*sx/sy);if(y)ay.push(y);
  }
  for(const y of ay.slice(0,3)){
    if(y.score<.79||y.count<5||width/(y.size*sy/sx)>5.3)continue;
    const x=phaseAt(px,y.size*sy/sx);if(x)ax.push(x);
  }
  let best=null;
  for(const x of ax)for(const y of ay){
    const wx=x.size*sx,wy=y.size*sy;
    if(Math.abs(wx-wy)>Math.max(1.1,Math.min(wx,wy)*.017))continue;
    const size=(wx+wy)/2;
    if(size<8||size>512)continue;
    const score=(x.score+y.score)/2;
    if(score<.715||Math.min(x.score,y.score)<.63)continue;
    if(!best||score>best.score)best={size,ox:x.offset*sx,oy:y.offset*sy,score};
  }
  if(!best)return null;
  const round=n=>Math.round(n*100)/100;
  return {gridSize:round(best.size),offsetX:round(wrap(best.ox,best.size)),offsetY:round(wrap(best.oy,best.size))};
}
