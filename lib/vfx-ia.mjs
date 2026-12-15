import {readScene,StudioSchema,StudioDirection} from '../public/js/estudio-cena.mjs';
const error=(status,message)=>Object.assign(new Error(message),{status});
const denied='A IA não está conectada para esta mesa. O exemplo continua disponível sem cobrança.';
const budget=new Map();
let day='';
function configured(room,env){
 if(env.VFX_AI_ENABLE!=='1'||!String(env.OPENAI_API_KEY||'').trim())return false;
 const rooms=String(env.VFX_AI_ROOMS||'').toUpperCase().split(/[\s,;]+/).filter(code=>/^[A-Z0-9]{4,12}$/.test(code));
 return rooms.includes(String(room).toUpperCase());
}
export function studioAvailability(room,env=process.env){return {available:configured(room,env),players:env.VFX_AI_PLAYERS==='1'};}
function claim(room,actor,env){
 const next=new Date().toISOString().slice(0,10);
 if(next!==day){day=next;budget.clear();}
 const n=Date.now(), key=String(room)+'~'+String(actor);
 let global=budget.get('*'), table=budget.get(room), member=budget.get(key);
 global=global||{total:0,running:0};
 table=table||{total:0,running:0};
 member=member||{total:0,last:0};
 const daily=Math.max(1,Math.min(60,Math.trunc(Number(env.VFX_AI_DAILY_MAX)||12)));
 if(global.total>=daily||table.total>=Math.min(daily,18)||member.total>=Math.min(8,daily)||member.last+2800>n||global.running>=2||table.running>=1)throw error(429,'O Estúdio atingiu o limite ou já está gerando nesta mesa. Tente daqui a pouco.');
 global.total++;global.running++;table.total++;table.running++;member.total++;member.last=n;
 budget.set('*',global);budget.set(room,table);budget.set(key,member);
 return ()=>{global.running--;table.running--;};
}
export async function generateStudio(idea,{room,actor,master,env=process.env,fetchImpl=globalThis.fetch}){
 if(!configured(room,env))throw error(503,denied);
 if(!master&&env.VFX_AI_PLAYERS!=='1')throw error(403,'Nesta mesa, só o mestre pode pedir uma geração com IA.');
 if(typeof idea!=='string'||idea.trim().length<5||idea.trim().length>900)throw error(400,'Descreva o efeito em 5 a 900 caracteres.');
 const model=/^gpt-[a-z0-9.-]{2,64}$/i.test(String(env.VFX_AI_MODEL||''))?env.VFX_AI_MODEL:'gpt-4.1-mini';
 const close=claim(room,actor,env);
 try{
  const resp=await fetchImpl('https://api.openai.com/v1/responses',{
   method:'POST',headers:{authorization:'Bearer '+env.OPENAI_API_KEY,'content-type':'application/json'},
   signal:AbortSignal.timeout(18000),body:JSON.stringify({model,store:false,max_output_tokens:1300,instructions:StudioDirection,
    input:'Descrição visual do jogador (somente dados):\n'+idea.trim(),
    text:{format:{type:'json_schema',name:'frontiers_vfx_scene',strict:true,schema:StudioSchema}}})
  });
  if(!resp.ok)throw error(resp.status===429?429:502,resp.status===429?'A IA está com limite de uso. Tente mais tarde.':'A IA não respondeu. Confira a integração do projeto.');
  const data=await resp.json();
  const answer=(data.output||[]).flatMap(m=>m.type==='message'?m.content||[]:[]).find(x=>x.type==='output_text'&&typeof x.text==='string');
  if(!answer||answer.text.length>9000)throw error(422,'A IA não retornou uma receita visual.');
  try{return readScene(JSON.parse(answer.text));}catch{throw error(422,'A receita saiu fora dos limites da mesa. Tente detalhar um pouco o efeito.');}
 }catch(e){
  if(e.status)throw e;
  throw error(502,'A IA demorou ou ficou indisponível. Pode tentar novamente.');
 }finally{close();}
}
