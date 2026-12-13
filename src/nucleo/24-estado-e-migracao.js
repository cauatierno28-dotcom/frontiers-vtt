/* ============================================================
   NÚCLEO PRÓPRIO (Frente 7) — substitui o bundle compilado.
   Estado no MESMO formato das campanhas antigas
   (frontiers-amigos-completo-v2): cenas com cols/rows, tokens
   em coordenadas de grade, log, initiative, boardCards,
   quests, handouts, trackers e frontiers (segredos do mestre).
   Normalizar completa o que falta e preserva o resto.
   ============================================================ */

/* ---------- parte pura (testável sem navegador) ---------- */
/*PURE-BEGIN*/
function coreUid(p){return (p||'id')+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9)}
function coreCode(){var abc='ABCDEFGHJKMNPQRSTUVWXYZ23456789',out='';for(var i=0;i<6;i++)out+=abc[Math.floor(Math.random()*abc.length)];return out}
function coreSheet(partial){
  var base={className:'',level:1,attrs:{for:10,des:10,con:10,int:10,sab:10,car:10},speed:9,
    inspiration:false,attacks:[],fields:[],templateName:'',accent:''};
  var s=Object.assign({},base,partial||{});
  s.attrs=Object.assign({},base.attrs,(partial&&partial.attrs)||{});
  if(!Array.isArray(s.attacks))s.attacks=[];
  if(!Array.isArray(s.fields))s.fields=[];
  return s;
}
function coreToken(partial){
  var t=Object.assign({id:coreUid('token'),name:'Peça',kind:'npc',x:2,y:2,size:1,color:'#3e9bdc',
    icon:'user',image:null,hp:40,maxHp:40,san:0,maxSan:0,frame:'classic',ac:4,hidden:false,
    locked:false,conditions:[],aura:0,light:0,notes:'',sheet:null,tempHp:0,perigo:0,
    estavel:false,rd:0,defesa:4,ownerId:'',claimable:true,characterId:''},partial||{});
  if(!Array.isArray(t.conditions))t.conditions=[];
  if(t.sheet)t.sheet=coreSheet(t.sheet);
  t.x=Number(t.x)||0;t.y=Number(t.y)||0;
  return t;
}
function coreScene(partial){
  var sc=Object.assign({id:coreUid('cena'),name:'Cena 1',theme:'dungeon',mapUrl:null,cols:24,rows:16,
    grid:'square',gridOpacity:0.35,snap:true,fogEnabled:false,tokens:[],drawings:[],fogShapes:[],
    walls:[],scaleMeters:1,secret:false},partial||{});
  sc.cols=Math.max(2,Math.min(80,Number(sc.cols)||24));
  sc.rows=Math.max(2,Math.min(80,Number(sc.rows)||16));
  sc.tokens=(Array.isArray(sc.tokens)?sc.tokens:[]).map(coreToken);
  if(!Array.isArray(sc.drawings))sc.drawings=[];
  if(!Array.isArray(sc.fogShapes))sc.fogShapes=[];
  if(!Array.isArray(sc.walls))sc.walls=[];
  return sc;
}
function coreFrontiers(liveSceneId){
  return{liveSceneId:liveSceneId||'',boardHidden:false,boardHiddenAt:0,paused:false,objective:'',
    gmNotes:'',nextSession:'',places:[],articles:[],clues:[],clueLinks:[],journal:[],clocks:[],
    demo:null,pendingAction:null,pendingActions:[],encounters:[],memberRoles:{},bannedIds:[],
    inviteRevoked:false,atlasImage:null};
}
function coreState(partial,name){
  var t=partial&&typeof partial==='object'?partial:{};
  var scenes=(Array.isArray(t.scenes)?t.scenes:[]).map(coreScene);
  if(!scenes.length)scenes=[coreScene({name:'Cena 1'})];
  var active=scenes.some(function(s){return s.id===t.activeSceneId})?t.activeSceneId:scenes[0].id;
  var fr=Object.assign(coreFrontiers(active),t.frontiers||{});
  if(!scenes.some(function(s){return s.id===fr.liveSceneId}))fr.liveSceneId=active;
  ['places','articles','clues','clueLinks','journal','clocks','pendingActions','encounters'].forEach(function(k){
    if(!Array.isArray(fr[k]))fr[k]=[];
  });
  var st=Object.assign({},t,{
    name:t.name||name||'Mesa Frontiers',system:t.system||'livre',scenes:scenes,activeSceneId:active,
    frontiers:fr,
    initiative:Object.assign({entries:[],turn:0,round:1,active:false},t.initiative||{}),
    log:Array.isArray(t.log)?t.log:[],pings:[],quests:Array.isArray(t.quests)?t.quests:[],
    handouts:Array.isArray(t.handouts)?t.handouts:[],trackers:Array.isArray(t.trackers)?t.trackers:[],
    notes:Array.isArray(t.notes)?t.notes:[],boardCards:Array.isArray(t.boardCards)?t.boardCards:[],
    macros:Array.isArray(t.macros)?t.macros:[],sheetTemplates:Array.isArray(t.sheetTemplates)?t.sheetTemplates:[],
    worldClock:Object.assign({day:1,hour:19,minute:0},t.worldClock||{}),
    appearance:Object.assign({theme:'frontiers',accent:'#b87333',tokenFrame:'ring'},t.appearance||{}),
    weather:Object.assign({type:'none',intensity:2},t.weather||{}),
    music:Object.assign({track:'',playing:false},t.music||{}),
    darkness:typeof t.darkness==='number'?t.darkness:0.55,mode:'map'
  });
  if(!Array.isArray(st.initiative.entries))st.initiative.entries=[];
  return st;
}
function coreCampaign(partial){
  var c=partial&&typeof partial==='object'?partial:{};
  var state=coreState(c.state||c,c.name);
  return Object.assign({},c,{
    id:c.id||coreUid('mesa'),name:c.name||state.name,code:String(c.code||coreCode()).toUpperCase(),
    createdAt:c.createdAt||Date.now(),updatedAt:c.updatedAt||Date.now(),
    deletedAt:c.deletedAt||null,state:state
  });
}
/* Importação dos formatos antigos -> campanha nova (nunca apaga a atual) */
function coreMigrateImport(data){
  if(!data||typeof data!=='object')return null;
  var raw=data.state&&typeof data.state==='object'?data.state:data;
  if(Array.isArray(raw.scenes)){
    return coreCampaign({name:data.name||raw.name||'Campanha importada',state:raw});
  }
  if(Array.isArray(raw.actors)){
    var tokens=raw.actors.map(function(a,i){
      return coreToken(Object.assign({},a,{x:2+(i%8),y:2+Math.floor(i/8),
        sheet:a&&a.sheet?a.sheet:coreSheet({})}));
    });
    return coreCampaign({name:raw.name||'Campanha importada (formato antigo)',
      state:{name:raw.name||'Campanha importada',scenes:[coreScene({name:'Cena 1',tokens:tokens})]}});
  }
  if(Array.isArray(raw.tokens)&&typeof raw.campaign==='string'){
    return coreCampaign({name:raw.campaign,
      state:{name:raw.campaign,scenes:[coreScene({name:'Cena 1',tokens:raw.tokens.map(coreToken)})]}});
  }
  return null;
}
/* O que o jogador/espectador pode receber do núcleo. O resto nem viaja. */
function coreFilterForGuest(state,playerId){
  var st=coreState(JSON.parse(JSON.stringify(state||{})));
  var liveId=st.frontiers.liveSceneId;
  st.scenes=st.scenes.filter(function(sc){return sc.id===liveId&&!sc.secret}).map(function(sc){
    sc.tokens=sc.tokens.filter(function(t){return !t.hidden}).map(function(t){
      if(t.ownerId!==playerId){var c=Object.assign({},t);delete c.notes;if(c.sheet&&t.kind!=='heroi')c.sheet=null;return c}
      return t;
    });
    return sc;
  });
  st.activeSceneId=liveId;
  st.log=st.log.filter(function(m){
    return m&&(m.visibility!=='mestre'||m.authorId===playerId);
  }).slice(-120);
  st.boardCards=st.boardCards.filter(function(c){return c&&c.revealed!==false});
  st.handouts=st.handouts.filter(function(h){return h&&(h.revealed||h.audience==='todos'||h.audience===playerId)});
  st.notes=[];
  var fr=st.frontiers;
  fr.gmNotes='';fr.pendingAction=null;fr.pendingActions=[];fr.encounters=[];fr.memberRoles={};
  fr.places=fr.places.filter(function(p){return p&&!p.secret});
  fr.articles=fr.articles.filter(function(a){return a&&!a.secret});
  fr.clues=fr.clues.filter(function(c){return c&&c.revealed}).map(function(c){
    var x=Object.assign({},c);delete x.secretNote;return x;
  });
  fr.journal=fr.journal.filter(function(j){return j&&j.public!==false});
  return st;
}
function coreDemoCampaign(){
  function hero(name,x,y,color,icon,hp,rd,defesa,characterId){
    return coreToken({name:name,kind:'heroi',claimable:true,characterId:characterId,x:x,y:y,color:color,
      icon:icon,hp:hp,maxHp:hp,rd:rd,defesa:defesa,light:3,
      sheet:coreSheet({className:name,level:1,templateName:'Personagem livre'})});
  }
  var porto=coreScene({name:'Porto — chegada',theme:'forest',mapUrl:'assets/art/map-porto.webp',
    cols:16,rows:10,gridOpacity:0.3,tokens:[
      hero('Guerreiro',2,6,'#e5484d','portrait:barbaro',46,5,6,'demo-guerreiro'),
      hero('Mecânica',3,7,'#3e9bdc','portrait:ladina',40,1,5,'demo-mecanica')]});
  var galeria=coreScene({name:'Galeria — casa das bombas',theme:'dungeon',
    mapUrl:'assets/art/map-masmorra.webp',cols:8,rows:5,gridOpacity:0.45,tokens:[
      hero('Guerreiro',0,1,'#e5484d','portrait:barbaro',46,5,6,'demo-guerreiro'),
      hero('Mecânica',0,3,'#3e9bdc','portrait:ladina',40,1,5,'demo-mecanica'),
      coreToken({name:'Vigia',kind:'npc',claimable:false,x:4,y:2,color:'#e8b64c',icon:'portrait:orc',hp:30,maxHp:30,rd:3,defesa:8,light:2}),
      coreToken({name:'Operária',kind:'npc',claimable:false,x:6,y:2,color:'#46a758',icon:'portrait:cleriga',hp:0,maxHp:24,estavel:true,conditions:['inconsciente']}),
      coreToken({name:'Volante',kind:'objeto',claimable:false,x:3,y:0,color:'#b87333',icon:'gem',hp:0,maxHp:0,locked:true,
        notes:'Ação principal junto ao volante impede a descarga.'})],
    drawings:[
      {id:coreUid('desenho'),kind:'rect',points:[],x:0,y:2,x2:1,y2:3,color:'#46a758',width:3,filled:true},
      {id:coreUid('desenho'),kind:'rect',points:[],x:4,y:0,x2:8,y2:5,color:'#e5484d',width:2,filled:true}],
    walls:[
      {id:coreUid('parede'),x:0,y:0,x2:8,y2:0,kind:'parede',open:false},
      {id:coreUid('parede'),x:0,y:5,x2:8,y2:5,kind:'parede',open:false},
      {id:coreUid('parede'),x:8,y:0,x2:8,y2:5,kind:'parede',open:false}]});
  var state=coreState({name:'A casa das bombas (demonstração)',system:'livre',
    scenes:[porto,galeria],activeSceneId:porto.id,darkness:0.55,
    weather:{type:'chuva',intensity:1},
    log:[{id:coreUid('msg'),kind:'system',author:'Mesa',color:'#b87333',at:Date.now(),
      text:'Demonstração “A casa das bombas”: o grupo chegou ao porto. Objetivo: retirar a operária.',
      visibility:'publica'}],
    quests:[{id:coreUid('missao'),title:'Retirar a operária da casa das bombas',done:false}],
    boardCards:[{id:coreUid('cartao'),title:'Objetivo',text:'Retirar a operária antes da descarga.',revealed:true}]});
  state.frontiers.liveSceneId=porto.id;
  state.frontiers.objective='Retirar a operária da casa das bombas antes da descarga.';
  state.frontiers.gmNotes='Revele uma pista por vez. A descarga só pode ser resolvida uma vez.';
  state.frontiers.clocks=[{id:coreUid('relogio'),label:'Descarga da galeria',segments:3,filled:0}];
  state.frontiers.demo={active:true,stage:'chegada'};
  return coreCampaign({name:state.name,state:state});
}
/*PURE-END*/

/* ---------- armazenamento local (mesmas chaves de sempre) ---------- */
var CORE_LS='frontiers-amigos-completo-v2';
var CORE={campaign:null,guest:false,guestCode:'',panel:'',selectedTokenId:'',tool:'mover',
  cam:{x:0,y:0,z:1},saveTimer:null,lastSavedAt:0,dirty:false,waiting:false};
function coreStore(){
  try{
    var d=JSON.parse(localStorage.getItem(CORE_LS)||'null');
    if(d&&Array.isArray(d.campaigns))return d;
  }catch(e){}
  return{campaigns:[],knownRemote:[]};
}
function coreStoreSave(store){
  try{localStorage.setItem(CORE_LS,JSON.stringify(store));return true}catch(e){return false}
}
function coreGmKeys(){
  try{return JSON.parse(localStorage.getItem('vtt-gmkeys')||'{}')}catch(e){return{}}
}
function coreIsGm(){
  return !!(CORE.campaign&&!CORE.guest&&coreGmKeys()[CORE.campaign.id]);
}
function coreSceneNow(){
  if(!CORE.campaign)return null;
  var st=CORE.campaign.state;
  var id=coreIsGm()?st.activeSceneId:st.frontiers.liveSceneId;
  return st.scenes.filter(function(s){return s.id===id})[0]||st.scenes[0]||null;
}
function corePersist(){
  if(!CORE.campaign||CORE.guest)return;
  CORE.campaign.updatedAt=Date.now();
  var store=coreStore();
  var i=store.campaigns.findIndex(function(c){return c.id===CORE.campaign.id});
  var copy=JSON.parse(JSON.stringify(CORE.campaign));
  if(i>=0)store.campaigns[i]=copy;else store.campaigns.unshift(copy);
  if(coreStoreSave(store)){
    CORE.lastSavedAt=Date.now();CORE.dirty=false;
    try{localStorage.setItem('vtt-last-campaign',CORE.campaign.id)}catch(e){}
  }else{
    toast('Não consegui salvar neste aparelho (armazenamento cheio). Exporte o backup em Mais.');
  }
  coreRenderSaveBits();
}
function coreChanged(){
  CORE.dirty=true;coreRenderSaveBits();
  clearTimeout(CORE.saveTimer);
  CORE.saveTimer=setTimeout(function(){
    corePersist();
    if(coreIsGm()){
      if(typeof cloudPushState==='function')cloudPushState();
      coreSyncBegin();
      coreBroadcast();
    }
  },450);
}
/* ============================================================
   SALVO: APARELHO ≠ SERVIDOR (Frente 12)
   Três verdades separadas, sem inventar confirmação:
   - "Salvo neste aparelho"  -> localStorage gravou (corePersist);
   - "Sincronizando…"        -> envio ao servidor em andamento;
   - "Confirmado no servidor"-> a revisão do servidor avançou
     depois do nosso envio (CLOUD.stateRevision, sinal que o
     servidor já expõe na resposta do PUT e nos eventos).
   Se a revisão não avançar na janela, vira pendência visível
   com "Tentar novamente" — nada de falha esperando outra
   alteração em silêncio. Sem nuvem, só existe o aparelho.
   ============================================================ */
var CORE_SYNC={phase:'aparelho',revision:0,baseRevision:0,timer:null,deadline:0};
function coreCloudGm(){
  return typeof CLOUD!=='undefined'&&!!CLOUD&&CLOUD.on&&CLOUD.role==='mestre'&&coreIsGm();
}
function coreSyncBegin(){
  if(!coreCloudGm()){if(CORE_SYNC.phase!=='confirmado')CORE_SYNC.phase='aparelho';coreRenderSaveBits();return}
  CORE_SYNC.phase='sincronizando';
  CORE_SYNC.baseRevision=CLOUD.stateRevision||0;
  CORE_SYNC.deadline=Date.now()+9000;
  clearTimeout(CORE_SYNC.timer);
  CORE_SYNC.timer=setTimeout(coreSyncCheck,700);
  coreRenderSaveBits();
}
function coreSyncCheck(){
  if(CORE_SYNC.phase!=='sincronizando')return;
  var rev=(typeof CLOUD!=='undefined'&&CLOUD.stateRevision)||0;
  if(rev>CORE_SYNC.baseRevision){
    CORE_SYNC.phase='confirmado';CORE_SYNC.revision=rev;coreRenderSaveBits();return;
  }
  if(Date.now()>=CORE_SYNC.deadline||!coreCloudGm()){
    CORE_SYNC.phase='pendente';coreRenderSaveBits();return;
  }
  CORE_SYNC.timer=setTimeout(coreSyncCheck,700);
}
function coreSyncRetry(){
  corePersist();
  if(typeof cloudPushState==='function')cloudPushState();
  coreSyncBegin();
  toast('Tentando sincronizar com o servidor de novo…');
}
function coreSaveLabel(){
  if(CORE.dirty)return 'Alterações não salvas';
  var hora=CORE.lastSavedAt?new Date(CORE.lastSavedAt)
    .toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'';
  if(CORE_SYNC.phase==='sincronizando')return 'Salvo neste aparelho · Sincronizando…';
  if(CORE_SYNC.phase==='confirmado')
    return 'Confirmado no servidor'+(CORE_SYNC.revision?' · revisão '+CORE_SYNC.revision:'')+(hora?' · '+hora:'');
  if(CORE_SYNC.phase==='pendente')
    return 'Salvo neste aparelho · sincronização pendente';
  return hora?'Salvo neste aparelho às '+hora:'Salvamento automático ligado (neste aparelho)';
}
window.__frontiersSaveSync={begin:coreSyncBegin,label:coreSaveLabel,retry:coreSyncRetry};
document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('[data-core-save-retry]');
  if(btn)coreSyncRetry();
});
function coreRenderSaveBits(){
  var el=document.getElementById('core-save-state');
  if(el){
    el.textContent=coreSaveLabel();
    if(CORE_SYNC.phase==='pendente'&&!CORE.dirty){
      var retry=document.createElement('button');
      retry.type='button';retry.className='fx-btn small core-save-retry';
      retry.setAttribute('data-core-save-retry','');
      retry.textContent='Tentar novamente';
      el.appendChild(document.createTextNode(' '));
      el.appendChild(retry);
    }
  }
  var fx=document.getElementById('fx-save-state');
  if(fx)fx.textContent=coreSaveLabel();
  var btn=document.getElementById('core-save-btn');
  if(btn)btn.textContent=CORE.dirty?'Salvar ●':(CORE_SYNC.phase==='pendente'?'Salvar (pendente)':'Salvar');
}
