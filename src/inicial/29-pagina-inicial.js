/* ============================================================
   PÁGINA INICIAL E DEMONSTRAÇÃO (Frente 8)
   A vitrine do Frontiers: o que é, para quem é, recursos com
   arte do próprio projeto, como funciona para mestre e jogador,
   perguntas frequentes, novidades e rodapé. Reaproveita os
   mesmos botões do núcleo (data-core) para criar sala, entrar
   com código, minhas mesas e jogar a demonstração sem cadastro.
   Este módulo entra antes do 28 no build: a declaração de
   coreLandingHtml aqui substitui a do módulo 25 por hoisting,
   dentro do mesmo escopo.
   ============================================================ */
function homeFeatureCards(){
  var cards=[
    ['assets/art/map-masmorra.webp','Mapa que esconde segredo',
     'Paredes, portas, janelas e passagens secretas sobre o mapa do mestre. A visão de cada token para na parede, e o tabuleiro inteiro some com um toque, sem spoiler da próxima sala.'],
    ['assets/art/retrato-elfa.webp','Ficha do seu jeito',
     'Um botão de + e você monta a ficha: barrinhas, símbolos, contadores e atributo com o dado dele. Nomes e símbolos trocam do seu jeito, sem código.'],
    ['assets/art/cena-taverna.webp','Dados que dá pra confiar',
     'Um sistema só, estilo Owlbear: pegue, arraste e arremesse. A face de cima é o resultado, a rolagem oficial fica registrada e ninguém envia resultado por fora.'],
    ['assets/art/map-floresta.webp','Hora do dia e clima',
     'Manhã, tarde e noite mudando a luz da mesa inteira, com chuva, névoa e neve animados, leves no celular e desligáveis.'],
    ['assets/art/cena-ritual.webp','Documentos que folheiam',
     'Livro com capa, carta e pergaminho como pista, entregues para a mesa toda ou só para uma pessoa. O que é secreto nem viaja para o aparelho do jogador.'],
    ['assets/art/map-porto.webp','Preparação do mestre',
     'Editor de mapas, atlas de lugares, biblioteca que reaproveita tudo entre campanhas, encontros prontos e ferramentas de cena, tudo secreto até revelar.']
  ];
  return cards.map(function(c){
    return '<article class="home-feature"><img src="'+c[0]+'" alt="" loading="lazy">'+
      '<h3>'+c[1]+'</h3><p>'+c[2]+'</p></article>';
  }).join('');
}
function homeFaq(){
  var items=[
    ['Preciso criar conta para jogar?',
     'Não. Com o código da mesa e o seu nome você cai direto no mapa. A conta serve para guardar suas mesas e continuar de qualquer aparelho.'],
    ['Quem pode ser o mestre?',
     'Quem cria a sala começa como mestre. Você não precisa mestrar: peça para o amigo mestre criar a sala e te mandar o código ou o link — você entra só com seu nome, para jogar. Com conta, também dá para convidar alguém já como mestre.'],
    ['Funciona no celular?',
     'Funciona, e dá para instalar como app pela tela inicial. A mesa foi feita para abrir leve e a tela ficar limpa, no celular e no PC.'],
    ['Onde a campanha fica salva?',
     'No servidor da mesa, com salvamento automático e botão Salvar. Fechou o navegador? A campanha continua lá quando voltar.'],
    ['Meus amigos veem o que eu preparo em segredo?',
     'Não. Cena secreta, token oculto, documento não entregue e tabuleiro oculto nem são enviados para o aparelho dos jogadores.'],
    ['Preciso de um sistema para jogar?',
     'Não. A mesa nasce livre, sem sistema e sem regra imposta: a ficha começa em branco com o + e o grupo monta do jeito dele. Se um dia quiserem um sistema, ele é opção escondida na criação da sala.'],
    ['O que é uma mesa pública aberta?',
     'Uma mesa que o mestre abriu para qualquer pessoa entrar pela lista da página inicial, como jogador ou espectador, até o limite de vagas. Mesa privada continua privada por padrão, e o mestre fecha ou expulsa quando quiser. Segredo continua segredo: preparação, cena oculta e tabuleiro oculto não aparecem para quem entra.']
  ];
  return items.map(function(i){
    return '<details class="home-faq"><summary>'+i[0]+'</summary><p>'+i[1]+'</p></details>';
  }).join('');
}
function homeChangelog(){
  var items=[
    ['Frente 10','Beleza e acabamento: artes do site viajando junto do código, direção de arte refinada e mesa com cara profissional.'],
    ['Frente 9','Mesas livres sem sistema como padrão e mesas públicas abertas com vagas, expulsão e fechamento pelo mestre.'],
    ['Frente 8','Página inicial nova e demonstração jogável sem cadastro, com guia do que tocar primeiro.'],
    ['Frente 7','Núcleo da mesa reconstruído em código próprio: abertura 55% mais leve e campanhas antigas abrindo do mesmo jeito.'],
    ['Frente 6','Preparação do mestre: editor de mapas, atlas, biblioteca entre campanhas, encontros e cadeado com senha.'],
    ['Frente 5','Facilidade: gavetas sem empilhar, ajuda em cada janela, temas por pessoa, macros e app instalável.'],
    ['Frente 4','Contas de usuário, minhas mesas, convite por link com papel e recuperação de senha.'],
    ['Frente 3','Imersão: paredes e visão dinâmica, hora do dia, clima, documentos que folheiam, objetos com luz e som.'],
    ['Frente 2','Servidor próprio na nuvem: sala por código com link permanente, rolagem oficial e campanha salva no servidor.']
  ];
  return items.map(function(i){
    return '<li><strong>'+i[0]+'</strong><span>'+i[1]+'</span></li>';
  }).join('');
}
function coreLandingHtml(){
  var store=coreStore();
  var mine=store.campaigns.filter(function(c){return !c.deletedAt});
  var trash=store.campaigns.filter(function(c){return c.deletedAt});
  var q=new URLSearchParams(location.search);
  var preCode=(q.get('codigo')||q.get('code')||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,12);
  var pathMatch=location.pathname.match(/\/sala\/([A-Za-z0-9]{4,12})/);
  if(!preCode&&pathMatch)preCode=pathMatch[1].toUpperCase();
  var myName=esc(ME.name==='Jogador'?'':ME.name);
  return '<main class="core-landing home">'+
    '<a class="home-skip" href="#home-comecar">Pular para começar a jogar</a>'+
    '<nav class="home-nav" aria-label="Página inicial">'+
    '<span class="home-brand"><span class="home-brand-mark" aria-hidden="true"></span>Frontiers VTT</span>'+
    '<span class="home-nav-links">'+
    '<a href="#home-publicas">Mesas públicas</a><a href="#home-recursos">Recursos</a><a href="#home-como">Como funciona</a>'+
    '<a href="#home-perguntas">Perguntas</a><a href="#home-novidades">Novidades</a></span>'+
    '<button class="fx-btn small" data-home="conta">Entrar ou criar conta</button></nav>'+

    '<section class="core-hero home-hero"><img src="assets/art/hero-frontiers.webp" alt="" fetchpriority="high">'+
    '<div class="core-hero-copy"><p class="home-eyebrow">Mesa virtual de RPG entre amigos</p>'+
    '<h1>Frontiers VTT</h1>'+
    '<p>Mesa livre e grátis, sem sistema imposto. Teste agora, entre com um código ou numa mesa pública aberta. Sem cadastro para jogar, no celular ou no PC.</p>'+
    '<div class="core-row home-cta">'+
    '<button class="fx-btn primary" data-core="demo">Jogar a demonstração</button>'+
    '<button class="fx-btn" data-home="ir-criar">Criar minha sala</button>'+
    '<button class="fx-btn" data-home="ir-entrar">Tenho um código</button></div>'+
    '<p class="home-hero-note">Demonstração “A casa das bombas”: abre direto, sem conta, com um guia curto do que tocar.</p>'+
    '<ul class="home-badges" aria-label="Resumo"><li>Grátis</li><li>Sem cadastro para jogar</li><li>Mesa livre, sem sistema</li><li>Celular e PC</li></ul>'+
    '</div></section>'+

    '<section class="home-audience" aria-label="Para quem é">'+
    '<article><h2>Para o grupo de amigos</h2><p>Mesa livre e privada por padrão, só quem tem o código ou o convite entra. Se o mestre quiser, abre para o público com limite de vagas.</p></article>'+
    '<article><h2>Para quem mestrar</h2><p>Prepare mapa, cena e segredo com calma. Revele quando quiser: o que está oculto nem chega ao aparelho dos jogadores.</p></article>'+
    '<article><h2>Para quem só quer jogar</h2><p>Você não precisa mestrar nem criar nada: código (ou link), seu nome e mapa na tela. Ficha e dados ficam no trilho ao lado.</p></article>'+
    '</section>'+

    '<section id="home-comecar" class="core-cards home-start">'+
    '<article class="fx-card" id="home-criar"><h2>Criar sala</h2><p class="fx-muted">Quem cria começa como mestre. Outro amigo vai mestrar? Peça para ele criar e te mandar o código — você entra só para jogar. A mesa nasce privada e salva sozinha.</p>'+
    '<label class="fx-field">Como te chamam na mesa<input id="core-my-name" aria-label="Seu nome na mesa" value="'+myName+'" placeholder="Ex.: Cauã, Mestre, Ryn…"></label>'+
    '<label class="fx-field">Nome da mesa<input id="core-table-name" value="Mesa Frontiers"></label>'+
    '<label class="fx-field">Tema da primeira cena<select id="core-table-theme">'+
    '<option value="dungeon">Masmorra</option><option value="forest">Floresta</option><option value="taverna">Taverna</option></select></label>'+
    '<p class="fx-muted"><strong>Mesa livre, sem sistema.</strong> Nenhuma regra imposta: a ficha nasce em branco com o + e vocês jogam do jeito de vocês.</p>'+
    '<details class="fx-det"><summary>Usar um sistema (opcional)</summary>'+
    '<label class="fx-field">Sistema<select id="core-table-system">'+
    '<option value="livre" selected>Mesa livre (sem sistema)</option><option value="genesis">RPG de Gênesis 0.2</option><option value="proprio">Sistema próprio</option></select></label></details>'+
    '<button class="fx-btn primary" data-core="create">Criar sala e convidar</button></article>'+
    '<article class="fx-card" id="home-entrar"><h2>Entrar com código</h2><p class="fx-muted">Sem cadastro: código, seu nome e mapa na tela. Maiúsculas e minúsculas tanto faz.</p>'+
    '<label class="fx-field">Código da mesa<input id="core-join-code" aria-label="Código da mesa" value="'+esc(preCode)+'" placeholder="ABC123" autocomplete="off"></label>'+
    '<label class="fx-field">Seu nome na mesa<input id="core-join-name" aria-label="Seu nome na mesa" value="'+myName+'" placeholder="Ex.: Cauã"></label>'+
    '<button class="fx-btn primary" data-core="join">Entrar</button>'+
    '<p class="fx-muted">Tem convite por link? Abra o link que o mestre mandou. Quer guardar suas mesas? <button class="home-link" data-home="conta">Crie uma conta grátis</button> e continue de qualquer aparelho.</p></article>'+
    '</section>'+

    publicTablesHtml()+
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

    '<section id="home-recursos" class="home-section"><h2>Dentro da mesa</h2>'+
    '<p class="home-section-sub">Tudo que a sessão pede, sem a tela virar um painel de avião.</p>'+
    '<div class="home-features">'+homeFeatureCards()+'</div></section>'+

    '<section id="home-como" class="home-section"><h2>Como funciona</h2>'+
    '<div class="home-how">'+
    '<article><h3>Para o mestre</h3><ol>'+
    '<li>Crie a sala e mande o código ou o link de convite no grupo.</li>'+
    '<li>Importe o mapa, desenhe paredes e portas, prepare a cena em segredo.</li>'+
    '<li>Mostre o tabuleiro quando quiser e conduza a sessão: iniciativa, documentos, clima e hora do dia na sua mão.</li>'+
    '<li>A campanha salva sozinha no servidor. Semana que vem, é só abrir e continuar.</li></ol></article>'+
    '<article><h3>Para o jogador</h3><ol>'+
    '<li>Abra o link ou digite o código e o seu nome. Sem cadastro.</li>'+
    '<li>Toque na sua peça e, se aparecer, em “É meu personagem”. Monte a ficha em Minha mesa, com o +.</li>'+
    '<li>Mova sua peça, abra portas, role os dados na bandeja e veja só o que seu personagem alcança.</li>'+
    '<li>Receba pistas e documentos direto na sua tela, com sigilo de verdade.</li></ol></article>'+
    '</div></section>'+

    '<section class="home-demo-band"><div><h2>Quer sentir antes de criar a sua?</h2>'+
    '<p>“A casa das bombas” é uma cena pronta para mexer sozinho: arraste os heróis, role os dados, abra a ficha e esconda o tabuleiro. Sem conta, sem compromisso.</p></div>'+
    '<button class="fx-btn primary" data-core="demo">Jogar a demonstração</button></section>'+

    '<section id="home-perguntas" class="home-section"><h2>Perguntas frequentes</h2>'+homeFaq()+'</section>'+

    '<section id="home-novidades" class="home-section"><h2>Novidades</h2>'+
    '<ul class="home-changelog">'+homeChangelog()+'</ul></section>'+

    '<footer class="home-footer">'+
    '<span class="home-brand"><span class="home-brand-mark" aria-hidden="true"></span>Frontiers VTT</span>'+
    '<p>Mesa virtual livre, sem sistema imposto, privada por padrão e pública se o mestre abrir. Feita para jogar junto, sem pressa e sem spoiler.</p>'+
    '<div class="core-row"><button class="fx-btn small primary" data-core="demo">Jogar a demonstração</button>'+
    '<button class="fx-btn small" data-home="ir-criar">Criar sala</button>'+
    '<button class="fx-btn small" data-home="conta">Entrar ou criar conta</button></div>'+
    '</footer></main>';
}
/* Guia curto da demonstração: aparece ao abrir "A casa das bombas"
   e some quando a pessoa fecha. Não bloqueia a mesa. */
function homeDemoGuide(){
  if(document.getElementById('home-demo-guia'))return;
  var host=document.querySelector('.core-table')||document.getElementById('root');
  if(!host)return;
  var guide=document.createElement('aside');
  guide.id='home-demo-guia';guide.className='home-demo-guide';
  guide.setAttribute('aria-label','Guia da demonstração');
  guide.innerHTML='<div><strong>Primeira vez? Toque nesta ordem</strong>'+
    '<ol><li>Arraste o Guerreiro e a Mecânica pelo mapa.</li>'+
    '<li>No trilho, abra <b>Dados</b>, toque no <b>d20</b> e depois em <b>Rolar</b>. A face de cima é o resultado.</li>'+
    '<li>Abra <b>Minha mesa</b>, toque no <b>+</b> e escolha <b>Barra</b> para montar sua primeira barrinha.</li>'+
    '<li>Toque em <b>Ocultar</b> no trilho para esconder o tabuleiro inteiro (só o mestre vê esse botão). <b>Mostrar</b> traz de volta, sem spoiler.</li></ol><p>Pode fechar este guia: a mesa continua aberta.</p></div>'+
    '<button class="fx-btn small primary" data-home="fechar-guia">Entendi, bora jogar</button>';
  host.insertBefore(guide,host.firstChild);
}
document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('[data-home]');
  if(btn){
    var act=btn.dataset.home;
    if(act==='conta'){
      if(typeof ACCOUNT!=='undefined'&&ACCOUNT.ready&&typeof accountOpenPanel==='function')accountOpenPanel();
      else toast('Conta fica disponível quando a mesa está publicada no servidor. Para jogar, código e nome já bastam.');
    }
    else if(act==='ir-criar'||act==='ir-entrar'){
      var target=document.getElementById(act==='ir-criar'?'home-criar':'home-entrar');
      if(target){
        target.scrollIntoView({behavior:'smooth',block:'start'});
        var field=target.querySelector('input');
        if(field)setTimeout(function(){field.focus({preventScroll:true})},450);
      }
    }
    else if(act==='fechar-guia'){
      var guide=document.getElementById('home-demo-guia');
      if(guide)guide.remove();
    }
    return;
  }
  /* depois que o núcleo abre a demonstração, mostra o guia curto */
  var coreBtn=e.target.closest&&e.target.closest('[data-core="demo"]');
  if(coreBtn)setTimeout(function(){
    if(typeof CORE!=='undefined'&&CORE.campaign&&CORE.campaign.state&&
       CORE.campaign.state.frontiers&&CORE.campaign.state.frontiers.demo&&
       CORE.campaign.state.frontiers.demo.active)homeDemoGuide();
  },60);
});
