import {doubleWhip,StudioId,Forms,readScene,fitCastToBoard} from './estudio-cena.mjs?v=93';
import {drawStudio} from './estudio-render.mjs?v=93';
import './estudio-punho.js';
const d=document;
const UI=s=>window.FrontiersIdioma?.t(s)||s;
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
 return {id:StudioId,powerId:'ESTUDIO',name:r.name,form:r.form,times:[0,r.durationMs,0],colors:r.palette,studio:r,canHold:false};
}
// The preview uses three grid cells. The map replaces this with the actual origin and target.
const previewScene=recipe=>recipe?fitCastToBoard(recipe,{x:0,y:0},{x:3,y:0},1):null;
function fixture(canvas,recipe,t,quality){
 const rect=canvas.getBoundingClientRect(),w=rect.width||330,h=rect.height||124,px=Math.min(devicePixelRatio||1,1.5),c=canvas.getContext('2d');
 if(canvas.width!==Math.round(w*px)||canvas.height!==Math.round(h*px)){canvas.width=Math.round(w*px);canvas.height=Math.round(h*px);}
 c.setTransform(px,0,0,px,0,0);c.clearRect(0,0,w,h);
 const a={x:w*.24,y:h*.57},b={x:w*.75,y:h*.47};
 c.save();
 c.strokeStyle='#decbf95c';c.fillStyle='#241830';c.lineWidth=1;
 for(const p of [a,b]){c.beginPath();c.arc(p.x,p.y,9,0,Math.PI*2);c.fill();c.stroke();}
 if(recipe){
   drawStudio(c,recipe,{points:recipe.form==='EU'?[a]:recipe.form==='FOCO'?[b]:[a,b],radius:Math.min(h*.47,62),elapsed:t,quality:quality||(mobile.matches?'normal':'high'),alpha:1,reduced:reduced.matches});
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
 header.append(h('span','pw-studio-kicker',UI("FRONTIERS • ESTÚDIO VFX")),h('h3','', UI("Descreva a magia. Veja no mapa.")),h('p','pw-muted',UI("A direção cinematográfica já está no Estúdio. Você só precisa dizer o que acontece.")));
 const form=h('form','pw-studio-form');
 const input=h('textarea');input.rows=3;input.maxLength=900;input.placeholder=UI("Ex.: Minha arma espectral dispara três projéteis azuis no inimigo e solta faíscas no impacto.");input.value=state.idea;input.setAttribute('aria-label',UI("Descreva seu VFX"));
 const actions=h('div','pw-row');
 const gen=h('button','btn pw-primary',UI("Criar efeito"));gen.type='submit';gen.disabled=true;
 const example=button(UI("Testar dois chicotes"),()=>setRecipe(doubleWhip,UI("Exemplo pronto · não usa IA"),true));
 const promptGuide=h('details','pw-prompt-guide');
 promptGuide.append(h('summary','',UI("Como descrever o efeito")));
 promptGuide.append(h('p','pw-muted',UI("1. Diga a ação: dispara, soca, corta, cria um escudo ou faz cair uma chuva.")));
 promptGuide.append(h('p','pw-muted',UI("2. Diga o elemento, a quantidade e, se quiser, a cor. Ex.: três projéteis elétricos azuis.")));
 promptGuide.append(h('p','pw-muted',UI("3. Diga onde termina e com qual detalhe: acerta um alvo, explode num ponto ou forma uma aura. Ex.: estilhaços no impacto, sem fumaça.")));
 promptGuide.append(h('p','pw-muted',UI("Origem e alvo você marca em Mirar no mapa. Não precisa informar quantas casas: o Estúdio calcula o percurso.")));
 const presets=h('div','pw-row pw-prompt-examples');presets.setAttribute('aria-label',UI("Exemplos de pedidos"));
 for(const [label,text] of [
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
 actions.append(gen,example);form.append(mode,input,actions,promptGuide);
 const plate=h('div','pw-plate pw-studio-plate'),canvas=h('canvas');canvas.setAttribute('aria-label',UI("Prévia privada da magia"));
 const replay=button(UI("Repetir prévia privada"),()=>play());replay.disabled=!state.recipe;
 plate.append(canvas,replay);
 const title=h('h4','pw-studio-name',UI("Prévia privada"));
 const info=h('p','pw-muted',UI("A prévia aparece aqui e não é enviada pra ninguém."));
 const tools=h('div','pw-row');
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
 tools.append(to,use,save);
 const saved=h('select');saved.setAttribute('aria-label',UI("Receitas do Estúdio guardadas"));
 const english=()=>window.FrontiersIdioma?.lang?.()==='en';
 const pt=(a,b)=>english()?b:a;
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
   tokenSaved.disabled=!entries.length;
   const marked=!!state.recipe&&entries.some(x=>x.name===state.recipe.name);
   tokenStar.textContent=marked?pt('Remover dos favoritos do token','Remove token favorite'):pt('★ Favoritar neste token','★ Star for this token');
   tokenStar.setAttribute('aria-pressed',String(marked));
   tokenStar.disabled=!token||!state.recipe||state.pendingIdea;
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
 section.append(header,form,title,plate,info,tools,saved,tokenPanel,library,feedback);root.replaceChildren(section);
 let libraries={table:[],personal:[]},libSeq=0,libBusy=false;
 function currentEntry(){return libraries[libraryScope.value].find(e=>e.id===picker.value);}
 function libButtons(){
   const e=currentEntry(), personal=libraryScope.value==='personal', master=isMaster();
   loadEffect.disabled=libBusy||!e;
   saveTable.hidden=personal||!master;
   saveTable.disabled=libBusy||!state.recipe;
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
      UI("Pedidos gerados são salvos na mesa. Reutilizar não chama a IA."):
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
 function notice(s){feedback.textContent=s;}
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
 function play(){
  if(!state.recipe||mounted?.section!==section)return;
  const shown=previewScene(state.recipe),start=performance.now();cancelAnimationFrame(mounted.raf);
  if(reduced.matches){fixture(canvas,shown,shown.durationMs*.51,bridge.quality?.());return;}
  const animate=at=>{
   if(!section.isConnected||section.closest('[hidden]')||mounted?.section!==section)return;
   const t=at-start;
   fixture(canvas,shown,t<shown.durationMs?t:shown.tracks.some(x=>x.kind==='conjure')?460:shown.durationMs*.53,bridge.quality?.());
   if(t<shown.durationMs)mounted.raf=requestAnimationFrame(animate);
  };
  mounted.raf=requestAnimationFrame(animate);
 }
 function refresh(){
   use.disabled=!state.recipe||state.busy||state.pendingIdea;
   save.disabled=replay.disabled=!state.recipe;
   if(state.recipe){title.textContent=state.recipe.name;info.textContent=UI('Só neste painel. Para compartilhar, confirme a mira no mapa.')+' · '+state.source+' · '+Forms[state.recipe.form]+' · '+state.recipe.description;}
   savedList();libButtons();paintTokenFavs();
 }
 function setRecipe(r,label,animate){
   try{state.recipe=readScene(r);state.source=label;state.pendingIdea=false;refresh();
    if(animate)play();else {const shown=previewScene(state.recipe);fixture(canvas,shown,shown.durationMs*.51,bridge.quality?.());}
   }catch(e){notice(e.message);}
 }
 function availability(){
  const a=state.availability;
  gen.disabled=(!a?.available&&!a?.localAvailable)||state.busy;
  use.disabled=!state.recipe||state.busy||state.pendingIdea;
  gen.textContent=a?.available?UI("Criar com IA"):UI("Criar efeito");
  if(a){
   modeTitle.textContent=a.available?UI("Criar com IA"):a.localAvailable?UI("Modo rápido"):pt('Criação indisponível','Creation unavailable');
   cap.textContent=a.available?UI("A IA recebe só a descrição. A animação fica na prévia até você enviar."):!a.verified?UI("Entre novamente na mesa para confirmar sua sessão. Você ainda pode ver a prévia do exemplo."):a.localAvailable?pt('Descreva o gesto e o elemento. O Estúdio monta a animação com modelos prontos, sem IA e sem chave. Use “Testar dois chicotes” para ver uma prévia sem enviar à mesa.','Describe the motion and element. The Studio builds the animation from templates, with no AI or key. Choose “Test two whips” to preview it without sending it to the table.'):pt('Você ainda pode testar o exemplo em uma prévia privada.','You can still try the example in a private preview.');
  }
 }
 input.addEventListener('input',()=>{
   state.idea=input.value;
   if(state.recipe){state.pendingIdea=true;use.disabled=true;paintTokenFavs();notice(UI("A prévia abaixo é do efeito anterior. Crie de novo antes de mirar."));}
   else notice('');
 });
 form.addEventListener('submit',async e=>{
   e.preventDefault();if(state.busy||!state.availability?.available&&!state.availability?.localAvailable)return;
   const idea=input.value.trim();if(idea.length<5){notice(UI('Escreva o que a magia faz.'));input.focus();return;}
   state.busy=true;availability();notice(UI("Criando a coreografia…"));
   try{
     const result=await App.api(state.availability.available?'studio.generate':'studio.create',{idea});
     if(key()!==state.id)return;
     if(input.value.trim()!==idea){
       notice(UI("A receita anterior foi guardada, mas o texto mudou. Crie de novo para atualizar a prévia."));
       return;
     }
     setRecipe(result.recipe,result.local?UI("Criado no modo rápido"):UI('Gerado pela IA'),true);notice(UI("Receita guardada na mesa. A animação só vai ao mapa quando você decidir."));
     if(result.entry){libraryScope.value='table';await fetchLibrary(result.entry.id);}
   }catch(err){notice(UI(err.message)||UI("Não consegui gerar agora."));if(err.data?.code==='studio_needs_details'||err.status===422)promptGuide.open=true;}
   finally{state.busy=false;availability();}
 });
 availability();refresh();fetchLibrary();const initial=previewScene(state.recipe);fixture(canvas,initial,initial?initial.durationMs*.51:0,bridge.quality?.());
 App.api('studio.availability',{}).then(a=>{state.availability=a;availability();}).catch(()=>{state.availability={available:false,verified:true};availability();});
}
window.FrontiersVfxStudio={mount,compile:compileStudio,fitCastToBoard,draw:drawStudio,refresh(){mounted?.refreshLibrary?.();}};
