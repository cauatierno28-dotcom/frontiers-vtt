import * as pdfjs from './pdf.min.mjs';
import {WorkerMessageHandler} from './pdf.worker.min.mjs';
globalThis.pdfjsWorker = {WorkerMessageHandler};

const canvas=document.querySelector('canvas'), note=document.querySelector('p');
let channel=null, doc=null, renderTask=null, serial=0;
const send=(type,extra={})=>parent.postMessage({type,channel,...extra},'*');
async function paint(pageNumber,zoom){
  if(!doc)return;
  const turn=++serial;
  if(renderTask){renderTask.cancel();try{await renderTask.promise;}catch(_){}}
  if(turn!==serial)return;
  const page=await doc.getPage(pageNumber);
  if(turn!==serial)return;
  const raw=page.getViewport({scale:1});
  const ratio=Math.min(2,devicePixelRatio||1), fit=Math.max(.1,Math.min(2,(innerWidth-24)/raw.width));
  const display=page.getViewport({scale:fit*zoom});
  const density=Math.min(ratio,4096/display.height,4096/display.width,Math.sqrt(8e6/(display.height*display.width)));
  const viewport=page.getViewport({scale:fit*zoom*density});
  canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
  canvas.style.width=Math.round(display.width)+'px';
  canvas.style.height=Math.round(display.height)+'px';
  renderTask=page.render({canvas,viewport,annotationMode:pdfjs.AnnotationMode.DISABLE});
  try{await renderTask.promise;}catch(err){if(err?.name==='RenderingCancelledException')return;throw err;}
  if(turn===serial){canvas.hidden=false;note.hidden=true;scrollTo(0,0);send('painted',{page:pageNumber});}
}
// Read text only inside this opaque sandbox; the parent receives page numbers.
let searchSerial=0;
const searchable=text=>text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/g,' ').trim();
async function searchDocument(d){
  const mine=++searchSerial, query=searchable(d.query.slice(0,100));
  if(!query)return;
  const matches=[], end=Math.min(doc.numPages,300);
  let remaining=2200000, visited=0;
  for(let i=1;i<=end&&remaining>0&&matches.length<100;i++){
    if(mine!==searchSerial)return;
    const page=await doc.getPage(i);
    const stream=page.streamTextContent().getReader();
    let text='';
    try{
      while(mine===searchSerial&&text.length<100000&&remaining>0){
        const packet=await stream.read();if(packet.done)break;
        for(const x of packet.value.items){
          if(typeof x.str!=='string')continue;
          const max=Math.min(100000-text.length,remaining);
          if(max<1)break;
          const next=(x.str+' ').slice(0,max);
          text+=next;remaining-=next.length;
        }
      }
    }finally{await stream.cancel().catch(()=>{});}
    if(mine!==searchSerial)return;
    if(searchable(text).includes(query))matches.push(i);
    visited=i;
    await new Promise(resolve=>setTimeout(resolve,0));
  }
  if(mine===searchSerial)send('search-result',{request:d.request,pages:matches,checked:visited,total:doc.numPages});
}
window.addEventListener('message',async ev=>{
  if(ev.source!==parent||!ev.data||typeof ev.data.channel!=='string')return;
  const d=ev.data;
  try{
    if(d.type==='open'&&channel===null&&d.bytes instanceof ArrayBuffer&&d.bytes.byteLength<=15*1024*1024){
      channel=d.channel;
      const task=pdfjs.getDocument({data:new Uint8Array(d.bytes),isEvalSupported:false,enableXfa:false,
        useWasm:false,useSystemFonts:true,disableAutoFetch:true,maxImageSize:25e6});
      task.onPassword=()=>{task.destroy();send('error',{code:'password'});};
      doc=await task.promise;
      send('loaded',{pages:doc.numPages});
    }
    if(d.channel===channel&&doc&&d.type==='cancel-search') searchSerial++;
    if(d.channel===channel&&doc&&d.type==='search'&&typeof d.query==='string'&&Number.isInteger(d.request)){
      try{await searchDocument(d);}catch(_){send('search-error',{request:d.request});}
    }
    if(d.type==='page'&&d.channel===channel&&doc&&Number.isInteger(d.page)&&d.page>=1&&d.page<=doc.numPages){
      await paint(d.page,Math.max(.5,Math.min(2.5,Number(d.zoom)||1)));
    }
  }catch(err){if(err?.name!=='RenderingCancelledException')send('error',{code:err?.name==='PasswordException'?'password':'render'});}
});
window.addEventListener('keydown',ev=>{if(channel&&ev.key==='Escape'){ev.preventDefault();send('close');}});
parent.postMessage({type:'ready'},'*');

