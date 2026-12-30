/* Formato visual, versionado e compartilhado entre servidor e navegador. Não contém código executável vindo do modelo. */
export const StudioId='ESTUDIO.01';
const layers=['conjure','strike','slash','lash','projectile','ring','aura','barrier','shower','impact','smoke'];
const motions=['snap','sweep','orbit','gather','drift'];
export const StudioLayerKinds=[...layers,'beam','cone','glyph','vortex','orbit','portal','scatter','figure'];
export const StudioShapes=['classic','orb','spear','crescent','star','diamond','petal','rune','hex','circle','flame','butterfly','feather','wing','skull','eye'];
export const StudioAnchors=['origin','target','line'];
export const StudioMotions=motions;
export const StudioMaterials=['electric','fire','ice','shadow','water','spirit','light','arcane','stone','nature'];
const v2TrackFields=['kind','motion','count','startMs','endMs','width','spread','glow','anchor','material','palette','shape','trail','particles'];
const validPalette=p=>Array.isArray(p)&&p.length===3&&p.every(c=>typeof c==='string'&&/^#[a-f\d]{6}$/i.test(c));
export const newLayer=(kind='glyph',overrides={})=>({kind,motion:'sweep',count:1,startMs:0,endMs:1200,width:.9,spread:.8,glow:.85,anchor:'target',material:null,palette:null,shape:'classic',trail:true,particles:true,...overrides});
export function upgradeScene(recipe){
 if(recipe.version===2)return readScene(recipe);
 const r=readScene(recipe);
 const tracks=r.tracks.map(t=>newLayer(t.kind,{...t,anchor:['projectile','lash','strike','slash','barrier'].includes(t.kind)?'line':t.kind==='conjure'||t.kind==='aura'&&r.form!=='FOCO'||t.kind==='ring'&&r.form==='EU'?'origin':'target'}));
 let form=r.form;
 if(['EU','FOCO'].includes(form)&&tracks.some(t=>t.anchor==='line'))form=tracks.some(t=>t.kind==='projectile')?'TIRO':tracks.some(t=>t.kind==='barrier')?'MURO':tracks.some(t=>t.kind==='lash')?'ELO':'TOQUE';
 return readScene({...r,form,version:2,tracks});
}

export const Forms={EU:'Aura pessoal',FOCO:'Ponto do mapa',TOQUE:'Contato curto',TIRO:'Origem e alvo',CONE:'Setor do mapa',MURO:'Linha de barreira',ELO:'Ligação entre pontos'};
const style=['electric','fire','ice','shadow','water','spirit','light','arcane','stone','nature'];
const props=(k)=>({type:'string',enum:k});
const ints={type:'integer'},num={type:'number'}, text={type:'string'};
const sceneFields={version:{type:'integer',enum:[1]},name:text,description:text,form:props(Object.keys(Forms)),material:props(style),palette:{type:'array',items:text},durationMs:ints,tracks:{type:'array',items:{type:'object',properties:{kind:props(layers),motion:props(motions),count:ints,startMs:ints,endMs:ints,width:num,spread:num,glow:num},required:['kind','motion','count','startMs','endMs','width','spread','glow'],additionalProperties:false}}};
export const StudioSchema={type:'object',properties:sceneFields,required:Object.keys(sceneFields),additionalProperties:false};
const record=(o)=>o&&typeof o==='object'&&!Array.isArray(o);
function exact(o,keys){return record(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));}
function between(n,l,h){return Number.isFinite(n)&&n>=l&&n<=h;}
function label(v,max){return typeof v==='string'&&v.trim()&&v.length<=max&&!/[<>\u0000-\u001f]/.test(v);}
const MAX_RECIPE_MS=2900,MAX_PLAYBACK_MS=15000;
const MIN_FLIGHT_MS=245,MAX_FLIGHT_MS=1490;
export function readScene(o,{playback=false}={}){
 const v2=o?.version===2;
 if(!exact(o,StudioSchema.required)||(!v2&&o.version!==1)||!label(o.name,70)||!label(o.description,260)||!Object.hasOwn(Forms,o.form)||!style.includes(o.material))throw Error('Receita de VFX inválida.');
 if(!validPalette(o.palette))throw Error('Paleta inválida.');
 const maxMs=v2?6000:MAX_RECIPE_MS,maxTracks=v2?9:7;
 if(!Number.isInteger(o.durationMs)||!between(o.durationMs,600,playback?MAX_PLAYBACK_MS:maxMs)||!Array.isArray(o.tracks)||!between(o.tracks.length,1,maxTracks))throw Error('Duração ou quantidade de camadas inválida.');
 let weight=0;
 const parsed=o.tracks.map(t=>{
   const allowed=v2?StudioLayerKinds:layers, maxCount=v2?['scatter','orbit','figure','glyph'].includes(t?.kind)?12:['cone','portal','vortex'].includes(t?.kind)?1:5:5;
   if(!exact(t,v2?v2TrackFields:sceneFields.tracks.items.required)||!allowed.includes(t.kind)||!motions.includes(t.motion)||!Number.isInteger(t.count)||!between(t.count,1,maxCount)||!Number.isInteger(t.startMs)||!Number.isInteger(t.endMs)||!between(t.startMs,0,o.durationMs-120)||!between(t.endMs,t.startMs+120,o.durationMs)||!between(t.width,.25,1.65)||!between(t.spread,.12,1.55)||!between(t.glow,v2?0:.1,1))throw Error('Camada de animação inválida.');
   weight+=t.count+(t.kind==='lash'?t.count:0);
   const basic={kind:t.kind,motion:t.motion,count:t.count,startMs:t.startMs,endMs:t.endMs,width:t.width,spread:t.spread,glow:t.glow};
   if(!v2)return basic;
   if(!StudioAnchors.includes(t.anchor)||t.material!==null&&!style.includes(t.material)||t.palette!==null&&!validPalette(t.palette)||!StudioShapes.includes(t.shape)||typeof t.trail!=='boolean'||typeof t.particles!=='boolean')throw Error('Estilo ou âncora da camada inválidos.');
   if(['projectile','lash','strike','slash','barrier','beam','cone'].includes(t.kind)&&t.anchor!=='line')throw Error('Esta camada precisa da linha entre origem e alvo.');
   return {...basic,anchor:t.anchor,material:t.material,palette:t.palette?.map(s=>s.toLowerCase())??null,shape:t.shape,trail:t.trail,particles:t.particles};
 });
 if(weight>(v2?36:26))throw Error('Camadas acima do orçamento de renderização.');
 if(parsed.some(t=>t.kind==='strike')&&!(v2?['TOQUE','TIRO','ELO'].includes(o.form):o.form==='TOQUE'))throw Error('O impacto de punho precisa de um gesto de contato curto.');
 const main=parsed.filter(t=>t.kind==='lash');
 if(main.length&&(!['ELO','TIRO','CONE'].includes(o.form)||main.reduce((n,t)=>n+t.count,0)>5))throw Error('Chicotes precisam de uma origem e um alvo.');
 if(v2&&['EU','FOCO'].includes(o.form)&&parsed.some(t=>t.anchor==='line'))throw Error('Escolha uma forma com origem e alvo para esta camada.');
 const share={version:o.version,name:o.name.trim(),description:o.description.trim(),form:o.form,material:o.material,palette:o.palette.map(s=>s.toLowerCase()),durationMs:o.durationMs,tracks:parsed};
 if(new TextEncoder().encode(JSON.stringify(share)).byteLength>(v2?4800:2300))throw Error('Receita acima do tamanho permitido.');
 return share;
}
// The recipe stays reusable. Only the flight is fitted to actual map coordinates.
export function fitCastToBoard(recipe,origin,target,grid,diagonal){
 if(recipe.form!=="TIRO" || !origin || !target || ![origin.x,origin.y,target.x,target.y,grid].every(Number.isFinite)||grid<=0)return recipe;
 const shots=recipe.tracks.filter(x=>x.kind==="projectile");
 if(!shots.length)return recipe;
 const lo=Math.min(...shots.map(x=>x.startMs)),hi=Math.max(...shots.map(x=>x.endMs));
 const dx=target.x-origin.x,dy=target.y-origin.y;
 const distance=(diagonal==="one-cell"?Math.max(Math.abs(dx),Math.abs(dy)):Math.hypot(dx,dy))/grid;
 if(recipe.version===2){
  // Separate flight windows are fitted independently; an intervening portal,
  // charge or figure keeps its own timing.
  const groups=[];
  for(const t of [...shots].sort((a,b)=>a.startMs-b.startMs)){const last=groups.at(-1);if(last&&t.startMs<=last.hi)last.hi=Math.max(last.hi,t.endMs);else groups.push({lo:t.startMs,hi:t.endMs});}
  const outside=recipe.durationMs-groups.reduce((n,g)=>n+g.hi-g.lo,0);
  const span=Math.min(MAX_FLIGHT_MS,Math.floor((MAX_PLAYBACK_MS-outside)/groups.length),Math.max(MIN_FLIGHT_MS,Math.round(110+77*distance)));
  const warp=t=>{let shift=0;for(const g of groups){if(t<=g.lo)return t+shift;if(t<g.hi)return Math.round(g.lo+shift+(t-g.lo)*span/(g.hi-g.lo));shift+=span-(g.hi-g.lo);}return t+shift;};
  const durationMs=Math.max(600,warp(recipe.durationMs));
  return {...recipe,durationMs,tracks:recipe.tracks.map(t=>{const startMs=Math.min(durationMs-120,warp(t.startMs));return {...t,startMs,endMs:Math.min(durationMs,Math.max(startMs+120,warp(t.endMs)))};})};
 }
 const keep=recipe.durationMs-(hi-lo);
 const proportional=Math.round(110+77*distance);
 // Change only travel speed. Preparation and the duration of the impact are independent.
 const desired=Math.min(MAX_PLAYBACK_MS-keep,MAX_FLIGHT_MS,Math.max(MIN_FLIGHT_MS,proportional));
 const span=Math.max(120,desired),durationMs=keep+span;
 const warp=t=>t<=lo?t:t>=hi?t+span-(hi-lo):Math.round(lo+(t-lo)*span/(hi-lo));
 const tracks=recipe.tracks.map(t=>{
  const startMs=Math.min(warp(t.startMs),durationMs-120);
  return {...t,startMs,endMs:Math.min(durationMs,Math.max(startMs+120,warp(t.endMs)))};
 });
 return {...recipe,durationMs,tracks};
}
export const StudioDirection=[
 'Você é diretor de efeitos cinematográficos para um RPG de mesa em visão ortográfica de cima. O jogador digita um pedido simples. Complete por conta própria preparação, ação, impacto e dissipação. Devolva somente a receita estruturada.',
 'Encenação cosmética e original. Nunca criar código, logotipos, referências a armas reais, ferimentos explícitos ou regras de jogo. Não mover peças nem revelar alvos. Evitar tela cheia, clarões, zoom ou trepidação obrigatória. A silhueta deve ler bem em tamanho de token.',
 'Nunca substituir um gesto concreto por um efeito genérico se houver a ferramenta certa. Chicote é lash, curva que fica presa à mão, estala na ponta e volta. Não é projétil. Se o pedido disser dois chicotes, use lash count=2, ou dois lash count=1. Use form ELO para chicotes. Cada chicote ocupa seu próprio arco, espelhado/desfasado no motor. Um foco ou arma invocada que dispara exige conjure na origem, projectile em form TIRO e impact começando quando o projectile terminar, para acertar o alvo.',
 'Para soco de fogo, use form TOQUE e trilha strike, um gesto curto com rastro e leque de brasas no contato, nunca esfera viajando longas distâncias. Projeto mantém ritmo cinematográfico e contraste entre núcleo quente/claro um material base e borda escura. Pele e fichas permanecem visíveis.',
 'Trilhas disponíveis: conjure (materializa um foco/arma mágica antes do disparo), strike (contato curto encenado), lash (chicote), projectile (viaja de origem ao alvo), ring (frente radial), aura (perímetro), barrier (placas em linha), shower (quedas locais), impact (faíscas/destino), smoke (resíduo). Cada trilha fica no próprio intervalo. Só inclua trilhas que sirvam ao gesto. Máximo 7 trilhas, count inteiro 1–5, total de count até 26 contando lash em dobro. Chicotes somam até 5. motion snap estala, sweep varre, orbit gira, gather converge, drift acalma.',
 'durationMs inteiro 600–2900; startMs e endMs inteiros, com pelo menos 120 ms entre si, 0 <= startMs < endMs <= durationMs. width .25–1.65; spread .12–1.55; glow .10–1.00. Paleta de exatamente três cores #RRGGBB: luz principal, sombra e brilho claro. Name até 70 caracteres; description em PT-BR até 260, descrevendo as fases visualmente. Nada de Markdown.'
].join('\n');
export const doubleWhip=readScene({
 version:1,name:'Chicotes de Relâmpago',description:'Dois cabos elétricos se abrem em arcos opostos e estalam no mesmo alvo com um pequeno intervalo. As pontas voltam, deixando faíscas no chão.',form:'ELO',material:'electric',palette:['#74b7ff','#34298f','#f2fcff'],durationMs:1420,
 tracks:[{kind:'aura',motion:'gather',count:1,startMs:0,endMs:500,width:.54,spread:.51,glow:.65},
 {kind:'lash',motion:'snap',count:2,startMs:180,endMs:1070,width:.95,spread:1.18,glow:.98},
 {kind:'smoke',motion:'drift',count:4,startMs:650,endMs:1420,width:.55,spread:.57,glow:.31}]
});
