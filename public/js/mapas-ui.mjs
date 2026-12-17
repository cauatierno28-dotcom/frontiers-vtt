import {lerUvtt,ajustarUvtt,gradePeloNome,tipoRaster,LIMITE_IMAGEM_DATA,LIMITE_ARQUIVO,LADO_MAX} from './mapas-formato.mjs?v=120';
const T=s=>window.FrontiersIdioma?.t(s)||s;
const $=id=>document.getElementById(id);
const dialog=$('mapas-importar'), input=$('mapas-arquivo'),drop=$('mapas-soltar'), form=$('mapas-form'), status=$('mapas-status');
const mapName=$('mapas-nome'), size=$('mapas-grade'), sx=$('mapas-x'), sy=$('mapas-y'), grid=$('mapas-grade-visivel'), sight=$('mapas-visao'), cover=$('mapas-nevoa'), canvas=$('mapas-previa');
const controls=[$('mapas-salvar'),$('mapas-abrir')];
const board=$('mapas-prancheta'), measure=$('mapas-medir'), reset=$('mapas-zerar'), guide=$('mapas-guia'), restore=$('mapas-auto'), detectButton=$('mapas-detectar');
const intro='Arraste a grade sobre o desenho ou use “Medir uma casa”.';
let draft=null,busy=false,generation=0,entry=null,originRoom=null,locked=false,hint='';
let marking=false, anchor=null, dragging=null, cancelScan=null;
const detectedHint='Grade sugerida pelas linhas da imagem. Confira na prévia antes de abrir.';
function stopScan() { if(cancelScan)cancelScan(); }
function analyzeRaster(source) {
  try{
    const c=document.createElement('canvas'),k=Math.min(1,1152/Math.max(source.width,source.height));
    c.width=Math.max(1,Math.round(source.width*k));c.height=Math.max(1,Math.round(source.height*k));
    const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,0,0,c.width,c.height);
    const raster=ctx.getImageData(0,0,c.width,c.height);
    return new Promise(resolve=>{
      let w=null,timer=null,done=false;
      function finish(result){
        if(done)return;done=true;clearTimeout(timer);w?.terminate();
        if(cancelScan===cancel)cancelScan=null;
        resolve(result);
      }
      function cancel(){finish(null);}
      cancelScan=cancel;
      try{
        w=new Worker(new URL('./grade-visual-worker.mjs?v=120',import.meta.url),{type:'module'});
        timer=setTimeout(cancel,2600);
        w.onmessage=e=>finish(e.data);w.onerror=e=>{e.preventDefault();cancel();};
        w.postMessage({raster,mapWidth:source.width,mapHeight:source.height},[raster.data.buffer]);
      }catch{cancel();}
    });
  }catch{return Promise.resolve(null);}
}
function hintForAuto(a) {
  return a.source==='image' ? T(detectedHint)+' '+a.gridSize+' px' :
    T('Grade alinhada pelas dimensões no nome do arquivo.')+' '+a.cols+' × '+a.rows+' · '+a.gridSize+' px';
}
function mode(mark,next=intro){
  marking=mark;anchor=null;dragging=null;
  canvas.dataset.modo=locked?'':mark?'medir':'arrastar';
  measure.setAttribute('aria-pressed',String(mark));guide.textContent=T(next);
}
function wrap(value,side){return (value%side+side)%side;}
function coord(e){
  const r=canvas.getBoundingClientRect();
  return {x:(e.clientX-r.left)*draft.img.width/r.width,y:(e.clientY-r.top)*draft.img.height/r.height};
}
function fieldNumber(field,value){field.value=String(Math.round(value*100)/100);}
function feedback(text){status.textContent=T(text);}
function ready(){controls.forEach(b=>b.disabled=!draft||busy);input.disabled=busy;$('mapas-fechar').disabled=busy;}
function clear(){stopScan();draft=null;hint='';locked=false;restore.hidden=true;detectButton.disabled=false;mode(false);board.hidden=true;form.hidden=true;$('mapas-confirma').hidden=true;ready();}
function paraGrade(field, backup){return field.value!==''&&field.validity.valid?field.valueAsNumber:backup;}
function desenhar(){
  if(!draft)return;
  const k=Math.min(780/draft.img.width,460/draft.img.height,1);
  const cw=Math.max(1,Math.round(draft.img.width*k)),ch=Math.max(1,Math.round(draft.img.height*k));
  if(canvas.width!==cw)canvas.width=cw;
  if(canvas.height!==ch)canvas.height=ch;
  const ctx=canvas.getContext('2d');ctx.setTransform(canvas.width/draft.img.width,0,0,canvas.height/draft.img.height,0,0);
  const w=draft.img.width,h=draft.img.height,s=paraGrade(size,64);
  ctx.drawImage(draft.img,0,0);
  if(grid.checked){
    ctx.beginPath();
    for(let x=wrap(paraGrade(sx,0),s);x<w;x+=s){ctx.moveTo(x,0);ctx.lineTo(x,h);}
    for(let y=wrap(paraGrade(sy,0),s);y<h;y+=s){ctx.moveTo(0,y);ctx.lineTo(w,y);}
    ctx.lineWidth=2/k;ctx.strokeStyle='#1712218c';ctx.stroke();
    ctx.lineWidth=.85/k;ctx.strokeStyle='#c7f1fac4';ctx.stroke();
  }
  function segment(lines,color){
    ctx.strokeStyle=color;ctx.lineWidth=2/k;ctx.beginPath();
    for(const d of lines){ctx.moveTo(d.x1,d.y1);ctx.lineTo(d.x2,d.y2);}
    ctx.stroke();
  }
  segment(draft.walls,'#f6c472');segment(draft.doors,'#4cf4d4');
  if(anchor){
    ctx.beginPath();ctx.arc(anchor.x,anchor.y,4.5/k,0,2*Math.PI);
    ctx.lineWidth=1.5/k;ctx.fillStyle='#ffd683';ctx.strokeStyle='#3a2329';ctx.fill();ctx.stroke();
  }
}
async function decode(src){
  const img=new Image();img.src=src;
  try{await img.decode();}catch{throw Error('Não consegui abrir a imagem do mapa.');}
  if(img.naturalWidth<24||img.naturalHeight<24||img.naturalWidth*img.naturalHeight>50000000)
    throw Error('Este mapa tem dimensões fora do limite. Exporte uma área menor.');
  return img;
}
async function load(file){
  if(!file||busy||!dialog.open)return;
  const now=++generation;clear();feedback('Preparando a prévia…');
  try{
    if(file.size>LIMITE_ARQUIVO)throw Error('O arquivo passa de 24 MiB. Exporte em partes ou em WebP.');
    const magic=new Uint8Array(await file.slice(0,16).arrayBuffer()),mime=tipoRaster(magic);
    let uv=null,tmp=null,img;
    if(mime){
      tmp=URL.createObjectURL(new Blob([file],{type:mime}));try{img=await decode(tmp);}finally{URL.revokeObjectURL(tmp);}
    }else{
      if(!/\.(uvtt|dd2vtt|df2vtt|json)$/i.test(file.name))throw Error('Escolha um PNG, WebP, JPG ou UVTT exportado. O projeto .ds abre só no Dungeon Scrawl.');
      let raw;try{raw=JSON.parse((await file.text()).replace(/^\uFEFF/,''));}catch{throw Error('Este UVTT não é um arquivo válido.');}
      uv=lerUvtt(raw);img=await decode(uv.image);
    }
    const source=Math.max(img.naturalWidth,img.naturalHeight);
    const imageCanvas=document.createElement('canvas');
    for(let trial=0;trial<3;trial++){
      const scale=Math.min(1,LADO_MAX*Math.pow(.82,trial)/source);
      imageCanvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
      imageCanvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      imageCanvas.getContext('2d').drawImage(img,0,0,imageCanvas.width,imageCanvas.height);
      const packed=imageCanvas.toDataURL('image/webp',.92);
      if(packed.length>LIMITE_IMAGEM_DATA){if(trial===2)throw Error('Não deu para compactar o mapa. Exporte uma área menor.');continue;}
      if(now!==generation||!dialog.open)return;
      let auto=null;
      if(!uv){
        const named=gradePeloNome(file.name,img.naturalWidth,img.naturalHeight,imageCanvas.width,imageCanvas.height);
        if(named)auto={...named,source:'name'};
        else {
          feedback('Procurando linhas de grade…');
          const visual=await analyzeRaster(imageCanvas);
          if(now!==generation||!dialog.open)return;
          if(visual)auto={...visual,source:'image'};
        }
      }
      const geo=uv?ajustarUvtt(uv,imageCanvas.width,imageCanvas.height):{gridSize:auto?.gridSize??64,walls:[],doors:[]};
      draft={image:packed,img:imageCanvas,...geo,auto};locked=Boolean(uv);
      restore.hidden=!auto;
      mapName.value=file.name.replace(/\.[^.]*$/,'').slice(0,64)||T('Mapa importado');
      size.value=geo.gridSize;sx.value=geo.offsetX??auto?.offsetX??0;sy.value=geo.offsetY??auto?.offsetY??0;grid.checked=true;
      for(const field of [size,sx,sy])field.readOnly=locked;
      sight.checked=false;cover.checked=false;
      hint=uv?T('Grade alinhada pelo arquivo UVTT.')+' '+geo.walls.length+' '+T('trecho(s) de parede e')+' '+geo.doors.length+' '+T('porta(s).')+' '+(uv.lights||uv.translucent?
        T('Luzes fixas e janelas sem bloqueio do UVTT ficam para ajustar na mesa.')+' ':'')+T('Use a visão dinâmica quando os jogadores já tiverem tokens.'):
        auto ? hintForAuto(auto)
          : T('Não encontrei uma grade confiável. Use “Medir uma casa” para alinhar.');
      board.hidden=false;$('mapas-calibrar').hidden=locked;mode(false,auto?'Grade pronta. Confira na prévia ou ajuste se precisar.':intro);form.hidden=false;$('mapas-confirma').hidden=false;desenhar();feedback(hint);ready();return;
    }
  }catch(e){if(now===generation){clear();feedback(e.message||'Não consegui ler o arquivo.');}}
}
function open(button){
  if(!window.App?.isMaster()||dialog.open)return;
  originRoom=App.roomCode();entry=button;
  clear();input.value='';
  feedback('Selecione ou solte o mapa exportado. O arquivo de projeto .ds não é uma imagem.');
  dialog.showModal();dialog.querySelector('.mapas-corpo').scrollTop=0;input.focus({preventScroll:true});
}
document.addEventListener('click',ev=>{
  const b=ev.target.closest?.('[data-importar-mapas]');if(b)open(b);
});
dialog.addEventListener('keydown',e=>{
  e.stopPropagation();
  if(e.key==='Escape'&&marking){e.preventDefault();mode(false);desenhar();}
});
dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
dialog.addEventListener('close',()=>{generation++;clear();input.value='';if(entry?.isConnected&&!entry.hidden)entry.focus({preventScroll:true});});
$('mapas-fechar').addEventListener('click',()=>{if(!busy)dialog.close();});
input.addEventListener('change',()=>load(input.files[0]));
for(const el of [size,sx,sy,grid])el.addEventListener('input',desenhar);
measure.addEventListener('click',()=>{
  if(!draft||locked||busy)return;
  if(!marking)grid.checked=true;
  mode(!marking,!marking?'Clique no primeiro cruzamento de duas linhas no mapa.':intro);desenhar();
});
detectButton.addEventListener('click',async()=>{
  const current=draft,now=generation;
  if(!current||locked||busy||detectButton.disabled)return;
  const original=[size.value,sx.value,sy.value,grid.checked];
  detectButton.disabled=true;feedback('Procurando linhas de grade…');
  const result=await analyzeRaster(current.img);
  if(draft!==current||generation!==now||!dialog.open||busy){if(draft===current)detectButton.disabled=false;return;}
  detectButton.disabled=false;
  if(!result){feedback('Não encontrei uma grade confiável. Use “Medir uma casa” para alinhar.');return;}
  current.auto={...result,source:'image'};hint=hintForAuto(current.auto);
  restore.hidden=false;
  if([size.value,sx.value,sy.value,grid.checked].some((value,i)=>value!==original[i])){
    feedback('Grade encontrada. Use “Restaurar grade automática” se quiser aplicar.');
  }else restore.click();
});
restore.addEventListener('click',()=>{
  const a=draft?.auto;
  if(!a||locked||busy)return;
  fieldNumber(size,a.gridSize);fieldNumber(sx,a.offsetX);fieldNumber(sy,a.offsetY);grid.checked=true;
  mode(false,'Grade pronta. Confira na prévia ou ajuste se precisar.');feedback(hint);desenhar();
});
reset.addEventListener('click',()=>{
  if(!draft||locked||busy)return;
  sx.value=sy.value='0';mode(false);desenhar();
});
canvas.addEventListener('pointerdown',e=>{
  if(!draft||locked||busy||e.button!==0||!e.isPrimary)return;
  e.preventDefault();
  const p=coord(e);
  if(marking){
    if(!anchor){anchor=p;guide.textContent=T('Agora clique no cruzamento vizinho, na mesma linha ou coluna.');desenhar();return;}
    const dx=Math.abs(p.x-anchor.x),dy=Math.abs(p.y-anchor.y),step=Math.max(dx,dy);
    if(step<8||step>512||Math.min(dx,dy)>step*.35){
      guide.textContent=T('Use dois cruzamentos vizinhos na mesma linha ou coluna (8 a 512 px).');return;
    }
    const side=Math.round(step*100)/100;
    fieldNumber(size,side);fieldNumber(sx,wrap(anchor.x,side));fieldNumber(sy,wrap(anchor.y,side));
    mode(false,'Grade medida. Arraste para refinar o encaixe, se precisar.');desenhar();return;
  }
  if(!grid.checked){grid.checked=true;desenhar();}
  dragging={pid:e.pointerId,start:p,x:paraGrade(sx,0),y:paraGrade(sy,0)};
  canvas.dataset.modo='arrastando';canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{
  if(!draft||!dragging||e.pointerId!==dragging.pid||busy)return;
  const p=coord(e),side=paraGrade(size,64);
  fieldNumber(sx,wrap(dragging.x+p.x-dragging.start.x,side));
  fieldNumber(sy,wrap(dragging.y+p.y-dragging.start.y,side));
  desenhar();
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{
  if(dragging?.pid===e.pointerId){dragging=null;canvas.dataset.modo='arrastar';}
});
for(const node of [drop,canvas]){
 node.addEventListener('dragover',e=>{e.preventDefault();});
 node.addEventListener('drop',e=>{e.preventDefault();if(e.dataTransfer.files.length===1)load(e.dataTransfer.files[0]);else feedback('Envie um mapa de cada vez.');});
}
form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(!draft||busy||!App.isMaster()||App.roomCode()!==originRoom)return;
  const openNow=e.submitter?.id==='mapas-abrir';
  stopScan();busy=true;ready();feedback(openNow?'Abrindo a cena…':'Salvando a cena…');
  try{
    await App.api('scene.importMap',{name:mapName.value.trim(),image:draft.image,
      grid:{size:paraGrade(size,64),offsetX:paraGrade(sx,0),offsetY:paraGrade(sy,0),visible:grid.checked},
      walls:draft.walls,doors:draft.doors,vision:sight.checked,fog:cover.checked,open:openNow});
    App.toast(T(openNow?'Cena aberta para a mesa.':'Cena salva em Mais → Preparar mesa → Cena → Cenas prontas.'));
    dialog.close();
  }catch(e){feedback(e.message||'Não consegui salvar a cena.');}
  finally{busy=false;ready();}
});
