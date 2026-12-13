/* ============================================================
   FACILIDADE ESTILO COBALTO (Frente 5)
   Abertura leve (Three.js, PeerJS e fonte só quando precisa),
   janelas em gavetas sem empilhar, ajuda em cada janela, temas
   e preferências por pessoa, token automático com anéis
   prontos, ficha por blocos arrastáveis com modelos, macros e
   atalhos, acessibilidade e instalável como app.
   Nada aqui muda regra do Gênesis nem cria outro sistema de
   dados: macro rola pela mesma porta oficial de sempre.
   ============================================================ */

/* ---------- parte pura (testável sem navegador) ---------- */
var FX5_THEMES=[
  {id:'floresta',name:'Floresta e cobre',desc:'O visual de sempre: verde-escuro com cobre.'},
  {id:'roxo',name:'Roxo do Ryn',desc:'Preto e roxo escuro, vibe do personagem.'},
  {id:'pergaminho',name:'Pergaminho claro',desc:'Fundo claro, bom para lugar com muita luz.'},
  {id:'contraste',name:'Alto contraste',desc:'Texto bem forte, para enxergar sem esforço.'}
];
var FX5_ACCENTS=['#b87333','#9a5cff','#2f9e6e','#3a86ff','#e35d6a','#d9a441'];
var FX5_RINGS=[
  {name:'Cobre',color:'#b87333'},{name:'Roxo',color:'#9a5cff'},
  {name:'Verde',color:'#2f9e6e'},{name:'Azul',color:'#3a86ff'},
  {name:'Vermelho',color:'#e35d6a'},{name:'Ouro',color:'#d9a441'},
  {name:'Prata',color:'#c9ced6'},{name:'Preto',color:'#141414'}
];
function fx5NormalizePrefs(raw){
  var p=(raw&&typeof raw==='object')?raw:{};
  var theme=FX5_THEMES.some(function(t){return t.id===p.theme})?p.theme:'floresta';
  var accent=/^#[0-9a-fA-F]{6}$/.test(p.accent||'')?p.accent:'#b87333';
  var font=[90,100,110,125].indexOf(p.font)>=0?p.font:100;
  var density=['compacta','normal','folgada'].indexOf(p.density)>=0?p.density:'normal';
  var macros=Array.isArray(p.macros)?p.macros.filter(function(m){
    return m&&typeof m.name==='string'&&fx5ValidFormula(m.formula);
  }).slice(0,12).map(function(m){
    return {name:m.name.slice(0,40),formula:String(m.formula).trim().slice(0,60)};
  }):[];
  return {theme:theme,accent:accent,font:font,density:density,
    reducedMotion:!!p.reducedMotion,macros:macros};
}
function fx5ValidFormula(f){
  if(typeof f!=='string')return false;
  var s=f.trim().toLowerCase().replace(/\s+/g,'');
  return /^(\d*d(4|6|8|10|12|20|100)!?(kh\d+|kl\d+)?)([+-](\d*d(4|6|8|10|12|20|100)!?(kh\d+|kl\d+)?|\d+))*$/.test(s);
}
function fx5Reorder(list,from,to){
  var out=list.slice();
  if(from<0||from>=out.length||to<0||to>=out.length||from===to)return out;
  var item=out.splice(from,1)[0];
  out.splice(to,0,item);
  return out;
}
var FX5_HELP={
  'minha-mesa':{title:'Ficha',body:'Sua ficha, só na sua tela, sem sistema imposto. Toque no + para adicionar barra, símbolos, contador ou atributo com dado. Sem ideia? Use “Personagem simples”. Para mudar a ordem, arraste pela alça ⠿ ou use ↑ ↓.'},
  'tokens':{title:'Tokens',body:'Importe uma foto e ela vira token na hora, com moldura e anel. Escolha a cor do anel nos botões prontos, ajuste zoom e recorte se quiser, e toque em "Colocar no mapa". Exemplo: foto do personagem, anel roxo, pronto em um clique.'},
  'mapa':{title:'Mapa e grids',body:'O mestre importa a foto do mapa e guarda grids customizáveis. O botão de ocultar some com o tabuleiro inteiro para os jogadores não tomarem spoiler da próxima sala.'},
  'imersao':{title:'Imersão',body:'Paredes, portas e janelas desenhadas sobre o mapa, visão dinâmica, hora do dia, clima e documentos que folheiam. Porta fechada bloqueia a visão; janela deixa ver.'},
  'caderno':{title:'Caderno',body:'Suas anotações e pistas. Cada trecho pode ficar privado ou ser compartilhado com quem você escolher.'},
  'plugins':{title:'Plugins',body:'Ferramentas que ligam e desligam: calendário com lua, iniciativa, PDF editável, Outliner e música em loop. Desligado some da tela e não pesa.'},
  'sessao':{title:'Sessão',body:'Quem está na mesa e qual é o papel de cada um. Para convidar rápido, o mestre usa “Copiar link de convite” no topo. Espectador só assiste: não rola nem mexe.'},
  'testes':{title:'Testes',body:'Conferências do próprio site: dados, sigilo e salvamento. Se algo falhar aqui, avise o mestre antes de jogar.'},
  'aparencia':{title:'Aparência',body:'Tema, cor de destaque, tamanho da fonte e densidade da tela. Fica salvo só para você, neste aparelho e na sua conta quando entrar. Exemplo: tema Pergaminho claro no sol, fonte 110% para ler de longe.'},
  'macros':{title:'Macros',body:'Rolagens salvas com nome para tocar e rolar. A rolagem continua oficial, registrada pela autoridade, igual à bandeja. Exemplo: "Ataque" com 1d12!+3, ou "Vantagem" com 2d20kh1.'},
  'dados':{title:'Dados',body:'Primeira rolagem: toque num dado (ex.: d20) e depois em Rolar. A face de cima é o resultado e fica registrada para a mesa. Não precisa enviar nada.'}
};

/* ---------- navegador ---------- */
if(typeof document!=='undefined'){
(function(){
  var PREFS_KEY='frontiers-prefs-v1';
  function prefsOwner(){
    try{
      if(typeof ACCOUNT!=='undefined'&&ACCOUNT.user&&ACCOUNT.user.id)return 'conta-'+ACCOUNT.user.id;
      var nome=localStorage.getItem('frontiers-amigos-nome')||'';
      return nome?'nome-'+nome.toLowerCase():'visitante';
    }catch(e){return 'visitante'}
  }
  function loadPrefs(){
    try{
      var all=JSON.parse(localStorage.getItem(PREFS_KEY)||'{}');
      return fx5NormalizePrefs(all[prefsOwner()]);
    }catch(e){return fx5NormalizePrefs(null)}
  }
  function savePrefs(){
    try{
      var all=JSON.parse(localStorage.getItem(PREFS_KEY)||'{}');
      all[prefsOwner()]=FX5.prefs;
      localStorage.setItem(PREFS_KEY,JSON.stringify(all));
    }catch(e){}
  }
  var FX5={prefs:loadPrefs(),lastFocus:null,installEvent:null,loaded:{}};
  window.__frontiersFacilidade=FX5;

  function applyPrefs(){
    var p=FX5.prefs,root=document.documentElement;
    root.dataset.fxTheme=p.theme;
    root.dataset.fxDensity=p.density;
    root.style.setProperty('--fx-accent',p.accent);
    root.style.setProperty('--fx-font-scale',(p.font/100));
    root.classList.toggle('fx-reduced-motion',!!p.reducedMotion);
    var meta=document.querySelector('meta[name="theme-color"]');
    if(meta)meta.setAttribute('content',p.theme==='pergaminho'?'#f3e9d2':p.theme==='roxo'?'#120a1e':'#07130e');
  }
  applyPrefs();

  /* ----- carregamento preguiçoso: nada pesado na primeira tela ----- */
  function loadScript(src,key){
    if(FX5.loaded[key])return FX5.loaded[key];
    FX5.loaded[key]=new Promise(function(resolve,reject){
      var s=document.createElement('script');
      s.src=src;s.async=true;
      s.onload=function(){resolve(true)};
      s.onerror=function(){FX5.loaded[key]=null;reject(new Error('não carregou '+src))};
      document.head.appendChild(s);
    });
    return FX5.loaded[key];
  }
  function idle(fn,timeout){
    if(window.requestIdleCallback)requestIdleCallback(fn,{timeout:timeout||3000});
    else setTimeout(fn,1200);
  }
  /* fonte decorativa depois da primeira pintura */
  idle(function(){
    var l=document.createElement('link');
    l.rel='stylesheet';
    l.href='https://fonts.googleapis.com/css2?family=Cinzel:wght@500;700;900&display=swap';
    document.head.appendChild(l);
  },4000);
  /* Three.js (dados 3D) só quando a bandeja abrir ou no tempo livre */
  var _openTray=openTray;
  openTray=function(prefill){
    if(typeof THREE==='undefined'){
      loadScript('/assets/three.min.js','three').catch(function(){});
    }
    return _openTray(prefill);
  };
  /* Frente 12: sem preload em idle — Three.js (227 kB) só ao abrir a bandeja. */
  /* PeerJS só para sala local sem servidor; na nuvem nem baixa */
  var _startNetFx5=startNet;
  startNet=function(){
    if(typeof Peer!=='undefined'||(typeof CLOUD!=='undefined'&&CLOUD.on)){
      return _startNetFx5();
    }
    /* dá chance de a nuvem responder primeiro; se não houver servidor,
       baixa o PeerJS e tenta de novo uma vez */
    var before=(typeof NET!=='undefined')?NET.status:'';
    _startNetFx5();
    setTimeout(function(){
      if(typeof Peer==='undefined'&&!(typeof CLOUD!=='undefined'&&CLOUD.on)){
        loadScript('https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js','peer')
          .then(function(){_startNetFx5()})
          .catch(function(){});
      }
    },900);
    return before;
  };

  /* ----- gavetas: um painel por vez, mesa limpa ----- */
  TABS.push(['macros','Macros'],['aparencia','Aparência']);
  var _openSheet=openSheet;
  openSheet=function(tab){
    FX5.lastFocus=document.activeElement;
    if(typeof TRAY!=='undefined'&&TRAY.open&&typeof closeTray==='function')closeTray();
    if(typeof closeReactPanel==='function')closeReactPanel();
    _openSheet(tab);
    var el=document.getElementById('fx-sheet');
    if(el){
      el.setAttribute('role','dialog');
      el.setAttribute('aria-modal','false');
      el.classList.add('fx-drawer');
      var x=el.querySelector('.fx-x');
      if(x&&window.innerWidth<760)x.focus({preventScroll:true});
    }
  };
  var _closeSheet=closeSheet;
  closeSheet=function(){
    _closeSheet();
    if(FX5.lastFocus&&FX5.lastFocus.focus)FX5.lastFocus.focus({preventScroll:true});
  };

  /* ----- ajuda em cada janela ----- */
  function helpHtml(tab){
    var h=FX5_HELP[tab]||FX5_HELP['minha-mesa'];
    return '<div class="fx5-help" role="note"><strong>Como funciona: '+esc(h.title)+'</strong>'+
      '<p>'+esc(h.body)+'</p></div>';
  }
  function injectHelp(){
    var head=document.querySelector('#fx-sheet .fx-head');
    if(!head||head.querySelector('.fx5-help-btn'))return;
    var btn=document.createElement('button');
    btn.type='button';btn.className='fx5-help-btn fx-icon-btn';
    btn.innerHTML=typeof fxIcon==='function'?fxIcon('ajuda'):'?';
    btn.setAttribute('aria-label','Ajuda desta janela');
    btn.dataset.fxTip='Ajuda desta janela';
    btn.setAttribute('aria-expanded','false');
    btn.addEventListener('click',function(){
      var body=document.getElementById('fx-sheet-body');
      if(!body)return;
      var old=body.querySelector('.fx5-help');
      if(old){old.remove();btn.setAttribute('aria-expanded','false');return}
      body.insertAdjacentHTML('afterbegin',helpHtml(SHEET.tab));
      btn.setAttribute('aria-expanded','true');
    });
    var x=head.querySelector('.fx-x');
    head.insertBefore(btn,x||null);
  }

  /* ----- aba Aparência ----- */
  function tabAparencia(){
    var p=FX5.prefs;
    return '<div class="fx-card"><h3>Tema</h3><div class="fx5-theme-grid">'+
      FX5_THEMES.map(function(t){
        return '<button type="button" class="fx5-theme fx5-theme-'+t.id+'" data-fx5="theme" data-value="'+t.id+'" aria-pressed="'+(p.theme===t.id)+'">'+
          '<strong>'+esc(t.name)+'</strong><span>'+esc(t.desc)+'</span></button>';
      }).join('')+'</div></div>'+
      '<div class="fx-card"><h3>Cor de destaque</h3><div class="fx-row">'+
      FX5_ACCENTS.map(function(c){
        return '<button type="button" class="fx5-swatch" data-fx5="accent" data-value="'+c+'" style="background:'+c+'" aria-label="Cor '+c+'" aria-pressed="'+(p.accent===c)+'"></button>';
      }).join('')+
      '<label class="fx-field" style="margin-left:8px">Outra cor<input type="color" id="fx5-accent-custom" value="'+esc(p.accent)+'"></label></div></div>'+
      '<div class="fx-card"><h3>Leitura e espaço</h3>'+
      '<label class="fx-field">Tamanho da fonte<select id="fx5-font">'+
      [90,100,110,125].map(function(v){return '<option value="'+v+'"'+(p.font===v?' selected':'')+'>'+v+'%</option>'}).join('')+
      '</select></label>'+
      '<label class="fx-field">Densidade da interface<select id="fx5-density">'+
      [['compacta','Compacta — mais coisa na tela'],['normal','Normal'],['folgada','Folgada — botões maiores']]
        .map(function(o){return '<option value="'+o[0]+'"'+(p.density===o[0]?' selected':'')+'>'+o[1]+'</option>'}).join('')+
      '</select></label>'+
      '<label class="fx-field"><span><input type="checkbox" id="fx5-reduced" '+(p.reducedMotion?'checked':'')+' style="width:auto;min-height:0"> Reduzir animações</span></label>'+
      '<p class="fx-muted">Salvo só para você neste aparelho'+
      ((typeof ACCOUNT!=='undefined'&&ACCOUNT.user)?' e ligado à sua conta':'')+'.</p></div>'+
      '<div class="fx-card"><h3>Instalar como app</h3>'+
      '<p class="fx-muted">Ícone na tela inicial e tela cheia, igual a um aplicativo.</p>'+
      '<button type="button" class="fx-btn primary" data-fx5="install" '+(FX5.installEvent?'':'disabled')+'>'+
      (FX5.installEvent?'Instalar o Frontiers':'Use o menu do navegador: "Adicionar à tela inicial"')+'</button></div>';
  }

  /* ----- aba Macros ----- */
  function tabMacros(){
    var p=FX5.prefs;
    var quick=[['d20','1d20'],['Vantagem','2d20kh1'],['Desvantagem','2d20kl1'],
      ['d12 explosivo','1d12!'],['d100','1d100'],['2d6','2d6']];
    return '<div class="fx-card"><h3>Rolagem rápida</h3><div class="fx-row">'+
      quick.map(function(q){
        return '<button type="button" class="fx-btn" data-fx5="macro-roll" data-formula="'+q[1]+'" data-name="'+esc(q[0])+'">'+esc(q[0])+' · '+q[1]+'</button>';
      }).join('')+'</div></div>'+
      '<div class="fx-card"><h3>Minhas macros</h3>'+
      (p.macros.length?p.macros.map(function(m,i){
        return '<div class="fx-row fx5-macro-row"><button type="button" class="fx-btn primary" data-fx5="macro-roll" data-formula="'+esc(m.formula)+'" data-name="'+esc(m.name)+'">'+esc(m.name)+' · '+esc(m.formula)+'</button>'+
          '<button type="button" class="fx-btn small danger" data-fx5="macro-delete" data-i="'+i+'" aria-label="Excluir macro '+esc(m.name)+'">Excluir</button></div>';
      }).join(''):'<p class="fx-muted">Nenhuma macro ainda. Crie a primeira aqui embaixo.</p>')+
      '<div class="fx-grid2" style="margin-top:10px">'+
      '<label class="fx-field">Nome<input id="fx5-macro-name" placeholder="Ex.: Ataque"></label>'+
      '<label class="fx-field">Fórmula<input id="fx5-macro-formula" placeholder="Ex.: 1d12!+3"></label></div>'+
      '<p class="fx-muted">Vale d4, d6, d8, d10, d12, d20 e d100, com ! explosivo, kh/kl e bônus. Exemplo: 2d20kh1+5.</p>'+
      '<button type="button" class="fx-btn primary" data-fx5="macro-add">Salvar macro</button></div>'+
      '<div class="fx-card"><h3>Atalhos de teclado</h3><ul class="fx5-keys">'+
      '<li><kbd>Alt</kbd>+<kbd>D</kbd> abre os dados</li>'+
      '<li><kbd>Alt</kbd>+<kbd>1</kbd> a <kbd>9</kbd> troca de janela</li>'+
      '<li><kbd>?</kbd> ajuda da janela aberta</li>'+
      '<li><kbd>Esc</kbd> fecha a gaveta</li></ul></div>';
  }

  /* ----- ficha arrastável + modelos genérico/criatura ----- */
  function enhanceFicha(){
    var stack=document.querySelector('#fx-sheet-body .fx-ficha-stack');
    if(!stack)return;
    var blocks=[].slice.call(stack.querySelectorAll(':scope > .fx-block'));
    var panels=S.panels.slice();
    blocks.forEach(function(block,i){
      if(block.querySelector('.fx5-drag'))return;
      var bar=document.createElement('div');
      bar.className='fx5-dragbar';
      bar.innerHTML='<button type="button" class="fx5-drag" draggable="true" aria-label="Arrastar bloco '+(i+1)+' para mudar a ordem">⠿ arrastar</button>'+
        '<button type="button" class="fx5-move" data-fx5="block-up" data-i="'+i+'" aria-label="Mover bloco para cima">↑</button>'+
        '<button type="button" class="fx5-move" data-fx5="block-down" data-i="'+i+'" aria-label="Mover bloco para baixo">↓</button>';
      block.insertBefore(bar,block.firstChild);
      var handle=bar.querySelector('.fx5-drag');
      handle.addEventListener('dragstart',function(ev){
        ev.dataTransfer.setData('text/plain',String(i));
        ev.dataTransfer.effectAllowed='move';
      });
      block.addEventListener('dragover',function(ev){ev.preventDefault()});
      block.addEventListener('drop',function(ev){
        ev.preventDefault();
        var from=parseInt(ev.dataTransfer.getData('text/plain'),10);
        moveBlock(from,i);
      });
    });
    function moveBlock(from,to){
      if(isNaN(from)||from===to)return;
      S.panels=fx5Reorder(panels,from,to);
      save();renderWidgets();renderSheetBody();
    }
    FX5.moveBlock=moveBlock;
    /* modelos prontos a mais */
    var det=document.querySelector('#fx-sheet-body details.fx-det .fx-row');
    if(det&&!det.querySelector('[data-fx5="template-generico"]')){
      det.insertAdjacentHTML('beforeend',
        '<button class="fx-btn small" data-fx5="template-generico">Genérico (HP · atributo · notas)</button>'+
        '<button class="fx-btn small" data-fx5="template-criatura">Criatura (PV · defesa · ataque)</button>');
    }
  }
  function applyFx5Template(kind){
    if(kind==='generico'){
      addPanel('barra');
      addPanel('atributo');
      addPanel('notas');
    }else{
      var hp=addPanel('barra');
      var t=trackerById(hp.trackerId);
      if(t){t.title='PV da criatura';hp.title='PV da criatura'}
      addPanel('atributo',{title:'Ataque'});
      addPanel('condicoes');
    }
    save();renderWidgets();renderSheetBody();
    toast('Modelo aplicado à sua ficha (só na sua tela).');
  }

  /* ----- token automático: anéis prontos em um clique ----- */
  function enhanceTokens(){
    var studio=document.getElementById('fx-token-studio');
    if(!studio||studio.querySelector('.fx5-rings'))return;
    var frame=document.getElementById('tk-frame');
    var wrap=document.createElement('div');
    wrap.className='fx5-rings';
    wrap.innerHTML='<span class="fx-muted">Anel pronto:</span>'+FX5_RINGS.map(function(r){
      return '<button type="button" class="fx5-ring" data-fx5="ring" data-value="'+r.color+'" style="border-color:'+r.color+'" aria-label="Anel '+esc(r.name)+'"></button>';
    }).join('');
    if(frame&&frame.closest('.fx-field'))frame.closest('.fx-field').after(wrap);
    else studio.appendChild(wrap);
  }

  /* ----- render das abas novas + enfeites ----- */
  var _renderSheetBody=renderSheetBody;
  renderSheetBody=function(){
    if(SHEET.open&&(SHEET.tab==='aparencia'||SHEET.tab==='macros')){
      var el=document.getElementById('fx-sheet');
      var body=document.getElementById('fx-sheet-body');
      if(el){el.dataset.tab=SHEET.tab;el.className='fx-sheet fx-drawer'}
      if(body)body.innerHTML=(SHEET.tab==='aparencia'?tabAparencia():tabMacros());
      injectHelp();
      return;
    }
    _renderSheetBody();
    var sheet=document.getElementById('fx-sheet');
    if(sheet)sheet.classList.add('fx-drawer');
    injectHelp();
    if(SHEET.tab==='minha-mesa')enhanceFicha();
    if(SHEET.tab==='tokens')enhanceTokens();
  };

  /* ----- cliques da Frente 5 ----- */
  document.addEventListener('click',function(e){
    var btn=e.target.closest&&e.target.closest('[data-fx5]');
    if(!btn)return;
    var act=btn.dataset.fx5;
    if(act==='theme'){FX5.prefs.theme=btn.dataset.value;savePrefs();applyPrefs();renderSheetBody()}
    else if(act==='accent'){FX5.prefs.accent=btn.dataset.value;savePrefs();applyPrefs();renderSheetBody()}
    else if(act==='install'){
      if(FX5.installEvent){FX5.installEvent.prompt();FX5.installEvent=null}
    }
    else if(act==='macro-roll'){
      window.__frontiersDice.roll(btn.dataset.formula,{reason:btn.dataset.name,origin:'macro'})
        .catch(function(){});
    }
    else if(act==='macro-add'){
      var name=(document.getElementById('fx5-macro-name')||{}).value||'';
      var formula=(document.getElementById('fx5-macro-formula')||{}).value||'';
      if(!name.trim()){toast('Dê um nome para a macro.');return}
      if(!fx5ValidFormula(formula)){toast('Fórmula não reconhecida. Exemplo: 1d12!+3 ou 2d20kh1.');return}
      FX5.prefs.macros.push({name:name.trim().slice(0,40),formula:formula.trim().slice(0,60)});
      FX5.prefs=fx5NormalizePrefs(FX5.prefs);
      savePrefs();renderSheetBody();toast('Macro salva.');
    }
    else if(act==='macro-delete'){
      FX5.prefs.macros.splice(parseInt(btn.dataset.i,10),1);
      savePrefs();renderSheetBody();
    }
    else if(act==='block-up'&&FX5.moveBlock){var i=parseInt(btn.dataset.i,10);FX5.moveBlock(i,i-1)}
    else if(act==='block-down'&&FX5.moveBlock){var j=parseInt(btn.dataset.i,10);FX5.moveBlock(j,j+1)}
    else if(act==='template-generico')applyFx5Template('generico');
    else if(act==='template-criatura')applyFx5Template('criatura');
    else if(act==='ring'){
      var frame=document.getElementById('tk-frame');
      if(frame){frame.value=btn.dataset.value;frame.dispatchEvent(new Event('input',{bubbles:true}));frame.dispatchEvent(new Event('change',{bubbles:true}))}
      if(typeof TOKEN_EDIT!=='undefined'&&TOKEN_EDIT)TOKEN_EDIT.frameColor=btn.dataset.value;
      if(typeof renderCropPreview==='function')renderCropPreview();
      toast('Anel aplicado. Salve o token quando estiver pronto.');
    }
  });
  document.addEventListener('change',function(e){
    var id=e.target&&e.target.id;
    if(id==='fx5-font'){FX5.prefs.font=parseInt(e.target.value,10);savePrefs();applyPrefs()}
    else if(id==='fx5-density'){FX5.prefs.density=e.target.value;savePrefs();applyPrefs()}
    else if(id==='fx5-reduced'){FX5.prefs.reducedMotion=!!e.target.checked;savePrefs();applyPrefs()}
    else if(id==='fx5-accent-custom'){FX5.prefs.accent=e.target.value;savePrefs();applyPrefs();renderSheetBody()}
  });

  /* ----- teclado e acessibilidade ----- */
  document.addEventListener('keydown',function(e){
    var tag=(e.target&&e.target.tagName)||'';
    var typing=tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||e.target.isContentEditable;
    if(e.key==='Escape'&&SHEET.open){closeSheet();return}
    if(typing)return;
    if(e.altKey&&(e.key==='d'||e.key==='D')){e.preventDefault();openTray({});return}
    if(e.altKey&&/^[1-9]$/.test(e.key)){
      var tab=TABS[parseInt(e.key,10)-1];
      if(tab){e.preventDefault();openSheet(tab[0])}
      return;
    }
    if(e.key==='?'&&SHEET.open){
      var helpBtn=document.querySelector('.fx5-help-btn');
      if(helpBtn)helpBtn.click();
    }
  });

  /* ----- instalável como app ----- */
  window.addEventListener('beforeinstallprompt',function(e){
    e.preventDefault();
    FX5.installEvent=e;
    if(SHEET.open&&SHEET.tab==='aparencia')renderSheetBody();
  });
  if('serviceWorker' in navigator&&location.protocol.indexOf('http')===0){
    /* Frente 14: atualização forçada — registra já, pede checagem de
       versão nova e recarrega uma única vez quando o controlador
       troca (nunca em loop, nunca na primeira instalação). */
    var hadController=!!navigator.serviceWorker.controller;
    var reloading=false;
    navigator.serviceWorker.addEventListener('controllerchange',function(){
      if(!hadController||reloading)return;
      reloading=true;location.reload();
    });
    navigator.serviceWorker.register('/sw.js').then(function(reg){
      if(reg&&reg.update)reg.update().catch(function(){});
    }).catch(function(){});
  }
})();
}
