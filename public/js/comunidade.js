/* Read-only by default. A separate account, explicit consent and a different
   reviewer are required to make a manually entered design public. */
(function () {
  'use strict';
  const $=(s,r=document)=>r.querySelector(s);
  if(!window.App || $('#community-dialog')) return;
  const lang=()=>window.FrontiersIdioma?.lang?.()==='en'?'en':'pt-BR';
  const T=(pt,en)=>lang()==='en'?en:pt;
  const el=(tag,text,cls)=>{
    const node=document.createElement(tag);
    if(text!=null)node.textContent=text;
    if(cls)node.className=cls;
    return node;
  };
  const button=(text,fn,cls='btn')=>{
    const b=el('button',text,cls);b.type='button';b.addEventListener('click',fn);return b;
  };
  const labels={
    community_login:['Entre na sua conta.','Sign in first.'],
    community_slow_down:['Muitas tentativas. Aguarde alguns minutos.','Too many attempts. Wait a few minutes.'],
    community_invalid:['Confira os campos, retire contatos ou links e marque a autorização.','Check the fields, remove links or contact details, and confirm consent.'],
    community_limit:['Você tem 8 envios. Retire um para enviar outro.','You have 8 submissions. Withdraw one to submit another.'],
    community_full:['O catálogo atingiu o limite.','The catalog has reached its limit.'],
    community_submissions_paused:['Os envios estão pausados. O catálogo inicial continua disponível.','Submissions are paused. The starter catalog is still available.'],
    community_forbidden:['Só uma conta autorizada pode revisar.','Only an authorized account can review.'],
    community_not_found:['Item não encontrado ou já retirado.','Item not found or already withdrawn.'],
    community_already_reviewed:['Essa decisão já foi tomada. Atualize a lista.','This item has already been reviewed. Refresh the list.'],
    community_storage:['O catálogo não pôde ser salvo ou carregado.','The catalog could not be saved or loaded.']
  };
  function message(e){return labels[e.code]?T(...labels[e.code]):T('Não consegui concluir. Tente novamente.','Could not finish. Try again.');}
  async function request(path,data){
    const res=await fetch('/api/community/'+path,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(10000),
      ...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});
    const json=await res.json();
    if(!res.ok){const error=new Error();error.code=json.code;throw error;}
    return json;
  }
  const dialog=el('dialog',null,'community-dialog');dialog.id='community-dialog';
  dialog.setAttribute('aria-labelledby','community-title');
  const header=el('header',null,'community-header'), heading=el('div');
  const kicker=el('p',null,'community-kicker'), title=el('h2');title.id='community-title';heading.append(kicker,title);
  const close=button('×',()=>dialog.close());header.append(heading,close);
  const controls=el('div',null,'community-controls'), body=el('div',null,'community-body');
  const status=el('p',null,'community-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  dialog.append(header,controls,body,status);document.body.append(dialog);
  let tab='catalog',page=1,kind='',q='',reviewStatus='pending',epoch=0,opener;
  function openTab(next){tab=next;page=1;render();}
  function open(event){
    opener=event.currentTarget;tab='catalog';page=1;kind='';q='';reviewStatus='pending';
    if(!dialog.open)dialog.showModal();render();
  }
  const launchers=[];
  function attach(to){
    if(!to)return;
    const launch=button(T('Comunidade','Community'),open,'btn community-open');
    launch.setAttribute('aria-haspopup','dialog');to.append(launch);launchers.push(launch);
  }
  attach($('#home .home-actions'));attach($('#drawer-more .table-utility'));
  dialog.addEventListener('close',()=>{epoch++;if(opener?.isConnected)opener.focus();});
  window.addEventListener('frontiers:language',()=>{
    launchers.forEach(b=>b.textContent=T('Comunidade','Community'));
    if(dialog.open)render();
  });
  App.onAccount(()=>{if(dialog.open&&tab!=='catalog')render();});
  window.addEventListener('popstate',()=>{if(dialog.open)dialog.close();});
  const say=s=>{status.textContent=s||'';};
  function formLabel(name,input){const l=el('label');l.append(el('span',name),input);return l;}
  function option(value,text){const o=el('option',text);o.value=value;return o;}
  function select(items,value){const s=el('select');items.forEach(i=>s.append(option(...i)));s.value=value;return s;}
  function navBar(canReview=false){
    const tabs=[['catalog',T('Catálogo','Catalog')],['mine',T('Meus envios','My submissions')]];
    if(canReview||tab==='review')tabs.push(['review',T('Revisão','Review')]);
    controls.replaceChildren(...tabs.map(([key,name])=>{
      const b=button(name,()=>openTab(key));b.setAttribute('aria-pressed',String(tab===key));return b;
    }));
  }
  function pagination(hasNext,list){
    if(page===1&&!hasNext)return;
    const p=el('div',null,'community-pages'), prev=button(T('Anterior','Previous'),()=>{page--;render();});
    const next=button(T('Próxima','Next'),()=>{page++;render();});
    prev.disabled=page===1;next.disabled=!hasNext;
    p.append(prev,el('span',String(page)),next);list.append(p);
  }
  const kindName=x=>x==='bestiary'?T('Criatura','Creature'):T('Encontro','Encounter');
  const states={pending:['Em revisão','In review'],approved:['Aprovado · público','Approved · public'],rejected:['Não publicado','Not published']};
  const ID=k=>encodeURIComponent(k);
  function copyCard(item,card){
    const full=item.title+'\n\n'+item.description;
    if(navigator.clipboard){
      navigator.clipboard.writeText(full).then(()=>say(T('Texto copiado.','Text copied.'))).catch(show);
    }else show();
    function show(){
      let area=$('.community-copy',card);
      if(!area){area=el('textarea',null,'community-copy');area.value=full;area.readOnly=true;
        area.setAttribute('aria-label',T('Texto para copiar','Text to copy'));card.append(area);}
      area.focus();area.select();say(T('Selecione e copie o texto.','Select and copy the text.'));
    }
  }
  function card(item,mode) {
    const card=el('article',null,'community-card');card.dataset.communityItem=item.id;
    const tag=el('p',[kindName(item.kind),item.source==='frontiers'?'Frontiers':
      (item.language==='en'?'EN':'PT-BR'),item.status?T(...states[item.status]):null].filter(Boolean).join(' · '),'community-kicker');
    const name=el('h3',item.title);name.lang=item.language;
    const desc=el('p',item.description,'community-description');desc.lang=item.language;
    card.append(tag,name,desc);
    if(item.kind==='bestiary')card.append(el('p',T('Vida ','HP ')+item.hpMax+
      (item.defense==null?'':' · '+T('Defesa ','Defense ')+item.defense),'community-stats'));
    const actions=el('div',null,'community-actions');card.append(actions);
    function mutation(label,action,data,feedback,question){
      const b=button(label,async()=>{
        if(question&&!window.confirm(question))return;
        b.disabled=true;const token=epoch;
        try{
          await request(action,data);
          if(epoch===token){await render();say(feedback);}
        }catch(e){if(epoch===token)say(message(e));}
        finally{b.disabled=false;}
      });
      actions.append(b);
    }
    if(mode==='mine'){
      mutation(T('Retirar','Withdraw'),'withdraw',{id:item.id},T('Envio retirado.','Submission withdrawn.'),
        T('Retirar do catálogo e da fila? As cópias já feitas em outras mesas não serão apagadas.','Remove this from the catalog and review queue? Existing copies in other tables won’t be deleted.'));
    } else if(mode==='review') {
      if(item.status==='pending')mutation(T('Aprovar e publicar','Approve and publish'),'review',{id:item.id,decision:'approved'},
        T('Publicado no catálogo.','Published to the catalog.'),
        T('Confirme que é conteúdo original ou autorizado, sem dados privados, sem spoilers de mesas e apropriado para o catálogo público. Publicar?',
          'Confirm this is original or authorized, contains no private data or table spoilers, and belongs in the public catalog. Publish?'));
      mutation(item.status==='approved'?T('Retirar publicação','Unpublish'):T('Recusar','Reject'),'review',
        {id:item.id,decision:'rejected'},T('O item não aparece no catálogo.','The item is not in the catalog.'));
    } else {
      actions.append(button(T('Copiar texto','Copy text'),()=>copyCard(item,card)));
      if(item.kind==='bestiary'&&App.isMaster()&&App.state()){
        const destination=App.roomCode(), add=button(T('Copiar para meu bestiário','Copy to my bestiary'),async()=>{
          if(!App.isMaster()||App.roomCode()!==destination)return;
          if(!confirm(T('Criar uma cópia no bestiário desta mesa? Nada será colocado no mapa.','Create a copy in this table’s bestiary? Nothing will be placed on the map.')))return;
          add.disabled=true;
          try{await App.api('bestiary.add',{name:item.title,hpMax:item.hpMax,defense:item.defense,phrase:item.description.slice(0,140)});await App.refresh();say(T('Cópia no bestiário. Nada foi colocado no mapa.','Copied to the bestiary. Nothing was placed on the map.'));}
          catch(e){add.disabled=false;say(e.data?.code==='plugin_desligado'?T('Ative Bestiário em Mais → Ferramentas do mestre → Plugins.','Enable Bestiary in More → GM tools → Plugins.'):message(e));}
        });
        actions.append(add);
      }
    }
    return card;
  }
  function listing(entries,mode){
    const list=el('div',null,'community-list');
    if(!entries.length)list.append(el('p',T('Nenhum item por aqui.','No items here yet.')));
    entries.forEach(item=>list.append(card(item,mode)));body.append(list);return list;
  }
  function filters(){
    const f=el('form',null,'community-form'), input=el('input');input.type='search';input.maxLength=80;input.value=q;
    const kinds=select([['',T('Todos','All')],['bestiary',T('Criaturas','Creatures')],['template',T('Encontros','Encounters')]],kind);
    const submit=el('button',T('Buscar','Search'),'btn primary');submit.type='submit';
    f.append(formLabel(T('Buscar por palavra','Search by keyword'),input),formLabel(T('Categoria','Category'),kinds),submit);
    f.addEventListener('submit',ev=>{ev.preventDefault();q=input.value;kind=kinds.value;page=1;render();});
    body.append(f);
  }
  function registerForm(){
    const d=el('details',null,'community-submit');d.append(el('summary',T('Enviar criação para revisão','Submit a design for review')));
    const f=el('form',null,'community-submission');
    const type=select([['template',T('Encontro','Encounter')],['bestiary',T('Criatura','Creature')]],'template');
    const language=select([['pt-BR','Português'],['en','English']],lang());
    const name=el('input');name.required=true;name.maxLength=72;name.minLength=3;
    const description=el('textarea');description.required=true;description.maxLength=650;description.minLength=12;
    const hp=el('input'),def=el('input');hp.type=def.type='number';hp.min=1;hp.max=9999;hp.value=10;def.min=-99;def.max=999;
    const stats=el('div',null,'community-stats');stats.append(formLabel(T('Vida máxima','Max HP'),hp),formLabel(T('Defesa opcional','Optional defense'),def));
    const update=()=>{stats.hidden=type.value!=='bestiary';hp.required=!stats.hidden;};type.addEventListener('change',update);update();
    const agree=el('input');agree.type='checkbox';agree.required=true;
    const consent=el('label',null,'community-consent');consent.append(agree,el('span',
      T('É meu ou tenho permissão para compartilhar. Se aprovado, o texto ficará público. Não coloque nomes reais, contatos, segredos da sua mesa ou material de terceiros sem permissão.',
        'This is mine or I have permission to share it. If approved, it will be public. Do not include real names, contact details, private table details or third-party work without permission.')));
    const submit=el('button',T('Enviar para revisão','Submit for review'),'btn primary');submit.type='submit';
    f.append(formLabel(T('Categoria','Category'),type),formLabel(T('Idioma do conteúdo','Content language'),language),
      formLabel(T('Título','Title'),name),formLabel(T('Descrição','Description'),description),stats,consent,submit);
    f.addEventListener('submit',async ev=>{
      ev.preventDefault();submit.disabled=true;const token=epoch;
      try {
        await request('submit',{kind:type.value,language:language.value,title:name.value,description:description.value,
          consent:agree.checked,...(type.value==='bestiary'?{hpMax:hp.valueAsNumber,defense:def.value===''?null:def.valueAsNumber}:{})});
        if(epoch===token){await render();say(T('Enviado para revisão. Ainda não está público.','Submitted for review. It is not public yet.'));}
      }catch(e){if(epoch===token)say(message(e));}
      finally{submit.disabled=false;}
    });
    d.append(f);body.append(d);
  }
  async function render(){
    const token=++epoch;
    close.setAttribute('aria-label',T('Fechar comunidade','Close community'));
    kicker.textContent='FRONTIERS';title.textContent=T('Biblioteca da comunidade','Community library');
    body.replaceChildren();say(T('Carregando…','Loading…'));navBar();
    try {
      // Public catalog is usable without login: the optional author controls
      // do not block browsing, and never send existing table data.
      if(tab==='catalog'){
        filters();
        const params=new URLSearchParams({lang:lang(),page:String(page),q,kind});
        const data=await request('catalog?'+params);
        if(token!==epoch||!dialog.open)return;
        const list=listing(data.items,'catalog');pagination(data.hasNext,list);
        say(data.degraded?T('Mostrando só os itens do Frontiers; a comunidade está indisponível.','Showing Frontiers starters only; community entries are unavailable.'):'');
        if(App.account())request('mine').then(m=>{if(token===epoch&&m.canReview)navBar(true);}).catch(()=>{});
      }else{
        if(!App.account()){
          const note=el('p',T('Visitar é livre. Para acompanhar ou enviar criações, entre na sua conta.','Browsing is free. Sign in to submit or track designs.'));
          body.append(note,button(T('Abrir meu perfil','Open my profile'),()=>{
             dialog.close();(App.state()?$('#drawer-more [data-open-profile]'):$('#home [data-open-profile]'))?.click();
          }));
          say('');return;
        }
        if(tab==='mine'){
          const m=await request('mine');if(token!==epoch||!dialog.open)return;
          navBar(m.canReview);
          if(m.submissionEnabled)registerForm();
          else body.append(el('p',T('Os envios estão pausados até a equipe configurar a moderação. Você ainda pode usar o catálogo.','Submissions are paused until moderation is configured. The catalog is still available.')));
          listing(m.items,'mine');say('');
        }else{
          const rev=select([['pending',T('Pendentes','Pending')],['approved',T('Publicados','Published')]],reviewStatus);
          rev.addEventListener('change',()=>{reviewStatus=rev.value;page=1;render();});
          body.append(formLabel(T('Fila de revisão','Review queue'),rev));
          const data=await request('review?page='+ID(page)+'&status='+ID(reviewStatus));if(token!==epoch||!dialog.open)return;
          navBar(true);const list=listing(data.items,'review');pagination(data.hasNext,list);say('');
        }
      }
    }catch(e){if(token===epoch&&dialog.open)say(message(e));}
  }
})();
