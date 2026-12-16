/* Sala wizard: browser-only artwork preparation; the server validates metadata. */
(function(){
  'use strict';
  const form=document.getElementById('form-create'),locale=window.FrontiersIdioma;
  if(!form)return;
  const el=id=>document.getElementById(id), f=form.elements;
  const labels={
    blueprint:['GUIA DE CRIAÇÃO','TABLE SETUP'],title:['Monte sua mesa','Set up your table'],
    intro:['Comece com uma sugestão ou preencha do seu jeito. Nada é publicado por padrão.','Start with a suggestion or set it up your way. Nothing is listed by default.'],
    suggestions:['Sugestões de mesa','Table suggestions'],
    campaign:['Campanha','Campaign'],campaignHint:['Uma história contínua','An ongoing story'],
    oneshot:['One-shot','One-shot'],oneshotHint:['Uma aventura em uma sessão','An adventure in one session'],
    custom:['Sistema próprio','Custom system'],customHint:['Registre as regras do seu grupo','Name the system your group plays'],
    identity:['Identidade','Table details'],host:['Seu nome','Your name'],hostPlaceholder:['Como te chamam na mesa?','What should the group call you?'],
    name:['Nome da sala','Table name'],roomPlaceholder:['Ex.: O Observatório do Eclipse','e.g. The Eclipse Observatory'],
    type:['Tipo de mesa','Table type'],mini:['Minicampanha','Mini-campaign'],test:['Mesa de teste','Test table'],other:['Outro','Other'],
    system:['Sistema de RPG','RPG system'],open:['Livre / sem sistema fixo','Open / no fixed system'],
    customName:['Nome do sistema próprio','Custom system name'],systemPlaceholder:['Ex.: Ecos de Niflheim','e.g. Echoes of Niflheim'],
    systemNote:['A escolha é só um rótulo. Fichas e regras continuam nas mãos do grupo, sem automação específica do sistema.','This is only a label. Your group controls its sheets and rules; there is no system-specific automation.'],
    visibility:['Quem pode encontrar','Who can find it'],
    approval:['Pedir aprovação do mestre para novas entradas','Require GM approval for new arrivals'],
    approvalNote:['Jogadores e espectadores aguardam autorização antes de acessar a mesa.','Players and spectators wait for approval before entering the table.'],
    invite:['Só por convite','Unlisted, by invite'],
    inviteNote:['Não aparece nas mesas públicas. Qualquer pessoa com o link ou código pode entrar; compartilhe só com seu grupo.','It is not listed publicly. Anyone with the link or code can join; share it only with your group.'],
    public:['Listar em Mesas públicas','List under Public tables'],
    publicNote:['Qualquer pessoa pode ver a ficha de divulgação e entrar pela lista se houver vaga.','Anyone can see the listing and join from it if seats are available.'],
    description:['Descrição pública','Public description'],
    descriptionPlaceholder:['Ex.: Investigação e fantasia sombria; iniciantes bem-vindos','e.g. Investigation and dark fantasy; beginners welcome'],
    publishAck:['Quero publicar o nome da mesa, sistema, tipo, descrição, tags, capa e link de entrada, quando preenchidos.','I want to list the table title, system, type, description, tags, cover and join link, wherever provided.'],
    visibilityNote:['A lista não mostra seu e-mail, nome do jogador nem documentos, mas as pessoas que entrarem terão o acesso normal de jogador.','The listing does not show your email, player name or documents. Anyone who joins gets the usual player access.'],
    extras:['Capa, tags e livro de regras (opcionais)','Cover, tags and rulebook (optional)'],
    tags:['Tags da mesa','Table tags'],tagsPlaceholder:['Ex.: exploração, terror, iniciantes','e.g. exploration, horror, beginners'],
    tagsNote:['Até 4 tags separadas por vírgula, com até 22 caracteres cada.','Up to 4 comma-separated tags, with up to 22 characters each.'],
    cover:['Capa da mesa','Table cover'],
    coverNote:['PNG, JPG ou WebP, até 12 MB. A capa é reduzida no aparelho.','PNG, JPG or WebP, up to 12 MB. The cover is resized on this device.'],
    coverPreview:['Prévia da capa','Cover preview'],removeCover:['Remover capa','Remove cover'],
    book:['Livro de regras em PDF','PDF rulebook'],
    bookNote:['Enviado depois de criar. Só escolha um PDF que você pode compartilhar: ele ficará disponível ao mestre e aos jogadores desta mesa.','Uploaded after the table is created. Choose a PDF you can share: the GM and players at this table can read it.'],
    bookAck:['Tenho permissão para compartilhar este livro com os jogadores.','I have permission to share this rulebook with the players.'],
    create:['Criar mesa','Create table'],working:['Criando…','Creating…'],
    prepareCover:['Preparando a capa…','Preparing the cover…'],coverReady:['Capa pronta.','Cover ready.'],
    coverError:['Não consegui preparar essa capa. Use PNG, JPG ou WebP de até 12 MB.','I could not prepare this cover. Use a PNG, JPG or WebP up to 12 MB.'],
    titleCampaign:['O Observatório do Eclipse','The Eclipse Observatory'],
    titleOneshot:['A Última Luz da Taverna','The Tavern’s Last Light'],
    titleCustom:['Crônicas do meu mundo','Chronicles of my world'],
    badName:['Preencha seu nome.','Enter your name.'],
    needTitle:['Dê um nome para publicar a mesa.','Name the table before listing it.'],
    untitled:['Mesa sem nome','Untitled table'],another:['Criar outra mesa','Create another table'],
    badSystem:['Dê um nome para seu sistema.','Give your custom system a name.'],
    badTags:['Use até 4 tags com no máximo 22 caracteres cada.','Use up to 4 tags of at most 22 characters each.'],
    badPublic:['Confirme os dados que quer divulgar ou escolha Só por convite.','Confirm the listing details or choose Unlisted, by invite.'],
    badBook:['Escolha um PDF dentro do limite informado no leitor de regras.','Choose a PDF within the limit shown in the rulebook reader.'],
    badBookAck:['Confirme que pode compartilhar o PDF ou retire o arquivo.','Confirm you can share this PDF or remove the file.'],
    createFailed:['Não deu para confirmar a criação. Dá para tentar de novo sem criar outra mesa.','Creation could not be confirmed. You can retry without creating another table.'],
    createdPublic:['A mesa aparece na lista pública. Você ainda pode copiar um convite direto.','The table is listed publicly. You can still copy a direct invite.'],
    createdInvite:['A mesa não está listada. Quem receber o código ou link pode entrar.','The table is unlisted. Anyone who receives the code or link can join.'],
    bookUploading:['Mesa criada. Enviando o PDF… Você já pode copiar o convite.','Table created. Uploading the PDF… You can already copy the invite.'],
    bookReady:['Livro recebido. Ele estará disponível ao mestre e aos jogadores.','Rulebook uploaded. The GM and players can read it.'],
    bookFailed:['A mesa está criada. O PDF não foi enviado; tente de novo ou entre sem o livro.','Your table is ready. The PDF was not uploaded; retry or enter without the rulebook.'],
    retryBook:['Tentar enviar o PDF de novo','Retry PDF upload']
  };
  const msg=k=>labels[k]?.[locale?.lang()==='en'?1:0]??k;
  let cover=null, processing=false, coverSeq=0, coverState='', inviteState='', errorState='';
  function localize(){
    form.querySelectorAll('[data-wiz]').forEach(x=>x.textContent=msg(x.dataset.wiz));
    form.querySelectorAll('[data-wiz-placeholder]').forEach(x=>x.placeholder=msg(x.dataset.wizPlaceholder));
    form.querySelectorAll('[data-wiz-aria]').forEach(x=>x.setAttribute('aria-label',msg(x.dataset.wizAria)));
    form.querySelectorAll('[data-wiz-alt]').forEach(x=>x.alt=msg(x.dataset.wizAlt));
    el('room-cover-status').textContent=coverState?msg(coverState):'';
    el('room-create-status').textContent=errorState?msg(errorState):'';
    el('created-visibility').textContent=inviteState?msg(inviteState):'';
  }
  function live(id,key){el(id).textContent=key?msg(key):'';if(id==='room-create-status'){errorState=key;el(id).hidden=!key;}}
  function syncChoices(){
    const custom=f.system.value==='custom';
    f.customSystem.disabled=!custom;f.customSystem.required=custom;
    el('room-custom-system').hidden=!custom;
    const listed=f.visibility.value==='public';
    el('room-public-fields').hidden=!listed;f.room.required=listed;
    f.description.disabled=f.confirmPublic.disabled=!listed;
    f.confirmPublic.required=listed;
    if(!listed)f.confirmPublic.checked=false;
    const hasBook=Boolean(f.rulebook.files?.length);
    el('room-book-confirm').hidden=!hasBook;
    f.confirmBook.disabled=!hasBook;f.confirmBook.required=hasBook;
    if(!hasBook)f.confirmBook.checked=false;
  }
  const presetNames={campaign:'titleCampaign',oneshot:'titleOneshot',custom:'titleCustom'};
  let lastSuggestion='';
  form.querySelectorAll('[data-room-preset]').forEach(button=>button.addEventListener('click',()=>{
    const key=button.dataset.roomPreset;
    if(!f.room.value.trim()||f.room.value===lastSuggestion){lastSuggestion=msg(presetNames[key]);f.room.value=lastSuggestion;}
    if(key==='custom'){f.system.value='custom';syncChoices();f.customSystem.focus();}
    else {f.kind.value=key;f.room.focus();}
    live('room-create-status','');
  }));
  form.addEventListener('change',e=>{if(e.target===f.rulebook)f.confirmBook.checked=false;syncChoices();});
  form.addEventListener('input',()=>live('room-create-status',''));
  function showCover(src){
    cover=src;const preview=el('room-cover-preview');preview.hidden=!src;
    if(src)preview.querySelector('img').src=src;else preview.querySelector('img').removeAttribute('src');
  }
  function coverMsg(key){coverState=key;live('room-cover-status',key);}
  async function readCover(file){
    if(!file||file.size>12*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error();
    const bmp=await createImageBitmap(file);
    try{
      if(!bmp.width||!bmp.height||bmp.width*bmp.height>50_000_000)throw Error();
      const canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;
      const ctx=canvas.getContext('2d',{alpha:false});
      ctx.fillStyle='#171827';ctx.fillRect(0,0,640,360);
      const scale=Math.max(640/bmp.width,360/bmp.height),w=bmp.width*scale,h=bmp.height*scale;
      ctx.drawImage(bmp,(640-w)/2,(360-h)/2,w,h);
      for(const quality of [.86,.72,.56,.4]){
        const data=canvas.toDataURL('image/jpeg',quality);
        if(data.startsWith('data:image/jpeg;base64,')&&data.length<=153*1024)return data;
      }
      throw Error();
    }finally{bmp.close();}
  }
  f.cover.addEventListener('change',async()=>{
    const seq=++coverSeq, file=f.cover.files?.[0];showCover(null);
    f.cover.setCustomValidity('');processing=Boolean(file);coverMsg(file?'prepareCover':'');
    if(!file)return;
    try{
      const src=await readCover(file);
      if(seq!==coverSeq)return;
      showCover(src);coverMsg('coverReady');
    }catch{
      if(seq!==coverSeq)return;
      f.cover.value='';coverMsg('coverError');
    }finally{if(seq===coverSeq)processing=false;}
  });
  el('room-remove-cover').addEventListener('click',()=>{
    coverSeq++;processing=false;f.cover.value='';showCover(null);coverMsg('');f.cover.focus();
  });
  function issue(key,field){
    live('room-create-status',key);field?.focus();return null;
  }
  function current(){
    if(processing)return issue('prepareCover',f.cover);
    const player=f.player.value.trim(),name=f.room.value.trim(),listed=f.visibility.value==='public';
    const customSystem=f.system.value==='custom'?f.customSystem.value.trim():'';
    const tags=f.tags.value.split(',').map(x=>x.trim()).filter(Boolean);
    if(!player)return issue('badName',f.player);
    if(listed&&!name)return issue('needTitle',f.room);
    if(f.system.value==='custom'&&!customSystem)return issue('badSystem',f.customSystem);
    if(tags.length>4||tags.some(t=>t.length>22))return issue('badTags',f.tags);
    if(listed&&!f.confirmPublic.checked)return issue('badPublic',f.confirmPublic);
    const book=f.rulebook.files?.[0]||null;
    if(book){
      const max=window.FrontiersPDF?.maxBookBytes??window.FrontiersPDF?.maxBytes??5*1024*1024;
      if(!/\.pdf$/i.test(book.name)||book.size>max||!book.size)return issue('badBook',f.rulebook);
      if(!f.confirmBook.checked)return issue('badBookAck',f.confirmBook);
    }
    return {book,body:{name:name||msg('untitled'),memberName:player,public:{on:listed,description:listed?f.description.value.trim():''},
      gmApproval:f.gmApproval?.checked===true,setup:{kind:f.kind.value,system:f.system.value,customSystem,tags,cover}}};
  }
  const systemNames={dnd5e:'D&D 5e',tormenta20:'Tormenta20',ordem:'Ordem Paranormal RPG',pathfinder2e:'Pathfinder 2e'};
  const kindKeys={campaign:'campaign',oneshot:'oneshot',minicampaign:'mini',test:'test',other:'other'};
  function cardMeta(setup){
    if(!setup)return [];
    return [msg(kindKeys[setup.kind]||'campaign'),setup.system==='custom'?(setup.customSystem||msg('custom')):
      systemNames[setup.system]||msg('open'),...(Array.isArray(setup.tags)?setup.tags:[])];
  }
  localize();syncChoices();
  window.addEventListener('frontiers:language',localize);
  window.FrontiersWizard={current,msg,cardMeta,readCover,status:key=>live('room-create-status',key),
    reset(){const player=f.player.value;form.reset();f.player.value=player;coverSeq++;processing=false;showCover(null);coverMsg('');live('room-create-status','');lastSuggestion='';syncChoices();},visibility(listed){inviteState=listed?'createdPublic':'createdInvite';localize();}};
})();
