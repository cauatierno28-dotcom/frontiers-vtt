(function () {
  'use strict';
  if(!window.App || document.getElementById('portable-backup-dialog'))return;
  const $=(s,r=document)=>r.querySelector(s);
  const T=(pt,en)=>window.FrontiersIdioma?.lang?.()==='en'?en:pt;
  function el(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;}
  function b(text,fn,cls='btn'){const n=el('button',text,cls);n.type='button';n.addEventListener('click',fn);return n;}
  function checkbox(text){const row=el('label',null,'portable-backup-check'),input=el('input');input.type='checkbox';row.append(input,el('span',text));return {row,input};}
  const errors={
    portable_auth:['Use a conta vinculada ao seu lugar original de mestre.','Use the account linked to your original GM seat.'],
    checkpoint_name:['Escolha um nome de 2 a 64 caracteres.','Choose a name from 2 to 64 characters.'],
    checkpoint_duplicate:['Já existe uma versão sua com esse nome. Escolha outro.','You already saved a version with this name. Choose another.'],
    checkpoint_room_full:['A mesa já tem cinco versões guardadas. Remova uma antes de salvar outra.','The table already has five saved versions. Remove one before saving another.'],
    checkpoint_disk_full:['O espaço das versões está cheio. Remova uma versão antiga ou baixe uma cópia JSON.','There is no space left for saved versions. Remove one or download a JSON copy.'],
    checkpoint_unknown:['Esta versão não está mais disponível.','This version is no longer available.'],
    checkpoint_damaged:['A versão não passou na verificação. Nenhuma mesa foi criada.','This version did not pass verification. No table was created.'],
    portable_invalid:['Não reconheci este backup. Use um JSON exportado pelo Frontiers.','This backup wasn’t recognized. Choose a JSON exported by Frontiers.'],
    portable_tampered:['A assinatura do PDF da ficha não confere. Restaure o arquivo original.','The sheet PDF signature does not match. Restore the original file.'],
    portable_pdf:['Há um PDF incompleto ou fora do limite. Gere um novo backup.','A PDF is incomplete or over the size limit. Export a new backup.'],
    portable_size:['O backup é grande demais para a cópia portátil.','This backup is too large for a portable copy.'],
    grande_demais:['O backup é grande demais para a cópia portátil.','This backup is too large for a portable copy.'],
    portable_storage:['O armazenamento não respondeu. Tente de novo.','Storage did not respond. Try again.'],
    pdf_quota:['Sem espaço para restaurar os PDFs. Libere espaço antes de tentar novamente.','There is not enough storage for the PDFs. Free space and try again.'],
    backup_ocupado:['Já há um backup em andamento. Tente novamente em instantes.','Another backup is in progress. Try again in a moment.'],
    plugin_desligado:['Ative Exportar e importar campanha em Mais → Ferramentas do mestre → Plugins.','Enable Export and import campaign in More → GM tools → Plugins.'],
    storage_blocked:['Os dados estão protegidos. Nenhuma cópia foi confirmada.','Saving is protected. No copy was confirmed.'],
  };
  const message=e=>errors[e?.code]?T(...errors[e.code]):T('Não consegui concluir. Confira a conexão e tente de novo com o mesmo arquivo.',
    'Could not finish. Check your connection and retry with the same file.');
  function route(context,path=''){
    return '/api/rooms/'+encodeURIComponent(context.code)+'/portable-backup'+path+'?member='+encodeURIComponent(context.memberId);
  }
  async function request(address,{method='GET',body,copyKey}={}){
    const r=await fetch(address,{method,cache:'no-store',credentials:'same-origin',
      headers:{...(body?{'Content-Type':'application/json'}:{}),...(copyKey?{'X-Frontiers-Copy-Key':copyKey}:{})},
      body,signal:AbortSignal.timeout(method==='POST'?180000:12000)});
    const reply=await r.json();
    if(!r.ok||!reply.ok)throw reply;
    return reply;
  }
  function reportText(report){
    const notes=[report.book?T('Livro incluído.','Rulebook included.'):T('Sem livro anexado nesta cópia.','No rulebook in this copy.')];
    if(report.ownSheetPdf)notes.push(T('Seu PDF de ficha foi restaurado.','Your sheet PDF was restored.'));
    if(report.ownPdfOmitted)notes.push(T('PDF de ficha omitido: a conta ou instância original não foi confirmada.','Sheet PDF omitted: the original account or instance could not be confirmed.'));
    if(report.playerPdfsOmitted)notes.push(T(`PDFs privados de outros jogadores que ficaram fora: ${report.playerPdfsOmitted}.`,
      `Other players’ private PDFs excluded: ${report.playerPdfsOmitted}.`));
    if(report.nativeSheetsOmitted)notes.push(T(`Fichas sem dono confirmado não reassociadas: ${report.nativeSheetsOmitted}.`,
      `Sheets without a verified owner were not reattached: ${report.nativeSheetsOmitted}.`));
    return notes.join(' ');
  }
  const dialog=el('dialog',null,'portable-backup-dialog');dialog.id='portable-backup-dialog';
  dialog.setAttribute('aria-labelledby','portable-backup-title');
  const title=el('h2');title.id='portable-backup-title';
  const close=b('×',()=>dialog.close()),header=el('header');header.append(title,close);
  const body=el('div'),status=el('p',null,'portable-backup-status');status.setAttribute('role','status');
  status.setAttribute('aria-live','polite');dialog.append(header,body,status);document.body.append(dialog);
  let context=null,opener=null,pending=false, key=null;
  const toggle=b(T('Cópia portátil','Portable copy'),ev=>{
    if(!App.isMaster?.()||!App.roomCode?.())return;
    opener=ev.currentTarget;context={code:App.roomCode(),memberId:App.memberId()};
    render();if(!dialog.open)dialog.showModal();
  },'btn portable-backup-open');toggle.hidden=true;toggle.setAttribute('aria-haspopup','dialog');
  $('#drawer-more .table-utility')?.append(toggle);
  App.onState?.(()=>{toggle.hidden=!App.isMaster?.();});
  window.addEventListener('frontiers:language',()=>{toggle.textContent=T('Cópia portátil','Portable copy');if(dialog.open&&!pending)render();});
  dialog.addEventListener('close',()=>{context=null;opener?.focus();opener=null;});
  dialog.addEventListener('keydown',ev=>{if(ev.key==='Escape')ev.stopPropagation();});
  dialog.addEventListener('cancel',ev=>{if(pending)ev.preventDefault();});
  const same=()=>context?.code===App.roomCode?.()&&context?.memberId===App.memberId?.()&&App.isMaster?.();
  const say=s=>{status.textContent=s;};
  function copyResult(host,reply){
    const done=el('div',null,'portable-backup-result');
    $('.portable-backup-result',host)?.remove();
    const go=el('a',T('Abrir a nova mesa','Open the new table'),'btn');
    go.href='/sala/'+encodeURIComponent(reply.code);
    go.addEventListener('click',async e=>{
      if(e.ctrlKey||e.shiftKey||e.altKey||e.metaKey)return;
      e.preventDefault();
      try{await App.resumeProfileRoom(reply.code);dialog.close();}
      catch(_){location.href=go.href;}
    });
    done.append(el('p',T('Cópia criada: ','Copy created: ')+reply.code+'. '+reportText(reply.report)),go);
    host.append(done);return go;
  }
  function makeVersions(){
    const history=el('details',null,'portable-backup-block portable-backup-history');
    history.append(el('summary',T('Histórico de versões','Version history')));
    history.append(el('p',T('Guarde até cinco versões por mesa. Nenhuma versão é apagada automaticamente.',
      'Keep up to five versions per table. No version is deleted automatically.')));
    const form=el('form',null,'portable-backup-versions-form');
    const label=el('label',T('Nome da versão','Version name'));
    const name=el('input');name.type='text';name.required=true;name.minLength=2;name.maxLength=64;
    name.placeholder=T('Ex.: Antes da sessão 3','e.g. Before session 3');label.append(name);
    const withBook=checkbox(T('Incluir o livro nesta versão','Include the rulebook in this version'));
    const withOwn=checkbox(T('Incluir meu PDF nesta versão','Include my PDF in this version'));
    const save=el('button',T('Salvar versão','Save version'),'btn primary');save.type='submit';
    form.append(label,withBook.row,withOwn.row,save);history.append(form);
    const list=el('ol',null,'portable-backup-versions');history.append(list);
    const note=el('p',null,'portable-backup-versions-note');note.setAttribute('role','status');history.append(note);
    let loadId=0;
    const keys=new Map();
    function lock(on){
      pending=on;close.disabled=on;
      for(const control of history.querySelectorAll('input,button'))control.disabled=on;
    }
    async function load(){
      const id=++loadId;
      const address=route(context,'/versions');
      note.textContent=T('Carregando versões…','Loading versions…');
      try{
        const reply=await request(address);
        if(id!==loadId||!same()||!dialog.open)return;
        list.replaceChildren(...reply.items.map(item=>{
          const row=el('li',null,'portable-backup-version');
          row.append(el('strong',item.name));
          const pieces=[new Date(item.createdAt).toLocaleString(window.FrontiersIdioma?.lang?.()),T('Mapa e preparação','Map and prep')];
          if(item.book)pieces.push(T('Livro PDF','Rulebook PDF'));
          if(item.ownSheetPdf)pieces.push(T('Meu PDF','My PDF'));
          row.append(el('small',pieces.join(' · ')));
          const actions=el('div',null,'portable-backup-version-actions');
          const restore=b(T('Restaurar em nova mesa','Restore in new table'),async()=>{
            if(!same()||pending||!confirm(T('Criar uma mesa privada usando a versão “'+item.name+'”? A mesa original fica como está.',
              'Create a separate private table from “'+item.name+'”? The original stays unchanged.')))return;
            const intent=keys.get(item.id)||crypto.randomUUID();keys.set(item.id,intent);
            lock(true);say(T('Restaurando esta versão…','Restoring this version…'));
            try{
              const done=await request(route(context)+'&version='+encodeURIComponent(item.id),
                {method:'POST',body:'{}',copyKey:intent});
              copyResult(history,done).focus();say(T('A mesa original não foi alterada.','The original table is unchanged.'));
              keys.delete(item.id);
            }catch(e){say(message(e));}
            finally{lock(false);}
          });
          const remove=b(T('Remover versão','Delete version'),async()=>{
            if(!same()||pending||!confirm(T('Remover apenas a versão “'+item.name+'”? As mesas que já foram copiadas não mudam.',
              'Delete only “'+item.name+'”? Existing copies will stay as they are.')))return;
            lock(true);
            try{
              await request(route(context,'/versions/'+encodeURIComponent(item.id)),{method:'DELETE'});
              say(T('Versão removida. A mesa original não mudou.','Version deleted. The original table is unchanged.'));
              await load();
            }catch(e){say(message(e));}
            finally{lock(false);}
          });
          actions.append(restore,remove);row.append(actions);return row;
        }));
        note.textContent=reply.unavailable?T('O armazenamento tem uma versão indisponível.','One or more versions are unavailable in storage.'):
          reply.items.length?'':T('Você ainda não tem versões salvas nesta mesa.','You have no saved versions for this table yet.');
      }catch(e){if(id===loadId&&same())note.textContent=message(e);}
    }
    history.addEventListener('toggle',()=>{if(history.open&&same()&&!pending)load();});
    form.addEventListener('submit',async ev=>{
      ev.preventDefault();
      if(!same()||pending)return;
      const payload=JSON.stringify({name:name.value,book:withBook.input.checked,ownSheet:withOwn.input.checked});
      lock(true);say(T('Salvando a versão…','Saving this version…'));
      try{
        await request(route(context,'/versions'),{method:'POST',body:payload});
        form.reset();say(T('Versão salva. A mesa original não mudou.','Version saved. The original table is unchanged.'));
        await load();name.focus();
      }catch(e){say(message(e));}
      finally{lock(false);}
    });
    return history;
  }
  function render(){
    title.textContent=T('Cópia portátil da campanha','Portable campaign copy');
    close.setAttribute('aria-label',T('Fechar cópia portátil','Close portable copy'));
    body.replaceChildren();say('');
    const account=App.account?.();
    if(!account || !same()){
      body.append(el('p',T('Use a conta vinculada ao lugar original do mestre. Essa opção não funciona para mestres convidados.',
        'Use the account linked to the original GM seat. This is not available to guest GMs.')));
      return;
    }
    if(App.state()?.plugins?.export!==true){
      body.append(el('p',T('Ative Exportar e importar campanha em Mais → Ferramentas do mestre → Plugins.','Enable Export and import campaign in More → GM tools → Plugins.')));
      return;
    }
    const intro=el('p',T('Uma cópia preserva mapa, cenas e preparação naquele instante. Restaurar sempre abre uma mesa privada separada; não altera a original.',
      'A copy preserves maps, scenes and prep at that moment. Restore always creates a separate private table and leaves the original alone.'));
    const download=el('section',null,'portable-backup-block');
    const withBook=checkbox(T('Incluir o livro de regras da mesa','Include the table’s rulebook'));
    const withSheet=checkbox(T('Incluir meu PDF de ficha (somente para a mesma conta desta instância)','Include my sheet PDF (same account on this instance only)'));
    const link=el('a',T('Baixar backup JSON','Download JSON backup'),'btn primary');link.download='frontiers-portable.json';link.rel='noreferrer';
    const refreshLink=()=>{link.href=route(context)+(withBook.input.checked?'&book=1':'')+(withSheet.input.checked?'&sheet=1':'');};
    for(const item of [withBook,withSheet])item.input.addEventListener('change',refreshLink);
    refreshLink();
    link.addEventListener('click',ev=>{
      if(!same()||pending){ev.preventDefault();return;}
      if(!confirm(T('Baixar a cópia? O JSON pode conter dados privados da campanha. Guarde-o com você.',
        'Download the copy? This JSON may contain private campaign data. Keep it to yourself.')))ev.preventDefault();
    });
    download.append(el('h3',T('Salvar um ponto da campanha','Save a point-in-time copy')),withBook.row,withSheet.row,
      el('p',T('PDFs privados dos jogadores não entram. Eles podem baixar o próprio PDF e anexá-lo na nova mesa. O backup JSON não é criptografado.',
        'Players’ private PDFs are not included. They can download their own PDF and attach it in the new table. The JSON is not encrypted.')),link);
    const restore=el('form',null,'portable-backup-block');
    const label=el('label',T('Backup do Frontiers (.json)','Frontiers backup (.json)'));
    const input=el('input');input.type='file';input.accept='.json,application/json';input.required=true;
    label.append(input);
    input.addEventListener('change',()=>{key=crypto.randomUUID();say('');const old=$('.portable-backup-result',restore);if(old)old.remove();});
    const confirmCopy=checkbox(T('Autorizo criar outra mesa privada. Não substituir esta.','I authorize a separate private table. Do not replace this one.'));
    confirmCopy.input.required=true;
    const submit=el('button',T('Restaurar como nova mesa','Restore as a new table'),'btn primary');submit.type='submit';
    restore.append(el('h3',T('Restaurar sem sobrescrever','Restore without overwriting')),label,confirmCopy.row,submit);
    restore.addEventListener('submit',async ev=>{
      ev.preventDefault();
      const file=input.files?.[0];
      if(!same()||pending||!file||!confirmCopy.input.checked)return;
      if(!/\.json$/i.test(file.name)||file.size>100*1024*1024+65536){say(message({code:'portable_invalid'}));return;}
      key ||= crypto.randomUUID();
      const address=route(context);
      pending=true;close.disabled=input.disabled=submit.disabled=confirmCopy.input.disabled=true;
      say(T('Validando e salvando uma cópia privada…','Validating and saving a private copy…'));
      try{
        const reply=await request(address,{method:'POST',body:file,copyKey:key});
        copyResult(restore,reply);say(T('A mesa original não foi alterada.','The original table is unchanged.'));
        input.value='';key=null;
      }catch(e){say(message(e));}
      finally{pending=false;close.disabled=input.disabled=submit.disabled=confirmCopy.input.disabled=false;}
    });
    body.append(intro,makeVersions(),download,restore);
  }
})();
