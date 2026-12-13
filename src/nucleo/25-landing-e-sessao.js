/* ---------- tela inicial e sessão (núcleo próprio) ---------- */
function coreIdentitySave(name){
  name=String(name||'').trim().slice(0,40);
  if(!name)return;
  ME.name=name;
  try{
    localStorage.setItem('frontiers-amigos-nome',name);
    localStorage.setItem('vtt-identity',JSON.stringify({playerId:ME.playerId,name:name}));
  }catch(e){}
}
function coreOpenCampaign(campaign,guest,guestCode){
  CORE.campaign=coreCampaign(campaign);
  CORE.guest=!!guest;CORE.guestCode=guestCode||'';
  CORE.panel='';CORE.selectedTokenId='';CORE.cam={x:0,y:0,z:1};CORE.waiting=false;
  if(!guest){
    var keys=coreGmKeys();
    if(!keys[CORE.campaign.id])keys[CORE.campaign.id]=coreUid('chave');
    try{localStorage.setItem('vtt-gmkeys',JSON.stringify(keys))}catch(e){}
    S.code=CORE.campaign.code;S.roleMode='mestre';
    corePersist();
  }else{
    S.code=guestCode;S.roleMode='jogador';
  }
  save();refreshCamp();coreRender();renderDock();startNet();
  if(typeof cloudPushState==='function'&&coreIsGm())setTimeout(cloudPushState,800);
}
function coreCreateTable(name,theme,system){
  name=String(name||'').trim()||'Mesa Frontiers';
  var scene=coreScene({name:'Cena 1',theme:theme||'dungeon',
    mapUrl:theme==='forest'?'assets/art/map-floresta.webp':theme==='taverna'?'assets/art/map-taverna.webp':'assets/art/map-masmorra.webp'});
  var campaign=coreCampaign({name:name,state:coreState({name:name,system:system||'livre',scenes:[scene],
    log:[{id:coreUid('msg'),kind:'system',author:'Mesa',color:'#e8b64c',at:Date.now(),
      text:'Mesa “'+name+'” criada. Bom jogo!',visibility:'publica'}]})});
  coreOpenCampaign(campaign,false);
  toast('Sala criada! Toque em “Copiar link de convite” no topo e mande no grupo. Código: '+campaign.code);
}
function coreJoinTable(code,name){
  code=String(code||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,12);
  if(code.length<4){toast('Código curto demais — confira as letras e os números que o mestre mandou.');return}
  coreIdentitySave(name||ME.name);
  var store=coreStore();
  store.knownRemote=[{code:code,at:Date.now()}].concat((store.knownRemote||[]).filter(function(k){return k.code!==code})).slice(0,20);
  coreStoreSave(store);
  /* estado provisório até a autoridade (nuvem ou aparelho do mestre) responder */
  var placeholder=coreCampaign({name:'Mesa '+code,code:code,state:coreState({name:'Mesa '+code})});
  CORE.waiting=true;
  coreOpenCampaign(placeholder,true,code);
  CORE.waiting=true;coreRender();
}
function coreLeaveTable(){
  corePersist();
  CORE.campaign=null;CORE.guest=false;CORE.guestCode='';CORE.panel='';
  S.roleMode='auto';save();refreshCamp();coreRender();renderDock();
}
function coreExport(campaign,forPlayers){
  var data;
  if(forPlayers){
    data={kind:'frontiers-copia-jogadores',name:campaign.name,
      state:coreFilterForGuest(campaign.state,'')};
  }else{
    data={kind:'frontiers-backup-privado',name:campaign.name,code:campaign.code,state:campaign.state};
  }
  exportDownload('frontiers-'+campaign.name.replace(/[^\w-]+/g,'-').toLowerCase()+'.json',
    JSON.stringify(data,null,2),'application/json');
}
function coreLandingHtml(){
  var store=coreStore();
  var mine=store.campaigns.filter(function(c){return !c.deletedAt});
  var trash=store.campaigns.filter(function(c){return c.deletedAt});
  var q=new URLSearchParams(location.search);
  var preCode=(q.get('codigo')||q.get('code')||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,12);
  var pathMatch=location.pathname.match(/\/sala\/([A-Za-z0-9]{4,12})/);
  if(!preCode&&pathMatch)preCode=pathMatch[1].toUpperCase();
  return '<main class="core-landing">'+
    '<section class="core-hero"><img src="assets/art/hero-frontiers.webp" alt="">'+
    '<div class="core-hero-copy"><h1>Frontiers VTT</h1>'+
    '<p>Sua mesa de RPG privada entre amigos: crie a sala, mande o código e todo mundo cai direto no mapa.</p>'+
    '<div class="core-row"><button class="fx-btn primary" data-core="demo">Jogar agora — A casa das bombas</button></div>'+
    '</div></section>'+
    '<section class="core-cards">'+
    '<article class="fx-card"><h2>Criar sala</h2><p class="fx-muted">Você é o mestre. A campanha salva sozinha e o código entra os amigos.</p>'+
    '<label class="fx-field">Como te chamam na mesa<input id="core-my-name" aria-label="Seu nome na mesa" value="'+esc(ME.name==='Jogador'?'':ME.name)+'" placeholder="Ex.: Cauã, Mestre, Ryn…"></label>'+
    '<label class="fx-field">Nome da mesa<input id="core-table-name" value="Mesa Frontiers"></label>'+
    '<label class="fx-field">Tema da primeira cena<select id="core-table-theme">'+
    '<option value="dungeon">Masmorra</option><option value="forest">Floresta</option><option value="taverna">Taverna</option></select></label>'+
    '<p class="fx-muted"><strong>Mesa livre, sem sistema.</strong> Nenhuma regra imposta: a ficha nasce em branco com o + e vocês jogam do jeito de vocês.</p>'+
    '<details class="fx-det"><summary>Usar um sistema (opcional)</summary>'+
    '<label class="fx-field">Sistema<select id="core-table-system">'+
    '<option value="livre" selected>Mesa livre (sem sistema)</option><option value="genesis">RPG de Gênesis 0.2</option><option value="proprio">Sistema próprio</option></select></label></details>'+
    '<button class="fx-btn primary" data-core="create">Criar sala e convidar</button></article>'+
    '<article class="fx-card"><h2>Entrar com código</h2><p class="fx-muted">Sem cadastro: código, nome e você cai direto no mapa.</p>'+
    '<label class="fx-field">Código da mesa<input id="core-join-code" aria-label="Código da mesa" value="'+esc(preCode)+'" placeholder="ABC123" autocomplete="off"></label>'+
    '<label class="fx-field">Seu nome na mesa<input id="core-join-name" aria-label="Seu nome na mesa" value="'+esc(ME.name==='Jogador'?'':ME.name)+'" placeholder="Ex.: Cauã"></label>'+
    '<button class="fx-btn primary" data-core="join">Entrar</button>'+
    '<p class="fx-muted">Tem convite por link? Abra o link que o mestre mandou.</p></article>'+
    '</section>'+
    '<section class="fx-card core-mine"><h2>Minhas mesas</h2>'+
    (mine.length?mine.map(function(c){
      return '<div class="core-table-row"><div><strong>'+esc(c.name)+'</strong>'+
      '<span class="fx-muted"> · código '+esc(c.code||'')+' · '+
      esc(new Date(c.updatedAt||c.createdAt||Date.now()).toLocaleDateString('pt-BR'))+'</span></div>'+
      '<div class="core-row"><button class="fx-btn small primary" data-core="open" data-id="'+esc(c.id)+'" aria-label="Abrir mesa '+esc(c.name)+'">Abrir</button>'+
      '<button class="fx-btn small" data-core="duplicate" data-id="'+esc(c.id)+'">Duplicar</button>'+
      '<button class="fx-btn small" data-core="export" data-id="'+esc(c.id)+'">Backup</button>'+
      '<button class="fx-btn small danger" data-core="trash" data-id="'+esc(c.id)+'">Lixeira</button></div></div>';
    }).join(''):'<p class="fx-muted">Nenhuma mesa ainda. Crie a primeira ou jogue a demonstração.</p>')+
    '<div class="core-row"><label class="fx-btn small">Importar campanha em JSON'+
    '<input type="file" accept="application/json,.json" aria-label="Importar campanha em JSON" data-core-file="import" hidden></label></div>'+
    (trash.length?'<h3>Lixeira</h3>'+trash.map(function(c){
      return '<div class="core-table-row"><span>'+esc(c.name)+'</span><div class="core-row">'+
      '<button class="fx-btn small" data-core="restore" data-id="'+esc(c.id)+'">Restaurar</button>'+
      '<button class="fx-btn small danger" data-core="delete" data-id="'+esc(c.id)+'">Apagar de vez</button></div></div>';
    }).join(''):'')+
    '</section>'+
    '<section class="core-showcase"><h2>Dentro da mesa</h2><div class="core-showcase-grid">'+
    [['assets/art/map-masmorra.webp','Mapas pintados'],['assets/art/retrato-elfa.webp','Retratos vivos'],
     ['assets/art/cena-taverna.webp','Sua ficha, seu jeito'],['assets/art/map-floresta.webp','Mapa e grids seus']]
     .map(function(x){return '<figure><img src="'+x[0]+'" alt="" loading="lazy"><figcaption>'+x[1]+'</figcaption></figure>'}).join('')+
    '</div></section></main>';
}
function coreRender(){
  var root=document.getElementById('root');
  if(!root)return;
  document.body.classList.toggle('fx-landing',!CORE.campaign);
  if(!CORE.campaign){root.innerHTML=coreLandingHtml();
    if(typeof loadPublicTables==='function')loadPublicTables();return}
  root.innerHTML=coreBoardHtml();
  coreBindBoard();
}
document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('[data-core]');
  if(!btn)return;
  var act=btn.dataset.core,id=btn.dataset.id;
  var store=coreStore();
  var camp=store.campaigns.filter(function(c){return c.id===id})[0];
  if(act==='demo'){coreIdentitySave((document.getElementById('core-my-name')||{}).value||ME.name);coreOpenCampaign(coreDemoCampaign(),false)}
  else if(act==='create'){
    coreIdentitySave(document.getElementById('core-my-name').value);
    coreCreateTable(document.getElementById('core-table-name').value,
      document.getElementById('core-table-theme').value,
      document.getElementById('core-table-system').value);
  }
  else if(act==='join')coreJoinTable(document.getElementById('core-join-code').value,document.getElementById('core-join-name').value);
  else if(act==='open'&&camp)coreOpenCampaign(camp,false);
  else if(act==='duplicate'&&camp){
    var copy=coreCampaign(JSON.parse(JSON.stringify(camp)));
    copy.id=coreUid('mesa');copy.name=camp.name+' (cópia)';copy.code=coreCode();copy.deletedAt=null;
    store.campaigns.unshift(copy);coreStoreSave(store);coreRender();toast('Cópia criada.');
  }
  else if(act==='export'&&camp)coreExport(coreCampaign(camp),false);
  else if(act==='trash'&&camp){camp.deletedAt=Date.now();coreStoreSave(store);coreRender();toast('Mesa movida para a lixeira.')}
  else if(act==='restore'&&camp){camp.deletedAt=null;coreStoreSave(store);coreRender();toast('Mesa restaurada da lixeira!')}
  else if(act==='delete'&&camp){
    if(fxConfirmOnce('del-'+id,'Apagar esta mesa de vez?')){
      store.campaigns=store.campaigns.filter(function(c){return c.id!==id});
      coreStoreSave(store);coreRender();toast('Mesa apagada de vez.');
    }
  }
});
document.addEventListener('change',function(e){
  var input=e.target;
  if(!input||input.dataset.coreFile!=='import')return;
  var file=input.files&&input.files[0];if(!file)return;
  file.text().then(function(text){
    var data;try{data=JSON.parse(text)}catch(err){toast('Arquivo incompatível: não é um JSON válido.');return}
    var camp=coreMigrateImport(data);
    if(!camp){toast('Arquivo incompatível: não é uma campanha do Frontiers.');return}
    var store=coreStore();store.campaigns.unshift(camp);coreStoreSave(store);
    toast('Campanha importada: '+camp.name);coreRender();
  });
});
