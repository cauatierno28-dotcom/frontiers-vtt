/* ============================================================
   MESAS LIVRES E PÚBLICAS (Frente 9)
   Decisão do Cauã: mesa livre sem sistema é o padrão — nenhum
   sistema, catálogo ou automação imposto; a ficha nasce em
   branco com o + e o grupo monta do jeito dele. Sistema vira
   opção escondida para quem quiser ligar depois.
   E mesas públicas abertas: lista pública com nome, quantas
   pessoas e vagas; qualquer pessoa entra como jogador ou
   espectador. Privada continua o padrão: só abre se o mestre
   abrir, e ele fecha ou expulsa quando quiser. Sigilo, cortina
   e preparação secreta valem igual para quem entra pelo público.
   ============================================================ */
var PUBLIC_TABLES={loaded:false,rooms:[],error:''};
function publicTablesHtml(){
  return '<section id="home-publicas" class="home-section"><h2>Mesas públicas abertas</h2>'+
    '<p class="home-section-sub">Escolha uma mesa, escreva seu nome uma vez e entre. <b>Jogador</b> joga; <b>Assistir</b> só olha, sem rolar nem mexer. Sem conta. Mesa privada não aparece aqui.</p>'+
    '<label class="fx-field home-public-name">Seu nome na mesa'+
    '<input id="public-my-name" aria-label="Seu nome na mesa pública" value="'+esc(ME.name==='Jogador'?'':ME.name)+'" placeholder="Ex.: Cauã"></label>'+
    '<div id="public-tables-list"><p class="fx-muted">Procurando mesas abertas…</p></div>'+
    '<div class="core-row"><button class="fx-btn small" data-public="refresh">Atualizar lista</button></div></section>';
}
function publicTableCard(r){
  var lotada=r.vagas<=0;
  return '<article class="fx-card public-table"><div><h3>'+esc(r.name)+'</h3>'+
    (r.description?'<p>'+esc(r.description)+'</p>':'')+
    '<p class="fx-muted">'+r.people+' pessoa(s) na mesa · '+r.entrants+' de '+r.maxPlayers+' vagas públicas ocupadas'+
    (lotada?' · <strong>lotada por enquanto</strong>':' · '+r.vagas+' vaga(s) livre(s)')+
    (r.curtainHidden?' · tabuleiro oculto agora':'')+'</p></div>'+
    '<div class="core-row">'+
    '<button class="fx-btn small primary" data-public="join" data-role="jogador" data-code="'+esc(r.code)+'"'+(lotada?' disabled':'')+'>Entrar como jogador</button>'+
    '<button class="fx-btn small" data-public="join" data-role="espectador" data-code="'+esc(r.code)+'"'+(lotada?' disabled':'')+'>Assistir</button>'+
    '</div></article>';
}
function renderPublicTables(){
  var host=document.getElementById('public-tables-list');
  if(!host)return;
  if(PUBLIC_TABLES.error){
    host.innerHTML='<p class="fx-muted">'+esc(PUBLIC_TABLES.error)+'</p>';return;
  }
  if(!PUBLIC_TABLES.loaded){
    host.innerHTML='<p class="fx-muted">Procurando mesas abertas…</p>';return;
  }
  host.innerHTML=PUBLIC_TABLES.rooms.length
    ? '<div class="public-tables-grid">'+PUBLIC_TABLES.rooms.map(publicTableCard).join('')+'</div>'
    : '<p class="fx-muted">Nenhuma mesa pública aberta agora. Você pode testar a demonstração, entrar com um código ou criar uma sala privada. Para abrir a sua ao público: dentro da mesa, em <b>Mais → Mesa pública</b> (só o mestre).</p>';
}
function loadPublicTables(){
  if(location.protocol!=='http:'&&location.protocol!=='https:'){
    PUBLIC_TABLES.loaded=true;
    PUBLIC_TABLES.error='Mesas públicas aparecem quando o site está publicado no servidor.';
    renderPublicTables();return;
  }
  fetch('/api/public-rooms').then(function(r){return r.json()}).then(function(d){
    PUBLIC_TABLES.loaded=true;PUBLIC_TABLES.error='';
    PUBLIC_TABLES.rooms=Array.isArray(d.rooms)?d.rooms:[];
    renderPublicTables();
  }).catch(function(){
    PUBLIC_TABLES.loaded=true;
    PUBLIC_TABLES.error='Não consegui buscar as mesas públicas agora. Tente atualizar.';
    renderPublicTables();
  });
}
function joinPublicTable(code,role){
  var nameInput=document.getElementById('public-my-name');
  var name=(nameInput&&nameInput.value||ME.name||'').trim();
  if(!name){toast('Escreva seu nome para entrar na mesa pública.');if(nameInput)nameInput.focus();return}
  /* a ponte da nuvem (módulo 19) lê isto e entra pela lista pública */
  window.__frontiersPublicJoin={code:code,role:role==='espectador'?'espectador':'jogador'};
  coreJoinTable(code,name);
}
/* controles do mestre dentro da mesa (painel Mais) */
function publicGmHtml(){
  if(typeof CLOUD==='undefined'||!CLOUD.on||CLOUD.role!=='mestre'){
    return '<h3>Mesa pública</h3><p class="fx-muted">Publicada no servidor, você pode abrir esta mesa '+
      'para qualquer pessoa entrar pela lista pública. Sem servidor, ela continua privada por código.</p>';
  }
  var pub=CLOUD.public||{open:false,maxPlayers:6,description:'',people:0,entrants:0,vagas:6};
  var presence=typeof presenceList==='function'?presenceList():[];
  var others=presence.filter(function(p){return p.playerId!==ME.playerId&&p.role!=='mestre'});
  return '<h3>Mesa pública</h3>'+
    '<p class="fx-muted">'+(pub.open
      ? 'Aberta ao público: '+pub.entrants+' de '+pub.maxPlayers+' vagas públicas ocupadas. Segredo continua segredo: preparação, cena oculta e tabuleiro oculto não aparecem para quem entra.'
      : 'Privada (padrão): só entra quem tem o código ou o convite. Abrir coloca esta mesa na lista da página inicial.')+'</p>'+
    '<label class="fx-field">Descrição pública<input id="public-desc" maxlength="240" value="'+esc(pub.description||'')+'" placeholder="Ex.: mesa livre de sexta, iniciantes bem-vindos"></label>'+
    '<label class="fx-field">Limite de vagas públicas<input type="number" id="public-max" min="1" max="50" value="'+pub.maxPlayers+'"></label>'+
    '<div class="core-row">'+
    (pub.open
      ? '<button class="fx-btn small primary" data-public-gm="save">Salvar descrição e vagas</button>'+
        '<button class="fx-btn small danger" data-public-gm="close">Fechar para o público</button>'
      : '<button class="fx-btn small primary" data-public-gm="open">Abrir para o público</button>')+
    '</div>'+
    (others.length?'<h4>Quem está na mesa</h4>'+others.map(function(p){
      return '<div class="core-table-row"><span>'+esc(p.name)+' ('+esc(p.role||'jogador')+')</span>'+
        '<button class="fx-btn small danger" data-public-gm="kick" data-id="'+esc(p.playerId)+'">Expulsar</button></div>';
    }).join(''):'');
}
function publicGmCall(path,body,okMsg){
  return cloudApi('PUT',path,body).catch(function(e){throw e}).then(function(out){
    if(out&&out.public)CLOUD.public=out.public;
    toast(okMsg);coreRender();return out;
  });
}
document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('[data-public]');
  if(btn){
    if(btn.dataset.public==='refresh'){PUBLIC_TABLES.loaded=false;renderPublicTables();loadPublicTables()}
    else if(btn.dataset.public==='join')joinPublicTable(btn.dataset.code,btn.dataset.role);
    return;
  }
  var gmBtn=e.target.closest&&e.target.closest('[data-public-gm]');
  if(!gmBtn)return;
  var act=gmBtn.dataset.publicGm;
  var desc=(document.getElementById('public-desc')||{}).value||'';
  var max=Number((document.getElementById('public-max')||{}).value)||6;
  if(act==='open'||act==='save'){
    publicGmCall('/api/rooms/'+CLOUD.code+'/public',
      {open:true,maxPlayers:max,description:desc},
      act==='open'?'Mesa aberta ao público. Ela já aparece na lista da página inicial.':'Mesa pública atualizada.')
      .catch(function(err){toast(err.message)});
  }else if(act==='close'){
    if(!fxConfirmOnce('fechar-publica','Fechar a mesa para o público? Quem entrou pela lista pública sai agora.'))return;
    publicGmCall('/api/rooms/'+CLOUD.code+'/public',{open:false},
      'Mesa fechada para o público. Voltou a ser privada por código.')
      .catch(function(err){toast(err.message)});
  }else if(act==='kick'){
    var who=gmBtn.dataset.id;
    if(!fxConfirmOnce('expulsar-'+who,'Expulsar esta pessoa da mesa? Ela não consegue voltar.'))return;
    cloudApi('POST','/api/rooms/'+CLOUD.code+'/kick',{playerId:who}).then(function(){
      toast('Pessoa expulsa da mesa.');coreRender();
    }).catch(function(err){toast(err.message)});
  }
});
/* modelos livres rápidos, sem regra de sistema */
function freeTemplate(name){
  if(name==='livre-personagem'){
    addPanel('barra',{title:'Vida'});addPanel('atributo',{title:'Força'});
    addPanel('ficha-livre');addPanel('inventario');
  }else if(name==='livre-criatura'){
    addPanel('barra',{title:'Vida'});addPanel('condicoes');addPanel('notas');
  }else if(name==='livre-vazia'){
    toast('Mesa vazia: ficha em branco, monte só com o +.');
    return true;
  }else return false;
  toast('Modelo livre aplicado. Troque nomes, símbolos e valores do seu jeito.');
  return true;
}
