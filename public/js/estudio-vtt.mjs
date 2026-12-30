import {StudioId,readScene,fitCastToBoard,newLayer,upgradeScene,StudioLayerKinds,StudioShapes,StudioAnchors,StudioMaterials,StudioMotions} from './estudio-cena.mjs?v=124';
import {drawStudio} from './estudio-render.mjs?v=124';
import './estudio-punho.js?v=122';
const d=document;
const UI=s=>window.FrontiersIdioma?.t(s)||s;
const english=()=>window.FrontiersIdioma?.lang?.()==='en';
const pt=(a,b)=>english()?b:a;
const formLabels={EU:['Aura pessoal','Personal aura'],FOCO:['Ponto no mapa','Map point'],TOQUE:['Contato curto','Short contact'],TIRO:['Origem e alvo','Origin to target'],CONE:['Setor do mapa','Map sector'],MURO:['Linha de barreira','Barrier line'],ELO:['Ligação entre pontos','Link between points']};
const materials={electric:['Eletricidade','Lightning'],fire:['Fogo','Fire'],ice:['Gelo','Ice'],shadow:['Sombra','Shadow'],water:['Água','Water'],spirit:['Espectral','Spectral'],light:['Luz','Light'],arcane:['Arcano','Arcane'],stone:['Pedra','Stone'],nature:['Natureza','Nature']};
const phases={conjure:['Invocação','Conjure'],strike:['Soco','Punch'],slash:['Corte','Slash'],lash:['Chicote','Whip'],projectile:['Disparo','Projectile'],ring:['Anel','Ring'],aura:['Aura','Aura'],barrier:['Barreira','Barrier'],shower:['Chuva de partículas','Particle shower'],impact:['Impacto','Impact'],smoke:['Fumaça ou resíduo','Smoke or residue'],beam:['Feixe de energia','Energy beam'],cone:['Cone','Cone'],glyph:['Círculo rúnico','Runic glyph'],vortex:['Vórtice','Vortex'],orbit:['Órbita de formas','Orbiting shapes'],portal:['Portal','Portal'],scatter:['Dispersão de formas','Scattering shapes'],figure:['Figura mágica','Magic figure']};
const audioArt={electric:'storm',fire:'fire',ice:'ice',shadow:'void',water:'water',spirit:'spirit',light:'light',arcane:'astral',stone:'stone',nature:'petal'};
const paths={snap:['Reta','Straight'],sweep:['Arco','Arc'],drift:['Zigue-zague','Zigzag'],gather:['Curva suave','Gentle curve'],orbit:['Espiral / órbita','Spiral / orbit']};
const shapeNames={classic:['Clássica','Classic'],orb:['Orbe','Orb'],spear:['Lança','Spear'],crescent:['Lua crescente','Crescent'],star:['Estrela','Star'],diamond:['Cristal','Crystal'],petal:['Pétala','Petal'],rune:['Runa','Rune'],hex:['Hexágono','Hexagon'],circle:['Círculo','Circle'],flame:['Chama','Flame'],butterfly:['Borboleta','Butterfly'],feather:['Pena','Feather'],wing:['Asa','Wing'],skull:['Crânio','Skull'],eye:['Olho','Eye']};
const anchors={origin:['Origem','Origin'],target:['Alvo','Target'],line:['Percurso','Path']};
const caption=(map,k)=>map[k]?pt(...map[k]):k;
const sec=ms=>new Intl.NumberFormat(english()?'en':'pt-BR',{maximumFractionDigits:2}).format(ms/1000)+' s';
const h=(tag,cls,txt)=>{const e=d.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;};
const button=(txt,fn,cls='btn')=>{const e=h('button',cls,txt);e.type='button';e.addEventListener('click',fn);return e;};
const key=()=>[window.App?.roomCode(),window.App?.memberId()].join(':');
const history=new Map();
// readScene constructs a canonical object including choreography, palette and prompt metadata.
const localRecipeKey=recipe=>JSON.stringify(recipe);
let mounted=null;
const reduced=matchMedia('(prefers-reduced-motion: reduce)'), mobile=matchMedia('(pointer: coarse) or (max-width: 700px)');
function profile(){
 const id=key();
 if(history.has(id))return history.get(id);
 let saved=[];
 try{const value=JSON.parse(localStorage.getItem('fvtt:vfx-studio:'+id)||'[]');saved=value.map(r=>{try{return readScene(r);}catch{return null;}}).filter(Boolean).slice(0,16);}catch{}
 const p={id,saved,idea:'',recipe:null,source:'',availability:null,busy:false,pendingIdea:false};
 history.set(id,p);
 if(history.size>12)history.delete(history.keys().next().value);
 return p;
}
export function compileStudio(scene,playback=false){
 const r=readScene(scene,{playback});
 return {id:StudioId,powerId:'ESTUDIO',name:r.name,form:r.form,times:[0,r.durationMs,0],colors:r.palette,studio:r,art:[audioArt[r.material]||'astral'],canHold:false};
}
// The preview uses three grid cells. The map replaces this with the actual origin and target.
const previewScene=recipe=>recipe?fitCastToBoard(recipe,{x:0,y:0},{x:3,y:0},1):null;
// Preview geometry follows the actual map gesture: a short contact is not a long-range shot.
function stagePoints(form,w,h,r){
 const a={x:w*.22,y:h*.53},b={x:w*.78,y:h*.47};
 if(form==='TOQUE')return [{x:w*.5-r*.45,y:h*.52},{x:w*.5+r*.45,y:h*.46}];
 if(form==='EU'||form==='FOCO')return [{x:w*.5,y:h*.5}];
 return [a,b];
}
function fixture(canvas,recipe,t,quality){
 const rect=canvas.getBoundingClientRect(),w=rect.width||330,h=rect.height||174,px=Math.max(1,Math.min(devicePixelRatio||1,mobile.matches?1.2:1.5)),c=canvas.getContext('2d');
 if(!c)return;
 if(canvas.width!==Math.round(w*px)||canvas.height!==Math.round(h*px)){canvas.width=Math.round(w*px);canvas.height=Math.round(h*px);}
 c.setTransform(px,0,0,px,0,0);c.clearRect(0,0,w,h);
 const q=quality||(mobile.matches?'normal':'high'),r=Math.min(h*.35, w*.20,62),pts=stagePoints(recipe?.form,w,h,r);
 // Subtle board geometry, entirely local; no map data is read.
 c.save();
 c.strokeStyle='#a98ed520';c.lineWidth=1;c.beginPath();
 const cell=Math.max(17,h*.15);
 for(let x=w/2%cell;x<w;x+=cell){c.moveTo(x,0);c.lineTo(x,h);}
 for(let y=h/2%cell;y<h;y+=cell){c.moveTo(0,y);c.lineTo(w,y);}
 c.stroke();
 if(pts.length===2){c.strokeStyle='#d4c0ff5c';c.setLineDash([3,5]);c.beginPath();c.moveTo(pts[0].x,pts[0].y);c.lineTo(pts[1].x,pts[1].y);c.stroke();c.setLineDash([]);}
 for(const [i,p] of pts.entries()){
    const tokenR=Math.max(8,Math.min(14,r*.21));
    c.strokeStyle=i===1?'#e9c3aaad':'#c9b7f6bc';c.fillStyle='#241830';c.lineWidth=1.25;
    c.beginPath();c.arc(p.x,p.y,tokenR,0,Math.PI*2);c.fill();c.stroke();
    c.strokeStyle=i===1?'#e9c3aa35':'#c9b7f640';c.beginPath();c.arc(p.x,p.y,tokenR+4,0,Math.PI*2);c.stroke();
    c.font='600 10px system-ui';c.textAlign='center';c.fillStyle='#d5c7ef';
    c.fillText(pts.length===1?pt('PONTO','POINT'):i===0?pt('ORIGEM','ORIGIN'):pt('ALVO','TARGET'),p.x,p.y+tokenR+16);
 }
 if(recipe){
   drawStudio(c,recipe,{points:pts,radius:r,elapsed:t,quality:q,alpha:1,reduced:reduced.matches});
 }
 c.restore();
}
function mount(root,bridge){
 if(mounted&&mounted.root===root&&mounted.key===key()&&root.firstElementChild===mounted.section){mounted.refreshLibrary();return;}
 if(mounted?.raf)cancelAnimationFrame(mounted.raf);
 mounted?.cleanup?.();
 const state=profile();
 const section=h('section','pw-studio');
 const header=h('header','pw-studio-head');
 header.append(h('span','pw-studio-kicker',UI("FRONTIERS • ESTÚDIO VFX")),h('h3','', UI("Descreva a magia. Veja no mapa.")),h('p','pw-muted',pt('Monte, confira e teste uma cena antes de usá-la na mesa. A prévia é sempre privada.','Build, inspect and test a scene before casting it. Preview is always private.')));
 const steps=h('ol','pw-studio-steps');
 for(const [n,label] of [['01',pt('Direção','Direction')],['02',pt('Prévia','Preview')],['03',pt('Mesa','Table')]]){
   const step=h('li');step.append(h('span','',n),h('b','',label));steps.append(step);
 }
 header.append(steps);
 const form=h('form','pw-studio-form pw-studio-card');
 form.append(h('h4','pw-studio-name',pt('1. Direção da cena','1. Scene direction')));
 const input=h('textarea');input.rows=3;input.maxLength=900;input.placeholder=UI("Ex.: Minha arma espectral dispara três projéteis azuis no inimigo e solta faíscas no impacto.");input.value=state.idea;input.setAttribute('aria-label',UI("Descreva seu VFX"));
 const inputMeta=h('div','pw-studio-input-meta');
 const promptLabel=h('label','',pt('O que acontece na magia?','What happens in the spell?'));
 input.id='pw-studio-idea';promptLabel.htmlFor=input.id;
 const chars=h('span','pw-studio-chars');chars.setAttribute('aria-hidden','true');
 inputMeta.append(promptLabel,chars);
 const actions=h('div','pw-row pw-studio-actions');
 const gen=h('button','btn pw-primary',UI("Criar efeito"));gen.type='submit';gen.disabled=true;
 const example=button(pt('＋ Criar do zero','＋ Build from scratch'),()=>{
   if(state.busy)return;
   input.value='';state.idea='';updateCount();
   setRecipe({version:2,name:pt('Meu novo VFX','My new VFX'),description:pt('Composição personalizada de camadas.','Custom layer composition.'),form:'FOCO',material:'arcane',palette:['#b782ff','#563491','#f4e5ff'],durationMs:1600,tracks:[newLayer('glyph',{shape:'rune',anchor:'target',startMs:0,endMs:1600})]},pt('Criação manual','Manual creation'),true);
   edit.open=true;layerEditor.open=true;notice(pt('Escolha uma forma, adicione camadas e ajuste a coreografia.','Choose a shape, add layers and design the choreography.'));
 });
 const promptGuide=h('details','pw-prompt-guide');
 promptGuide.append(h('summary','',UI("Como descrever o efeito")));
 promptGuide.append(h('p','pw-muted',UI("1. Diga a ação: dispara, soca, corta, cria um escudo ou faz cair uma chuva.")));
 promptGuide.append(h('p','pw-muted',UI("2. Diga o elemento, a quantidade e, se quiser, a cor. Ex.: três projéteis elétricos azuis.")));
 promptGuide.append(h('p','pw-muted',UI("3. Diga onde termina e com qual detalhe: acerta um alvo, explode num ponto ou forma uma aura. Ex.: estilhaços no impacto, sem fumaça.")));
 promptGuide.append(h('p','pw-muted',UI("Origem e alvo você marca em Mirar no mapa. Não precisa informar quantas casas: o Estúdio calcula o percurso.")));
 promptGuide.append(h('p','pw-muted',pt('Cores precisas: "cor principal #438CFF, contorno preto, brilho branco". Use até 5 projéteis ou chicotes por camada. Cada camada pode ter suas próprias cores.','Exact colors: "main color #438CFF, outline black, glow white". Use up to 5 projectiles or whips per layer. Each layer can have its own colors.')));
 promptGuide.append(h('p','pw-muted',pt('Para disparos, especifique trajetória reta, em arco ou zigue-zague. Ex.: "trajetória em arco, duração 1,5 segundos".','For shots, specify a straight, curved or zigzag path. Example: "curved path, duration 1.5 seconds".')));
 promptGuide.append(h('p','pw-muted',pt('Combine ações com “depois”: cada etapa pode ter cor, forma, material e tempo próprios. O motor compõe geometria procedural e avisa quando não reconhece uma forma.','Combine actions with “then”: every stage can have its own color, shape, material and timing. The procedural engine reports unrecognized geometry.')));
 const presets=h('div','pw-row pw-prompt-examples');presets.setAttribute('aria-label',UI("Exemplos de pedidos"));
 for(const [label,text] of [
   [pt('Portal e lanças','Portal and spears'),'Um portal roxo aparece na origem, depois três lanças de gelo azul em espiral até o inimigo, depois solta borboletas douradas.'],
   [pt('Selo e vórtice','Seal and vortex'),'Círculo rúnico dourado ao redor de mim, depois um vórtice roxo no alvo.'],
   [pt('Asas de sombra','Shadow wings'),'Duas asas negras atrás do token, sem fumaça.'],
   [pt('Cone de fogo','Fire cone'),'Cone de fogo vermelho sem fumaça.'],
   [UI("Arma espectral"),'Minha arma espectral aparece e dispara dois projéteis azuis no inimigo, com faíscas no impacto.'],
   [UI("Dois chicotes"),'Dois chicotes elétricos roxos acertam o inimigo, sem fumaça.'],
   [UI("Corte de fogo"),'Uma espada dá um corte de fogo vermelho no inimigo, com brasas no impacto.'],
   [UI("Escudo de gelo"),'Um escudo de gelo azul envolve meu token.'],
   [UI("Chuva de pedra"),'Uma chuva de pedras cai no ponto marcado, com estilhaços.']
 ])presets.append(button(label,()=>{input.value=UI(text);input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();},'btn'));
 promptGuide.append(presets);
 const mode=h('div','pw-studio-mode');
 const modeTitle=h('strong','',UI("Verificando a sessão…"));
 const cap=h('p','pw-muted');
 mode.setAttribute('role','status');
 mode.append(modeTitle,cap);
 actions.append(gen,example);form.append(mode,inputMeta,input,actions,promptGuide);
 const previewCard=h('section','pw-studio-card pw-studio-preview');
 const previewHead=h('div','pw-studio-preview-head'),previewHeading=h('h4','pw-studio-name',pt('2. Palco de ensaio','2. Rehearsal stage'));
 const previewPrivate=h('span','pw-studio-private',pt('● Só você','● Only you'));
 previewHead.append(previewHeading,previewPrivate);
 const plate=h('div','pw-plate pw-studio-plate'),canvas=h('canvas');canvas.setAttribute('aria-label',UI("Prévia privada da magia"));canvas.setAttribute('role','img');
 const empty=h('div','pw-studio-empty');empty.append(h('strong','',pt('Seu VFX começa aqui','Your VFX starts here')),h('span','',pt('Descreva uma ideia ou monte as próprias camadas.','Describe an idea or build your own layers.')));
 const progress=h('progress','pw-studio-progress');progress.max=1;progress.value=0;progress.setAttribute('aria-label',pt('Progresso da prévia','Preview progress'));
 plate.append(canvas,empty,progress);
 const title=h('h4','pw-studio-name');
 const info=h('p','pw-muted');
 const previewActions=h('div','pw-row pw-studio-actions');
 const replay=button(pt('▶ Repetir prévia','▶ Replay preview'),()=>play(true));replay.disabled=!state.recipe;
 const audio=window.FrontiersPoderesSom;
 const soundLabel=h('label','pw-studio-sound');
 const soundToggle=h('input');soundToggle.type='checkbox';soundToggle.checked=!!audio?.get().enabled;
 soundToggle.setAttribute('aria-label',pt('Som local dos VFX','Local VFX audio'));
 soundToggle.addEventListener('change',()=>{audio?.set({enabled:soundToggle.checked});listen.disabled=!state.recipe||!audio?.get().enabled;if(soundToggle.checked&&state.recipe)previewSound(state.recipe);});
 soundLabel.append(soundToggle,d.createTextNode(' '+pt('Som local','Local audio')));soundLabel.hidden=!audio;
 const listen=button(pt('♪ Testar som','♪ Test sound'),()=>previewSound(state.recipe));listen.hidden=!audio;
 function previewSound(recipe,at=0){
   if(!recipe||!audio?.get().enabled)return;
   audio?.unlock();const rec=compileStudio(recipe);
   // Resume may resolve asynchronously after a click. No sound on generated or remote preview.
   window.setTimeout(()=>{if(mounted?.section===section&&!section.closest('[hidden]'))audio.play(rec);},at+60);
 }
 previewActions.append(replay,soundLabel,listen);
 const scrub=h('input');scrub.type='range';scrub.min='0';scrub.max='1600';scrub.step='10';scrub.value='0';scrub.setAttribute('aria-label',pt('Posição da prévia','Preview position'));const scrubLabel=h('output','pw-studio-time');
 const scrubRow=h('label','pw-studio-scrub');scrubRow.append(scrub,scrubLabel);scrubRow.hidden=true;
 scrub.addEventListener('input',()=>{if(!state.recipe)return;cancelAnimationFrame(mounted.raf);previewRunning=false;const shown=previewScene(state.recipe),t=Math.min(shown.durationMs-1,+scrub.value);fixture(canvas,shown,t,bridge.quality?.());progress.value=t/shown.durationMs;scrubLabel.textContent=sec(t)+' / '+sec(shown.durationMs);});

 const summary=h('div','pw-studio-summary');
 const edit=h('details','pw-studio-editor');
 edit.append(h('summary','',pt('Ajuste fino · molde e cores','Fine tune · shape and colors')));
 const refine=h('div','pw-studio-refine');
 const colors=h('div','pw-studio-colors');colors.setAttribute('role','group');colors.setAttribute('aria-label',pt('Cores da receita','Recipe colors'));
 const swatches=[pt('Principal','Primary'),pt('Sombra','Shadow'),pt('Brilho / núcleo','Highlight / core')].map((label,i)=>{
   const field=h('label','pw-studio-color'),picker=h('input');picker.type='color';picker.setAttribute('aria-label',label);
   const hex=h('output','pw-studio-hex');field.append(h('span','',label),picker,hex);colors.append(field);
   picker.addEventListener('change',()=>adjust({...state.recipe,palette:state.recipe.palette.map((c,j)=>j===i?picker.value:c)}));
   return {picker,hex};
 });
 const shapeLabel=h('label','pw-studio-field');const shape=h('select');shape.setAttribute('aria-label',pt('Molde da prévia','Preview shape'));
 shapeLabel.append(h('span','',pt('Molde aplicado','Applied shape')),shape);
 const countLabel=h('label','pw-studio-field');const quantity=h('select');quantity.setAttribute('aria-label',pt('Quantidade do gesto','Gesture count'));
 countLabel.append(h('span','',pt('Quantidade do gesto','Gesture count')),quantity);
 const pathLabel=h('label','pw-studio-field');const path=h('select');path.setAttribute('aria-label',pt('Trajetória do projétil','Projectile path'));
 pathLabel.append(h('span','',pt('Trajetória','Path')),path);
 const editTip=h('p','pw-muted',pt('Ajustes afetam a prévia privada. Salve a versão ajustada para reutilizá-la.','Adjustments change the private preview. Save the adjusted version for reuse.'));
 const nameInput=h('input');nameInput.type='text';nameInput.maxLength=70;nameInput.setAttribute('aria-label',pt('Nome do efeito','Effect name'));
 const rename=h('label','pw-studio-field');rename.append(h('span','',pt('Nome da criação','Creation name')),nameInput);
 nameInput.addEventListener('change',()=>{const name=nameInput.value.trim();if(name)adjust({...state.recipe,name});else refresh();});
 const layerEditor=h('details','pw-layer-editor');
 layerEditor.append(h('summary','',pt('Compositor de camadas · criar e editar','Layer composer · build and edit')));
 const layerControls=h('div','pw-layer-controls'),layerPick=h('select');layerPick.setAttribute('aria-label',pt('Camada selecionada','Selected layer'));
 const addLayer=button(pt('＋ Camada','＋ Layer'),()=>addCompositionLayer()),delLayer=button(pt('Remover camada','Remove layer'),()=>removeCompositionLayer());
 const layerActions=h('div','pw-row pw-studio-actions');layerActions.append(addLayer,delLayer);
 const compositionForm=h('div','pw-layer-fields');
 const fields={};
 function layerField(id,captionText,type,values){
   const label=h('label','pw-studio-field');label.append(h('span','',captionText));
   const el=h(type==='select'?'select':'input');if(type==='select'){for(const [value,labelValue] of values)el.append(new Option(labelValue,value));}else{el.type=type;if(type==='number'){el.min=values[0];el.max=values[1];el.step=values[2];}}
   el.setAttribute('aria-label',captionText);label.append(el);compositionForm.append(label);fields[id]=el;
   el.addEventListener('change',()=>editCompositionLayer(id,el));return el;
 }
 layerField('kind',pt('Tipo de animação','Animation type'),'select',StudioLayerKinds.map(k=>[k,caption(phases,k)]));
 layerField('shape',pt('Silhueta','Silhouette'),'select',StudioShapes.map(k=>[k,caption(shapeNames,k)]));
 layerField('anchor',pt('Posição','Placement'),'select',StudioAnchors.map(k=>[k,caption(anchors,k)]));
 layerField('material',pt('Material da camada','Layer material'),'select',[['',pt('Herdar material','Inherit material')],...StudioMaterials.map(k=>[k,caption(materials,k)])]);
 layerField('motion',pt('Movimento','Motion'),'select',StudioMotions.map(k=>[k,caption(paths,k)]));
 layerField('count',pt('Cópias da camada','Layer copies'),'number',[1,12,1]);
 layerField('startMs',pt('Início (ms)','Start (ms)'),'number',[0,5880,10]);
 layerField('endMs',pt('Fim (ms)','End (ms)'),'number',[120,6000,10]);
 layerField('width',pt('Tamanho','Size'),'number',[.25,1.65,.05]);
 layerField('spread',pt('Abertura','Spread'),'number',[.12,1.55,.05]);
 layerField('glow',pt('Brilho','Glow'),'number',[0,1,.05]);
 layerField('trail',pt('Rastro','Trail'),'checkbox');
 layerField('particles',pt('Partículas','Particles'),'checkbox');
 const layerColors=h('div','pw-studio-colors');const localColors=[0,1,2].map(i=>{
  const label=h('label','pw-studio-color'),c=h('input');c.type='color';const text=[pt('Cor da camada','Layer color'),pt('Sombra da camada','Layer shadow'),pt('Núcleo da camada','Layer core')][i];c.setAttribute('aria-label',text);label.append(h('span','',text),c);layerColors.append(label);c.addEventListener('change',()=>editLayerColor(i,c.value));return c;
 });
 const inheritColor=button(pt('Herdar paleta principal','Inherit main palette'),()=>setLayerPalette(null));
 const durationInput=h('input');durationInput.type='number';durationInput.min='600';durationInput.max='6000';durationInput.step='50';durationInput.setAttribute('aria-label',pt('Duração total (ms)','Total duration (ms)'));
 const durationLabel=h('label','pw-studio-field');durationLabel.append(h('span','',pt('Duração total (ms)','Total duration (ms)')),durationInput);
 durationInput.addEventListener('change',()=>resizeComposition(+durationInput.value));
 const formField=h('select');formField.setAttribute('aria-label',pt('Geometria da mira','Target geometry'));for(const f of Object.keys(formLabels))formField.append(new Option(caption(formLabels,f),f));
 const geometryLabel=h('label','pw-studio-field');geometryLabel.append(h('span','',pt('Geometria da mira','Target geometry')),formField);
 formField.addEventListener('change',()=>adjust({...compositionScene(),form:formField.value}));
 layerControls.append(geometryLabel,durationLabel,layerPick,layerActions,compositionForm,layerColors,inheritColor,h('p','pw-muted',pt('Até 9 camadas, 6 s e orçamento visual de 36 elementos. Cada camada pode ter ações, cores e intervalos independentes.','Up to 9 layers, 6 s and a 36-element visual budget. Each layer has independent actions, colors and timing.')));
 layerEditor.append(layerControls);

 shape.addEventListener('change',()=>adjust({...state.recipe,form:shape.value}));
 quantity.addEventListener('change',()=>{
   const ix=controllable(state.recipe);
   if(ix<0)return;
   adjust({...state.recipe,tracks:state.recipe.tracks.map((t,i)=>i===ix?{...t,count:+quantity.value}:t)});
 });
 path.addEventListener('change',()=>{
   const ix=controllable(state.recipe);
   if(ix<0||state.recipe.tracks[ix].kind!=='projectile')return;
   adjust({...state.recipe,tracks:state.recipe.tracks.map((t,i)=>i===ix?{...t,motion:path.value}:t)});
 });
 refine.append(rename,colors,shapeLabel,countLabel,pathLabel,editTip,layerEditor);edit.append(refine);
 const timeline=h('details','pw-studio-timeline');const timelineLabel=h('summary','',pt('Coreografia · fases e duração','Choreography · phases and duration'));const trackList=h('ol','pw-studio-tracks');timeline.append(timelineLabel,trackList);
 previewCard.append(previewHead,plate,scrubRow,title,info,summary,previewActions,edit,timeline);
 const outputCard=h('section','pw-studio-card pw-studio-output');
 outputCard.append(h('h4','pw-studio-name',pt('3. Enviar ou guardar','3. Cast or save')));
 const scopeLabel=h('label','pw-studio-field');
 scopeLabel.append(h('span','',pt('Quem pode ver?','Who can see?')));
 const tools=h('div','pw-row pw-studio-actions');
 const to=h('select');to.setAttribute('aria-label',UI("Quem vai ver o VFX do Estúdio"));to.append(new Option(UI("Só eu"),'local'),new Option(UI("Eu e o mestre"),'gm'),new Option(UI("Mesa"),'table'));
 const use=button(UI("Mirar no mapa"),()=>{if(state.recipe)bridge.cast(compileStudio(state.recipe),to.value);},'btn pw-primary');
 const save=button(UI("Guardar no navegador"),()=>{
   if(!state.recipe)return;
   const key=localRecipeKey(state.recipe);
   const rest=state.saved.filter(recipe=>localRecipeKey(recipe)!==key);
   if(rest.length===state.saved.length&&rest.length>=16&&!window.confirm(pt(
     'Você já tem 16 receitas neste navegador. Substituir a mais antiga pela nova?',
     'You already have 16 recipes in this browser. Replace the oldest with the new one?')))return;
   const next=[state.recipe,...rest].slice(0,16);
   try{localStorage.setItem('fvtt:vfx-studio:'+state.id,JSON.stringify(next));state.saved=next;notice(UI("Receita guardada neste navegador."));savedList();}
   catch{notice(UI("Não consegui salvar neste navegador."));}
 });
 scopeLabel.append(to);tools.append(use,save);outputCard.append(scopeLabel,tools,h('p','pw-muted',pt('A animação não é enviada até confirmar a mira no mapa.','The animation is not sent until you confirm targeting on the map.')));
 const saved=h('select');saved.setAttribute('aria-label',UI("Receitas do Estúdio guardadas"));
 const tokenPanel=h('details','pw-token-favs');
 const tokenHeading=h('summary','',pt('Favoritos do personagem','Character favorites'));
 const tokenCaption=h('p','pw-muted');
 const tokenSaved=h('select');tokenSaved.setAttribute('aria-label',pt('Favoritos do personagem','Character favorites'));
 const tokenStar=button(pt('★ Favoritar neste token','★ Star for this token'),()=>toggleTokenFavorite());
 const tokenRow=h('div','pw-row');tokenRow.append(tokenStar);
 tokenPanel.append(tokenHeading,tokenCaption,tokenSaved,tokenRow);
 const tokenKey='fvtt:studio-character:'+state.id;
 let tokens={};
 try{
   const raw=JSON.parse(localStorage.getItem(tokenKey)||'{}');
   if(raw&&typeof raw==='object')for(const k of Object.keys(raw).slice(0,24)){
     if(!Array.isArray(raw[k])||!/^t:[\w-]{1,80}$/.test(k))continue;
     tokens[k]=raw[k].slice(0,12).flatMap(r=>{try{return [readScene(r)];}catch{return [];}});
   }
 }catch(_){}
 let lastToken=null;
 function tokenPick(){
   const chosen=bridge.favoriteToken?.();
   return chosen&&/^[\w-]{1,80}$/.test(chosen.id)?chosen:null;
 }
 function paintTokenFavs(){
   const token=tokenPick();
   lastToken=token?.id||null;
   const entries=token?tokens['t:'+token.id]||[]:[];
   tokenCaption.textContent=token?
       String(token.name||pt('Token','Token')).slice(0,90)+' · '+pt('Só neste navegador','This browser only'):
       pt('Selecione um token seu no mapa primeiro.','Select a token you control on the map first.');
   tokenSaved.replaceChildren(new Option(pt('Escolher um favorito…','Choose a favorite…'),''));
   for(const [i,r] of entries.entries())tokenSaved.append(new Option(r.name,String(i)));
   tokenSaved.disabled=!entries.length||state.busy;
   const marked=!!state.recipe&&entries.some(x=>x.name===state.recipe.name);
   tokenStar.textContent=marked?pt('Remover dos favoritos do token','Remove token favorite'):pt('★ Favoritar neste token','★ Star for this token');
   tokenStar.setAttribute('aria-pressed',String(marked));
   tokenStar.disabled=!token||!state.recipe||state.pendingIdea||state.busy;
 }
 function toggleTokenFavorite(){
   const token=tokenPick();if(!token||!state.recipe||state.pendingIdea)return;
   const k='t:'+token.id, before=tokens[k]||[];
   const marked=before.find(x=>x.name===state.recipe.name);
   if(!Object.hasOwn(tokens,k)&&Object.keys(tokens).length>=24){notice(pt('Há 24 personagens com favoritos neste navegador. Remova favoritos de um deles.','This browser has favorites for 24 characters. Remove one character’s favorites first.'));return;}
   if(!marked&&before.length>=12){notice(pt('Este token já tem 12 favoritos. Remova um antes de adicionar.','This token already has 12 favorites. Remove one before adding.'));return;}
   const after=marked?before.filter(x=>x.name!==state.recipe.name):[state.recipe,...before];
   const candidate={...tokens};if(after.length)candidate[k]=after;else delete candidate[k];
   try{localStorage.setItem(tokenKey,JSON.stringify(candidate));tokens=candidate;paintTokenFavs();}
   catch(_){notice(pt('Não consegui guardar o favorito neste navegador.','Could not save this favorite in the browser.'));}
 }
 tokenSaved.addEventListener('change',()=>{
   const token=tokenPick();
   if(token?.id!==lastToken){paintTokenFavs();return;}
   const recipe=token&&tokenSaved.value!==''&&tokens['t:'+token.id]?.[Number(tokenSaved.value)];
   if(recipe)setRecipe(recipe,pt('Favorito do personagem','Character favorite'),true);
 });
 const followToken=e=>{
   if(!e.target.closest?.('#stage')||section.closest('[hidden]'))return;
   requestAnimationFrame(()=>{if(section.isConnected&&(tokenPick()?.id||null)!==lastToken)paintTokenFavs();});
 };
 d.addEventListener('pointerup',followToken);

 const feedback=h('p','pw-muted');feedback.role='status';feedback.setAttribute('aria-live','polite');
 const library=h('section','pw-studio-library');
 const libraryTitle=h('h4','pw-studio-name',UI("Meus efeitos e efeitos da mesa"));
 const libraryScope=h('select');libraryScope.setAttribute('aria-label',UI("Tipo de biblioteca de VFX"));
 libraryScope.append(new Option(UI("Da mesa"),'table'),new Option(UI("Minha biblioteca"),'personal'));
 const picker=h('select');picker.setAttribute('aria-label',UI("Efeitos da biblioteca de VFX"));
 const libStatus=h('p','pw-muted');libStatus.role='status';
 const pubNotice=h('p','pw-muted',UI("Só quem está conectado agora recebe a cópia. Ela fica na biblioteca da pessoa; ninguém que entrar depois recebe."));pubNotice.hidden=true;
 const libTools=h('div','pw-row');
 const isMaster=()=>App.state()?.you?.role==='mestre';
 const loadEffect=button(UI("Abrir prévia"),()=>{const e=currentEntry();if(e)setRecipe(e.recipe,UI("Da biblioteca"),true);});
 const saveTable=button(UI("Salvar na mesa"),()=>libraryAction('save',{recipe:state.recipe},UI("Receita salva na mesa.")));
 const publish=button(UI("Publicar para presentes"),()=>{pubNotice.hidden=false;confirmPublish.hidden=false;publish.hidden=true;});
 const confirmPublish=button(UI("Confirmar envio das cópias"),async()=>{
   const e=currentEntry();if(!e)return;
   const r=await libraryAction('publish',{id:e.id});
   if(r)notice(r.alreadyPublished?UI("Esse efeito já foi publicado."):r.granted+' biblioteca(s) receberam o efeito.');
 },'btn pw-primary');
 const remove=button(UI("Excluir desta biblioteca"),async()=>{
   const e=currentEntry();if(!e)return;
   if(!window.confirm(libraryScope.value==='personal'?UI("Excluir só a sua cópia?"):UI("Excluir da mesa? As cópias pessoais não serão apagadas.")))return;
   await libraryAction(libraryScope.value==='personal'?'deleteMine':'deleteTable',{id:e.id},UI("Removido desta biblioteca."));
 });
 libTools.append(loadEffect,saveTable,publish,confirmPublish,remove);
 library.append(libraryTitle,libraryScope,picker,libStatus,libTools,pubNotice);
 outputCard.append(saved,tokenPanel);section.append(header,form,feedback,previewCard,outputCard,library);root.replaceChildren(section);
 let libraries={table:[],personal:[]},libSeq=0,libBusy=false;
 function currentEntry(){return libraries[libraryScope.value].find(e=>e.id===picker.value);}
 function libButtons(){
   const e=currentEntry(), personal=libraryScope.value==='personal', master=isMaster();
   loadEffect.disabled=libBusy||state.busy||!e;
   saveTable.hidden=personal||!master;
   saveTable.disabled=libBusy||!state.recipe||state.busy||state.pendingIdea;
   publish.hidden=personal||!master||!e||!!e.publishedAt;
   publish.disabled=libBusy;
   confirmPublish.hidden=pubNotice.hidden=true;
   remove.hidden=!e||(!personal&&!master);remove.disabled=libBusy;
 }
 function renderLibrary(preferred){
   const prev=preferred||picker.value;
   picker.replaceChildren();
   const items=libraries[libraryScope.value];
   if(!items.length)picker.append(new Option(UI("Nenhum efeito por enquanto"),''));
   for(const e of items)picker.append(new Option(e.recipe.name+(e.publishedAt&&libraryScope.value==='table'?UI(" · publicado"):''),e.id));
   if(items.some(e=>e.id===prev))picker.value=prev;
   libStatus.textContent=libraryScope.value==='table'?
      pt("As criações por texto são salvas na mesa. Reutilize e edite as camadas.","Text creations are saved to the table. Reuse and edit the layers."):
      libraries.account?UI("Cópias ficam na sua conta, até você excluir."):UI("Sem conta, as cópias ficam vinculadas a este navegador.");
   libButtons();
 }
 async function fetchLibrary(preferred){
   const seq=++libSeq;
   try{
     const data=await App.api('studio.library.list',{});
     if(seq!==libSeq||!section.isConnected||key()!==state.id)return;
     libraries={table:data.table,personal:data.personal,account:data.account};renderLibrary(preferred);
   }catch(err){
     if(seq===libSeq&&section.isConnected)libStatus.textContent=err.message||UI("Biblioteca indisponível.");
   }
 }
 async function libraryAction(action,payload,msg){
   if(libBusy)return;
   libBusy=true;libButtons();
   try{
     const result=await App.api('studio.library.'+action,payload);
     if(msg)notice(msg);
     await fetchLibrary(result.entry?.id);
     return result;
   }catch(err){notice(err.message||UI("Não consegui atualizar a biblioteca."));}
   finally{libBusy=false;libButtons();}
 }
 libraryScope.addEventListener('change',()=>renderLibrary());
 picker.addEventListener('change',libButtons);
 const libUpdate=()=>{if(section.isConnected&&!section.closest('[hidden]'))fetchLibrary();};
 window.addEventListener('frontiers:studio-library',libUpdate);
 const offAccount=App.onAccount?.(libUpdate);

 mounted={root,section,key:state.id,raf:0,refreshLibrary(){paintTokenFavs();fetchLibrary();},cleanup(){d.removeEventListener("pointerup",followToken);window.removeEventListener('frontiers:studio-library',libUpdate);offAccount?.();}};
 function notice(s){feedback.textContent=s;feedback.hidden=!s;}
 function savedList(){
  saved.replaceChildren(new Option(UI("Receitas guardadas neste navegador…"),''));
  const names=new Map(), labels=new Map();
  state.saved.forEach(r=>names.set(r.name,(names.get(r.name)||0)+1));
  const variants=state.saved.map(r=>names.get(r.name)>1?r.name+' · '+r.palette[0].toUpperCase():r.name);
  for(const v of variants)labels.set(v,(labels.get(v)||0)+1);
  const counts=new Map();
  for(const [i,v] of variants.entries()){
   const number=(counts.get(v)||0)+1;counts.set(v,number);
   saved.append(new Option(labels.get(v)>1?v+' · '+number:v,String(i)));
  }
  saved.hidden=!state.saved.length;
 }
 saved.addEventListener('change',()=>{if(saved.value!==''&&state.saved[+saved.value])setRecipe(state.saved[+saved.value],'Receita guardada',true);});
 // A quantity is exposed only when that one track maps directly to visible objects.
 function controllable(recipe){
   const indices=recipe.tracks.flatMap((t,i)=>['projectile','lash'].includes(t.kind)?[i]:[]);
   if(indices.length)return indices.length===1?indices[0]:-1;
   if(recipe.tracks.some(t=>['strike','slash','barrier','conjure'].includes(t.kind)))return -1;
   const falls=recipe.tracks.flatMap((t,i)=>t.kind==='shower'?[i]:[]);
   if(falls.length)return falls.length===1?falls[0]:-1;
   const rings=recipe.tracks.flatMap((t,i)=>t.kind==='ring'?[i]:[]);
   return rings.length===1?rings[0]:-1;
 }
 function adjust(candidate){
   if(!state.recipe||state.pendingIdea||state.busy)return;
   try{
      const next=readScene(candidate);state.recipe=next;
      state.source=pt('Ajuste local','Local adjustment');refresh();play(false);
      notice(pt('Prévia ajustada. Guarde esta versão para reutilizá-la.','Preview adjusted. Save this version to use it later.'));
   }catch(err){notice(err.message||pt('Ajuste fora dos limites.','Adjustment exceeds limits.'));refresh();}
 }
 const materialColors={electric:['#74b7ff','#34298f','#f2fcff'],fire:['#ff7947','#9c2527','#fff1ae'],ice:['#86ddff','#2e65be','#f3fdff'],shadow:['#b28de9','#2f1749','#eed9ff'],water:['#55e2de','#18567b','#d9fffb'],spirit:['#c88ef2','#473378','#f7e8ff'],light:['#ffd267','#8a5c26','#fff6cb'],arcane:['#b782ff','#563491','#f4e5ff'],stone:['#cfad85','#523b2e','#ffeccc'],nature:['#7edd82','#285949','#e3ffd6']};
 const lineKinds=new Set(['projectile','lash','strike','slash','barrier','beam','cone']);
 let layerIndex=0;
 const compositionScene=()=>state.recipe.version===2?state.recipe:upgradeScene(state.recipe);
 function compositionTarget(r,t){
   if(lineKinds.has(t.kind)){t.anchor='line';if(!['TIRO','TOQUE','ELO','CONE','MURO'].includes(r.form))r.form=t.kind==='cone'?'CONE':t.kind==='barrier'?'MURO':t.kind==='lash'?'ELO':t.kind==='strike'||t.kind==='slash'?'TOQUE':'TIRO';
    if(t.kind==='strike'&&!['TOQUE','TIRO','ELO'].includes(r.form))r.form='TIRO';
    if(t.kind==='lash'&&!['ELO','TIRO','CONE'].includes(r.form))r.form='ELO';
    if(t.kind==='projectile')r.form='TIRO';
   }else if(t.anchor==='line'&&!['TIRO','TOQUE','ELO','CONE','MURO'].includes(r.form))t.anchor='target';
   if(r.tracks.some(x=>x.anchor==='origin')&&r.tracks.some(x=>x.anchor==='target')&&['EU','FOCO'].includes(r.form))r.form='ELO';
   return r;
 }
 function editCompositionLayer(id,el){
   if(!state.recipe||state.pendingIdea||state.busy)return;
   const r=structuredClone(compositionScene()),t=r.tracks[layerIndex];if(!t)return;
   t[id]=el.type==='checkbox'?el.checked:el.type==='number'?Number(el.value):el.value||null;
   if(id==='material'){t.palette=t.material?materialColors[t.material].slice():null;}
   if(id==='kind'){t.count=Math.min(t.count,['scatter','orbit','glyph','figure'].includes(t.kind)?12:['cone','portal','vortex'].includes(t.kind)?1:5);if(t.shape==='classic'&&['glyph','figure','scatter'].includes(t.kind))t.shape=t.kind==='glyph'?'rune':'star';}
   if(id==='startMs'&&t.endMs<t.startMs+120)t.endMs=Math.min(r.durationMs,t.startMs+120);
   adjust(compositionTarget(r,t));
 }
 function setLayerPalette(palette){if(!state.recipe)return;const r=structuredClone(compositionScene());r.tracks[layerIndex].palette=palette;adjust(r);}
 function editLayerColor(i,value){const r=compositionScene(),palette=(r.tracks[layerIndex].palette||r.palette).slice();palette[i]=value;setLayerPalette(palette);}
 function addCompositionLayer(){
   if(!state.recipe)return;
   const r=structuredClone(compositionScene());if(r.tracks.length>=9)return;
   const old=layerIndex;layerIndex=r.tracks.length;r.tracks.push(newLayer('scatter',{shape:'star',count:4,anchor:'target',startMs:Math.round(r.durationMs*.4),endMs:r.durationMs}));
   try{compositionTarget(r,r.tracks[layerIndex]);readScene(r);adjust(r);}catch(e){layerIndex=old;notice(e.message);}
 }
 function removeCompositionLayer(){
   if(!state.recipe)return;const r=structuredClone(compositionScene());if(r.tracks.length<=1)return;
   r.tracks.splice(layerIndex,1);layerIndex=Math.min(layerIndex,r.tracks.length-1);adjust(r);
 }
 function resizeComposition(ms){
   const r=structuredClone(compositionScene());if(!Number.isFinite(ms)||ms<600||ms>6000){notice(pt('Escolha entre 600 e 6000 ms.','Choose 600 to 6000 ms.'));refresh();return;}
   r.tracks=r.tracks.map(t=>{const startMs=Math.min(ms-120,Math.round(t.startMs*ms/r.durationMs));return {...t,startMs,endMs:Math.min(ms,Math.max(startMs+120,Math.round(t.endMs*ms/r.durationMs)))}});r.durationMs=Math.round(ms);adjust(r);
 }
 layerPick.addEventListener('change',()=>{layerIndex=+layerPick.value;paintComposition();});
 function paintComposition(){
   const r=compositionScene();layerIndex=Math.max(0,Math.min(layerIndex,r.tracks.length-1));
   layerPick.replaceChildren(...r.tracks.map((t,i)=>new Option((i+1)+'. '+caption(phases,t.kind)+(t.shape!=='classic'?' · '+caption(shapeNames,t.shape):''),String(i))));layerPick.value=String(layerIndex);
   durationInput.value=r.durationMs;formField.value=r.form;
   const t=r.tracks[layerIndex],off=state.pendingIdea||state.busy;
   for(const [k,e] of Object.entries(fields)){if(e.type==='checkbox')e.checked=t[k];else e.value=t[k]??'';e.disabled=off;}
   fields.anchor.disabled=off||lineKinds.has(t.kind);
   fields.shape.disabled=off||!['projectile','beam','cone','glyph','vortex','orbit','portal','scatter','figure'].includes(t.kind);
   fields.trail.disabled=off||!['projectile','portal','scatter','orbit'].includes(t.kind);
   fields.particles.disabled=off||['strike','slash','smoke'].includes(t.kind);
   fields.count.disabled=off||['strike','slash','barrier','conjure','cone','portal','vortex'].includes(t.kind);
   fields.motion.disabled=off||['strike','slash','conjure','barrier','shower','impact','smoke','glyph','vortex','portal'].includes(t.kind);
   fields.count.max=['scatter','orbit','glyph','figure'].includes(t.kind)?12:['cone','portal','vortex'].includes(t.kind)?1:5;
   fields.startMs.max=r.durationMs-120;fields.endMs.max=r.durationMs;
   localColors.forEach((e,i)=>{e.value=(t.palette||r.palette)[i];e.disabled=off;});inheritColor.disabled=off||!t.palette;
   layerPick.disabled=durationInput.disabled=formField.disabled=off;addLayer.disabled=off||r.tracks.length>=9;delLayer.disabled=off||r.tracks.length<=1;
 }
 function recipeDetails(){
   const r=state.recipe;empty.hidden=!!r;plate.classList.toggle('has-recipe',!!r);
   title.hidden=info.hidden=summary.hidden=edit.hidden=timeline.hidden=!r;
   scrubRow.hidden=!r;
   if(!r)return;
   nameInput.value=r.name;nameInput.disabled=state.busy||state.pendingIdea;paintComposition();
   const shown=previewScene(r);scrub.max=shown.durationMs-1;if(+scrub.value>=shown.durationMs)scrub.value='0';scrubLabel.textContent=sec(+scrub.value)+' / '+sec(shown.durationMs);
   title.textContent=r.name;info.textContent=r.description;
   canvas.setAttribute('aria-label',pt('Prévia privada da magia: ','Private spell preview: ')+r.name);
   summary.replaceChildren();
   for(const [label,val] of [[pt('Molde','Shape'),caption(formLabels,r.form)],[pt('Material','Material'),caption(materials,r.material)],[pt('Tempo base','Base time'),sec(r.durationMs)],[pt('Resíduo','Residue'),r.tracks.some(t=>t.kind==='smoke')?pt('Incluído','Included'):pt('Sem fumaça','No smoke')]]){
     const item=h('div','pw-studio-chip');item.append(h('span','',label),h('strong','',val));summary.append(item);
   }
   const palette=h('div','pw-studio-palette');for(const c of r.palette){const color=h('span','pw-studio-swatch');color.style.backgroundColor=c;color.title=c;color.setAttribute('aria-label',c);palette.append(color);}summary.append(palette);
   for(const [i,k] of swatches.entries()){k.picker.value=r.palette[i];k.hex.textContent=r.palette[i].toUpperCase();k.picker.disabled=state.pendingIdea||state.busy;}
   // Personal or point auras can interchange without changing the core gesture. Other
   // gestures retain their compatible form, requiring a new prompt to change geometry.
   const auraOnly=r.tracks.some(t=>t.kind==='aura')&&r.tracks.every(t=>['aura','ring','smoke'].includes(t.kind))&&['EU','FOCO'].includes(r.form);
   shape.replaceChildren(...(auraOnly?['EU','FOCO']:[r.form]).map(f=>new Option(caption(formLabels,f),f)));
   shape.value=r.form;shape.disabled=state.pendingIdea||state.busy||!auraOnly;
   const ix=controllable(r);countLabel.hidden=ix<0;pathLabel.hidden=ix<0||r.tracks[ix].kind!=='projectile';
   if(ix>=0){
     const t=r.tracks[ix];quantity.replaceChildren();
     for(let n=1;n<=5;n++){
       try{readScene({...r,tracks:r.tracks.map((item,i)=>i===ix?{...item,count:n}:item)});quantity.append(new Option(String(n),String(n)));}catch(_){}
     }
     quantity.value=String(t.count);quantity.disabled=state.pendingIdea||state.busy;
     countLabel.firstChild.textContent=t.kind==='lash'?pt('Chicotes','Whips'):t.kind==='shower'?pt('Fragmentos','Fragments'):t.kind==='ring'?pt('Anéis','Rings'):pt('Projéteis','Projectiles');
     if(t.kind==='projectile'){
       path.replaceChildren(...Object.keys(paths).map(k=>new Option(caption(paths,k),k)));
       path.value=t.motion;path.disabled=state.pendingIdea||state.busy;
     }
   }
   trackList.replaceChildren();
   for(const t of r.tracks){
     const item=h('li','pw-studio-track'),label=h('div','pw-studio-track-label');
     label.append(h('b','',caption(phases,t.kind)+(t.count>1?(' · ×'+t.count):'')+(t.kind==='projectile'?' · '+caption(paths,t.motion):'')),h('span','',sec(t.startMs)+' – '+sec(t.endMs)));
     const rail=h('div','pw-studio-track-rail'),bar=h('span','');bar.style.left=(100*t.startMs/r.durationMs).toFixed(2)+'%';bar.style.width=(100*(t.endMs-t.startMs)/r.durationMs).toFixed(2)+'%';
     rail.append(bar);item.append(label,rail);trackList.append(item);
   }
   timelineLabel.textContent=pt('Coreografia','Choreography')+' · '+r.tracks.length+' '+pt('camadas','layers')+' · '+sec(r.durationMs);
 }
 const stillAt=r=>{
   // Freeze a meaningful action rather than a blank frame after fade-out.
   const t=r.tracks.find(a=>a.kind==='projectile'||a.kind==='lash'||a.kind==='strike'||a.kind==='slash')||r.tracks.find(a=>a.kind!=='smoke')||r.tracks[0];
   return Math.round(t.startMs+(t.endMs-t.startMs)*.48);
 };
 let previewRunning=false;
 function play(withSound=false){
  if(!state.recipe||mounted?.section!==section)return;
  const shown=previewScene(state.recipe),start=performance.now();cancelAnimationFrame(mounted.raf);
  const q=()=>bridge.quality?.();
  // This sound is intentionally only triggered by explicit local controls.
  if(withSound)previewSound(state.recipe);
  if(reduced.matches){previewRunning=false;progress.value=1;scrub.value=stillAt(shown);scrubLabel.textContent=sec(+scrub.value)+' / '+sec(shown.durationMs);fixture(canvas,shown,stillAt(shown),q());return;}
  previewRunning=true;progress.value=0;
  const animate=at=>{
   if(!section.isConnected||section.closest('[hidden]')||mounted?.section!==section){previewRunning=false;return;}
   const t=at-start;
   progress.value=Math.min(1,t/shown.durationMs);scrub.value=Math.min(shown.durationMs-1,Math.round(t));scrubLabel.textContent=sec(+scrub.value)+' / '+sec(shown.durationMs);
   fixture(canvas,shown,t<shown.durationMs?t:stillAt(shown),q());
   if(t<shown.durationMs)mounted.raf=requestAnimationFrame(animate);
   else previewRunning=false;
  };
  mounted.raf=requestAnimationFrame(animate);
 }
 function refresh(){
   use.disabled=save.disabled=!state.recipe||state.busy||state.pendingIdea;
   replay.disabled=!state.recipe;listen.disabled=!state.recipe||!audio?.get().enabled;
   recipeDetails();plate.classList.toggle('pw-studio-stale',state.pendingIdea);
   if(state.source&&state.recipe)title.title=state.source;
   savedList();libButtons();paintTokenFavs();
 }
 function setRecipe(r,label,animate){
   try{state.recipe=readScene(r);state.source=label;state.pendingIdea=false;layerIndex=0;refresh();
    if(animate)play(false);else {const shown=previewScene(state.recipe);fixture(canvas,shown,stillAt(shown),bridge.quality?.());}
   }catch(e){notice(e.message);}
 }
 function availability(){
  const a=state.availability;
  gen.disabled=!a?.localAvailable||state.busy;
  example.disabled=state.busy;
  saved.disabled=tokenSaved.disabled=state.busy;
  presets.querySelectorAll('button').forEach(b=>{b.disabled=state.busy;});
  use.disabled=!state.recipe||state.busy||state.pendingIdea;
  gen.textContent=state.busy?pt('Compondo…','Composing…'):pt('Compor VFX','Compose VFX');
  if(a){
   modeTitle.textContent=a.localAvailable?pt('Compositor procedural','Procedural composer'):pt('Criação indisponível','Creation unavailable');
   cap.textContent=a.localAvailable?pt('O motor monta formas, trajetórias e fases independentes a partir da descrição. Sem chave ou envio a uma IA externa. Use o compositor para detalhes que ainda não são reconhecidos pelo texto.','The engine assembles independent geometry, paths and phases from your description. No API key or external AI. Use the composer for details not yet recognized from text.'):!a.verified?UI("Entre novamente na mesa para confirmar sua sessão. Você ainda pode ver a prévia do exemplo."):pt('A criação por texto está indisponível. Ainda é possível compor manualmente.','Text creation is unavailable. Manual composition still works.');
  }
 }
 const updateCount=()=>{chars.textContent=input.value.length+' / 900';};
 input.addEventListener('input',()=>{
   state.idea=input.value;updateCount();
   if(state.recipe){state.pendingIdea=true;refresh();notice(UI("A prévia abaixo é do efeito anterior. Crie de novo antes de mirar."));}
   else notice('');
 });
 form.addEventListener('submit',async e=>{
   e.preventDefault();if(state.busy||!state.availability?.localAvailable)return;
   const idea=input.value.trim();if(idea.length<5){notice(UI('Escreva o que a magia faz.'));input.focus();return;}
   state.busy=true;availability();notice(UI("Criando a coreografia…"));
   try{
     const result=await App.api('studio.create',{idea});
     if(key()!==state.id||!section.isConnected||mounted?.section!==section)return;
     if(input.value.trim()!==idea){
       notice(UI("A receita anterior foi guardada, mas o texto mudou. Crie de novo para atualizar a prévia."));
       return;
     }
     setRecipe(result.recipe,pt('Composição original de camadas','Original layer composition'),true);notice(UI("Receita guardada na mesa. A animação só vai ao mapa quando você decidir."));
     if(result.entry){libraryScope.value='table';await fetchLibrary(result.entry.id);}
   }catch(err){notice(UI(err.message)||UI("Não consegui gerar agora."));if(err.data?.code==='studio_needs_details'||err.status===422)promptGuide.open=true;}
   finally{state.busy=false;availability();if(mounted?.section===section&&section.isConnected)refresh();}
 });
 updateCount();notice('');availability();refresh();fetchLibrary();const initial=previewScene(state.recipe);fixture(canvas,initial,initial?stillAt(initial):0,bridge.quality?.());
 const redraw=()=>{if(!previewRunning&&section.isConnected&&!section.closest('[hidden]')){const r=previewScene(state.recipe);fixture(canvas,r,r?stillAt(r):0,bridge.quality?.());}};
 if(typeof ResizeObserver==='function'){
   const observer=new ResizeObserver(redraw);observer.observe(canvas);
   const before=mounted.cleanup;mounted.cleanup=()=>{observer.disconnect();before();};
 }
 App.api('studio.availability',{}).then(a=>{state.availability=a;if(mounted?.section===section)availability();}).catch(()=>{state.availability={available:false,verified:true};if(mounted?.section===section)availability();});
}
window.FrontiersVfxStudio={mount,compile:compileStudio,fitCastToBoard,draw:drawStudio,refresh(){mounted?.refreshLibrary?.();}};
