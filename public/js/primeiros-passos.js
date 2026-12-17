/* Optional table guidance. No action requests or real controls are invoked. */
(function(){
  'use strict';
  const App=window.App, table=document.getElementById('table');
  if(!App||!table||window.FrontiersTour)return;
  const $=(selector,within=document)=>within.querySelector(selector);
  const T=(pt,en)=>window.FrontiersIdioma?.lang?.()==='en'?en:pt;
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
  function button(text,onclick,cls='btn'){
    const n=el('button',text,cls);n.type='button';n.addEventListener('click',onclick);return n;
  }
  const panel=el('section',null,'table-tour');
  panel.id='table-tour';panel.hidden=true;panel.setAttribute('aria-labelledby','table-tour-title');
  const header=el('header',null,'table-tour-head');
  const progress=el('span',null,'table-tour-progress');
  const dismiss=button('×',()=>hide(true),'btn table-tour-close');header.append(progress,dismiss);
  const live=el('div',null,'table-tour-copy');live.setAttribute('aria-live','polite');
  titleSetup();
  const title=$('h2',live),description=$('p',live);
  const nav=el('div',null,'table-tour-controls');
  const back=button(null,()=>{if(step>0)render(step-1);});
  const skip=button(null,()=>hide(true),'btn table-tour-skip');
  const next=button(null,()=>{if(step===3)hide(true);else {render(step+1);if(step===3)title.focus({preventScroll:true});}},'btn primary');
  const actions=el('div',null,'table-tour-actions');actions.hidden=true;
  nav.append(back,skip,next);panel.append(header,live,actions,nav);table.append(panel);
  function titleSetup(){
    const h=el('h2');h.id='table-tour-title';h.tabIndex=-1;
    live.append(h,el('p'));
  }
  const opener=button(null,()=>{
    if(!activeSeat())return;
    $('#drawer-more [data-close-drawer]')?.click();
    show(true);
  },'btn table-tour-open');
  opener.hidden=true;opener.setAttribute('aria-controls',panel.id);opener.setAttribute('aria-expanded','false');
  $('#drawer-more .table-utility')?.append(opener);
  let step=0,lastSeat=null,currentShown=null,remembered=new Set(),timer=null,holdUntil=0,manual=false;
  let marked=null,suspended=null;
  function activeSeat(){
    const state=App.state?.(),code=App.roomCode?.(),id=App.memberId?.();
    if(table.hidden||!state||!code||!id||state.code!==code||state.you?.memberId!==id||
       (state.you?.role||App.me?.()?.role)==='espectador')return null;
    return 'fvtt:table-tour:v1:'+code+':'+id;
  }
  function noticed(key){
    if(remembered.has(key))return true;
    try{return localStorage.getItem(key)==='1';}catch(_){return false;}
  }
  function remember(key){
    remembered.add(key);
    try{localStorage.setItem(key,'1');}catch(_){}
  }
  function clearMarked(){
    if(marked)marked.classList.remove('table-tour-target');marked=null;
  }
  function render(n){
    step=n;clearMarked();actions.hidden=step!==3;
    if(step===3){
      progress.textContent=T('PRIMEIROS PASSOS CONCLUÍDOS','GETTING STARTED COMPLETE');
      title.textContent=T('O que fazer agora?','What’s next?');
      description.textContent=App.isMaster?.()?
        T('Importe um mapa seu ou ajuste a névoa do mapa atual. Nada muda até você confirmar na ferramenta.',
          'Import your own map or set up fog on the current map. Nothing changes until you confirm in the tool.'):
        T('Abra sua ficha ou experimente uma rolagem quando quiser.',
          'Open your sheet or try a roll whenever you’re ready.');
      actions.replaceChildren();
      if(App.isMaster?.()){
        const map=button(T('Importar meu mapa','Import my map'),()=>{
          if(!App.isMaster?.()||!activeSeat())return;
          hide(false);$('#nav-map')?.focus({preventScroll:true});
        },'btn primary');
        map.setAttribute('data-importar-mapas','');
        const fog=button(T('Configurar névoa','Set up fog'),()=>{
          if(!App.isMaster?.()||!activeSeat())return;
          const target=$('#fog-btn');if(!target||target.hidden)return;
          hide(false);
          if(target.getAttribute('aria-pressed')!=='true')target.click();
          target.focus({preventScroll:true});
        });
        actions.append(map,fog);
      }else{
        for(const [pt,en,selector] of [['Abrir ficha','Open sheet','#nav-sheet'],['Abrir dados','Open dice','#nav-dice']]){
          actions.append(button(T(pt,en),()=>{
            if(!activeSeat()||App.isMaster?.())return;
            const target=$(selector);if(!target||target.hidden||target.disabled)return;
            hide(false);target.focus({preventScroll:true});target.click();
          }));
        }
      }
      back.textContent=T('Voltar','Back');back.hidden=false;skip.hidden=true;
      next.textContent=T('Agora não','Not now');
      dismiss.setAttribute('aria-label',T('Fechar primeiros passos','Close getting started guide'));
      return;
    }
    const text=[
      {title:T('Mova um token','Move a token'),description:App.isMaster?.()?
        T('Arraste um token no mapa. Se estiver vazio, use Novo token para colocar o primeiro.',
          'Drag a token on the map. If the board is empty, use New token to place the first one.'):
        T('Arraste o seu token no mapa. Se ainda não tiver um, peça ao mestre para atribuir um.',
          'Drag your token on the map. If you don’t have one yet, ask the GM to assign one.')},
      {title:T('Abra a ficha','Open your character sheet'),target:'#nav-sheet',
        description:T('Toque em Ficha na barra de baixo. Você pode consultar ou preencher os dados do personagem.',
          'Choose Sheet in the bottom bar to view or fill in your character’s details.')},
      {title:T('Role os dados','Roll the dice'),target:'#nav-dice',
        description:T('Toque em Dados na barra de baixo, escolha um dado e depois toque em Rolar.',
          'Choose Dice in the bottom bar, select a die, then choose Roll.')},
    ][step];
    progress.textContent=T('PRIMEIROS PASSOS','GETTING STARTED')+' · '+(step+1)+'/3';
    title.textContent=text.title;description.textContent=text.description;
    back.textContent=T('Voltar','Back');back.hidden=step===0;
    skip.textContent=T('Pular','Skip');skip.hidden=step===2;
    next.textContent=step===2?T('Concluir','Done'):T('Próximo','Next');
    dismiss.setAttribute('aria-label',T('Fechar primeiros passos','Close getting started guide'));
    if(text.target){marked=$(text.target);marked?.classList.add('table-tour-target');}
  }
  function hide(refocus){
    if(panel.hidden)return;
    const focusInside=panel.contains(document.activeElement);
    panel.hidden=true;clearMarked();currentShown=null;
    opener.setAttribute('aria-expanded','false');
    if(refocus&&focusInside&&manual&&opener.getClientRects().length)
      opener.focus({preventScroll:true});
    else if(focusInside)document.activeElement?.blur();
    manual=false;
  }
  function show(byRequest){
    const key=activeSeat();if(!key)return;
    if(!panel.hidden&&currentShown===key){
      if(byRequest){manual=true;title.focus({preventScroll:true});}
      return;
    }
    currentShown=key;remember(key);manual=byRequest;panel.hidden=false;render(0);
    opener.setAttribute('aria-expanded','true');
    if(byRequest)title.focus({preventScroll:true});
  }
  function blocked(){
    return document.hidden||performance.now()<holdUntil||
      !!$('dialog[open],#table-loading:not([hidden]),.fch-gaveta.aberta,.dados-fundo:not([hidden])')||
      document.body.classList.contains('live-mode')||
      document.activeElement?.matches('input,textarea,select,[contenteditable=true]');
  }
  function schedule(ms=700){
    if(timer!==null)return;
    const key=activeSeat();
    if(!key||noticed(key)||document.hidden)return;
    timer=setTimeout(()=>{
      timer=null;
      if(key!==activeSeat())return reconcile();
      if(noticed(key)||document.hidden)return;
      if(blocked())return schedule(850);
      show(false);
    },ms);
  }
  function reconcile(){
    const key=activeSeat();opener.hidden=!key;
    if(key!==lastSeat){
      clearTimeout(timer);timer=null;hide(false);suspended=null;lastSeat=key;
    }
    schedule();
  }
  panel.addEventListener('keydown',ev=>{
    if(ev.key!=='Escape')return;
    ev.preventDefault();ev.stopPropagation();hide(true);
  });
  window.addEventListener('popstate',()=>setTimeout(reconcile,0));
  document.addEventListener('visibilitychange',reconcile);
  new MutationObserver(reconcile).observe(table,{attributes:true,attributeFilter:['hidden']});
  window.addEventListener('frontiers:language',()=>{
    opener.textContent=T('Primeiros passos','Getting started');
    if(!panel.hidden)render(step);
  });
  opener.textContent=T('Primeiros passos','Getting started');
  window.FrontiersTour={
    defer(ms=4500){
      holdUntil=Math.max(holdUntil,performance.now()+Math.max(0,Math.min(Number(ms)||0,30000)));
      if(!panel.hidden&&!manual){
        // Pause this tab only. Keeping the saved first visit prevents a
        // duplicate automatic guide when the browser closes during demo setup.
        suspended={seat:currentShown,step};
        hide(false);
      }
      reconcile();
    },
    resume(){
      const saved=suspended;suspended=null;holdUntil=0;
      if(saved&&saved.seat===activeSeat()&&panel.hidden&&!blocked()){show(false);render(saved.step);}
      reconcile();
    },
  };
  App.onState(reconcile);
  reconcile();
})();
