(function(){
  'use strict';
  if(!window.App || window.FrontiersPDF) return;
  const MaxSheet=5*1024*1024, MaxBook=15*1024*1024;
  const $=(s,r=document)=>r.querySelector(s);
  const T=(pt,en)=>window.FrontiersIdioma?.lang?.()==='en'?en:pt;
  const el=(tag,text,cls)=>{
    const node=document.createElement(tag);
    if(text!=null)node.textContent=text;
    if(cls)node.className=cls;
    return node;
  };
  function button(text,fn,cls='btn'){
    const b=el('button',text,cls);b.type='button';b.addEventListener('click',fn);return b;
  }
  const errors={
    pdf_size:['Arquivo acima do limite. Escolha um PDF menor.','This file exceeds the size limit. Choose a smaller PDF.'],
    pdf_type:['Escolha um arquivo PDF.','Choose a PDF file.'],
    pdf_source:['O PDF da mesa de origem não está disponível para esta conta.','The source table’s PDF is not available to this account.'],
    pdf_changed:['O PDF desta ficha mudou. Abra o painel novamente antes de substituir.','This sheet’s PDF changed. Reopen the panel before replacing it.'],
    pdf_invalid:['O arquivo não parece um PDF completo. Exporte-o novamente.','This doesn’t look like a complete PDF. Export it again.'],
    pdf_length:['Não consegui confirmar o tamanho do arquivo. Tente de novo.','Could not verify the file size. Try again.'],
    pdf_quota:['O espaço para PDFs está cheio. Remova um arquivo antes de enviar outro.','PDF storage is full. Remove a file before uploading another.'],
    pdf_busy:['Há vários envios em andamento. Tente novamente.','There are several uploads in progress. Try again.'],
    pdf_seat:['Abra esta mesa no seu lugar original. Se o lugar estiver ligado a uma conta, entre nela também.','Open this table in your original seat. If the seat belongs to an account, sign in to that account as well.'],
    pdf_storage:['O armazenamento do PDF não respondeu. Tente novamente.','PDF storage is not responding. Try again.'],
    storage_blocked:['Salvamento em proteção. Nenhum arquivo foi substituído.','Saving is protected. No file was replaced.'],
    pdf_not_found:['PDF removido ou ainda não anexado. Atualize a janela.','The PDF was removed or has not been attached yet. Refresh this window.'],
  };
  function error(code){const e=new Error();e.code=code;return e;}
  function message(e){
    return errors[e?.code]?T(...errors[e.code]):T('Não consegui acessar o PDF. Confira a conexão e tente novamente.','Could not access the PDF. Check your connection and try again.');
  }
  function current(){
    return {code:App.roomCode?.(),memberId:App.memberId?.()};
  }
  function address(context,target,meta=false){
    if(!context?.code||!context?.memberId)throw error('pdf_seat');
    return '/api/rooms/'+encodeURIComponent(context.code)+'/documents/'+
      (target===null?'book':'sheet/'+encodeURIComponent(target))+
      '?member='+encodeURIComponent(context.memberId)+(meta?'&meta=1':'');
  }
  async function request(context,target,op,file){
    const response=await fetch(address(context,target,op==='GET'),{method:op,credentials:'same-origin',
      cache:'no-store',signal:AbortSignal.timeout(op==='PUT'?90000:10000),
      ...(op==='PUT'?{headers:{'Content-Type':'application/pdf'},body:file}:{})});
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data?.ok)throw error(data?.code||'pdf_storage');
    return data;
  }
  async function upload(file,context,target){
    if(target!==null&&!target)throw error('pdf_seat');
    if(!file || typeof file.name!=='string' || !/\.pdf$/i.test(file.name) ||
       (file.type&&file.type!=='application/pdf'&&file.type!=='application/octet-stream'))throw error('pdf_type');
    if(file.size>(target===null?MaxBook:MaxSheet))throw error('pdf_size');
    const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
    if(!/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(String.fromCharCode(...bytes)))throw error('pdf_invalid');
    return request(context,target,'PUT',file);
  }
  const dialog=el('dialog',null,'room-pdf');dialog.id='room-pdf-dialog';
  dialog.setAttribute('aria-labelledby','room-pdf-title');
  const header=el('header',null,'room-pdf-header'), title=el('h2');title.id='room-pdf-title';
  const close=button('×',()=>dialog.close());
  const content=el('div',null,'room-pdf-content'),status=el('p',null,'room-pdf-status');
  status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  header.append(title,close);dialog.append(header,content,status);document.body.append(dialog);
  let rev=0,opening=null,trigger=null;
  const sameRoom=c=>c.code===App.roomCode?.()&&c.memberId===App.memberId?.();
  function open({book=false,ownerId,from,pageLink,readFirst=false}={}){
    const context=current();
    if(!context.code){App.toast(T('Entre numa mesa para usar o PDF.','Join a table to use a PDF.'));return;}
    const target=book?null:(ownerId||context.memberId);
    opening={context,target,pageLink,readFirst:readFirst && target!==null,write:target===null?App.isMaster?.():target===context.memberId};
    trigger=from||document.activeElement;
    if(!dialog.open)dialog.showModal();
    render();
  }
  function selectSheets(from){
    const context=current();
    if(!context.code||!App.isMaster?.())return;
    opening={context,selector:true};trigger=from||document.activeElement;
    if(!dialog.open)dialog.showModal();
    render();
  }
  dialog.addEventListener('keydown',ev=>{if(ev.key==='Escape')ev.stopPropagation();});
  dialog.addEventListener('close',()=>{
    stopReading();rev++;opening=null;
    if(trigger?.isConnected)trigger.focus();trigger=null;
  });
  window.addEventListener('popstate',()=>{if(dialog.open)dialog.close();});
  App.onState?.(()=>{
    if(!dialog.open||!opening)return;
    if(!sameRoom(opening.context)||(!App.isMaster?.() &&
      (opening.selector||(opening.target!==null&&opening.target!==opening.context.memberId))))dialog.close();
  });
  let leitura=null;
  function stopReading(){
    if(leitura){leitura.abort();leitura=null;}
    dialog.classList.remove('room-pdf-lendo');
  }
  const version=info=>String(info.updatedAt)+':'+String(info.size);
  function downloadLink(context,target){
    const link=el('a',T('Baixar PDF','Download PDF'),'btn');
    link.href=address(context,target);link.download='';link.rel='noreferrer';
    return link;
  }
  function startReading(context,target,info,download,linkedPage){
    if(!dialog.open||!sameRoom(context))return;
    stopReading();
    ++rev;
    status.textContent='';
    dialog.classList.add('room-pdf-lendo');
    const controller=new AbortController(), signal=controller.signal;
    leitura=controller;
    const key='fv:pdf-page:'+JSON.stringify([context.code,context.memberId,target,info.updatedAt,info.size]);
    let page=1,pages=0,zoom=1,frameReady=false,bytes=null,sent=false,readerState='loading';
    try{page=Math.max(1,Math.floor(Number(localStorage.getItem(key))||1));}catch(_){}
    if(linkedPage)page=linkedPage;
    const toolbar=el('div',null,'room-pdf-reader-controls');
    const prev=button('‹',()=>goto(page-1)), next=button('›',()=>goto(page+1));
    const down=button('−',()=>mag(zoom-.25)), up=button('+',()=>mag(zoom+.25));
    const reset=button(T('Caber','Fit'),()=>mag(1));
    prev.setAttribute('aria-label',T('Página anterior','Previous page'));
    next.setAttribute('aria-label',T('Próxima página','Next page'));
    down.setAttribute('aria-label',T('Diminuir zoom','Zoom out'));
    up.setAttribute('aria-label',T('Aumentar zoom','Zoom in'));
    const count=el('span','—'), size=el('span','100%');
    count.setAttribute('aria-live','polite');
    toolbar.append(button(T('Voltar','Back'),()=>render()),prev,count,next,down,size,up,reset,download.cloneNode(true));
    const tools=el('div',null,'room-pdf-reader-controls room-pdf-extra');
    const searchForm=el('form',null,'room-pdf-search'), query=el('input');
    query.type='search';query.maxLength=100;query.placeholder=T('Buscar no PDF','Search PDF');
    query.setAttribute('aria-label',query.placeholder);
    const find=el('button',T('Buscar','Search'),'btn');find.type='submit';
    const searchInfo=el('p',null,'room-pdf-search-status');searchInfo.setAttribute('role','status');
    const hits=el('div',null,'room-pdf-reader-controls');
    const marks=el('select');marks.setAttribute('aria-label',T('Marcadores','Bookmarks'));
    const label=el('input');label.type='text';label.maxLength=60;
    label.placeholder=T('Nome do marcador','Bookmark label');label.setAttribute('aria-label',label.placeholder);
    const keep=button(T('Marcar página','Bookmark page'),saveMark);
    const remove=button(T('Apagar marcador','Delete bookmark'),()=>{
      const old=Number(marks.value);bookmarks=bookmarks.filter(x=>x.page!==old);saveMarks();redrawMarks();
    });
    const bookmarkKey=key+':marks';
    let bookmarks=[];
    try{const saved=JSON.parse(localStorage.getItem(bookmarkKey)||'[]');if(Array.isArray(saved))bookmarks=saved.slice(0,40).filter(x=>x&&Number.isInteger(x.page)&&x.page>0&&typeof x.label==='string').map(x=>({page:x.page,label:x.label.slice(0,60)}));}catch(_){}
    function saveMarks(){try{localStorage.setItem(bookmarkKey,JSON.stringify(bookmarks));}catch(_){}}
    function redrawMarks(){
      const ph=el('option',T('Marcadores neste navegador','Bookmarks on this browser'));ph.value='';
      marks.replaceChildren(ph);
      for(const x of bookmarks.filter(x=>x.page<=pages).sort((a,b)=>a.page-b.page)){
        const op=el('option',x.page+' · '+x.label);op.value=String(x.page);marks.append(op);
      }
      remove.disabled=true;
    }
    function saveMark(){
      if(readerState!=='ready'||!pages)return;const name=label.value.trim()||T('Página ','Page ')+page;
      bookmarks=bookmarks.filter(x=>x.page!==page).slice(-39);
      bookmarks.push({page,label:name});saveMarks();redrawMarks();marks.value=String(page);remove.disabled=false;label.value='';
    }
    marks.addEventListener('change',()=>{remove.disabled=!marks.value;if(marks.value)goto(Number(marks.value));});
    let searchId=0, searching=false;
    const cancel=button(T('Cancelar busca','Cancel search'),()=>cancelSearch());
    cancel.hidden=true;
    function cancelSearch(){
      searchId++;searching=false;cancel.hidden=true;searchInfo.textContent='';hits.replaceChildren();
      iv.contentWindow?.postMessage({type:'cancel-search',channel},'*');
    }
    query.addEventListener('input',()=>{if(readerState==='ready')cancelSearch();});
    searchForm.addEventListener('submit',ev=>{
      ev.preventDefault();
      if(readerState!=='ready')return;
      const term=query.value.trim();
      if(!term){searchInfo.textContent=T('Digite o que você quer buscar.','Enter a search term.');query.focus();return;}
      cancelSearch();searching=true;cancel.hidden=false;searchInfo.textContent=T('Buscando texto no PDF…','Searching PDF text…');
      iv.contentWindow.postMessage({type:'search',channel,query:term,request:searchId},'*');
    });
    searchForm.append(query,find,cancel);
    tools.append(searchForm,label,keep,marks,remove);
    let linkButton=null;
    if(target===null){
      linkButton=button(T('Copiar link desta página','Copy page link'),async()=>{
      if(readerState!=='ready'||!pages)return;
      const link=new URL('/sala/'+encodeURIComponent(context.code),location.origin);
      link.hash=new URLSearchParams({pdf:'book',page:String(page),v:version(info)}).toString();
      try{await navigator.clipboard.writeText(link.href);status.textContent=T('Link do livro copiado. Só abre para quem tem acesso à mesa.','Book link copied. Table access is still required.');}
      catch(_){const field=el('input');field.readOnly=true;field.value=link.href;field.setAttribute('aria-label',T('Link da página','Page link'));
        status.replaceChildren(field);field.focus();field.select();}
      });
      tools.append(linkButton);
    }
    const load=el('div',null,'room-pdf-reader-load');
    const loadInfo=el('p',T('Carregando PDF. A busca libera quando a página aparecer.',
      'Loading the PDF. Search becomes available when the page appears.'));
    loadInfo.setAttribute('role','status');
    const retry=button(T('Tentar abrir o PDF de novo','Retry opening the PDF'),()=>{
      startReading(context,target,info,download,page);
    });
    retry.hidden=true;load.append(loadInfo,retry);
    const iv=el('iframe',null,'room-pdf-reader-frame');
    iv.title=T('Leitura do PDF','PDF reader');
    iv.setAttribute('sandbox','allow-scripts');
    iv.referrerPolicy='no-referrer';
    iv.src='/pdf-reader/index.html';
    const channel=Array.from(crypto.getRandomValues(new Uint32Array(4)),v=>v.toString(36)).join('-');
    const active=()=>!signal.aborted&&dialog.open&&sameRoom(context);
    const send=()=>{if(active()&&frameReady&&bytes&&!sent){sent=true;iv.contentWindow.postMessage({type:'open',channel,bytes},'*',[bytes]);bytes=null;}};
    function goto(n){
      if(!active()||!pages)return;
      page=Math.max(1,Math.min(pages,n));count.textContent=page+' / '+pages;
      syncControls();
      iv.contentWindow.postMessage({type:'page',channel,page,zoom},'*');
    }
    function mag(n){
      if(readerState!=='ready'||!pages)return;
      zoom=Math.max(.5,Math.min(2.5,n));size.textContent=Math.round(zoom*100)+'%';goto(page);
    }
    function syncControls(){
      const ready=readerState==='ready';
      prev.disabled=!ready||page<=1;next.disabled=!ready||page>=pages;
      down.disabled=!ready||zoom<=.5;up.disabled=!ready||zoom>=2.5;reset.disabled=!ready;
      query.disabled=find.disabled=label.disabled=keep.disabled=marks.disabled=!ready;
      remove.disabled=!ready||!marks.value;
      if(linkButton)linkButton.disabled=!ready;
      tools.setAttribute('aria-busy',String(readerState==='loading'));
    }
    syncControls();
    let timer=setTimeout(()=>failed(T('O leitor demorou para iniciar. Tente novamente ou baixe o PDF.',
      'The reader took too long to start. Retry or download the PDF.')),18000);
    function failed(note){
      if(!active())return;
      clearTimeout(timer);
      readerState='unavailable';syncControls();
      searchId++;searching=false;cancel.hidden=true;
      hits.replaceChildren();searchInfo.textContent='';
      load.hidden=false;retry.hidden=false;loadInfo.textContent=note;
    }
    status.textContent='';
    window.addEventListener('message',ev=>{
      if(!active()||ev.source!==iv.contentWindow||ev.origin!=='null'||!ev.data)return;
      const d=ev.data;
      if(d.type==='ready'&&!sent){frameReady=true;send();return;}
      if(d.channel!==channel)return;
      if(d.type==='close'){dialog.close();return;}
      if(d.type==='loaded'&&Number.isInteger(d.pages)&&d.pages>0){
        pages=d.pages;redrawMarks();goto(page);
      }else if((d.type==='search-result'||d.type==='search-error')&&searching&&d.request===searchId){
        searching=false;cancel.hidden=true;hits.replaceChildren();
        if(d.type==='search-error'){searchInfo.textContent=T('Não consegui pesquisar o texto.','Could not search this text.');return;}
        const valid=Array.isArray(d.pages)?d.pages.slice(0,100).filter(n=>Number.isInteger(n)&&n>0&&n<=pages):[];
        searchInfo.textContent=(valid.length?T('Páginas com resultado: ','Pages with matches: ')+valid.length:
          T('Sem resultados no texto pesquisável. PDFs digitalizados podem não ter texto.','No searchable text matches. Scanned PDFs may not contain text.'))+
          (d.checked<pages?T(' Busca parcial por limite de leitura.',' Partial scan due to search limits.'):'');
        for(const n of valid)hits.append(button(T('Página ','Page ')+n,()=>goto(n)));
      }else if(d.type==='painted'&&Number.isInteger(d.page)&&d.page>=1&&d.page<=pages){
        clearTimeout(timer);
        if(readerState!=='ready'){readerState='ready';load.hidden=true;syncControls();}
        if(d.page===page)try{localStorage.setItem(key,String(page));}catch(_){}
      }else if(d.type==='error'){
        failed(d.code==='password'?T('PDF protegido por senha. Baixe para abrir no seu leitor.','Password-protected PDF. Download it to open in your reader.'):
          T('Este PDF não pôde ser mostrado aqui. O download segue disponível.','This PDF could not be shown here. Download remains available.'));
      }
    },{signal});
    let width=0;
    const observer=new ResizeObserver(()=>{if(iv.clientWidth!==width){width=iv.clientWidth;goto(page);}});
    observer.observe(iv);
    signal.addEventListener('abort',()=>{clearTimeout(timer);observer.disconnect();bytes=null;iv.remove();},{once:true});
    content.replaceChildren(toolbar,load,tools,searchInfo,hits,iv);
    fetch(address(context,target),{credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(14000)])}).then(async r=>{
      const limit=target===null?MaxBook:MaxSheet;
      const length=Number(r.headers.get('content-length'));
      if(!r.ok||!/application\/pdf/i.test(r.headers.get('content-type')||'')||length>limit)throw new Error('pdf');
      const data=await r.arrayBuffer();
      if(data.byteLength>limit||!data.byteLength)throw new Error('pdf');
      if(active()){bytes=data;send();}
    }).catch(()=>failed(T('Não consegui carregar o PDF. Confira o acesso, tente novamente ou baixe o arquivo.',
      'Could not load the PDF. Check access, retry, or download the file.')));
  }

  const chooseLabel=(available,book)=>available?T('Substituir PDF','Replace PDF'):
    book?T('Anexar livro em PDF','Attach rulebook PDF'):T('Anexar PDF à ficha','Attach PDF to sheet');
  async function render(feedback){
    stopReading();
    const previous=++rev, selected=opening;
    if(!selected||!sameRoom(selected.context))return;
    const {context,target,write}=selected, book=target===null;
    if(selected.selector){
      close.setAttribute('aria-label',T('Fechar PDFs','Close PDFs'));
      title.textContent=T('PDFs das fichas','Sheet PDFs');
      content.replaceChildren(el('p',T('Selecione a ficha. O PDF pode existir mesmo se o jogador não preencheu uma ficha editável.',
        'Choose a sheet. A player may have a PDF even without an editable sheet.')));
      status.textContent='';
      const list=el('ul',null,'room-pdf-select');
      const members=(App.state()?.members||[]).filter(m=>m.id!==context.memberId && m.role!=='espectador');
      for(const m of members){
        const row=el('li');
        row.append(button(m.name||T('Jogador','Player'),()=>{
          if(!sameRoom(context)||!App.isMaster?.())return;
          opening={context,target:m.id,write:false};
          render();
        }));list.append(row);
      }
      if(!list.children.length)content.append(el('p',T('Não há outros jogadores nesta mesa.','There are no other players at this table.')));
      else content.append(list);
      return;
    }
    title.textContent=book?T('Livro de regras','Rulebook'):T('PDF da ficha','Sheet PDF');
    close.setAttribute('aria-label',T('Fechar PDF','Close PDF'));
    content.replaceChildren(el('p',book?
      T('Livro compartilhado com jogadores desta mesa. Só o mestre pode alterar. Não aparece na lista de mesas públicas.',
        'Shared with this table’s players. Only the GM can change it. It does not appear in the public table list.'):
      T('Somente o dono da ficha e o mestre podem baixar este PDF, mesmo se a ficha estiver compartilhada. O arquivo é só uma referência e não altera a ficha ou as regras.',
        'Only the sheet owner and GM can download this PDF, even if the sheet is shared. It is a reference and does not change the sheet or rules.')));
    const feedbackArea=el('div',null,'room-pdf-file');content.append(feedbackArea);
    const say=s=>{status.textContent=s;};
    say(T('Consultando PDF…','Checking PDF…'));
    try{
      const info=await request(context,target,'GET');
      if(previous!==rev||!dialog.open||!sameRoom(context))return;
      if(info.available){
        const download=downloadLink(context,target);
        if(selected.readFirst){
          selected.readFirst=false; // Voltar returns to file management, not the reader again.
          startReading(context,target,info,download);return;
        }
        const opts={maximumFractionDigits:1};
        const size=Intl.NumberFormat(window.FrontiersIdioma?.lang?.()||'pt-BR',opts).format(info.size/1024/1024);
        const date=new Date(info.updatedAt).toLocaleString(window.FrontiersIdioma?.lang?.()||'pt-BR');
        feedbackArea.append(el('p',size+' MiB · '+date),
          button(T('Ler na mesa','Read at table'),()=>startReading(context,target,info,download),'btn primary'),download);
      }else{
        selected.readFirst=false;
        feedbackArea.append(el('p',T('Nenhum PDF anexado.','No PDF attached.')));
      }
      if(write)mountWrite(feedbackArea,info.available);
      if(selected.pageLink&&book){
        const link=selected.pageLink;selected.pageLink=null;
        if(!info.available||version(info)!==link.v){
          say(T('O livro deste link não está mais disponível nesta versão.','This linked version of the book is no longer available.'));return;
        }
        const copy=feedbackArea.querySelector('a[download]');
        if(copy){startReading(context,target,info,copy,link.page);return;}
      }
      if(write&&!book&&App.account?.())mountPersonal(feedbackArea,info);
      say(feedback||'');
    }catch(e){
      if(previous!==rev||!dialog.open)return;
      say(message(e));feedbackArea.append(button(T('Tentar novamente','Try again'),()=>render()));
    }

    function mountPersonal(area,info){
      const chooser=el('details',null,'room-pdf-migrate');
      chooser.append(el('summary',T('Copiar meu PDF de outra mesa','Copy my PDF from another table')));
      chooser.append(el('p',T('Só aparecem PDFs dos seus lugares vinculados a esta conta. O arquivo original não será removido.',
        'Only PDFs from your own seats linked to this account appear here. The original file is kept.')));
      const form=el('form'),label=el('label',T('Mesa de origem','Source table'));
      const select=el('select');select.required=true;label.append(select);
      const doCopy=el('button',T('Copiar para esta ficha','Copy to this sheet'),'btn primary');doCopy.type='submit';
      const pages=el('div',null,'room-pdf-migrate-pages');
      let page=0,generation=0,inFlight=false;
      const prev=button(T('Anterior','Previous'),()=>load(page-1));
      const next=button(T('Mais mesas','More tables'),()=>load(page+1));
      const hint=el('small');hint.setAttribute('role','status');
      pages.append(prev,next);
      form.append(label,pages,doCopy,hint);chooser.append(form);area.append(chooser);
      prev.disabled=next.disabled=doCopy.disabled=select.disabled=true;
      const endpoint=address(context,target).replace('?','/from-account?');
      async function transfer(method,data,query=''){
        const res=await fetch(endpoint+query,{method,credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(18000),
          ...(data?{headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});
        const payload=await res.json().catch(()=>null);
        if(!res.ok||!payload?.ok)throw error(payload?.code||'pdf_storage');
        return payload;
      }
      async function load(p){
        if(inFlight||p<0||!sameRoom(context))return;
        const token=++generation;
        page=p;select.replaceChildren();prev.disabled=next.disabled=select.disabled=doCopy.disabled=true;
        hint.textContent=T('Buscando seus PDFs…','Finding your PDFs…');
        try{
          const data=await transfer('GET',null,'&page='+String(p));
          if(token!==generation||previous!==rev||!dialog.open||!sameRoom(context))return;
          for(const row of data.sources){
            const option=el('option',row.name+' · '+new Date(row.updatedAt).toLocaleDateString(window.FrontiersIdioma?.lang?.()));
            option.value=row.code;select.append(option);
          }
          hint.textContent=select.options.length?'':T('Nenhum PDF nesta página de mesas.','No PDFs in this page of tables.');
          prev.disabled=p===0;next.disabled=!data.hasNext;
          doCopy.disabled=select.disabled=select.options.length===0;
        }catch(e){
          if(token===generation&&previous===rev)hint.textContent=message(e);
          prev.disabled=p===0;
        }
      }
      chooser.addEventListener('toggle',()=>{if(chooser.open)load(0);});
      form.addEventListener('submit',async ev=>{
        ev.preventDefault();
        if(inFlight||!select.value||!sameRoom(context))return;
        const question=info.available?
          T('Substituir o PDF desta ficha? O original será mantido na outra mesa; o mestre desta mesa poderá acessar a cópia.',
            'Replace this sheet’s PDF? The original stays in the other table, and this table’s GM will have access to the copy.'):
          T('Copiar seu PDF para esta ficha? O mestre desta mesa poderá acessá-lo.',
            'Copy your PDF into this sheet? The GM of this table will be able to access it.');
        if(!confirm(question))return;
        const data={source:select.value,expected:info.available?{size:info.size,updatedAt:info.updatedAt}:null};
        inFlight=true;prev.disabled=next.disabled=select.disabled=doCopy.disabled=true;
        hint.textContent=T('Copiando PDF…','Copying PDF…');
        try{
          await transfer('POST',data);
          if(previous===rev&&dialog.open&&sameRoom(context))render(T('PDF copiado. O original continua na outra mesa.','PDF copied. The original stays in the other table.'));
        }catch(e){
          if(previous===rev)hint.textContent=message(e);
        }finally{
          inFlight=false;select.disabled=doCopy.disabled=false;prev.disabled=page===0;
        }
      });
    }

    function mountWrite(area,available){
      const form=el('form',null,'room-pdf-upload');
      const label=el('label',chooseLabel(available,book));
      const input=el('input');input.type='file';input.required=true;input.accept='application/pdf,.pdf';
      label.append(input);
      const hint=el('small',book?T('Tamanho máximo: 15 MiB.','Up to 15 MiB.'):T('Tamanho máximo: 5 MiB.','Up to 5 MiB.'));
      const submit=el('button',T('Salvar PDF','Save PDF'),'btn primary');submit.type='submit';
      form.append(label,hint,submit);area.append(form);
      const remove=available?button(T('Remover PDF','Remove PDF'),async ()=>{
        if(!sameRoom(context)||!confirm(T('Remover este PDF? A ficha e a mesa não serão alteradas.','Remove this PDF? The sheet and table won’t change.')))return;
        busy(true);say(T('Removendo…','Removing…'));
        try{
          await request(context,target,'DELETE');
          if(previous===rev&&dialog.open)render(T('PDF removido.','PDF removed.'));
        }catch(e){if(previous===rev)say(message(e));}
        finally{busy(false);}
      }):null;
      if(remove)area.append(remove);
      function busy(on){input.disabled=submit.disabled=on;if(remove)remove.disabled=on;}
      form.addEventListener('submit',async ev=>{
        ev.preventDefault();
        const file=input.files?.[0];
        if(!file||!sameRoom(context))return;
        if(available&&!confirm(T('Substituir o PDF anterior?','Replace the existing PDF?')))return;
        busy(true);say(T('Enviando PDF…','Uploading PDF…'));
        try{
          const saved=await upload(file,context,target);
          if(previous===rev&&dialog.open&&sameRoom(context)){
            if(!book&&saved.available){
              selected.readFirst=false;
              startReading(context,target,saved,downloadLink(context,target));
              say(T('PDF salvo.','PDF saved.'));
            }else render(T('PDF salvo.','PDF saved.'));
          }
        }catch(e){if(previous===rev)say(message(e));}
        finally{busy(false);}
      });
    }
  }
  let readHash='', pendingRoom=location.pathname, pendingHash=location.hash;
  function openPageLink(){
    const hash=location.hash||pendingHash, params=new URLSearchParams(hash.slice(1)), c=current(), state=App.state?.();
    if(pendingRoom.toUpperCase().replace(/\/$/,'')!==('/sala/'+c.code).toUpperCase())return;
    if(!hash||hash===readHash||params.get('pdf')!=='book'||!c.code||!c.memberId||!state)return;
    const page=Number(params.get('page')),v=params.get('v');
    if(!Number.isSafeInteger(page)||page<=0||page>100000||!v||v.length>85)return;
    readHash=hash;pendingHash='';
    open({book:true,pageLink:{page,v}});
  }
  App.onState?.(openPageLink);
  window.addEventListener('hashchange',()=>{readHash='';pendingRoom=location.pathname;pendingHash=location.hash;openPageLink();});
  openPageLink();
  const utility=$('#drawer-more .table-utility');
  const bookButton=button(T('Livro de regras','Rulebook'),ev=>open({book:true,from:ev.currentTarget}),'btn room-pdf-book');
  bookButton.setAttribute('aria-haspopup','dialog');
  const anySheet=button(T('PDFs das fichas','Sheet PDFs'),ev=>selectSheets(ev.currentTarget),'btn room-pdf-master');
  anySheet.hidden=true;anySheet.setAttribute('aria-haspopup','dialog');
  utility?.append(bookButton,anySheet);
  App.onState?.(state=>{
    anySheet.hidden=!App.isMaster?.();
    bookButton.hidden=(state?.you?.role||App.me?.()?.role)==='espectador';
  });
  window.addEventListener('frontiers:language',()=>{
    bookButton.textContent=T('Livro de regras','Rulebook');
    anySheet.textContent=T('PDFs das fichas','Sheet PDFs');
    if(dialog.open)render();
  });
  window.FrontiersPDF={
    maxBytes:MaxSheet,maxBookBytes:MaxBook,uploadBook:(file,context=current())=>upload(file,context,null),
    errorMessage:message,open,
    mountSheet(root,ownerId){
      if(!root||!ownerId||!App.memberId?.()||$('#table')?.hidden||
        (ownerId!==App.memberId()&&!App.isMaster?.()))return;
      root.querySelector('.room-pdf-sheet')?.remove();
      const b=button(T('Abrir PDF da ficha','Open sheet PDF'),ev=>open({ownerId,from:ev.currentTarget,readFirst:true}),'fch-btn room-pdf-sheet');
      b.setAttribute('aria-haspopup','dialog');
      const top=$('.fch-acoes-topo',root);
      if(top)top.prepend(b);else $('.fch-cabecalho-meio',root)?.append(b);
    },
  };
})();
