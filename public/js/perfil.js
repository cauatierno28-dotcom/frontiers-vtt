/* Conta opcional: tarefas e coleções pertencem à pessoa, não ao navegador. */
(function(){
'use strict';
const UI=s=>window.FrontiersIdioma?.t(s)||s;
const dialog=document.getElementById('profile-dialog'), content=document.getElementById('profile-content');
const status=document.getElementById('profile-status'), e=App.esc;
const labels={campaign:'Campanha',oneshot:'One-shot',minicampaign:'Minicampanha',test:'Mesa de teste',other:'Outra'};
const colors={violeta:'Violeta',ciano:'Ciano',ambar:'Âmbar',esmeralda:'Esmeralda',rosa:'Rosa',cinza:'Cinza'};
const icons=['✧','☾','◆','✦','♜','⬡','⚡','✿'];
let number=0,tab="rooms",view="all",search="",vfxSearch="",social=null,socialOwner="",socialSeq=0,currentProfile=null;
const fold=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const notice=s=>{status.textContent=s||'';};
const format=n=>new Date(n).toLocaleDateString(window.FrontiersIdioma.lang());
function formValues(form){return Object.fromEntries(new FormData(form));}
function options(options,selected,localize=false){return options.map(([v,label])=>'<option value="'+e(v)+'"'+(v===selected?' selected':'')+'>'+e(localize?UI(label):label)+'</option>').join('');}
function bindForm(selector,action){
 const form=content.querySelector(selector);if(!form)return;
 form.addEventListener('submit',async ev=>{ev.preventDefault();const button=ev.submitter;try{if(button)button.disabled=true;await action(formValues(form),button);}catch(err){notice(err.message);}finally{if(button)button.disabled=false;}});
}
function bind(id,fn){
 const button=content.querySelector(id);if(!button)return;
 button.onclick=async()=>{button.disabled=true;try{await fn();}catch(err){notice(err.message);}finally{button.disabled=false;}};
}
const loginLabels={google:"Google",discord:"Discord"};
let providerList;
function providerPanel(mode,linked=[]){
 const section=document.createElement('section'),title=document.createElement('h3');
 section.className='pf-providers';
 title.textContent=mode==='link'?UI("Logins conectados"):UI("Ou use outro login");
 section.append(title);
 const row=document.createElement('div');row.className='profile-row';section.append(row);
 const msg=document.createElement('p');msg.className='muted';section.append(msg);
 const guide=mode==='register'?UI("Use esta opção só se ainda não tem uma conta do Frontiers."):
   mode==='link'?UI("Conecte outro login ao mesmo perfil. Suas mesas, amizades e estatísticas não mudam."):
   UI("Já usa senha no Frontiers? Entre com ela primeiro e conecte outro login em Meu perfil.");
 function paint(ps){
  row.replaceChildren();
  for(const p of Object.keys(loginLabels)){
   if(!ps.includes(p)&&!linked.includes(p))continue;
   const name=loginLabels[p],b=document.createElement('button');b.type='button';b.className='btn';
   b.textContent=linked.includes(p)?name+UI(" conectado"):(mode==='link'?UI("Conectar "):mode==='register'?UI("Criar com "):UI("Entrar com "))+name;
   b.disabled=linked.includes(p);
   b.addEventListener('click',async()=>{
    b.disabled=true;notice(UI("Abrindo ")+name+'…');
    try{const r=await App.socialLogin('/start',{provider:p,mode,returnTo:location.pathname});location.assign(r.redirect);}
    catch(err){notice(err.message);b.disabled=false;}
   });
   row.append(b);
  }
  msg.textContent=ps.length?guide:UI("Google e Discord ainda não estão configurados nesta versão. O acesso com senha e como convidado continua normal.");
 }
 if(providerList)paint(providerList);
 else{App.socialLogin().then(r=>{providerList=r.providers;paint(providerList);}).catch(()=>paint([]));}
 return section;
}
async function resumeSocial(outcome){
 if(!dialog.open)dialog.showModal();
 if(outcome!=='voltar'){
  await load();
  const m={cancelado:UI("Login cancelado. Nada foi alterado."),expirado:UI("A confirmação expirou. Tente de novo."),falhou:UI("Não deu para confirmar o login. Tente de novo.")};
  notice(m[outcome]||UI("Não deu para concluir o login."));return;
 }
 content.textContent=UI("Conferindo retorno do login…");
 let p;
 try{p=(await App.socialLogin('/pending')).pending;}
 catch(err){await load();notice(err.message);return;}
 if(!p||!Object.hasOwn(loginLabels,p.provider)){await load();notice(UI("A confirmação expirou. Comece o login de novo."));return;}
 const name=loginLabels[p.provider],creating=p.mode==='register';
 content.innerHTML='<section class="pf-providers"><h3>'+e(p.mode==='link'?UI("Conectar ")+name:creating?UI("Criar conta com ")+name:UI("Entrar com ")+name)+'</h3>'+
  '<p class="muted">'+(p.mode==='link'?UI("Confirme para usar esse login na conta atual, sem criar outra."):creating?UI("Escolha um usuário para seus amigos encontrarem. Se já tem conta, volte e conecte o login a ela."):UI("Confirme para voltar às mesas salvas na conta conectada."))+'</p>'+
  '<form id="pf-social-finish">'+(creating?("<label>" + UI("Usuário") + "<input name=\"username\" minlength=\"3\" maxlength=\"24\" autocomplete=\"username\" required></label><label>" + UI("Nome no perfil") + "<input name=\"displayName\" maxlength=\"40\" autocomplete=\"nickname\"></label>"):'')+
  '<div class="profile-row"><button type="submit" class="btn primary">'+(p.mode==='link'?UI("Confirmar vínculo"):creating?UI("Criar perfil"):UI("Confirmar entrada"))+("</button><button type=\"button\" class=\"btn\" id=\"pf-social-cancel\">" + UI("Voltar") + "</button></div></form></section>");
 bindForm('#pf-social-finish',async v=>{
   const r=await App.socialLogin('/finish',v);
   if(r.mode==='link')tab='settings';else{await App.refreshAccount();tab='rooms';}
   await load();notice(r.mode==='link'?name+UI(" conectado ao mesmo perfil."):UI("Você entrou com ")+name+'.');
 });
 bind('#pf-social-cancel',async()=>{await App.socialLogin('/cancel',{});await load();notice(UI("Login cancelado."));});
}
function auth(mode='login'){
 const register=mode==='register';
 content.innerHTML=("<section><p class=\"muted\">" + UI("Entre para guardar suas mesas e seus VFX. Convidados ainda podem usar o link da mesa sem conta.") + "</p><form id=\"pf-login\"><label>" + UI("Usuário") + "<input name=\"username\" required minlength=\"3\" maxlength=\"24\" autocomplete=\"username\"></label>")+
  (register?("<label>" + UI("Nome no perfil") + "<input name=\"displayName\" maxlength=\"40\" autocomplete=\"nickname\"></label>"):'')+
  ("<label>" + UI("Senha") + "<input name=\"password\" type=\"password\" required minlength=\"8\" maxlength=\"128\" autocomplete=\"")+(register?'new-password':'current-password')+'"></label><button type="submit" class="btn primary">'+(register?UI("Criar minha conta"):'Entrar')+'</button></form><button type="button" class="btn" id="pf-switch">'+(register?UI("Já tenho conta"):UI("Criar uma conta"))+'</button></section>';
 if(!content.querySelector('#pf-guest')){const guest=document.createElement('button');guest.type='button';guest.className='btn';guest.id='pf-guest';guest.textContent=UI("Continuar como convidado");content.querySelector('section').append(guest);}
 content.querySelector('section').append(providerPanel(register?'register':'login'));
 bind('#pf-guest',()=>dialog.close());
 bind('#pf-switch',()=>{notice('');auth(register?'login':'register');});
 bindForm('#pf-login',async v=>{
   if(register)await App.registerAccount(v.username,v.password,v.displayName||undefined);
   else await App.loginAccount(v.username,v.password);
   await load();notice(register?UI("Conta criada."):UI("Você entrou na sua conta."));
 });
}
function draw(p){
 if(socialOwner!==p.username){social=null;socialOwner=p.username;socialSeq++;}
 currentProfile=p;
 const code=App.roomCode(), signed=!!p.rooms.find(x=>x.code===code);
 const sortRooms=[...p.rooms].sort((a,b)=>Number(b.favorite)-Number(a.favorite)||b.lastVisited-a.lastVisited);
 const recently=p.rooms[0];
 const shownAttr=key=>tab===key?'':' hidden';
 const nav=(key,name)=>'<button type="button" class="btn" data-profile-tab="'+key+'" aria-pressed="'+(tab===key)+'">'+name+'</button>';
 const rooms=sortRooms.map(row=>'<article class="profile-card pf-room" data-room-filter="'+e(fold(row.name+' '+UI(labels[row.kind])))+'" data-is-favorite="'+row.favorite+'" data-room-kind="'+e(row.kind)+'"><div class="pf-room-head"><div><span class="pf-badge">'+e(UI(labels[row.kind]))+'</span><strong class="pf-room-title">'+e(row.name)+'</strong></div><button type="button" class="btn pf-star" data-fav="'+e(row.code)+'" aria-pressed="'+row.favorite+'" aria-label="'+(row.favorite?UI("Desfavoritar"):UI("Favoritar"))+' '+e(row.name)+'">'+(row.favorite?'★':'☆')+'</button></div><p class="muted">'+e(UI(labels[row.kind]))+' · '+e(({mestre:UI("Mestre"),espectador:UI("Espectador")})[row.role]||UI("Jogador"))+' · '+row.sessions+' '+(row.sessions===1?UI("sessão"):UI("sessões"))+
  (row.lastSession?UI(" · Última: ")+e(format(row.lastSession)):'')+'</p><div class="profile-row"><button type="button" class="btn primary" data-resume="'+e(row.code)+("\">" + UI("Voltar à mesa") + "</button>")+
  (row.inviteOnly?'<span class="muted">'+e(window.FrontiersAccess?.protectedNotice(row.role==='mestre')||'Convite protegido.')+'</span>':('<button type="button" class="btn" data-invite="'+e(row.code)+'">'+UI("Copiar convite")+'</button>'))+
  (row.role==='mestre'&&code===row.code?'<button type="button" class="btn" data-session="'+e(row.code)+("\">" + UI("Registrar sessão") + "</button>"):'')+'</div>'+
  (row.role==='mestre'?("<details><summary>" + UI("Editar mesa") + "</summary><form data-edit=\"")+e(row.code)+("\"><label>" + UI("Nome da mesa") + "<input name=\"name\" maxlength=\"80\" required value=\"")+e(row.name)+("\"></label><label>" + UI("Tipo de mesa") + "<select name=\"kind\" aria-label=\"" + UI("Tipo de mesa") + "\">")+options(Object.entries(labels),row.kind,true)+("</select></label><button type=\"submit\" class=\"btn\">" + UI("Salvar mesa") + "</button></form></details>"):'')+'</article>').join('');
 const vfx=p.vfx.map(x=>'<article class="profile-card pf-vfx-card" data-vfx-filter="'+e(fold(x.name))+'"><div><strong>'+e(x.name)+("</strong><p class=\"muted\">" + UI("Cópia pessoal ·") + " ")+e(format(x.createdAt))+'</p></div><button type="button" class="btn" data-delete-vfx="'+e(x.id)+'" aria-label="Excluir '+e(x.name)+("\">" + UI("Excluir cópia") + "</button></article>")).join('');
 const resume=recently?("<div class=\"pf-continue\"><div><small>" + UI("ÚLTIMA MESA ABERTA") + "</small><strong>")+e(recently.name)+'</strong></div><button type="button" class="btn primary" data-resume="'+e(recently.code)+("\">" + UI("Continuar") + "</button></div>"):'';
 content.innerHTML='<section class="pf-hero"><div class="profile-row"><span class="profile-avatar" data-color="'+e(p.custom.color)+'">'+e(p.custom.icon)+("</span><div><p class=\"pf-kicker\">" + UI("CENTRAL DO JOGADOR") + "</p><h3>")+e(p.displayName)+'</h3><p class="muted">@'+e(p.username)+'</p></div></div>'+
  (p.custom.bio?'<p class="pf-bio">'+e(p.custom.bio)+'</p>':'')+
  '<div class="pf-metrics"><span><strong>'+p.rooms.length+("</strong> " + UI("Mesas") + "</span><span><strong>")+p.rooms.reduce((a,r)=>a+r.sessions,0)+("</strong> " + UI("Sessões") + "</span><span><strong>")+p.vfx.length+("</strong> VFX</span></div><div class=\"pf-critical\" aria-label=\"" + UI("Estatísticas privadas de D20") + "\"><div class=\"pf-critical-good\"><span aria-hidden=\"true\">✦</span><div><strong data-pf-critical>")+p.criticals.critical+("</strong><small>" + UI("Críticos · 20 natural") + "</small></div></div><div class=\"pf-critical-bad\"><span aria-hidden=\"true\">◇</span><div><strong data-pf-fumble>")+p.criticals.fumble+("</strong><small>" + UI("Falhas críticas · 1 natural") + "</small></div></div></div></section>")+
  ("<nav class=\"pf-tabs\" aria-label=\"" + UI("Seções do perfil") + "\">")+nav('rooms',UI("Minhas mesas"))+nav('vfx',UI("Meus VFX"))+nav('friends',UI("Amigos"))+nav('awards',UI("Conquistas"))+nav('settings',UI("Meu perfil"))+'</nav>'+
  '<section data-profile-panel="rooms"'+shownAttr('rooms')+'>'+resume+
  (code&&!signed?("<button type=\"button\" class=\"btn primary\" id=\"pf-link\">" + UI("Vincular esta mesa à minha conta") + "</button>"):'')+
  (rooms?("<div class=\"pf-filters\"><label>" + UI("Buscar mesas") + "<input id=\"pf-search\" type=\"search\" placeholder=\"" + UI("Nome ou tipo da mesa") + "\" value=\"")+e(search)+("\"></label><label>" + UI("Mostrar") + "<select id=\"pf-view\" aria-label=\"" + UI("Filtrar mesas") + "\">")+options([['all',UI("Todas")],['fav',UI("Favoritas")],...Object.entries(labels)],view,true)+("</select></label></div><p id=\"pf-empty\" class=\"muted\" hidden>" + UI("Nenhuma mesa combina com o filtro.") + "</p>"):'')+
  '<div class="profile-list">'+(rooms||("<p class=\"muted\">" + UI("Nenhuma mesa vinculada ainda. Crie uma mesa com sua conta ou vincule uma que já esteja aberta.") + "</p>"))+'</div></section>'+
  '<section data-profile-panel="vfx"'+shownAttr('vfx')+("><h3>" + UI("Minha biblioteca de VFX") + "</h3><p class=\"muted\">" + UI("Suas cópias acompanham a conta e podem ser usadas nas mesas com o Estúdio ativo.") + "</p>")+
  (vfx?("<label>" + UI("Buscar VFX") + "<input id=\"pf-vfx-search\" type=\"search\" placeholder=\"" + UI("Nome do efeito") + "\" value=\"")+e(vfxSearch)+("\"></label><p id=\"pf-vfx-empty\" class=\"muted\" hidden>" + UI("Nenhum efeito combina com a busca.") + "</p>"):'')+
  '<div class="profile-list">'+(vfx||("<p class=\"muted\">" + UI("Você ainda não recebeu cópias.") + "</p>"))+("</div><button type=\"button\" class=\"btn\" id=\"pf-import\">" + UI("Trazer VFX de convidado deste navegador") + "</button></section>")+
  '<section data-profile-panel="friends"'+shownAttr('friends')+' id="pf-social"></section><section data-profile-panel="awards"'+shownAttr('awards')+' id="pf-awards"></section>'+
  '<section data-profile-panel="settings"'+shownAttr('settings')+("><details open><summary>" + UI("Personalizar perfil") + "</summary><form id=\"pf-edit\"><label>" + UI("Nome de exibição") + "<input name=\"displayName\" required maxlength=\"40\" value=\"")+e(p.displayName)+'"></label><label>Bio<textarea name="bio" maxlength="160">'+e(p.custom.bio)+("</textarea></label><div class=\"pf-filters\"><label>" + UI("Símbolo") + "<select name=\"icon\" aria-label=\"" + UI("Símbolo do perfil") + "\">")+options(icons.map(x=>[x,x]),p.custom.icon)+("</select></label><label>" + UI("Cor do perfil") + "<select name=\"color\" aria-label=\"" + UI("Cor do perfil") + "\">")+options(Object.entries(colors),p.custom.color,true)+("</select></label></div><button type=\"submit\" class=\"btn\">" + UI("Salvar perfil") + "</button></form></details>")+
  (p.signIn?.password!==false?("<details><summary>" + UI("Alterar senha") + "</summary><form id=\"pf-pass\"><label>" + UI("Senha atual") + "<input name=\"current\" required type=\"password\" autocomplete=\"current-password\"></label><label>" + UI("Nova senha") + "<input name=\"newPassword\" required minlength=\"8\" maxlength=\"128\" type=\"password\" autocomplete=\"new-password\"></label><p class=\"muted\">" + UI("Outros aparelhos vão precisar entrar de novo.") + "</p><button type=\"submit\" class=\"btn\">" + UI("Alterar senha") + "</button></form></details>"):'')+("<footer><button type=\"button\" class=\"btn\" id=\"pf-logout\">" + UI("Sair da conta") + "</button></footer></section>");
 const settingsPanel=content.querySelector('[data-profile-panel=settings]');
 settingsPanel.insertBefore(providerPanel('link',p.signIn?.linked||[]),settingsPanel.querySelector('footer'));
 function changeTab(next){
   tab=next;
   content.querySelectorAll('[data-profile-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.profileTab===next)));
   content.querySelectorAll('[data-profile-panel]').forEach(panel=>panel.hidden=panel.dataset.profilePanel!==next);
   if(next==='friends'||next==='awards')syncSocial(next==='awards');
 }
 content.querySelectorAll('[data-profile-tab]').forEach(b=>b.onclick=()=>changeTab(b.dataset.profileTab));
 function filterRooms(){
   const cards=[...content.querySelectorAll('[data-room-filter]')],term=fold(search.trim());
   for(const card of cards)card.hidden=!card.dataset.roomFilter.includes(term)||!(view==='all'||view==='fav'&&card.dataset.isFavorite==='true'||view===card.dataset.roomKind);
   const empty=content.querySelector('#pf-empty');if(empty)empty.hidden=cards.some(c=>!c.hidden);
 }
 function filterVfx(){
   const cards=[...content.querySelectorAll('[data-vfx-filter]')],term=fold(vfxSearch.trim());
   for(const card of cards)card.hidden=!card.dataset.vfxFilter.includes(term);
   const empty=content.querySelector('#pf-vfx-empty');if(empty)empty.hidden=cards.some(c=>!c.hidden);
 }
 const roomSearch=content.querySelector('#pf-search');if(roomSearch)roomSearch.oninput=()=>{search=roomSearch.value;filterRooms();};
 const roomView=content.querySelector('#pf-view');if(roomView)roomView.onchange=()=>{view=roomView.value;filterRooms();};
 const effectSearch=content.querySelector('#pf-vfx-search');if(effectSearch)effectSearch.oninput=()=>{vfxSearch=effectSearch.value;filterVfx();};
 filterRooms();filterVfx();drawSocial();
 if(!social)syncSocial(tab==='awards');
 content.querySelectorAll('[data-fav]').forEach(b=>b.onclick=async()=>{
   b.disabled=true;
   try{const next=b.getAttribute('aria-pressed')!=='true';const r=await App.getProfile('/rooms/'+encodeURIComponent(b.dataset.fav)+'/favorite','PATCH',{favorite:next});draw(r.profile);notice(next?UI("Mesa favoritada."):UI("Mesa removida dos favoritos."));}
   catch(err){notice(err.message);}finally{b.disabled=false;}
 });
 bindForm('#pf-edit',async v=>{const r=await App.getProfile('','PATCH',v);draw(r.profile);notice(UI("Perfil salvo."));});
 bindForm('#pf-pass',async v=>{await App.getProfile('/password','POST',v);await load();notice(UI("Senha alterada."));});
 bind('#pf-link',async()=>{await App.api('profile.link',{});await load();notice(UI("Mesa vinculada à sua conta."));});
 bind('#pf-import',async()=>{
   if(!confirm(UI("Mover para sua conta os efeitos que estão na biblioteca de convidado deste navegador?")))return;
   const r=await App.getProfile('/vfx/import-guest','POST',{});await load();notice(r.copied?r.copied+' efeito(s) movido(s) para a conta.':UI("Nenhum efeito de convidado para importar."));
 });
 bind('#pf-logout',async()=>{await App.logoutAccount();tab='rooms';search='';vfxSearch='';view='all';social=null;socialOwner='';currentProfile=null;socialSeq++;auth();notice(UI("Você saiu da conta."));});
 content.querySelectorAll('[data-resume]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await App.resumeProfileRoom(b.dataset.resume);dialog.close();}catch(err){notice(err.message);}finally{b.disabled=false;}});
 content.querySelectorAll('[data-invite]').forEach(b=>b.onclick=()=>{App.copyText(location.origin+'/sala/'+b.dataset.invite);notice(UI("Convite pronto para compartilhar."));});
 content.querySelectorAll('[data-edit]').forEach(f=>f.onsubmit=async ev=>{ev.preventDefault();try{const r=await App.getProfile('/rooms/'+encodeURIComponent(f.dataset.edit),'PATCH',formValues(f));draw(r.profile);notice(UI("Mesa atualizada."));}catch(err){notice(err.message);}});
 content.querySelectorAll('[data-session]').forEach(b=>b.onclick=async()=>{if(!confirm(UI("Registrar uma sessão para os jogadores conectados agora?")))return;b.disabled=true;try{const r=await App.getProfile('/rooms/'+encodeURIComponent(b.dataset.session)+'/session','POST',{});draw(r.profile);notice(UI("Sessão registrada."));}catch(err){notice(err.message);}finally{b.disabled=false;}});
 content.querySelectorAll('[data-delete-vfx]').forEach(b=>b.onclick=async()=>{if(!confirm(UI("Excluir só a sua cópia desse efeito?")))return;b.disabled=true;try{await App.getProfile('/vfx/'+encodeURIComponent(b.dataset.deleteVfx),'DELETE');await load();notice(UI("Cópia excluída."));}catch(err){notice(err.message);}finally{b.disabled=false;}});
}
const socialActions={
 'friend.accept':UI("Aceitar amizade"),'friend.decline':UI("Recusar amizade"),'friend.cancel':UI("Cancelar pedido"),
 'friend.remove':UI("Remover amigo"),'block':UI("Bloquear"),'unblock':UI("Desbloquear"),
 'share.accept':UI("Aceitar"),'share.decline':UI("Recusar"),'share.cancel':UI("Cancelar envio")
};
const socialButton=(act,person,record)=>'<button type="button" class="btn" data-social-action="'+e(act)+'" data-person="'+e(person||'')+'" data-record="'+e(record||'')+'">'+e(UI(socialActions[act]))+'</button>';
function personLabel(p){
 const label=p||{name:UI("Conta indisponível"),username:''};
 return '<span class="pf-person"><span class="pf-friend-icon" aria-hidden="true">'+e(label.icon||'✧')+'</span><span><strong>'+e(label.name)+'</strong><small>@'+e(label.username)+'</small></span></span>';
}
function drawSocial(){
 const root=content.querySelector('#pf-social'),awards=content.querySelector('#pf-awards');
 if(!root||!awards)return;
 const nav=content.querySelector('[data-profile-tab="friends"]');
 nav.textContent=UI("Amigos")+(social?.unread?' ('+social.unread+')':'');
 if(!social){root.innerHTML=("<p class=\"muted\">" + UI("Carregando a central de amigos…") + "</p>");awards.innerHTML=("<p class=\"muted\">" + UI("Carregando conquistas…") + "</p>");return;}
 const b=(act,p)=>socialButton(act,p.username);
 const cards=(list,fn)=>list.map(p=>'<article class="profile-card pf-person-card">'+personLabel(p)+'<div class="profile-row">'+fn(p)+'</div></article>').join('');
 const friends=cards(social.friends,p=>b('friend.remove',p)+b('block',p));
 const incoming=cards(social.incoming,p=>b('friend.accept',p)+b('friend.decline',p)+b('block',p));
 const outgoing=cards(social.outgoing,p=>b('friend.cancel',p));
 const blocked=cards(social.blocked,p=>b('unblock',p));
 const inbox=social.inbox.map(i=>{
   const statusLabel=i.status==='pending'?UI("Pendente"):i.status==='accepted'?UI("Aceito"):UI("Recusado");
   const actions=i.status==='pending'?(i.direction==='in'?socialButton('share.accept','',i.id)+socialButton('share.decline','',i.id):socialButton('share.cancel','',i.id)):'';
   const open=i.code?'<a class="btn primary" href="/sala/'+e(i.code)+'">' + UI("Abrir convite da mesa") + '</a>':'';
   return '<article class="profile-card"><span class="pf-badge">'+(i.kind==='room'?UI("Mesa"):'VFX')+' · '+statusLabel+'</span><strong>'+e(i.title)+'</strong><p class="muted">'+(i.direction==='in'?UI("De"):UI("Para"))+' @'+e(i.by?.username||'')+' · '+e(format(i.at))+'</p><div class="profile-row">'+actions+open+'</div></article>';
 }).join('');
 const selected=social.friends.map(p=>[p.username,p.name+' @'+p.username]);
 const roomOptions=currentProfile?.rooms.filter(r=>r.role==='mestre'&&!r.inviteOnly).map(r=>[r.code,r.name])||[];
 const vfxOptions=currentProfile?.vfx.map(v=>[v.id,v.name])||[];
 root.innerHTML=("<h3>" + UI("Central de amigos") + "</h3><p class=\"muted\">" + UI("Adicione pelo @ exato. A amizade só começa quando a outra pessoa aceitar.") + "</p><button class=\"btn\" type=\"button\" id=\"pf-copy-handle\">" + UI("Copiar meu @") + "</button>")+
  '<form id="pf-friend-add"><label>' + UI("@ do amigo") + '<input name="username" placeholder="' + UI("@nome-do-amigo") + '" required minlength="3" maxlength="25" autocomplete="off"></label><button type="submit" class="btn primary">' + UI("Enviar pedido de amizade") + '</button></form>'+
  (incoming?'<h3>' + UI("Pedidos recebidos") + '</h3>'+incoming:'')+
  (outgoing?'<details><summary>' + UI("Pedidos enviados") + ' ('+social.outgoing.length+')</summary>'+outgoing+'</details>':'')+
  '<h3>' + UI("Meus amigos") + '</h3>'+(friends||'<p class="muted">' + UI("Nenhuma amizade confirmada ainda.") + '</p>')+
  (selected.length?'<details id="pf-compose"><summary>' + UI("Enviar convite ou VFX") + '</summary><form id="pf-share"><label>' + UI("Amigo") + '<select name="username">'+options(selected,selected[0][0])+'</select></label>'+
    ("<label>" + UI("O que compartilhar") + "<select name=\"kind\" aria-label=\"" + UI("Tipo de compartilhamento") + "\"><option value=\"room\">" + UI("Convite de mesa") + "</option><option value=\"vfx\">" + UI("Cópia de um VFX") + "</option></select></label>")+
    ("<label id=\"pf-send-room\">" + UI("Mesa") + "<select name=\"code\" aria-label=\"" + UI("Mesa para convidar") + "\">")+options(roomOptions.length?roomOptions:[['',UI("Nenhuma mesa como mestre")]],roomOptions[0]?.[0])+'</select></label>'+
    '<label id="pf-send-vfx" hidden>' + UI("Efeito") + '<select name="effectId" aria-label="' + UI("VFX para compartilhar") + '">'+options(vfxOptions.length?vfxOptions:[['',UI("Nenhum efeito pessoal")]],vfxOptions[0]?.[0])+'</select></label>'+
    ("<p class=\"muted\">" + UI("A outra pessoa escolhe se quer aceitar. O convite de mesa é particular e expira em 14 dias.") + "</p><button type=\"submit\" class=\"btn primary\">" + UI("Enviar para o amigo") + "</button></form></details>"):'')+
  '<h3>' + UI("Caixa de convites e VFX") + '</h3>'+(inbox||'<p class="muted">' + UI("Nenhum envio ou convite recente.") + '</p>')+
  '<details><summary>' + UI("Bloqueios") + ''+(social.blocked.length?' ('+social.blocked.length+')':'')+'</summary>'+(blocked||("<p class=\"muted\">" + UI("Você não bloqueou ninguém.") + "</p>"))+
  '<form id="pf-block"><label>' + UI("@ para bloquear") + '<input name="username" placeholder="' + UI("@nome") + '" required minlength="3" maxlength="25" autocomplete="off"></label><button type="submit" class="btn">' + UI("Bloquear contato") + '</button></form></details>';
 const count=social.awards.filter(x=>x.earned).length;
 awards.innerHTML=("<h3>" + UI("Conquistas") + "</h3><p class=\"muted\">")+count+UI(" de ")+social.awards.length+(" " + UI("desbloqueadas. São marcos da mesa, sem ranking público.") + "</p><div class=\"pf-award-grid\">")+social.awards.map(a=>'<article class="profile-card pf-award'+(a.earned?' is-earned':'')+'"><span aria-hidden="true">'+e(a.icon)+'</span><div><strong>'+e(a.name)+'</strong><p class="muted">'+e(a.text)+'</p><small>'+(a.earned?(a.earnedAt?UI("Desbloqueada em ")+e(format(a.earnedAt)):UI("Desbloqueada")):UI("Bloqueada"))+'</small></div></article>').join('')+'</div>';
 bind('#pf-copy-handle',()=>{App.copyText('@'+currentProfile.username);notice(UI("Seu @ está pronto para compartilhar."));});
 bindForm('#pf-friend-add',async v=>{await sendSocial('friend.request',v);notice(UI("Pedido enviado."));});
 bindForm('#pf-block',async v=>{if(!confirm(UI("Bloquear este contato? Pedidos e compartilhamentos pendentes serão cancelados.")))return;await sendSocial('block',v);notice(UI("Contato bloqueado."));});
 const share=root.querySelector('#pf-share');
 if(share){
  const switchType=()=>{const vfx=share.elements.kind.value==='vfx';root.querySelector('#pf-send-room').hidden=vfx;root.querySelector('#pf-send-vfx').hidden=!vfx;};
  share.elements.kind.onchange=switchType;switchType();
  bindForm('#pf-share',async v=>{
    if(v.kind==='vfx'&&!v.effectId||v.kind==='room'&&!v.code){notice(UI("Selecione o que quer compartilhar."));return;}
    await sendSocial(v.kind==='vfx'?'share.vfx':'share.room',v);notice(UI("Envio registrado. Seu amigo precisa aceitar."));
  });
 }
 root.querySelectorAll('[data-social-action]').forEach(btn=>btn.onclick=async()=>{
   const act=btn.dataset.socialAction;
   if((act==='friend.remove'||act==='block')&&!confirm(UI("Confirmar? Envios pendentes deste contato serão cancelados.")))return;
   btn.disabled=true;
   try{await sendSocial(act,{username:btn.dataset.person,id:btn.dataset.record});notice(act==='share.accept'?UI("Aceito. Veja o convite ou a cópia na sua biblioteca."):UI("Tudo certo."));}
   catch(err){notice(err.message);}finally{btn.disabled=false;}
 });
}
async function sendSocial(action,payload){
 const who=socialOwner,seq=++socialSeq;
 const r=await App.getProfile('/social','POST',{action,payload});
 if(who!==socialOwner||seq!==socialSeq)return;
 social=r.social;
 if(action==='share.accept')await load();
 else drawSocial();
}
async function syncSocial(harvest=false){
 if(!socialOwner||!dialog.open)return;
 const who=socialOwner,seq=++socialSeq;
 try{
   const r=harvest?await App.getProfile('/social','POST',{action:'refresh'}):await App.getProfile('/social');
   if(seq===socialSeq&&who===socialOwner&&dialog.open){
     if(!social||JSON.stringify(social)!==JSON.stringify(r.social)){social=r.social;drawSocial();}
   }
 }catch(err){if(seq===socialSeq&&dialog.open)notice(err.message);}
}
setInterval(()=>{
 if(dialog.open&&socialOwner&&!content.querySelector('input:focus,select:focus,textarea:focus,#pf-compose[open]'))syncSocial();
},12000);
async function load(){
 const token=++number;
 try{const result=await App.getProfile();if(token===number&&dialog.open)draw(result.profile);}
 catch(err){if(token!==number||!dialog.open)return;if(err.status===401)auth();else notice(err.message);}
}
document.querySelectorAll('[data-open-profile]').forEach(b=>b.onclick=()=>{notice('');content.textContent=UI("Carregando…");if(!dialog.open)dialog.showModal();load();});
dialog.querySelector('.profile-close').onclick=()=>dialog.close();
const socialOutcome=new URLSearchParams(location.search).get('login-social');
if(socialOutcome){
 const here=new URL(location.href);here.searchParams.delete('login-social');history.replaceState(null,'',here.pathname+here.search+here.hash);
 resumeSocial(socialOutcome);
}

window.addEventListener('frontiers:studio-library',()=>{if(dialog.open&&!content.querySelector('input:focus,textarea:focus,select:focus'))load();});
})();
