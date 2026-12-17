(function () {
  'use strict';
  const $ = s=>document.querySelector(s);
  const app=window.App, stage=$('#stage'), world=$('#world'), utility=$('#drawer-more .table-utility');
  if (!app || !stage || !world || !utility) return;
  const t=(pt,en)=>window.FrontiersIdioma?.lang?.()==='en'?en:pt;
  const el=(tag,text,cls)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node;};
  const button=(text,click,cls='btn')=>{const b=el('button',text,cls);b.type='button';b.addEventListener('click',click);return b;};
  const layer=el('div',null,'atlas-pins');layer.id='atlas-pins';layer.hidden=true;
  world.append(layer);
  const tool=button('',showList);tool.hidden=true;tool.id='atlas-open';utility.append(tool);
  const dialog=el('dialog',null,'mesa-preparo-dialog atlas-dialog');dialog.id='atlas-dialog';dialog.setAttribute('aria-labelledby','atlas-heading');
  const heading=el('h2');heading.id='atlas-heading';
  const header=el('header'),body=el('div',null,'mesa-preparo-body'),status=el('p',null,'mesa-preparo-status');
  const close=button('×',()=>dialog.close());status.setAttribute('role','status');
  header.append(heading,close);dialog.append(header,body,status);document.body.append(dialog);
  const placeBanner=el('div',null,'atlas-place-banner');placeBanner.hidden=true;placeBanner.setAttribute('role','status');
  const placeText=el('span'),cancel=button('',stopPlacing);placeBanner.append(placeText,cancel);stage.append(placeBanner);
  let boardKey='',source=null,placing=null,showPins=false,mode='list',filter='',painted='',restoreFocus=null;
  const preview=()=>$('#fog-preview')?.getAttribute('aria-pressed')==='true';
  const eligible=()=>app.isMaster?.() && !$('#table')?.hidden;
  const state=()=>app.state?.();
  const scope=()=>state()?.atlas?.scope;
  const key=()=>eligible()?[state()?.code,app.memberId?.(),scope(),state()?.boardEpoch].join(':'):'';
  const available=()=>eligible() && !!state()?.map && !preview() && !!scope();
  const kinds={place:['Lugar','Location','✦'],clue:['Pista','Clue','◆'],scene:['Cena','Scene','■']};

  function stopPlacing() {
    placing=null;placeBanner.hidden=true;stage.classList.remove('atlas-placing');stage.style.cursor='';
  }
  function refresh() {
    tool.hidden=!eligible();
    tool.textContent=t('📍 Notas do mapa','📍 Map notes');
    if(boardKey!==key() || !available()){
      stopPlacing();
      if(dialog.open && (!eligible() || preview() || (boardKey && boardKey!==key()))) dialog.close();
      if(boardKey!==key()){filter='';boardKey=key();}
    }
    draw();
    if (dialog.open && mode==='list') renderRows();
  }
  function draw() {
    const permitted=available()&&showPins;
    layer.hidden=!permitted;
    if(!permitted){
      if(layer.childElementCount) layer.replaceChildren();
      painted='';return;
    }
    const notes=state().atlas.notes, next=boardKey+':'+JSON.stringify(notes);
    if(next===painted)return;
    painted=next;layer.replaceChildren(...notes.map(note=>{
      const kind=kinds[note.kind]||kinds.place;
      const btn=button(kind[2],()=>showEditor(note,btn),'atlas-pin');
      btn.type='button';btn.dataset.note=note.id;btn.dataset.kind=note.kind;btn.title=note.title;
      btn.setAttribute('aria-label',t('Abrir nota: ','Open note: ')+note.title);
      btn.style.left=note.x+'px';btn.style.top=note.y+'px';
      // A pin is not a token, quick ping or drag surface.
      btn.addEventListener('pointerdown',e=>e.stopPropagation());
      return btn;
    }));
  }
  function open(label,focusFrom) {
    if (!eligible() || preview()) return false;
    heading.textContent=label;status.textContent='';
    close.setAttribute('aria-label',t('Fechar notas do mapa','Close map notes'));
    if(!dialog.open){restoreFocus=focusFrom || document.activeElement;dialog.showModal();}
    return true;
  }
  dialog.addEventListener('close',()=>{
    mode='closed';body.replaceChildren();
    if(restoreFocus?.isConnected && !placing)restoreFocus.focus();
    restoreFocus=null;
  });
  function renderRows() {
    const rows=body.querySelector('.atlas-list');if(!rows)return;
    const keyFor=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
    const q=keyFor(filter.trim()), notes=(state()?.atlas?.notes||[]).filter(n=>keyFor(n.title+' '+n.detail).includes(q));
    rows.replaceChildren(...notes.map(n=>{
      const row=el('li');const kind=kinds[n.kind]||kinds.place;
      const btn=button(kind[2]+' '+n.title,()=>showEditor(n,btn));row.append(btn);return row;
    }));
    const empty=body.querySelector('.atlas-empty');empty.hidden=!!notes.length;
    empty.textContent=q?t('Nenhuma nota encontrada.','No matching notes.'):t('Ainda não há notas neste mapa.','This map has no notes yet.');
  }
  function showList() {
    if(!open(t('Notas do mapa','Map notes'),tool))return;
    mode='list';body.replaceChildren();
    const help=el('p',t('Só o mestre vê estas notas. Elas ficam ligadas a este mapa e não entram no backup portátil.',
      'Only the GM sees these notes. They stay with this map and are not included in portable backups.'));
    body.append(help);
    if(!available()){
      body.append(el('p',t('Importe um mapa ou ative a grade vazia para fixar notas.','Import a map or enable a blank grid to pin notes.')));
      return;
    }
    const controls=el('div',null,'atlas-actions');
    const centre=button(t('Marcar no centro da vista','Pin at view center'),()=>{
      const p=window.Mesa?.placement?.();
      if (!p || !available()) return;
      showEditor({x:Math.min(p.maxX,Math.max(0,p.x)),y:Math.min(p.maxY,Math.max(0,p.y))},tool);
    });
    const add=button(t('Marcar no mapa','Pin on map'),()=>{
      placing={context:key(),scope:scope()};
      placeText.textContent=t('Toque em um ponto do mapa para fixar a nota.','Tap a point on the map to place the note.');
      cancel.textContent=t('Cancelar','Cancel');
      placeBanner.hidden=false;stage.classList.add('atlas-placing');stage.style.cursor='crosshair';
      dialog.close();window.Mesa?.atlasCloseDrawers?.();cancel.focus();
    },'btn primary');
    const toggle=button('',()=>{showPins=!showPins;draw();mark();});
    function mark(){toggle.textContent=showPins?t('Ocultar marcadores','Hide pins'):t('Mostrar marcadores','Show pins');toggle.setAttribute('aria-pressed',String(showPins));}
    mark();controls.append(add,centre,toggle);
    const search=el('input');search.type='search';search.value=filter;
    search.setAttribute('aria-label',t('Buscar notas neste mapa','Search this map’s notes'));
    search.placeholder=t('Buscar por título ou texto…','Search title or text…');
    search.addEventListener('input',()=>{filter=search.value;renderRows();});
    body.append(controls,search,el('ul',null,'atlas-list'),el('p',null,'atlas-empty'));renderRows();
  }
  function showEditor(note,from) {
    if(!available() || !open(note.id?t('Editar nota','Edit note'):t('Nova nota no mapa','New map note'),from))return;
    mode='editor';body.replaceChildren();
    const form=el('form'), label=(title,input)=>{const l=el('label',title);l.append(input);return l;};
    const title=el('input');title.name='title';title.required=true;title.maxLength=80;title.value=note.title||'';
    const kind=el('select');kind.name='kind';
    for (const [value,[pt,en]] of Object.entries(kinds)) {const o=el('option',t(pt,en));o.value=value;kind.append(o);}
    kind.value=note.kind || 'place';
    const detail=el('textarea');detail.name='detail';detail.rows=5;detail.maxLength=1200;detail.value=note.detail||'';
    const row=el('div',null,'atlas-actions');
    const save=el('button',t('Salvar nota','Save note'),'btn primary');save.type='submit';
    const back=button(t('Todas as notas','All notes'),showList);
    const stop=button(t('Excluir nota','Delete note'),()=>{
      if(window.confirm(t('Excluir esta nota somente deste mapa?','Delete this note from this map only?'))) commit(true);
    });
    row.append(save,back);if(note.id)row.append(stop);
    form.append(label(t('Título','Title'),title),label(t('Tipo','Type'),kind),label(t('Notas privadas','Private notes'),detail),row);
    const context=key(), selectedScope=scope();
    async function commit(remove) {
      if (!available() || context!==key()) { status.textContent=t('O mapa mudou.','The map changed.');return; }
      const payload={scope:selectedScope,...(note.id?{id:note.id,version:note.version}:{x:note.x,y:note.y})};
      if(!remove) Object.assign(payload,{title:title.value.trim(),detail:detail.value,kind:kind.value});
      if(!remove && !payload.title){ title.focus();return; }
      save.disabled=stop.disabled=true;
      try{
        await app.api(remove?'atlas.note.remove':'atlas.note.save',payload);
        if(!dialog.open||key()!==context)return;
        showPins=!remove||showPins;draw();showList();status.textContent=remove?t('Nota excluída.','Note deleted.'):t('Nota salva.','Note saved.');
      }catch(e){status.textContent=e?.message || t('Não consegui salvar esta nota.','Could not save this note.');}
      finally {save.disabled=stop.disabled=false;}
    }
    form.addEventListener('submit',e=>{e.preventDefault();commit(false);});body.append(form);title.focus();
  }
  stage.addEventListener('pointerdown',e=>{
    if(!placing || !e.isPrimary || e.button!==0 || e.target.closest('.atlas-place-banner'))return;
    e.preventDefault();e.stopImmediatePropagation();
    if(!available() || placing.context!==key()){stopPlacing();return;}
    const frame=world.getBoundingClientRect(),w=world.offsetWidth,h=world.offsetHeight;
    if(!frame.width || !frame.height)return;
    const x=(e.clientX-frame.left)*w/frame.width,y=(e.clientY-frame.top)*h/frame.height;
    if(x<0 || y<0 || x>w || y>h){app.toast?.(t('Escolha um ponto dentro do mapa.','Choose a point inside the map.'));return;}
    stopPlacing();showEditor({x,y},tool);
  },true);
  document.addEventListener('keydown',e=>{if(placing && e.key==='Escape'){e.stopPropagation();stopPlacing();showList();}},true);
  app.onState?.(refresh);
  window.addEventListener('frontiers:language',refresh);
  const buttonPreview=$('#fog-preview');
  if(buttonPreview) new MutationObserver(refresh).observe(buttonPreview,{attributes:true,attributeFilter:['aria-pressed']});
  new MutationObserver(refresh).observe($('#table'),{attributes:true,attributeFilter:['hidden']});
  refresh();
})();
