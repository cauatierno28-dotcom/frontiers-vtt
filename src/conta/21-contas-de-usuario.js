/* ============================================================
   CONTAS DE USUÁRIO (Frente 4)
   Cadastro/login com e-mail e senha, perfil com nome e foto,
   minhas mesas, convite com papel e recuperação de senha.
   Sem servidor (arquivo local), o botão nem aparece e o modo
   aparelho-do-mestre continua como estava. Salas antigas por
   código + chave seguem funcionando; logado, o mestre vincula
   a sala antiga à conta com um toque.
   ============================================================ */
var ACCOUNT={token:'',user:null,ready:false};
try{ACCOUNT.token=localStorage.getItem('frontiers-conta-token')||''}catch(e){}
function accountSaveToken(t){ACCOUNT.token=t||'';try{t?localStorage.setItem('frontiers-conta-token',t):localStorage.removeItem('frontiers-conta-token')}catch(e){}}
async function accountApi(method,path,body){
  var headers={'Content-Type':'application/json'};
  if(ACCOUNT.token)headers['X-Account-Token']=ACCOUNT.token;
  if(typeof CLOUD!=='undefined'&&CLOUD.token)headers.Authorization='Bearer '+CLOUD.token;
  var r=await fetch(path,{method:method,headers:headers,body:body?JSON.stringify(body):undefined});
  var data=null;try{data=await r.json()}catch(e){}
  if(!r.ok)throw new Error((data&&data.error)||('servidor respondeu '+r.status));
  return data;
}
function accountAvatarHtml(user,size){
  if(user&&user.avatar)return '<img class="fx-conta-avatar" style="width:'+size+'px;height:'+size+'px" src="'+esc(user.avatar)+'" alt="">';
  var letter=((user&&user.name)||'?').trim().charAt(0).toUpperCase()||'?';
  return '<span class="fx-conta-avatar fx-conta-letra" style="width:'+size+'px;height:'+size+'px">'+esc(letter)+'</span>';
}
function accountRenderButton(){
  var old=document.getElementById('fx-conta-btn');if(old)old.remove();
  if(!ACCOUNT.ready)return;
  var b=document.createElement('button');
  b.id='fx-conta-btn';b.className='fx-conta-btn';b.type='button';
  b.innerHTML=ACCOUNT.user
    ? accountAvatarHtml(ACCOUNT.user,26)+'<span>'+esc(ACCOUNT.user.name)+'</span>'
    : '<span>Entrar</span>';
  b.title=ACCOUNT.user?'Minha conta e minhas mesas':'Entrar ou criar conta';
  b.onclick=function(){accountOpenPanel()};
  document.body.appendChild(b);
}
function accountClosePanel(){var p=document.getElementById('fx-conta-painel');if(p)p.remove()}
function accountPanel(html){
  accountClosePanel();
  var wrap=document.createElement('div');
  wrap.id='fx-conta-painel';wrap.className='fx-conta-fundo';
  wrap.innerHTML='<div class="fx-conta-card" role="dialog" aria-label="Conta Frontiers">'+html+'</div>';
  wrap.addEventListener('click',function(e){if(e.target===wrap)accountClosePanel()});
  document.body.appendChild(wrap);
  return wrap;
}
function accountField(id,label,type,extra){
  return '<label class="fx-conta-campo"><span>'+esc(label)+'</span>'
    +'<input id="'+id+'" type="'+type+'" '+(extra||'')+'></label>';
}
function accountMsg(el,text,ok){
  var m=el.querySelector('.fx-conta-msg');
  if(m){m.textContent=text||'';m.className='fx-conta-msg '+(ok?'ok':'erro')}
}
async function accountAfterLogin(data,extraHtml){
  accountSaveToken(data.token);ACCOUNT.user=data.user;
  try{localStorage.setItem('frontiers-amigos-nome',data.user.name);ME.name=data.user.name}catch(e){}
  accountRenderButton();
  if(extraHtml){accountPanel(extraHtml);return}
  accountOpenPanel();
  toast('Bem-vindo, '+data.user.name+'.');
}
function accountAuthForms(mode){
  var isRegister=mode==='cadastro',isForgot=mode==='recuperar';
  var html='<button class="fx-conta-fechar" type="button" aria-label="Fechar">×</button>'
    +'<h2>'+(isRegister?'Criar conta':isForgot?'Recuperar senha':'Entrar')+'</h2>'
    +'<p class="fx-conta-sub">Sua conta guarda suas mesas. Continue de qualquer aparelho, sem depender de chave guardada no navegador.</p>'
    +(isRegister?accountField('fxc-nome','Nome','text','autocomplete="name"'):'')
    +accountField('fxc-email','E-mail','email','autocomplete="email"')
    +(isForgot?'':accountField('fxc-senha','Senha','password','autocomplete="'+(isRegister?'new-password':'current-password')+'"'))
    +(isForgot?accountField('fxc-codigo','Código de recuperação','text','placeholder="Código do e-mail, do dono da mesa ou seu código pessoal"')
      +accountField('fxc-nova','Nova senha','password','autocomplete="new-password"'):'')
    +'<p class="fx-conta-msg" role="status"></p>'
    +'<button class="fx-conta-primario" id="fxc-enviar" type="button">'
    +(isRegister?'Criar conta':isForgot?'Trocar a senha':'Entrar')+'</button>'
    +'<div class="fx-conta-links">'
    +(isRegister?'<button type="button" data-modo="login">Já tenho conta</button>'
      :'<button type="button" data-modo="cadastro">Criar conta</button>')
    +(isForgot?'<button type="button" data-modo="login">Voltar ao login</button>'
      :'<button type="button" data-modo="recuperar">Esqueci minha senha</button>')
    +'</div>'
    +(isForgot?'<button class="fx-conta-secundario" id="fxc-pedir" type="button">Pedir um código novo</button>':'');
  var el=accountPanel(html);
  el.querySelector('.fx-conta-fechar').onclick=accountClosePanel;
  el.querySelectorAll('[data-modo]').forEach(function(b){
    b.onclick=function(){accountAuthForms(b.getAttribute('data-modo'))};
  });
  var pedir=el.querySelector('#fxc-pedir');
  if(pedir)pedir.onclick=async function(){
    try{
      var out=await accountApi('POST','/api/auth/forgot',{email:el.querySelector('#fxc-email').value});
      accountMsg(el,out.message,true);
    }catch(e){accountMsg(el,e.message)}
  };
  el.querySelector('#fxc-enviar').onclick=async function(){
    var email=el.querySelector('#fxc-email').value;
    try{
      if(isRegister){
        var created=await accountApi('POST','/api/auth/register',{
          name:el.querySelector('#fxc-nome').value,email:email,
          password:el.querySelector('#fxc-senha').value});
        await accountAfterLogin(created,
          '<h2>Conta criada</h2><p class="fx-conta-sub">Guarde seu código de recuperação pessoal. Ele só aparece agora e troca sua senha mesmo sem e-mail configurado.</p>'
          +'<p class="fx-conta-codigo">'+esc(created.recoveryCode)+'</p>'
          +'<button class="fx-conta-primario" type="button" onclick="accountOpenPanel()">Guardei, continuar</button>');
      }else if(isForgot){
        var reset=await accountApi('POST','/api/auth/reset',{email:email,
          code:el.querySelector('#fxc-codigo').value,
          password:el.querySelector('#fxc-nova').value});
        await accountAfterLogin(reset,
          '<h2>Senha trocada</h2><p class="fx-conta-sub">Novo código de recuperação pessoal, guarde: ele só aparece agora.</p>'
          +'<p class="fx-conta-codigo">'+esc(reset.recoveryCode)+'</p>'
          +'<button class="fx-conta-primario" type="button" onclick="accountOpenPanel()">Guardei, continuar</button>');
      }else{
        var logged=await accountApi('POST','/api/auth/login',
          {email:email,password:el.querySelector('#fxc-senha').value});
        await accountAfterLogin(logged);
      }
    }catch(e){accountMsg(el,e.message)}
  };
}
async function accountOpenPanel(){
  if(!ACCOUNT.user){accountAuthForms('login');return}
  var el=accountPanel('<button class="fx-conta-fechar" type="button" aria-label="Fechar">×</button>'
    +'<div class="fx-conta-perfil">'+accountAvatarHtml(ACCOUNT.user,54)
    +'<div><h2>'+esc(ACCOUNT.user.name)+'</h2><p class="fx-conta-sub">'+esc(ACCOUNT.user.email)+'</p></div></div>'
    +'<h3>Minhas mesas</h3><div class="fx-conta-mesas"><p class="fx-conta-sub">Carregando…</p></div>'
    +'<div class="fx-conta-acoes"></div>'
    +'<details class="fx-conta-perfil-editar"><summary>Editar perfil</summary>'
    +accountField('fxc-perfil-nome','Nome','text','value="'+esc(ACCOUNT.user.name)+'"')
    +'<label class="fx-conta-campo"><span>Foto</span><input id="fxc-perfil-foto" type="file" accept="image/*"></label>'
    +'<button class="fx-conta-secundario" id="fxc-perfil-salvar" type="button">Salvar perfil</button></details>'
    +'<p class="fx-conta-msg" role="status"></p>'
    +'<button class="fx-conta-secundario" id="fxc-sair" type="button">Sair da conta</button>');
  el.querySelector('.fx-conta-fechar').onclick=accountClosePanel;
  el.querySelector('#fxc-sair').onclick=async function(){
    try{await accountApi('POST','/api/auth/logout',{})}catch(e){}
    accountSaveToken('');ACCOUNT.user=null;accountRenderButton();accountClosePanel();
    toast('Você saiu da conta. A mesa continua salva no servidor.');
  };
  el.querySelector('#fxc-perfil-salvar').onclick=function(){
    var name=el.querySelector('#fxc-perfil-nome').value;
    var file=el.querySelector('#fxc-perfil-foto').files[0];
    var send=function(avatar){
      accountApi('PUT','/api/auth/profile',{name:name,avatar:avatar})
        .then(function(out){ACCOUNT.user=out.user;accountRenderButton();accountMsg(el,'Perfil salvo.',true)})
        .catch(function(e){accountMsg(el,e.message)});
    };
    if(!file){send(ACCOUNT.user.avatar||'');return}
    var img=new Image();
    img.onload=function(){
      var c=document.createElement('canvas');c.width=c.height=160;
      var ctx=c.getContext('2d');var side=Math.min(img.width,img.height);
      ctx.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,160,160);
      send(c.toDataURL('image/jpeg',0.82));
    };
    img.onerror=function(){accountMsg(el,'Não consegui ler essa foto.')};
    img.src=URL.createObjectURL(file);
  };
  /* ações da mesa atual: convidar e vincular sala antiga */
  var actions=el.querySelector('.fx-conta-acoes');
  var code=(typeof CLOUD!=='undefined'&&CLOUD.code)||'';
  if(code&&CLOUD.role==='mestre'){
    actions.innerHTML='<h3>Convidar para esta mesa</h3>'
      +'<p class="fx-conta-sub">Escolha o papel e gere o link: ele é de uso único e vale 14 dias. Para chamar o grupo todo de uma vez, use “Copiar link de convite” no topo da mesa.</p>'
      +'<div class="fx-conta-convite"><select id="fxc-papel">'
      +'<option value="jogador">Jogador</option><option value="espectador">Espectador</option>'
      +'<option value="mestre">Mestre</option></select>'
      +'<button class="fx-conta-secundario" id="fxc-convidar" type="button">Gerar link de convite</button></div>'
      +'<p class="fx-conta-convite-link"></p>'
      +'<button class="fx-conta-secundario" id="fxc-membros" type="button">Ver membros</button>'
      +'<div class="fx-conta-membros"></div>';
    actions.querySelector('#fxc-convidar').onclick=async function(){
      try{
        var inv=await accountApi('POST','/api/rooms/'+code+'/invites',
          {role:actions.querySelector('#fxc-papel').value,maxUses:1,expiresDays:14});
        var link=location.origin+inv.link;
        actions.querySelector('.fx-conta-convite-link').textContent=link;
        try{await navigator.clipboard.writeText(link);toast('Link de convite copiado.')}catch(e){}
      }catch(e){accountMsg(el,e.message)}
    };
    actions.querySelector('#fxc-membros').onclick=async function(){
      try{
        var out=await accountApi('GET','/api/rooms/'+code+'/members');
        actions.querySelector('.fx-conta-membros').innerHTML=out.members.map(function(m){
          return '<div class="fx-conta-membro">'+accountAvatarHtml(m,28)
            +'<span>'+esc(m.name)+' · '+esc(m.role)+(m.owner?' · dono':'')+'</span>'
            +(m.owner?'':'<button type="button" data-remover="'+esc(m.userId)+'">Remover</button>')
            +'</div>';
        }).join('')||'<p class="fx-conta-sub">Nenhum membro com conta ainda.</p>';
        actions.querySelectorAll('[data-remover]').forEach(function(b){
          b.onclick=async function(){
            if(!fxConfirmOnce('remover-'+b.getAttribute('data-remover'),'Remover o acesso dessa pessoa?'))return;
            try{await accountApi('DELETE','/api/rooms/'+code+'/members/'+b.getAttribute('data-remover'));
              toast('Acesso removido.');accountOpenPanel();}
            catch(e){accountMsg(el,e.message)}
          };
        });
      }catch(e){accountMsg(el,e.message)}
    };
  }
  var stored=code&&typeof cloudStore==='function'?cloudStore(code):null;
  if(code&&stored&&stored.gmKey){
    var claim=document.createElement('button');
    claim.className='fx-conta-secundario';claim.type='button';
    claim.textContent='Vincular esta mesa antiga à minha conta';
    claim.onclick=async function(){
      try{
        await accountApi('POST','/api/rooms/'+code+'/claim',{gmKey:stored.gmKey});
        toast('Mesa vinculada à sua conta. Agora ela aparece em Minhas mesas.');
        accountOpenPanel();
      }catch(e){accountMsg(el,e.message)}
    };
    actions.appendChild(claim);
  }
  try{
    var out=await accountApi('GET','/api/me/rooms');
    var box=el.querySelector('.fx-conta-mesas');
    box.innerHTML=out.rooms.length?out.rooms.map(function(r){
      return '<a class="fx-conta-mesa" href="'+esc(r.link)+'"><span><strong>'+esc(r.name)+'</strong>'
        +'<small>'+esc(r.code)+' · '+esc(r.role)+(r.owner?' · dono':'')
        +(r.curtainHidden?' · tabuleiro oculto':'')+'</small></span><span>Abrir</span></a>';
    }).join(''):'<p class="fx-conta-sub">Nenhuma mesa ligada à sua conta ainda. Crie uma mesa logado ou aceite um convite.</p>';
  }catch(e){accountMsg(el,e.message)}
}
async function accountAcceptInviteFromUrl(){
  var params=new URLSearchParams(location.search);
  var invite=params.get('convite');
  if(!invite)return;
  try{
    var preview=await accountApi('GET','/api/invites/'+encodeURIComponent(invite));
    if(!ACCOUNT.user){
      toast('Convite para '+preview.roomName+' como '+preview.role+'. Faça login para aceitar.');
      accountAuthForms('login');
      return;
    }
    var out=await accountApi('POST','/api/invites/'+encodeURIComponent(invite)+'/accept',{});
    toast('Você entrou em '+out.room.name+' como '+out.role+'.');
    history.replaceState(null,'',out.room.link);
  }catch(e){toast(e.message)}
}
async function accountInit(){
  if(typeof cloudDetect!=='function')return;
  var has=await cloudDetect();
  if(!has)return;
  ACCOUNT.ready=true;
  if(ACCOUNT.token){
    try{ACCOUNT.user=(await accountApi('GET','/api/auth/me')).user}
    catch(e){accountSaveToken('');ACCOUNT.user=null}
  }
  accountRenderButton();
  accountAcceptInviteFromUrl();
}
setTimeout(accountInit,700);
