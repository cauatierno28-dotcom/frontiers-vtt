// Conservative detector for visible square grids. Measurements are a
// suggestion for the import preview only; no scene is changed here.
const median=(xs)=>{const a=[...xs].sort((x,y)=>x-y);return a[Math.floor(a.length/2)]||0;};
const wrap=(x,p)=>(x%p+p)%p;
function profile(data,width,height,vertical) {
  const n=vertical?width:height,m=vertical?height:width;
  const steps=Math.min(96,m-4), sums=new Float64Array(n);
  const stride=vertical?1:width;
  const lum=i=>{const p=i*4;const a=data[p+3]/255;return (data[p]*.2126+data[p+1]*.7152+data[p+2]*.0722)*a+255*(1-a);};
  for (let row=0;row<steps;row++) {
    const k=Math.min(m-3,2+Math.floor((row+.47)*(m-4)/steps));
    for(let j=3;j<n-3;j++){
      const i=vertical?k*width+j:j*width+k;
      const center=lum(i),l=lum(i-3*stride),r=lum(i+3*stride);
      // A stroke has contrast on BOTH sides with the same polarity;
      // a wall edge or wide flat region alone is not sufficient.
      const lo=Math.min(l-center,r-center), hi=Math.min(center-l,center-r);
      if(lo>1.8)sums[j]+=Math.min(lo,40);
      else if(hi>1.8)sums[j]-=Math.min(hi,40);
    }
  }
  return Float64Array.from(sums,x=>Math.abs(x)/steps);
}
function findAxis(values,minPeriod,maxPeriod) {
  const floor=median(values),spread=median(Array.from(values,x=>Math.abs(x-floor)));
  const gate=floor+Math.max(1.45,spread*3.6);
  let raw=[];
  for(let j=3;j<values.length-3;j++){
    if(values[j]<gate||values[j]<values[j-1]||values[j]<values[j+1])continue;
    let end=j;
    while(end+1<values.length-3&&values[end+1]===values[j])end++;
    let w=0,wx=0;
    for(let k=Math.max(3,j-2);k<=Math.min(values.length-4,end+2);k++){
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
    if(peaks.length>=78)break;
  }
  if(peaks.length<5)return [];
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
      if(matched.length<5)continue;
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
      if(m.length<5||coverage<.29||share<.58||m.length/expected<.66)continue;
      const deviation=m.reduce((a,p)=>a+distance(p.x,offset,size),0)/m.length;
      if(deviation>1.05)continue;
      const support=m.reduce((a,p)=>a+p.w,0)/m.length;
      const score=share*.47+Math.min(1,m.length/expected)*.20+coverage*.16+Math.min(1,support/7)*.09+Math.min(1,m.length/12)*.08-deviation*.06;
      found.push({size,offset:wrap(offset,size),score,coverage,share});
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
export function sugerirGradeVisual({data,width,height}, outputWidth=width,outputHeight=height) {
  if(!data||width<38||height<38||width>1152||height>1152||data.length!==width*height*4)return null;
  const sx=outputWidth/width,sy=outputHeight/height;
  if(!(sx>0&&sy>0))return null;
  const ax=findAxis(profile(data,width,height,true),Math.max(6,8/sx),Math.min(512/sx,width/4.5));
  const ay=findAxis(profile(data,width,height,false),Math.max(6,8/sy),Math.min(512/sy,height/4.5));
  let best=null;
  for(const x of ax)for(const y of ay){
    const wx=x.size*sx,wy=y.size*sy;
    if(Math.abs(wx-wy)>Math.max(1.1,Math.min(wx,wy)*.017))continue;
    const size=(wx+wy)/2;
    if(size<8||size>512)continue;
    const score=(x.score+y.score)/2;
    if(score<.735)continue;
    if(!best||score>best.score)best={size,ox:x.offset*sx,oy:y.offset*sy,score};
  }
  if(!best)return null;
  const round=n=>Math.round(n*100)/100;
  return {gridSize:round(best.size),offsetX:round(wrap(best.ox,best.size)),offsetY:round(wrap(best.oy,best.size))};
}
