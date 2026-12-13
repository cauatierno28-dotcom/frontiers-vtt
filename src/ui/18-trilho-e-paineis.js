/* barra da ficha: tocar/arrastar ajusta o valor na hora */
document.addEventListener('pointerdown',function(e){
  var bar=e.target.closest&&e.target.closest('[data-bar]');
  if(!bar||e.target.closest('button'))return;
  var t=trackerById(bar.dataset.bar);if(!t)return;
  if(!(t.ownerId===ME.playerId||t.editableBy==='grupo'||isHost()))return;
  e.preventDefault();
  var rect=bar.getBoundingClientRect();
  function valueAt(clientX){
    var ratio=clamp((clientX-rect.left)/rect.width,0,1);
    var v=t.min+ratio*(t.max-t.min);
    var f=Math.pow(10,t.decimals||0);
    return Math.round(v*f)/f;
  }
  function paint(v){
    var fill=bar.querySelector('.fx-barfill'),val=bar.querySelector('.fx-bar-val');
    var ratio=t.max>t.min?clamp((v-t.min)/(t.max-t.min),0,1):0;
    if(fill)fill.style.width=(ratio*100)+'%';
    if(val)val.textContent=v;
    bar.setAttribute('aria-valuenow',v);
  }
  var current=valueAt(e.clientX);paint(current);
  function move(ev){current=valueAt(ev.clientX);paint(current)}
  function up(){
    document.removeEventListener('pointermove',move);
    document.removeEventListener('pointerup',up);
    document.removeEventListener('pointercancel',up);
    if(current!==t.value){setTrackerValue(t,current);if(SHEET.open&&SHEET.tab==='minha-mesa')renderSheetBody()}
  }
  document.addEventListener('pointermove',move);
  document.addEventListener('pointerup',up);
  document.addEventListener('pointercancel',up);
});
document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('[data-act]');
  if(!btn)return;
  var act=btn.dataset.act,id=btn.dataset.id;
  var sc=(SHEET.tab==='cenario'||SHEET.tab==='preparacao')?activeScenario():null;
  switch(act){
    case 'open-tray':/* Frente 13: uma gaveta por vez; tocar de novo fecha */
      if(TRAY.open){closeTray()}
      else{closeSheet();closeReactPanel();openTray()}
      setTimeout(syncRail,60);break;
    case 'open-sheet':{var _tab=btn.dataset.tab||'minha-mesa';
      if(SHEET.open&&SHEET.tab===_tab){closeSheet()}
      else{closeReactPanel();if(TRAY.open)closeTray();openSheet(_tab)}
      setTimeout(syncRail,60);break}
    case 'nav-mais':closeReactPanel();if(TRAY.open)closeTray();openSheet('mais');setTimeout(syncRail,60);break;
    case 'fx-help':fxNavHelpOpen();break;
    case 'fx-help-close':fxNavHelpClose();break;
    case 'nav-conta':{var _cb=document.getElementById('fx-conta-btn');
      if(_cb)_cb.click();else toast('Conta indisponível sem servidor — a mesa por código continua funcionando.');
      break}
    case 'sheet-close':closeSheet();setTimeout(syncRail,30);break;
    case 'sheet-tab':SHEET.tab=btn.dataset.tab;renderSheet();break;
    case 'tray-close':closeTray();break;
    case 'tray-cancel':TRAY.opportunityId=null;closeTray();toast('Cancelado antes do lançamento — nenhum registro criado.');break;
    case 'die-add':{var s=Number(btn.dataset.sides);TRAY.counts[s]=Math.min(16,(TRAY.counts[s]||0)+1);renderTray();break}
    case 'die-remove':{var s2=Number(btn.dataset.sides);TRAY.counts[s2]=Math.max(0,(TRAY.counts[s2]||0)-1);
      if(!Object.keys(TRAY.counts).some(function(k){return TRAY.counts[k]>0}))TRAY.counts={20:1};
      renderTray();break}
    case 'dice-clear':TRAY.counts={20:1};TRAY.modifier=0;TRAY.explode=false;renderTray();break;
    case 'tray-settings':TRAY.showSettings=!TRAY.showSettings;if(TRAY.showSettings)TRAY.showHistory=false;renderTray();break;
    case 'tray-history':TRAY.showHistory=!TRAY.showHistory;if(TRAY.showHistory)TRAY.showSettings=false;renderTray();break;
    case 'dice-color-pick':S.dice.color=btn.dataset.color;save();renderTray();break;
    case 'mod-inc':TRAY.modifier++;renderTray();break;
    case 'mod-dec':TRAY.modifier--;renderTray();break;
    case 'explode':TRAY.explode=!TRAY.explode;renderTray();break;
    case 'aud':TRAY.audience=btn.dataset.aud;renderTray();break;
    case 'opp-use':{var opp=S.opportunities.filter(function(o){return o.id===id})[0];
      if(opp){TRAY.opportunityId=opp.id;TRAY.reason=opp.label;openTray({formula:opp.formula,opportunityId:opp.id,reason:opp.label,origin:'teste do mestre'})}break}
    case 'roll':doRoll();break;
    case 'roll-sim':TRAY.showSettings=false;renderTray();doSimulation();break;
    case 'anim-skip':TRAY.skip=true;break;
    case 'roll-replay':{var rec=S.rolls.filter(function(r){return r.id===id})[0]||S.simRolls.filter(function(r){return r.id===id})[0];
      if(rec&&!rec.receiptOnly){openTray();queueAnimation(rec)}break}
    case 'roll-calc':{var r2=S.rolls.filter(function(r){return r.id===id})[0];
      if(r2)toast(r2.id+': '+r2.formula+' → faces '+(r2.faces||[]).map(function(f){return f.chain.join('→')}).join(', ')+' · bônus '+(r2.modifier>0?'+':'')+r2.modifier+' · total '+r2.total);break}
    case 'roll-reroll-ask':{
      if(isHost()){toast('Você é a autoridade: crie uma oportunidade ligada a '+id+' em Sessão.');openSheet('sessao')}
      else if(NET.hostConn){sendTo(NET.hostConn,{kind:'fx-reroll-ask',recordId:id,reason:''});toast('Pedido de nova rolagem enviado ao mestre. A tentativa original continua registrada.')}
      else toast('Sem conexão com a autoridade para pedir nova rolagem.');
      break}
    case 'roll-annul':annulRoll(id,'correção do mestre');break;
    case 'dice-outline':S.dice.outline=!S.dice.outline;save();renderTray();break;
    case 'dice-2d':S.dice.use2d=!S.dice.use2d;save();renderTray();break;
    case 'dice-reduced':S.dice.reduced=!S.dice.reduced;save();renderTray();break;
    /* Minha mesa */
    case 'profile':S.profile=btn.dataset.profile;save();renderWidgets();renderSheetBody();break;
    case 'panel-add':addPanel(btn.dataset.type);SHEET.addMenu=false;toast('Bloco adicionado à sua ficha.');renderSheetBody();break;
    case 'ficha-add-toggle':SHEET.addMenu=!SHEET.addMenu;SHEET.adding=null;renderSheetBody();
      setTimeout(function(){var el=$('#fx-addmenu');if(el)el.scrollIntoView({behavior:'smooth',block:'nearest'})},60);break;
    case 'ficha-add-type':SHEET.adding={type:btn.dataset.type};SHEET.addMenu=false;renderSheetBody();
      setTimeout(function(){var el=$('#add-name');if(el){el.focus();el.select()}},60);break;
    case 'ficha-add-cancel':SHEET.adding=null;renderSheetBody();break;
    case 'ficha-add-confirm':{var adding=SHEET.adding;if(!adding)break;
      var panel=addPanel(adding.type);
      var nt=trackerById(panel.trackerId);
      if(nt){
        var nameEl=$('#add-name');if(nameEl&&nameEl.value.trim()){nt.title=nameEl.value.trim().slice(0,60);panel.title=nt.title}
        var vEl=$('#add-value'),mEl=$('#add-max');
        if(vEl)nt.value=Number(vEl.value)||0;
        if(mEl)nt.max=Math.max(1,Number(mEl.value)||1);
        if(adding.type==='contador'){
          var bigEl=$('#add-big');if(bigEl)nt.bigStep=Math.max(1,Number(bigEl.value)||5);
          var lt=$('#add-label-top'),lb=$('#add-label-bottom');
          if(lt)nt.labelTop=lt.value.slice(0,30);if(lb)nt.labelBottom=lb.value.slice(0,30);
        }
        if(adding.type==='atributo'){
          var dieEl=$('#add-die'),bonusEl=$('#add-bonus'),expEl=$('#add-explode');
          if(dieEl)nt.die=Number(dieEl.value)||12;
          if(bonusEl)nt.bonus=Number(bonusEl.value)||0;
          if(expEl)nt.explode=!!expEl.checked;
        }
        if(nt.max>0&&nt.value>nt.max&&!nt.allowOverflow)nt.value=nt.max;
      }
      SHEET.adding=null;save();renderWidgets();renderSheetBody();
      toast('“'+panel.title+'” entrou na sua ficha. No ••• você troca nome, símbolo e cor.');
      break}
    case 'panel-menu':SHEET.panelMenu=SHEET.panelMenu===id?null:id;renderSheetBody();break;
    case 'atributo-roll':{var at=trackerById(id);if(at){
      var die=at.die||12,bonus=at.bonus||0;
      rollFromApp('1d'+die+(at.explode?'!':'')+(bonus?(bonus>0?'+'+bonus:String(bonus)):''),
        {reason:at.title,origin:'atributo'}).catch(function(){});
      }break}
    case 'tracker-delete':{var dt=trackerById(id);
      S.panels=S.panels.filter(function(p){return p.trackerId!==id});
      S.trackers=S.trackers.filter(function(x){return x.id!==id});
      SHEET.editingTracker=null;save();syncTracker(dt||{visibility:'privado'});renderWidgets();renderSheetBody();
      toast('Bloco excluído da ficha.');break}
    case 'te-symbol':{var iconEl=$('#te-icon');if(iconEl)iconEl.value=btn.dataset.symbol;
      $$('[data-act="te-symbol"]').forEach(function(b){b.setAttribute('aria-pressed',String(b===btn))});break}
    case 'te-color-pick':{var colorEl=$('#te-color');if(colorEl)colorEl.value=btn.dataset.color;
      $$('[data-act="te-color-pick"]').forEach(function(b){b.setAttribute('aria-pressed',String(b===btn))});break}
    case 'template':applyTemplate(btn.dataset.name);renderSheetBody();break;
    case 'panel-hide':{var l=S.layouts[S.profile][id]||(S.layouts[S.profile][id]={});l.hidden=true;save();renderWidgets();renderSheetBody();break}
    case 'panel-show':{var l2=S.layouts[S.profile][id]||(S.layouts[S.profile][id]={x:16,y:80});l2.hidden=false;save();renderWidgets();renderSheetBody();break}
    case 'panel-collapse':{var l3=S.layouts[S.profile][id]||(S.layouts[S.profile][id]={});l3.collapsed=!l3.collapsed;save();renderWidgets();break}
    case 'panel-duplicate':{var p=panelById(id);if(p){var copy=JSON.parse(JSON.stringify(p));copy.id=uid('painel');copy.title=p.title+' (modelo)';
      if(p.trackerId){var t0=trackerById(p.trackerId);if(t0){var nt=JSON.parse(JSON.stringify(t0));nt.id=uid('trk');nt.title=t0.title+' (modelo)';S.trackers.push(nt);copy.trackerId=nt.id}}
      S.panels.push(copy);S.layouts[S.profile][copy.id]={x:40,y:110,w:260};save();renderWidgets();renderSheetBody()}break}
    case 'panel-delete':{var p2=panelById(id);if(p2){S.panels=S.panels.filter(function(x){return x.id!==id});
      S.trash.push({panel:p2,at:Date.now()});save();renderWidgets();renderSheetBody();toast('Recurso excluído — recuperável na lixeira.')}break}
    case 'trash-restore':{var item=S.trash.splice(Number(btn.dataset.i),1)[0];if(item){S.panels.push(item.panel);save();renderWidgets();renderSheetBody()}break}
    case 'shared-pin':{S.layouts[S.profile]['shared-'+id]={x:24,y:120,w:260,hidden:false};save();renderWidgets();renderSheetBody();break}
    case 'shared-unpin':{var l4=S.layouts[S.profile]['shared-'+id];if(l4)l4.hidden=true;save();renderWidgets();renderSheetBody();break}
    case 'trk-add':{var t=trackerById(id);if(t){
      var amount=btn.dataset.amount!=null?Number(btn.dataset.amount):Number(btn.dataset.delta)*(Math.abs(Number(btn.dataset.delta))===1?t.step:1);
      setTrackerValue(t,t.value+amount);
      if(SHEET.open&&SHEET.tab==='minha-mesa')renderSheetBody();
      }break}
    case 'trk-undo':{var t2=trackerById(id);if(t2&&t2.undoStack&&t2.undoStack.length){var prev=t2.undoStack.pop();t2.value=prev;
      t2.log=(t2.log||[]).concat([{who:ME.name+' (desfazer)',from:null,to:prev,at:Date.now()}]);save();syncTracker(t2);renderWidgets()}break}
    case 'clock-seg':{var t3=trackerById(id);if(t3){
      setTrackerValue(t3,Number(btn.dataset.seg)===t3.value?Number(btn.dataset.seg)-1:Number(btn.dataset.seg));
      if(SHEET.open&&SHEET.tab==='minha-mesa')renderSheetBody();
      }break}
    case 'tracker-edit':SHEET.editingTracker=id;openSheet('minha-mesa');setTimeout(function(){var el=$('#fx-tracker-editor');if(el)el.scrollIntoView({behavior:'smooth'})},60);break;
    case 'te-close':SHEET.editingTracker=null;renderSheetBody();break;
    case 'te-overflow':case 'te-automation':case 'te-sound':{
      var t4=trackerById(SHEET.editingTracker);if(t4){
        var key=act==='te-overflow'?'allowOverflow':act==='te-automation'?'automation':'sound';
        t4[key]=!t4[key];save();renderSheetBody()}break}
    case 'te-save':{var t5=trackerById(id);if(t5){
      t5.title=$('#te-title').value.trim()||t5.title;
      t5.icon=$('#te-icon').value||t5.icon;
      t5.color=$('#te-color').value;t5.color2='';
      t5.format=$('#te-format').value;
      var vEl2=$('#te-value'),mEl2=$('#te-max'),minEl=$('#te-min');
      if(vEl2)t5.value=Number(vEl2.value)||0;
      if(mEl2)t5.max=Math.max(0,Number(mEl2.value)||0);
      if(minEl)t5.min=Number(minEl.value)||0;
      var dieEl2=$('#te-die'),bonusEl2=$('#te-bonus'),expEl2=$('#te-explode');
      if(dieEl2)t5.die=Number(dieEl2.value)||12;
      if(bonusEl2)t5.bonus=Number(bonusEl2.value)||0;
      if(expEl2)t5.explode=!!expEl2.checked;
      var bigEl2=$('#te-big'),lt2=$('#te-label-top'),lb2=$('#te-label-bottom');
      if(bigEl2)t5.bigStep=Math.max(1,Number(bigEl2.value)||5);
      if(lt2)t5.labelTop=lt2.value.slice(0,30);
      if(lb2)t5.labelBottom=lb2.value.slice(0,30);
      if(t5.format==='contador'&&t5.max<999)t5.max=999;
      if(t5.format==='icones')t5.max=clamp(t5.max||5,1,24);
      t5.step=Number($('#te-step').value)||1;
      t5.ownerType=$('#te-owner-type').value;t5.visibility=$('#te-visibility').value;t5.editableBy=$('#te-editable').value;
      t5.advancePerTurn=Number($('#te-advance').value)||0;
      t5.alertAt=$('#te-alert').value===''?null:Number($('#te-alert').value);
      if(t5.visibility!=='privado'&&!t5.ownerId){t5.ownerId=ME.playerId;t5.ownerName=ME.name}
      S.panels.forEach(function(p){if(p.trackerId===t5.id)p.title=t5.title});
      save();syncTracker(t5);SHEET.editingTracker=null;renderWidgets();renderSheetBody();
      toast('Bloco salvo.'+(t5.visibility==='grupo-resumo'?' O grupo vê só o resumo.':''))}break}
    case 'attr-roll':{var panel=panelById(btn.dataset.panel);if(panel){
      var die=panel.data.attrs[btn.dataset.attr]||8;
      rollFromApp('1d'+die+'!+'+(panel.data.bonus||0),
        {character:panel.data.nome||'',reason:btn.dataset.attr,origin:'ficha'}).catch(function(){})}break}
    case 'macro-roll':{var mp=panelById(btn.dataset.panel);if(mp)
      rollFromApp(mp.data.formula,{reason:mp.data.label,origin:'macro'}).catch(function(){});break}
    case 'free-field-add':{var fp=panelById(btn.dataset.panel);if(fp){fp.data.fields=fp.data.fields||[];fp.data.fields.push('Novo campo: 1d20');save();renderWidgets()}break}
    case 'free-field-roll':{var fp2=panelById(btn.dataset.panel);if(fp2){var text=fp2.data.fields[Number(btn.dataset.i)]||'';
      var m=text.match(/\d*d\d+[!]?(?:[+-]\d+)?/);
      rollFromApp(m?m[0]:'1d20',{reason:text.split(':')[0],origin:'ficha livre'}).catch(function(){})}break}
    case 'inv-add':{var ip=panelById(btn.dataset.panel);var input=$('#inv-new-'+btn.dataset.panel);
      if(ip&&input&&input.value.trim()){ip.data.items.push({name:input.value.trim(),qty:1});save();renderWidgets()}break}
    case 'inv-inc':case 'inv-dec':case 'inv-use':{var ip2=panelById(btn.dataset.panel);if(ip2){var it=ip2.data.items[Number(btn.dataset.i)];
      if(it){if(act==='inv-inc')it.qty++;else it.qty=Math.max(0,it.qty-1);
        if(it.qty===0)ip2.data.items.splice(Number(btn.dataset.i),1);
        save();renderWidgets();if(act==='inv-use')toast('Usou '+it.name+'.')}}break}
    case 'cond-toggle':{var cp=panelById(btn.dataset.panel);if(cp){var c=btn.dataset.cond;var i2=cp.data.active.indexOf(c);
      if(i2>=0)cp.data.active.splice(i2,1);else cp.data.active.push(c);save();renderWidgets()}break}
    case 'note-to-caderno':{var np=panelById(btn.dataset.panel);if(np){S.notes.push(newNote({title:'Nota rápida',text:np.data.text||'',status:'Salvo'}));save();toast('Guardado no caderno (privado).')}break}
    case 'panel-image-token':{var ip3=panelById(btn.dataset.panel);var tk=S.tokens.filter(function(x){return x.id===id})[0];
      if(ip3&&tk){ip3.data.src=tk.image;save();renderWidgets()}break}
    case 'turn-next':{var tp=panelById(btn.dataset.panel);var affected=advanceRound(true);
      if(affected.length&&!fxConfirmOnce('rodada','Prévia: avançar rodada aplica '+affected.map(function(t){return t.title+' '+(t.advancePerTurn>0?'+':'')+t.advancePerTurn}).join(', ')+'.'))break;
      advanceRound(false);if(tp){tp.data.round=(tp.data.round||1)+1;save()}renderWidgets();toast('Rodada avançada; relógios ligados foram atualizados.');break}
    case 'suggest-send':{var type=$('#fx-suggest-type').value,title=$('#fx-suggest-title').value||'Painel sugerido';
      broadcastFiltered(function(){return{kind:'fx-suggest',suggestion:{type:type,title:title}}});
      toast('Sugestão enviada — cada pessoa decide se adiciona.');break}
    case 'pause-toggle':S.board.paused=!S.board.paused;save();
      broadcastFiltered(function(){return{kind:'fx-pause',paused:S.board.paused}});broadcastBoard();refreshAll();
      toast(S.board.paused?'Mesa pausada: consultar, conversar e câmera liberados.':'Mesa retomada.');break;
    case 'lock-toggle':S.board.locked=!S.board.locked;save();broadcastBoard();refreshAll();break;
    case 'round-advance':{var aff=advanceRound(true);
      if(aff.length&&!fxConfirmOnce('relogios','Prévia: aplicar aos relógios '+aff.map(function(t){return t.title+' '+(t.advancePerTurn>0?'+':'')+t.advancePerTurn}).join(', ')+'.'))break;
      advanceRound(false);toast('Rodada avançada.');break}
    /* Tokens */
    case 'open-token-studio':TOKEN_EDIT=newTokenDraft();openSheet('tokens');break;
    case 'token-new':TOKEN_EDIT=newTokenDraft();renderSheetBody();break;
    case 'token-cancel':TOKEN_EDIT=null;renderSheetBody();break;
    case 'token-edit':{var tk2=S.tokens.filter(function(x){return x.id===id})[0];if(tk2){TOKEN_EDIT=newTokenDraft(tk2);renderSheetBody()}break}
    case 'token-suggest':if(TOKEN_EDIT){TOKEN_EDIT.original=btn.dataset.src;renderCropPreview()}break;
    case 'crop-reset':if(TOKEN_EDIT){TOKEN_EDIT.crop={zoom:1,x:0,y:0,rot:0};renderSheetBody()}break;
    case 'tk-released':if(TOKEN_EDIT){readTokenForm();TOKEN_EDIT.released=!TOKEN_EDIT.released;renderSheetBody()}break;
    case 'tk-glow':if(TOKEN_EDIT){readTokenForm();TOKEN_EDIT.glow=!TOKEN_EDIT.glow;renderSheetBody()}break;
    case 'tk-indicators':if(TOKEN_EDIT){readTokenForm();TOKEN_EDIT.indicators=!TOKEN_EDIT.indicators;renderSheetBody()}break;
    case 'token-save':readTokenForm();saveTokenDraft();break;
    case 'token-place':{var tk3=S.tokens.filter(function(x){return x.id===id})[0];if(tk3){
      var gridNow=activeGrid();
      var existing=S.board.placed.filter(function(pl){return pl.tokenId===tk3.id})[0];
      if(existing){existing.snapshot=JSON.parse(JSON.stringify(tk3))}
      else S.board.placed.push({id:uid('peca'),tokenId:tk3.id,snapshot:JSON.parse(JSON.stringify(tk3)),
        x:Math.floor((gridNow.cols||16)/2),y:4,locked:false,ownerId:tk3.ownerId});
      save();
      if(isHost())broadcastBoard();
      else if(NET.hostConn)sendTo(NET.hostConn,{kind:'fx-place',token:tk3});
      openSheet('mapa');
      toast(tk3.name+' no mapa — arraste para mover.')}break}
    case 'token-suggest-quick':{var sug=newTokenDraft();
      sug.name='Meu personagem';sug.image=btn.dataset.src;sug.original=btn.dataset.src;sug.hp=20;sug.maxHp=20;
      S.tokens.push(sug);save();renderSheetBody();
      toast('Token criado com o retrato sugerido. Troque pela sua foto quando quiser.');break}
    case 'token-delegate':{var tk4=S.tokens.filter(function(x){return x.id===id})[0];
      if(tk4)toast('Controle de '+tk4.name+' pode ser delegado temporariamente a um companheiro na sala; a propriedade continua sua.');break}
    case 'token-delete':S.tokens=S.tokens.filter(function(x){return x.id!==id});save();renderSheetBody();break;
    /* Mapa e grids */
    case 'map-grid-toggle':{if(!isHost()){toast('Quem mostra e esconde as linhas do grid é o mestre.');break}
      var mm=ensureMap();mm.visible=!mm.visible;save();broadcastMap();renderSheetBody();
      toast(mm.visible?'Linhas do grid aparecendo para todo mundo.':'Linhas do grid escondidas — o tabuleiro continua visível.');
      autoLog(mm.visible?'Grid mostrado no mapa':'Grid escondido no mapa');break}
    case 'grid-apply-preset':{if(!isHost())break;
      var mm2=ensureMap();mm2.activeGridId=id;mm2.visible=true;save();broadcastMap();renderSheetBody();
      toast('Grid “'+activeGrid().name+'” aplicado para todo mundo.');
      autoLog('Grid aplicado: '+activeGrid().name);break}
    case 'grid-new':{var mm3=ensureMap();
      var ng=newGridPreset('Grid '+(mm3.grids.length+1),JSON.parse(JSON.stringify(activeGrid())));
      ng.id=uid('grid');ng.name='Grid '+(mm3.grids.length+1);
      mm3.grids.push(ng);mm3.activeGridId=ng.id;mm3.visible=true;
      save();broadcastMap();renderSheetBody();toast('Grid novo criado — customize aqui embaixo.');break}
    case 'grid-duplicate':{var mm4=ensureMap();
      var dup=JSON.parse(JSON.stringify(activeGrid()));dup.id=uid('grid');dup.name=activeGrid().name+' (cópia)';
      mm4.grids.push(dup);mm4.activeGridId=dup.id;
      save();broadcastMap();renderSheetBody();break}
    case 'grid-delete':{var mm5=ensureMap();
      if(mm5.grids.length<=1){toast('Precisa sobrar pelo menos um grid.');break}
      mm5.grids=mm5.grids.filter(function(g){return g.id!==mm5.activeGridId});
      mm5.activeGridId=mm5.grids[0].id;
      save();broadcastMap();renderSheetBody();toast('Grid excluído.');break}
    case 'grid-toggle-field':{var gg=activeGrid();gg[btn.dataset.field]=!gg[btn.dataset.field];
      save();broadcastMap();renderSheetBody();break}
    case 'map-align-toggle':MAPUI.align=!MAPUI.align;renderSheetBody();
      toast(MAPUI.align?'Arraste o mapa para alinhar o grid sobre a foto.':'Alinhamento desligado — arrastar move tokens.');break;
    case 'map-tool':MAPUI.tool=btn.dataset.tool;renderSheetBody();break;
    case 'map-area-shape':MAPUI.areaShape=btn.dataset.shape;if(MAPUI.area)MAPUI.area.shape=MAPUI.areaShape;renderSheetBody();drawMapCanvas();break;
    case 'map-area-clear':MAPUI.area=null;MAPUI.ruler=null;drawMapCanvas();break;
    case 'pin-remove':{var mm6=ensureMap();mm6.pins=mm6.pins.filter(function(p){return p.id!==id});
      save();broadcastMap();renderSheetBody();break}
    /* Plugins */
    case 'plugin-toggle':setPlugin(id,!pluginOn(id));break;
    case 'init-build':{var ip9=panelById(btn.dataset.panel);if(ip9){
      var placed9=S.board.placed.slice();
      if(!placed9.length){toast('Coloque tokens no mapa primeiro.');break}
      rollFromApp(placed9.length+'d20',{reason:'Iniciativa',origin:'iniciativa'}).then(function(res){
        ip9.data.order=placed9.map(function(pl,i){
          var tk9=S.tokens.filter(function(t){return t.id===pl.tokenId})[0]||pl.snapshot||{};
          return{name:tk9.name||'Peça',init:res.faces[i]||1,ownerId:pl.ownerId||tk9.ownerId||''};
        }).sort(function(a,b){return b.init-a.init});
        ip9.data.turn=0;ip9.data.round=1;save();renderWidgets();
        toast('Iniciativa montada — cada d20 é o registro oficial da bandeja.');
        autoLog('Iniciativa montada ('+ip9.data.order.length+' combatentes)');
      }).catch(function(){});
      }break}
    case 'init-next':{var ip10=panelById(btn.dataset.panel);if(ip10&&ip10.data.order.length){
      ip10.data.turn++;
      if(ip10.data.turn>=ip10.data.order.length){ip10.data.turn=0;ip10.data.round=(ip10.data.round||1)+1;advanceRound(false)}
      var current=ip10.data.order[ip10.data.turn];
      save();renderWidgets();
      autoLog('Turno de '+current.name+' (rodada '+ip10.data.round+')');
      if(pluginOn('lembrete-vez')&&(current.ownerId===ME.playerId||current.name===ME.name)){
        diceSound(0.9);toast('Sua vez, '+current.name+'!');
      }else toast('Vez de '+current.name+' · rodada '+ip10.data.round);
      }break}
    case 'name-kind':{var np9=panelById(btn.dataset.panel);if(np9){np9.data.kind=btn.dataset.kind;save();renderWidgets()}break}
    case 'name-gen':{var np10=panelById(btn.dataset.panel);if(np10){np10.data.last=generateName(np10.data.kind);save();renderWidgets()}break}
    case 'table-kind':{var tp9=panelById(btn.dataset.panel);if(tp9){tp9.data.table=btn.dataset.kind;save();renderWidgets()}break}
    case 'table-roll':{var tp10=panelById(btn.dataset.panel);if(tp10){
      tp10.data.last=randPick(RANDOM_TABLES[tp10.data.table]||RANDOM_TABLES.tesouro);
      save();renderWidgets();autoLog('Tabela '+tp10.data.table+': '+tp10.data.last)}break}
    case 'timer-set':{var tm9=panelById(btn.dataset.panel);if(tm9){tm9.data.seconds=Number(btn.dataset.seconds);tm9.data.endsAt=null;save();renderWidgets()}break}
    case 'timer-start':{var tm10=panelById(btn.dataset.panel);if(tm10){
      tm10.data.endsAt=Date.now()+tm10.data.seconds*1000;save();renderWidgets();tickTimers()}break}
    case 'timer-stop':{var tm11=panelById(btn.dataset.panel);if(tm11){tm11.data.endsAt=null;save();renderWidgets()}break}
    /* Extensões: calendário, pdf, outliner, automação, música */
    case 'cal-day':if(isHost()){ensureCalendar().day=Number(btn.dataset.day);save();broadcastCalendar();renderWidgets()}break;
    case 'cal-month':if(isHost()){var cal9=ensureCalendar();cal9.month+=Number(btn.dataset.dir);
      if(cal9.month<0){cal9.month=cal9.months.length-1;cal9.year--}
      if(cal9.month>=cal9.months.length){cal9.month=0;cal9.year++}
      save();broadcastCalendar();renderWidgets()}break;
    case 'cal-advance':if(isHost())advanceCalendar(Number(btn.dataset.hours)||1);break;
    case 'cal-save':{if(!isHost())break;var cal10=ensureCalendar(),pid=btn.dataset.panel;
      var monthsEl=$('#cal-months-'+pid),wdEl=$('#cal-weekdays-'+pid),dpmEl=$('#cal-dpm-'+pid),timeEl=$('#cal-time-'+pid),yearEl=$('#cal-year-'+pid);
      if(monthsEl&&monthsEl.value.trim())cal10.months=monthsEl.value.split(',').map(function(s){return s.trim()}).filter(Boolean);
      if(wdEl&&wdEl.value.trim())cal10.weekdays=wdEl.value.split(',').map(function(s){return s.trim()}).filter(Boolean);
      if(dpmEl)cal10.daysPerMonth=clamp(Number(dpmEl.value)||30,7,60);
      if(yearEl)cal10.year=Number(yearEl.value)||cal10.year;
      if(timeEl&&timeEl.value){var tp=timeEl.value.split(':');cal10.hour=Number(tp[0])||0;cal10.minute=Number(tp[1])||0}
      if(cal10.month>=cal10.months.length)cal10.month=0;
      if(cal10.day>cal10.daysPerMonth)cal10.day=cal10.daysPerMonth;
      save();broadcastCalendar();renderWidgets();toast('Calendário salvo e sincronizado.');break}
    case 'pdf-toggle':{S.pdfs=S.pdfs||[];var pdf=S.pdfs.filter(function(p){return p.id===id})[0];
      if(pdf){pdf.open=!pdf.open;save();renderSheetBody()}break}
    case 'pdf-remove':S.pdfs=(S.pdfs||[]).filter(function(p){return p.id!==id});save();renderSheetBody();break;
    case 'out-open-mapa':openSheet('mapa');break;
    case 'out-open-tokens':openSheet('tokens');break;
    case 'out-open-pdf':openSheet('pdf');break;
    case 'out-open-nota':SHEET.editingNote=id;openSheet('caderno');break;
    case 'ataque-roll':{var ap=panelById(btn.dataset.panel);if(ap)
      rollFromApp(ap.data.ataque,{reason:ap.data.nome+' — ataque',origin:'arma'}).catch(function(){});break}
    case 'dano-roll':{var dp=panelById(btn.dataset.panel);if(dp)
      rollFromApp(dp.data.dano,{reason:dp.data.nome+' — dano',origin:'arma'}).catch(function(){});break}
    case 'init-add':{var ip11=panelById(btn.dataset.panel);if(ip11){
      rollFromApp('1d20',{reason:'Iniciativa do novo combatente',origin:'iniciativa'}).then(function(res){
        ip11.data.order.push({name:'Combatente '+(ip11.data.order.length+1),init:res.faces[0]||1,ownerId:''});
        ip11.data.order.sort(function(a,b){return b.init-a.init});
        save();renderWidgets();toast('Combatente adicionado com iniciativa oficial.');
      }).catch(function(){});
      }break}
    case 'placed-hp':{var pl9=S.board.placed.filter(function(x){return x.id===id})[0];if(pl9){
      var tk9=S.tokens.filter(function(t){return t.id===pl9.tokenId})[0];
      var snap=pl9.snapshot||(pl9.snapshot={});
      var amount=Number(btn.dataset.amount)||0;
      snap.hp=clamp((snap.hp==null?snap.maxHp||0:snap.hp)+amount,0,snap.maxHp||999);
      if(tk9){tk9.hp=snap.hp}
      save();
      if(isHost())broadcastBoard();
      else if(NET.hostConn)sendTo(NET.hostConn,{kind:'fx-hp',placedId:pl9.id,hp:snap.hp});
      renderSheetBody();drawMapCanvas();
      toast((snap.name||'Token')+': '+snap.hp+'/'+(snap.maxHp||'?')+' PV');
      autoLog((snap.name||'Token')+' '+(amount<0?'perdeu '+(-amount):'recuperou '+amount)+' PV → '+snap.hp);
      }break}
    case 'overlay-toggle':{var mm9=ensureMap();if(mm9.overlay){mm9.overlay.visible=!mm9.overlay.visible;
      save();broadcastMap();renderSheetBody()}break}
    case 'music-toggle':{var mus9=ensureMusic();mus9.playing=!mus9.playing;
      save();applyMusic(false);broadcastMusic();
      toast(mus9.playing?'Música tocando para todo mundo'+(mus9.loop?' em loop infinito.':'.'):'Música pausada para todo mundo.');break}
    case 'music-loop':{var mus10=ensureMusic();mus10.loop=!mus10.loop;
      save();applyMusic(false);broadcastMusic();renderSheetBody();break}
    /* Cenário (removido da navegação; código dormente) */
    case 'board-mode':BOARD.mode=btn.dataset.mode;if(BOARD.mode==='jogar')BOARD.tool='mover';renderSheetBody();break;
    case 'board-tool':BOARD.tool=btn.dataset.tool;renderSheetBody();break;
    case 'board-terrain':BOARD.terrain=btn.dataset.terrain;if(BOARD.tool==='carimbo'||BOARD.tool==='mover')BOARD.tool='terreno';renderSheetBody();break;
    case 'board-stamp':BOARD.stamp=btn.dataset.stamp;BOARD.tool='carimbo';renderSheetBody();break;
    case 'board-undo':if(sc&&BOARD.undo.length){BOARD.redo.push(JSON.stringify({cells:sc.cells,walls:sc.walls,doors:sc.doors}));
      var prev=JSON.parse(BOARD.undo.pop());sc.cells=prev.cells;sc.walls=prev.walls;sc.doors=prev.doors;save();refreshBoard()}break;
    case 'board-redo':if(sc&&BOARD.redo.length){BOARD.undo.push(JSON.stringify({cells:sc.cells,walls:sc.walls,doors:sc.doors}));
      var next=JSON.parse(BOARD.redo.pop());sc.cells=next.cells;sc.walls=next.walls;sc.doors=next.doors;save();refreshBoard()}break;
    case 'ruler-fix':BOARD.tool='regua';BOARD.fixedRulerMode=true;toast('Trace a régua e solte: ela fica fixada por comando próprio.');renderSheetBody();break;
    case 'snap-toggle':BOARD.snapOff=!BOARD.snapOff;renderSheetBody();break;
    case 'rail-map':closeSheet();if(TRAY.open)closeTray();closeReactPanel();setTimeout(syncRail,80);break;
    case 'curtain-toggle':setBoardCurtain(!curtainActive());renderDock();
      if(SHEET.open&&SHEET.tab==='mais')renderSheetBody();break;
    case 'rail-proxy':{if(playerSeesCurtain()){toast('O tabuleiro está oculto — o mestre está preparando a próxima cena. Ficha, Dados e o Caderno (em Mais) continuam abertos.');break}
      closeSheet();if(TRAY.open)closeTray();
      var target=reactPanelButton(btn.dataset.proxy);
      if(target)target.click();
      else toast(btn.dataset.proxy+' não está disponível nesta área — volte para a Mesa.');
      setTimeout(syncRail,90);break}
    case 'stamp-cat':BOARD.stampCat=btn.dataset.cat;renderSheetBody();break;
    case 'brush':BOARD.brush=Number(btn.dataset.brush)||1;renderSheetBody();break;
    case 'layer-toggle':BOARD.layers[btn.dataset.layer]=!BOARD.layers[btn.dataset.layer];renderSheetBody();break;
    case 'stamp-rot':BOARD.stampRot=(BOARD.stampRot+45)%360;renderSheetBody();break;
    case 'amb-light':if(sc){sc.ambience=sc.ambience||{light:'dia',weather:'nenhum'};sc.ambience.light=btn.dataset.light;save();renderSheetBody()}break;
    case 'amb-weather':if(sc){sc.ambience=sc.ambience||{light:'dia',weather:'nenhum'};sc.ambience.weather=btn.dataset.weather;BOARD._wx=null;save();renderSheetBody()}break;
    case 'gen-scenario':if(sc){
      if(Object.keys(sc.cells).length&&!fxConfirmOnce('gerar-'+btn.dataset.theme,'Gerar substitui o desenho atual deste cenário (dá para desfazer).'))break;
      generateScenario(sc,btn.dataset.theme);BOARD._wx=null;renderSheetBody();
      toast('Cenário gerado: '+btn.textContent.trim()+'. Ajuste objetos, paredes e clima do seu jeito.')}break;
    case 'slab-copy':if(sc){var code=encodeScenarioCode(sc);
      if(navigator.clipboard&&navigator.clipboard.writeText){
        navigator.clipboard.writeText(code).then(function(){toast('Código do cenário copiado — mande para a galera colar aqui.')},
          function(){var ta=$('#fx-slab-input');if(ta){ta.value=code;ta.select()}toast('Copie o código da caixa abaixo.')});
      }else{var ta2=$('#fx-slab-input');if(ta2){ta2.value=code;ta2.select()}toast('Copie o código da caixa abaixo.')}}break;
    case 'slab-import':{var input=$('#fx-slab-input');
      try{var imported=decodeScenarioCode(input?input.value:'');
        S.scenarios.push(imported);S.activeScenarioId=imported.id;save();renderSheetBody();
        toast('Cenário “'+imported.name+'” criado a partir do código.')}
      catch(err){toast('Código inválido — confira se colou o código inteiro.')}break}
    case 'area-shape':BOARD.areaShape=btn.dataset.shape;if(BOARD.area)BOARD.area.shape=BOARD.areaShape;renderSheetBody();break;
    case 'area-clear':BOARD.area=null;refreshBoard();break;
    case 'weather-set':S.ambience.weather=btn.dataset.weather;save();applyAmbience(true);renderSheetBody();
      toast(isHost()?'Clima publicado para a mesa.':'Clima aplicado na sua tela.');break;
    case 'light-set':S.ambience.light=btn.dataset.light;save();applyAmbience(true);renderSheetBody();
      toast(isHost()?'Luz publicada para a mesa.':'Luz aplicada na sua tela.');break;
    case 'sound-toggle':{var sid=btn.dataset.sound;
      if(SOUNDPAD.layers[sid])stopSoundLayer(sid);else startSoundLayer(sid,0.6);
      renderSheetBody();break}
    case 'sound-stop':stopAllSounds();renderSheetBody();break;
    case 'emote':sendEmote(btn.dataset.symbol,btn.dataset.label);break;
    case 'move-confirm':if(sc)confirmMove(sc);break;
    case 'move-cancel':BOARD.preview=null;var mc=$('#fx-move-confirm');if(mc)mc.innerHTML='';setMoveStatus('Prévia descartada.');refreshBoard();break;
    case 'scenario-new':{var ns=newScenario('Cenário '+(S.scenarios.length+1));S.scenarios.push(ns);S.activeScenarioId=ns.id;save();renderSheetBody();break}
    case 'scenario-duplicate':if(sc){var dup=JSON.parse(JSON.stringify(sc));dup.id=uid('cenario');dup.name=sc.name+' (cópia)';dup.published=false;
      S.scenarios.push(dup);S.activeScenarioId=dup.id;save();renderSheetBody()}break;
    case 'scenario-publish':if(sc){sc.name=$('#sc-name').value;sc.atlasPath=$('#sc-atlas').value;sc.published=true;save();
      if(sc.ambience){S.ambience=Object.assign({},sc.ambience);applyAmbience(true)}
      if(isHost()){broadcastFiltered(function(){return{kind:'fx-scenario',scenario:sc}});toast('Cenário publicado para os amigos, herdando escala, paredes, luz e clima.')}
      else toast('Salvo aqui. A publicação para a mesa é feita pelo mestre anfitrião.');
      renderSheetBody()}break;
    case 'scenario-png':{var canvas=$('#fx-board');if(canvas){var a=document.createElement('a');a.href=canvas.toDataURL('image/png');a.download=(sc?sc.name:'cenario')+'.png';a.click()}break}
    case 'scenario-json':if(sc)exportDownload(sc.name+'.json',JSON.stringify(sc,null,2),'application/json');break;
    case 'grid-apply':if(sc){sc.name=$('#sc-name').value;sc.atlasPath=$('#sc-atlas').value;
      sc.cols=clamp(Number($('#gr-cols').value)||16,4,120);sc.rows=clamp(Number($('#gr-rows').value)||12,4,120);
      sc.grid.type=$('#gr-type').value;sc.grid.cell=clamp(Number($('#gr-cell').value)||56,18,160);
      sc.grid.originX=Number($('#gr-ox').value)||0;sc.grid.originY=Number($('#gr-oy').value)||0;
      sc.grid.rotation=Number($('#gr-rot').value)||0;sc.grid.color=$('#gr-color').value;
      sc.grid.width=Number($('#gr-width').value);sc.grid.opacity=Number($('#gr-opacity').value);
      sc.grid.dash=$('#gr-dash').value;sc.grid.scale=Number($('#gr-scale').value)||1;sc.grid.unit=$('#gr-unit').value||'m';
      sc.grid.diagonal=$('#gr-diagonal').value;S.board.budget=Number($('#gr-budget').value)||8;
      save();renderSheetBody();toast('Grade aplicada.')}break;
    case 'gr-toggle':if(sc){sc.grid[btn.dataset.key]=!sc.grid[btn.dataset.key];save();renderSheetBody()}break;
    case 'cal-calc':{var px=Number($('#cal-px').value),houses=Number($('#cal-houses').value);
      var el=$('#cal-result');if(el)el.textContent=houses?(px/houses)+' px por casa':'informe as casas';break}
    case 'cal-apply':if(sc){var px2=Number($('#cal-px').value),h2=Number($('#cal-houses').value);
      if(h2>0){sc._prevCell=sc.grid.cell;sc.grid.cell=Math.round(px2/h2);
        sc.bgProfile={px:px2,houses:h2,cell:sc.grid.cell,secondAxisPx:Number($('#cal-px2').value)||null,at:Date.now()};
        save();renderSheetBody();toast('Calibrado: '+sc.grid.cell+' px por casa. A grade se moveu sobre a arte; as peças mantiveram as casas.')}}break;
    case 'cal-undo':if(sc&&sc._prevCell){sc.grid.cell=sc._prevCell;save();renderSheetBody()}break;
    case 'placed-lock':{var pl=S.board.placed.filter(function(x){return x.id===id})[0];if(pl){pl.locked=!pl.locked;save();broadcastBoard();renderSheetBody()}break}
    case 'placed-remove':S.board.placed=S.board.placed.filter(function(x){return x.id!==id});save();broadcastBoard();renderSheetBody();break;
    /* Narrativa */
    case 'card-new':{var cards=narrativeCards();var nc={id:uid('card'),type:'dialogo',title:'Novo cartão',bg:'',cast:[],line:'',caption:'',gmNotes:'',clockPublic:null,clockSecret:null,clue:null,ambient:'silencio',transition:'fade'};
      cards.push(nc);SHEET.editingCard=nc.id;save();renderSheetBody();break}
    case 'card-edit':SHEET.editingCard=id;renderSheetBody();setTimeout(function(){var el=$('#fx-card-editor');if(el)el.scrollIntoView({behavior:'smooth'})},60);break;
    case 'card-edit-close':SHEET.editingCard=null;renderSheetBody();break;
    case 'card-publish':{var card=narrativeCards().filter(function(c){return c.id===id})[0];if(card)publishCard(card);renderSheetBody();break}
    case 'card-next':S.narrative.nextId=id;save();renderSheetBody();break;
    case 'card-up':case 'card-down':{var list=narrativeCards();var idx=list.findIndex(function(c){return c.id===id});
      var swap=act==='card-up'?idx-1:idx+1;
      if(idx>=0&&swap>=0&&swap<list.length){var tmp=list[idx];list[idx]=list[swap];list[swap]=tmp;save();renderSheetBody()}break}
    case 'card-delete':S.narrative.cards=narrativeCards().filter(function(c){return c.id!==id});save();renderSheetBody();break;
    case 'card-save':{var card2=narrativeCards().filter(function(c){return c.id===id})[0];if(card2){
      card2.title=$('#ce-title').value;card2.type=$('#ce-type').value;card2.bg=$('#ce-bg').value;card2.ambient=$('#ce-ambient').value;
      card2.line=$('#ce-line').value;card2.caption=$('#ce-caption').value;card2.gmNotes=$('#ce-gm').value;card2.transition=$('#ce-transition').value;
      var clockLabel=$('#ce-clock-label').value,clockValue=$('#ce-clock-value').value;
      if(clockLabel&&clockValue.indexOf('/')>0){var parts=clockValue.split('/');card2.clockPublic={label:clockLabel,value:Number(parts[0])||0,max:Number(parts[1])||6}}
      else card2.clockPublic=null;
      var secret=$('#ce-secret').value.trim();
      if(secret){var sm=secret.match(/^(.*?)\s+(\d+)\/(\d+)$/);if(sm)card2.clockSecret={label:sm[1],value:Number(sm[2]),max:Number(sm[3])}}
      else card2.clockSecret=null;
      var clueText=$('#ce-clue-text').value;
      card2.clue=clueText?{text:clueText,toName:$('#ce-clue-to').value}:null;
      save();SHEET.editingCard=null;renderSheetBody();toast('Cartão salvo na preparação privada.')}break}
    case 'cast-add-token':{var card3=narrativeCards().filter(function(c){return c.id===id})[0];
      var tk5=S.tokens.filter(function(x){return x.id===btn.dataset.token})[0];
      if(card3&&tk5){card3.cast=card3.cast||[];card3.cast.push({tokenId:tk5.id,name:tk5.name,publicName:tk5.name,image:tk5.image,
        position:'centro',expression:'',size:1,order:card3.cast.length+1,highlight:true,exit:''});save();renderSheetBody()}break}
    case 'cast-add-npc':{var card4=narrativeCards().filter(function(c){return c.id===id})[0];
      if(card4){card4.cast=card4.cast||[];card4.cast.push({tokenId:null,name:'NPC',publicName:'NPC',image:SUGGESTIONS[card4.cast.length%SUGGESTIONS.length],
        position:'centro',expression:'',size:1,order:card4.cast.length+1,highlight:false,exit:''});save();renderSheetBody()}break}
    case 'cast-remove':{var card5=narrativeCards().filter(function(c){return c.id===id})[0];
      if(card5){card5.cast.splice(Number(btn.dataset.i),1);save();renderSheetBody()}break}
    case 'stage-clear':clearStage();stopAmbient();renderSheetBody();break;
    case 'stage-hide':{var live=$('#fx-stage-live');if(live)live.hidden=true;stopAmbient();break}
    case 'stage-tv':if(S.narrative.stage)applyStage(S.narrative.stage,false);
      else toast('Publique um cartão primeiro — a TV mostra só o conteúdo público, sem painel de controle.');break;
    case 'stage-rehearse':{var next=narrativeCards().filter(function(c){return c.id===S.narrative.nextId})[0]||narrativeCards()[0];
      if(next){applyStage(publicStagePayload(next),false);toast('Ensaio local: os jogadores não veem isto.')}break}
    case 'stage-prev':case 'stage-next':{var list2=narrativeCards();var cur=list2.findIndex(function(c){return c.id===S.narrative.liveId});
      var target=list2[cur+(act==='stage-next'?1:-1)];
      if(target)publishCard(target);else toast('Não há cartão '+(act==='stage-next'?'seguinte':'anterior')+'.');break}
    case 'stage-volume':S.settings.volume=S.settings.volume>=1?0:Math.round((S.settings.volume+0.25)*100)/100;save();
      if(AMBIENT.node)AMBIENT.node.gain.gain.value=S.settings.volume*0.14;
      toast('Volume local: '+Math.round(S.settings.volume*100)+'%');break;
    case 'stage-legends':S.settings.legends=!S.settings.legends;save();applyStage(S.narrative.stage,false);break;
    case 'stage-contrast':S.settings.highContrast=!S.settings.highContrast;save();applyStage(S.narrative.stage,false);break;
    case 'stage-motion':S.settings.reducedMotion=!S.settings.reducedMotion;save();applyStage(S.narrative.stage,false);break;
    /* Caderno */
    case 'note-new':{var nn=newNote({});S.notes.push(nn);SHEET.editingNote=nn.id;save();renderSheetBody();break}
    case 'note-edit':SHEET.editingNote=id;renderSheetBody();setTimeout(function(){var el=$('#fx-note-editor');if(el)el.scrollIntoView({behavior:'smooth'})},60);break;
    case 'note-close':saveNoteFromEditor();SHEET.editingNote=null;renderSheetBody();break;
    case 'note-save':saveNoteFromEditor();renderSheetBody();toast('Nota salva neste aparelho.');break;
    case 'note-fav':case 'note-pin':{var n=S.notes.filter(function(x){return x.id===id})[0];
      if(n){if(act==='note-fav')n.favorite=!n.favorite;else n.pinned=!n.pinned;save();renderSheetBody()}break}
    case 'note-delete':{var n2=S.notes.filter(function(x){return x.id===id})[0];
      if(n2){S.notes=S.notes.filter(function(x){return x.id!==id});S.noteTrash.push(n2);if(SHEET.editingNote===id)SHEET.editingNote=null;save();renderSheetBody()}break}
    case 'note-restore':{var rn=S.noteTrash.splice(Number(btn.dataset.i),1)[0];if(rn){S.notes.push(rn);save();renderSheetBody()}break}
    case 'task-add':{saveNoteFromEditor();var n3=S.notes.filter(function(x){return x.id===id})[0];var ti=$('#ne-task-new');
      if(n3&&ti&&ti.value.trim()){n3.tasks.push({text:ti.value.trim(),done:false});save();renderSheetBody()}break}
    case 'task-toggle':{var n4=S.notes.filter(function(x){return x.id===id})[0];
      if(n4){n4.tasks[Number(btn.dataset.i)].done=!n4.tasks[Number(btn.dataset.i)].done;save();renderSheetBody()}break}
    case 'note-share':{saveNoteFromEditor();var n5=S.notes.filter(function(x){return x.id===id})[0];if(n5){
      var ta=$('#ne-text');var selected=ta&&ta.selectionStart!==ta.selectionEnd?ta.value.slice(ta.selectionStart,ta.selectionEnd):'';
      var share={id:uid('compartilhada'),title:$('#ne-share-title').value||n5.title,text:selected||n5.text,
        toName:$('#ne-share-to').value.trim(),fromName:ME.name,at:Date.now()};
      if(isHost())deliverNoteShare(share,{playerId:ME.playerId,name:ME.name});
      else if(NET.hostConn){sendTo(NET.hostConn,{kind:'fx-note-share',share:share});toast('Trecho enviado para '+(share.toName||'o grupo')+' pela autoridade. O restante ficou privado.')}
      else toast('Sem conexão com a autoridade: o trecho não foi enviado e a nota continua privada aqui.');
      renderSheetBody()}break}
    case 'note-pin-map':{var n6=S.notes.filter(function(x){return x.id===id})[0];
      if(n6){n6.pin={scenarioId:S.activeScenarioId,x:2,y:2};save();toast('Pin criado no mapa — sem revelar pista privada para os demais.')}break}
    case 'note-version-restore':{var n7=S.notes.filter(function(x){return x.id===id})[0];
      if(n7){var v=n7.versions[Number(btn.dataset.i)];if(v){n7.versions.push({text:n7.text,at:Date.now()});n7.text=v.text;n7.updatedAt=Date.now();save();renderSheetBody()}}break}
    case 'notes-export-md':exportDownload('caderno-frontiers.md',
      S.notes.map(function(n){return '# '+n.title+'\n\n'+n.text+'\n'}).join('\n---\n\n'),'text/markdown');break;
    case 'notes-export-json':exportDownload('caderno-frontiers.json',JSON.stringify(S.notes,null,2),'application/json');break;
    /* Sessão */
    case 'net-connect':{S.roleMode=$('#fx-role-mode').value;S.code=$('#fx-room-code').value.toUpperCase().replace(/[^A-Z0-9]/g,'');
      save();startNet();setTimeout(renderSheetBody,400);break}
    case 'view-as-apply':SHEET.viewAs=$('#fx-view-as').value;renderSheetBody();break;
    case 'whisper-send':{var to=$('#fx-whisper-to').value,text=$('#fx-whisper-text').value.trim();
      if(!to||!text){toast('Escolha quem recebe e escreva a mensagem.');break}
      var whisper={id:uid('sussurro'),fromId:ME.playerId,fromName:ME.name,toId:to,text:text};
      if(isHost())receiveWhisper(whisper,null);
      else if(NET.hostConn){sendTo(NET.hostConn,{kind:'fx-whisper',whisper:whisper});S.whispers.push(Object.assign({},whisper,{at:Date.now()}));save()}
      else toast('Sem conexão com a autoridade.');
      renderSheetBody();break}
    case 'discomfort':if(isHost())toast('Você é o mestre: o sinal de desconforto dos jogadores chega aqui, discreto.');
      else if(NET.hostConn){sendTo(NET.hostConn,{kind:'fx-discomfort'});toast('Sinal enviado ao mestre. A autoria fica registrada só para ele.')}
      else toast('Sem conexão com a autoridade.');break;
    case 'opp-create':{var toId=$('#fx-opp-to').value;
      var toName=(presenceList().filter(function(p){return p.playerId===toId})[0]||{}).name||'';
      var opp2={id:uid('oportunidade'),toId:toId,toName:toName,label:$('#fx-opp-label').value||'Teste',
        formula:$('#fx-opp-formula').value||'1d12!+3',cost:$('#fx-opp-cost').value,linkedTo:$('#fx-opp-linked').value||null,
        groupId:$('#fx-opp-group').value.trim()||null,createdAt:Date.now(),usedAt:null};
      try{parseFormula(opp2.formula)}catch(err){toast(err.message);break}
      S.opportunities.push(opp2);save();
      broadcastFiltered(function(identity){return identity.playerId===toId?{kind:'fx-opportunity',opportunity:opp2}:null});
      toast('Oportunidade única criada para '+toName+'.');renderSheetBody();break}
    case 'opp-reveal':{var groups={};S.opportunities.forEach(function(o){if(o.groupId)groups[o.groupId]=1});
      Object.keys(groups).forEach(revealGroup);toast('Testes opostos revelados.');renderSheetBody();break}
    case 'export-plus':exportDownload('frontiers-minha-camada.json',JSON.stringify(S,null,2),'application/json');break;
    case 'export-rolls':exportDownload('frontiers-historico.json',JSON.stringify(S.rolls,null,2),'application/json');break;
    /* Testes */
    case 'tests-run':runTests();renderSheetBody();break;
    case 'tests-export':if(!TEST_RESULTS)runTests();
      exportDownload('frontiers-testes.json',JSON.stringify(TEST_RESULTS,null,2),'application/json');break;
  }
});
function readTokenForm(){
  if(!TOKEN_EDIT)return;
  var name=$('#tk-name');if(name)TOKEN_EDIT.name=name.value;
  var kind=$('#tk-kind');if(kind)TOKEN_EDIT.kind=kind.value;
  var shape=$('#tk-shape');if(shape)TOKEN_EDIT.shape=shape.value;
  var frame=$('#tk-frame');if(frame)TOKEN_EDIT.frameColor=frame.value;
  var fw=$('#tk-frame-w');if(fw)TOKEN_EDIT.frameWidth=Number(fw.value);
  var size=$('#tk-size');if(size)TOKEN_EDIT.sizeHouses=Number(size.value)||1;
  var hp=$('#tk-hp');if(hp)TOKEN_EDIT.hp=Number(hp.value);
  var maxhp=$('#tk-maxhp');if(maxhp)TOKEN_EDIT.maxHp=Number(maxhp.value);
}
function saveNoteFromEditor(){
  if(!SHEET.editingNote)return;
  var note=S.notes.filter(function(n){return n.id===SHEET.editingNote})[0];if(!note)return;
  var title=$('#ne-title');if(!title)return;
  var newText=$('#ne-text').value;
  if(newText!==note.text){note.versions=(note.versions||[]).concat([{text:note.text,at:Date.now()}]).slice(-12)}
  note.title=title.value;note.folder=$('#ne-folder').value;note.tags=$('#ne-tags').value;note.refs=$('#ne-refs').value;
  note.text=newText;note.updatedAt=Date.now();note.status='Salvo';save();
}
document.addEventListener('change',function(e){
  var el=e.target;
  if(el.id==='fx-dice-color'){S.dice.color=el.value;save()}
  if(el.id==='fx-dice-ink'){S.dice.ink=el.value;save()}
  if(el.id==='fx-dice-material'){S.dice.material=el.value;save()}
  if(el.id==='fx-dice-font'){S.dice.font=el.value;save()}
  if(el.id==='fx-dice-opacity'){S.dice.opacity=Number(el.value);save()}
  if(el.id==='fx-dice-speed'){S.dice.speed=Number(el.value);save()}
  if(el.id==='fx-dice-volume'){S.dice.volume=Number(el.value);save()}
  if(el.id==='fx-tray-dock'){S.tray.dock=el.value;S.tray.userSet=true;save();renderTray()}
  if(el.id==='fx-tray-size'){S.tray.size=Number(el.value);save();renderTray()}
  if(el.id==='fx-scenario-select'){S.activeScenarioId=el.value;save();renderSheetBody()}
  if(el.id==='fx-token-file'&&TOKEN_EDIT){
    processImageFile(el.files[0],function(dataUrl){TOKEN_EDIT.original=dataUrl;renderCropPreview();toast('Imagem carregada. Ajuste o corte e salve.')});
  }
  if(el.id==='fx-token-quick-file'){quickTokenFromFile(el.files[0]);el.value=''}
  if(el.id==='fx-map-file'||el.id==='fx-map-import'){processMapFile(el.files[0]);el.value=''}
  if(el.id==='fx-pdf-file'){addPdfFiles(el.files);el.value=''}
  if(el.id==='fx-overlay-file'&&el.files[0]){
    var ovFile=el.files[0];
    processImageFile(ovFile,function(dataUrl){
      var mm8=ensureMap();mm8.overlay={image:dataUrl,visible:true,opacity:0.92};
      save();broadcastMap();renderSheetBody();toast('Camada adicionada sobre o mapa.');
    });
    el.value='';
  }
  if(el.id==='fx-music-file'&&el.files[0]){
    var musFile=el.files[0];
    if(musFile.size>8*1024*1024){toast('Música grande demais para sincronizar (máx. 8 MB).');el.value='';return}
    var musReader=new FileReader();
    musReader.onload=function(){
      var mus8=ensureMusic();
      mus8.src=musReader.result;mus8.name=musFile.name.replace(/\.[^.]+$/,'');mus8.loop=true;mus8.playing=true;
      save();applyMusic(false);broadcastMusic();
      toast('“'+mus8.name+'” tocando em loop infinito para todo mundo.');
    };
    musReader.readAsDataURL(musFile);
    el.value='';
  }
  if(el.id==='fx-plus-import'){
    var file=el.files[0];if(!file)return;
    file.text().then(function(text){
      try{var data=JSON.parse(text);if(!data||data.v!==2)throw new Error('formato');
        if(!fxConfirmOnce('importar-camada','Importar substitui painéis, notas e cenários desta camada (a campanha do app não é tocada).'))return;
        S=Object.assign(defaultState(),data);save();refreshAll();toast('Camada importada.');
      }catch(err){toast('Arquivo incompatível — nada foi importado.')}
    });
  }
  if(el.id&&el.id.indexOf('crop-')===0&&TOKEN_EDIT){
    TOKEN_EDIT.crop.zoom=Number($('#crop-zoom').value);TOKEN_EDIT.crop.rot=Number($('#crop-rot').value);
    TOKEN_EDIT.crop.x=Number($('#crop-x').value);TOKEN_EDIT.crop.y=Number($('#crop-y').value);
    renderCropPreview();
  }
  if(el.id&&el.id.indexOf('tk-')===0&&TOKEN_EDIT){readTokenForm();renderCropPreview()}
});
var gridBroadcastTimer=null;
document.addEventListener('input',function(e){
  if(e.target.dataset&&e.target.dataset.gridField&&isHost()){
    var g=activeGrid(),field=e.target.dataset.gridField;
    if(field==='name')g.name=e.target.value.slice(0,50)||'Grid';
    else if(field==='cols')g.cols=clamp(Number(e.target.value)||16,4,60);
    else if(field==='offsetX')g.offsetX=clamp((Number(e.target.value)||0)/100,-2,2);
    else if(field==='offsetY')g.offsetY=clamp((Number(e.target.value)||0)/100,-2,2);
    else if(field==='width'||field==='opacity')g[field]=Number(e.target.value);
    else g[field]=e.target.value;
    drawMapCanvas();save();
    clearTimeout(gridBroadcastTimer);
    gridBroadcastTimer=setTimeout(broadcastMap,250);
    if(field==='cols'){
      var label=e.target.closest('.fx-field');
      if(label&&label.firstChild)label.firstChild.textContent='Tamanho da casa — '+g.cols+' casas na largura';
    }
  }
  if(e.target.dataset&&e.target.dataset.outlinerSearch){
    var op9=panelById(e.target.dataset.outlinerSearch);
    if(op9){op9.data.q=e.target.value;save();
      var widget=e.target.closest('.fx-widget');
      if(widget){var bodyEl=widget.querySelector('.fx-wbody');
        if(bodyEl){bodyEl.innerHTML=outlinerHtml(op9);
          var searchEl=bodyEl.querySelector('[data-outliner-search]');
          if(searchEl){searchEl.focus();searchEl.setSelectionRange(searchEl.value.length,searchEl.value.length)}}}
    }
  }
  if(e.target.id==='fx-music-volume'){ensureMusic().volume=Number(e.target.value);save();applyMusic(false)}
  if(e.target.id==='fx-overlay-opacity'&&isHost()){
    var mm7=ensureMap();if(mm7.overlay){mm7.overlay.opacity=Number(e.target.value);drawMapCanvas();save();
      clearTimeout(gridBroadcastTimer);gridBroadcastTimer=setTimeout(broadcastMap,250)}
  }
  if(e.target.id==='fx-note-search'){var list=$('#fx-note-list');if(list)list.innerHTML=noteListHtml(e.target.value)}
  if(e.target.id==='fx-stamp-scale')BOARD.stampScale=Number(e.target.value)||1;
  if(e.target.id==='fx-label-text')BOARD.labelText=e.target.value;
  if(e.target.dataset&&e.target.dataset.soundVol){
    var layer=SOUNDPAD.layers[e.target.dataset.soundVol];
    if(layer){layer.volume=Number(e.target.value);
      if(SOUNDPAD.ctx)layer.gain.gain.linearRampToValueAtTime(layer.volume*0.16,SOUNDPAD.ctx.currentTime+0.15)}
  }
  if(e.target.id==='ne-text'){var st=$('#ne-status');if(st)st.textContent='Rascunho (não salvo)'}
});
document.addEventListener('paste',function(e){
  if(!SHEET.open)return;
  var items=(e.clipboardData||{}).items||[];
  for(var i=0;i<items.length;i++){
    if(items[i].type.indexOf('image/')!==0)continue;
    var file=items[i].getAsFile();
    if(SHEET.tab==='mapa'&&isHost())processMapFile(file);
    else if(SHEET.tab==='tokens'&&TOKEN_EDIT){
      processImageFile(file,function(dataUrl){TOKEN_EDIT.original=dataUrl;renderCropPreview();toast('Foto colada. Ajuste o corte.')});
    }
    else if(SHEET.tab==='tokens')quickTokenFromFile(file);
    break;
  }
});
document.addEventListener('dragover',function(e){
  if(e.target.closest&&e.target.closest('#fx-token-drop,#fx-token-dropzone,#fx-map-dropzone'))e.preventDefault();
});
document.addEventListener('drop',function(e){
  var zone=e.target.closest&&e.target.closest('#fx-token-drop,#fx-token-dropzone,#fx-map-dropzone');
  if(!zone)return;
  e.preventDefault();
  var file=e.dataTransfer.files[0];
  if(zone.id==='fx-map-dropzone')processMapFile(file);
  else if(zone.id==='fx-token-drop'&&TOKEN_EDIT){
    processImageFile(file,function(dataUrl){TOKEN_EDIT.original=dataUrl;renderCropPreview()});
  }
  else quickTokenFromFile(file);
});
document.addEventListener('keydown',function(e){
  if(e.key==='Escape'){
    if(document.getElementById('fx-nav-help')){fxNavHelpClose();return}
    if(TRAY.open&&!TRAY.animating){/* fechar bandeja não apaga jogada */}
    if(BOARD.preview){BOARD.preview=null;refreshBoard()}
  }
});

/* ---------- navegação principal (Frente 13) ----------
   Cinco destinos, sempre os mesmos, no PC e no celular:
   Mapa · Ficha · Dados · Chat · Mais.
   Todo o resto mora agrupado e nomeado dentro de Mais
   (tabMaisHub), uma gaveta por vez. Nada de trilho com 15
   botões, barra de 11 abas nem painel duplicado do núcleo. */
var RAIL_ICONS={
  mapa:'<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z"/><path d="M9 4v14M15 6v14"/>',
  dados:'<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><circle cx="8.2" cy="8.2" r="1.5" fill="currentColor" stroke="none"/><circle cx="15.8" cy="8.2" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="8.2" cy="15.8" r="1.5" fill="currentColor" stroke="none"/><circle cx="15.8" cy="15.8" r="1.5" fill="currentColor" stroke="none"/>',
  minha:'<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
  combate:'<path d="M5 19 17.5 6.5"/><path d="M14 4h6v6"/><path d="m13 11 6-6"/><path d="M19 19 6.5 6.5"/><path d="M10 4H4v6"/><path d="m11 11-6-6"/>',
  tokens:'<circle cx="12" cy="8" r="3.6"/><path d="M5 20c1.2-3.4 3.8-5 7-5s5.8 1.6 7 5"/>',
  fichas:'<path d="M6 3h9l4 4v14H6Z"/><path d="M15 3v4h4"/><path d="M9 12h6M9 16h6"/>',
  cenas:'<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
  chat:'<path d="M4 5h16v11H9l-5 4V5Z"/><path d="M8 9h8M8 12.5h5"/>',
  quadro:'<rect x="3.5" y="4" width="17" height="13" rx="2"/><path d="M12 17v3M8.5 20h7"/><circle cx="9" cy="9" r="1.6"/><path d="m5 15 4.5-4 3 2.6L16 10l3 3"/>',
  grids:'<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17"/>',
  plugins:'<path d="M9 3v4M15 3v4M6 7h12v4a6 6 0 0 1-12 0Z"/><path d="M12 17v4"/>',
  caderno:'<path d="M5 3h14v18H5Z"/><path d="M9 3v18"/><path d="M12.5 8h4M12.5 12h4"/>',
  mais:'<circle cx="5" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
  imersao:'<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/><circle cx="12" cy="12" r="3.2"/>',
  olho:'<path d="M3 12s3.2-5.5 9-5.5S21 12 21 12s-3.2 5.5-9 5.5S3 12 3 12Z"/><circle cx="12" cy="12" r="3"/>',
  olhoCortado:'<path d="M3 12s3.2-5.5 9-5.5S21 12 21 12s-3.2 5.5-9 5.5S3 12 3 12Z"/><circle cx="12" cy="12" r="3"/><path d="m4 4 16 16"/>'
};
function railIcon(name){
  return '<svg class="fx-rail-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(RAIL_ICONS[name]||RAIL_ICONS.mais)+'</svg>';
}
function railBtn(act,icon,label,opts){
  opts=opts||{};
  return '<button type="button" class="fx-rail-btn'+(opts.cls?' '+opts.cls:'')+'" data-act="'+act+'"' +
    (opts.nav?' data-nav="'+opts.nav+'"':'')+
    (opts.tab?' data-tab="'+opts.tab+'"':'')+(opts.proxy?' data-proxy="'+opts.proxy+'"':'')+
    ' aria-label="'+esc(opts.aria||label)+'" title="'+esc(opts.aria||label)+'">'+
    railIcon(icon)+'<span class="fx-rail-label">'+label+'</span>'+
    (opts.badge?'<span class="fx-rail-badge">'+esc(opts.badge)+'</span>':'')+'</button>';
}
/* destinos secundários: quem está neles acende o "Mais" */
var FX_NAV_MAIS_TABS=['mais','tokens','mapa','imersao','preparacao','caderno',
  'plugins','sessao','testes','macros','aparencia','pdf','magias'];
var FX_NAV_MAIS_PANELS=['Combate','Fichas','Cenas','Mais'];
function renderDock(){
  var dock=$('#fx-dock');if(!dock)return;
  var pending=myOpportunities().length;
  var last=S.lastReceipt;
  var diceBadge=pending?String(pending):(last&&!last.receiptOnly&&typeof last.total==='number'?String(last.total):'');
  dock.classList.remove('fx-rail-collapsed');
  dock.setAttribute('aria-label','Navegação da mesa');
  dock.innerHTML=
    railBtn('rail-map','mapa','Mapa',{nav:'mapa',aria:'Mapa — fechar painéis e voltar ao mapa'})+
    railBtn('open-sheet','fichas','Ficha',{nav:'ficha',tab:'minha-mesa',
      aria:'Ficha — sua ficha livre, com barrinhas, símbolos e o +'})+
    railBtn('open-tray','dados','Dados',{nav:'dados',cls:'fx-rail-dice',badge:diceBadge,
      aria:'Dados — tocar no dado e em Rolar'+(last?' · último '+(last.receiptOnly||typeof last.total!=='number'?'registro para o mestre':last.id+' total '+last.total):'')})+
    railBtn('rail-proxy','chat','Chat',{nav:'chat',proxy:'Chat',
      aria:'Chat — mensagens da mesa e recado só para o mestre'})+
    railBtn('nav-mais','mais','Mais',{nav:'mais',
      badge:(isHost()&&curtainActive())?'oculto':'',
      aria:'Mais — combate, cenas, tokens, caderno, configurações e o resto'+
        ((isHost()&&curtainActive())?' · tabuleiro oculto dos jogadores':'')});
  syncRail();
}
function reactPanelNav(){return document.querySelector('nav[aria-label="Painéis da mesa"]')}
function reactPanelButton(label){
  var nav=reactPanelNav();if(!nav)return null;
  var found=null;
  $$('button',nav).forEach(function(b){
    var aria=b.getAttribute('aria-label')||'';
    if(aria==='Abrir '+label||aria==='Fechar '+label)found=b;
  });
  return found;
}
function closeReactPanel(){
  var nav=reactPanelNav();if(!nav)return;
  $$('button',nav).forEach(function(b){
    if(b.getAttribute('aria-pressed')==='true')b.click();
  });
}
function fxOpenCorePanel(){
  var nav=reactPanelNav();if(!nav)return '';
  var open='';
  $$('button',nav).forEach(function(b){
    if(b.getAttribute('aria-pressed')==='true')
      open=(b.getAttribute('aria-label')||'').replace(/^Fechar /,'');
  });
  return open;
}
function fxSetDisplay(el,v){if(el&&el.style.display!==v)el.style.display=v}
function fxSetPressed(el,on){
  var v=String(!!on);
  if(el.getAttribute('aria-pressed')!==v)el.setAttribute('aria-pressed',v);
  if(el.classList.contains('fx-rail-active')!==!!on)el.classList.toggle('fx-rail-active',!!on);
}
function syncRail(){
  if(document.hidden)return;
  var dock=$('#fx-dock');if(!dock)return;
  var landing=!!document.querySelector('input[aria-label="Código da mesa"]');
  fxSetDisplay(dock,landing?'none':'');
  var panel=fxOpenCorePanel();
  var sheetTab=(typeof SHEET!=='undefined'&&SHEET.open)?SHEET.tab:'';
  var trayOpen=!!(typeof TRAY!=='undefined'&&TRAY.open);
  var state={
    mapa:!panel&&!sheetTab&&!trayOpen,
    ficha:sheetTab==='minha-mesa',
    dados:trayOpen,
    chat:panel==='Chat',
    mais:FX_NAV_MAIS_TABS.indexOf(sheetTab)>=0||FX_NAV_MAIS_PANELS.indexOf(panel)>=0
  };
  $$('.fx-rail-btn',dock).forEach(function(btn){
    fxSetPressed(btn,!!state[btn.dataset.nav]);
  });
  if(S.ambience&&S.ambience.weather&&S.ambience.weather!=='nenhum'&&!landing)startWeatherLoop();
  syncCurtainFromBridge();
}
/* ---------- Mais: tudo o resto, agrupado e nomeado ---------- */
function fxHubBtn(act,attrs,title,desc,cls){
  return '<button type="button" class="fx-hub-btn'+(cls?' '+cls:'')+'" data-act="'+act+'" '+attrs+'>'+
    '<strong>'+title+'</strong><span>'+desc+'</span></button>';
}
function tabMaisHub(){
  if(playerSeesCurtain()){
    return '<div class="fx-card"><h3>O mestre está preparando a próxima cena</h3>'+
      '<p class="fx-muted">O tabuleiro está oculto, sem spoiler. Enquanto isso, isto continua aberto:</p>'+
      '<div class="fx-hub-grid">'+
      fxHubBtn('open-sheet','data-tab="minha-mesa"','Ficha','Sua ficha livre, só na sua tela')+
      fxHubBtn('open-tray','','Dados','Rolar e ver o registro da mesa')+
      fxHubBtn('open-sheet','data-tab="caderno"','Caderno','Suas notas e pistas')+
      fxHubBtn('fx-help','','Ajuda rápida ?','Onde fica cada coisa, em 6 linhas')+
      '</div></div>';
  }
  var host=isHost();
  var html='';
  if(host){
    html+='<div class="fx-card"><h3>Mestre</h3><div class="fx-hub-grid">'+
      fxHubBtn('curtain-toggle','',
        curtainActive()?'Mostrar tabuleiro':'Ocultar tabuleiro',
        curtainActive()?'Os jogadores voltam a ver a cena de uma vez'
          :'Esconde o tabuleiro inteiro para preparar a próxima sala sem spoiler',
        'fx-hub-primary')+
      fxHubBtn('open-sheet','data-tab="preparacao"','Preparação do mestre',
        'Editor, atlas, encontros e caderno secreto — nada vaza até publicar')+
      fxHubBtn('rail-proxy','data-proxy="Cenas"','Cenas',
        'Rascunho × ao vivo: trocar a cena que os jogadores veem')+
      fxHubBtn('open-sheet','data-tab="mapa"','Mapa e grids',
        'Foto do mapa, linhas do grid que aparecem e somem, peças da cena')+
      '</div></div>';
  }
  html+='<div class="fx-card"><h3>Mesa</h3><div class="fx-hub-grid">'+
    fxHubBtn('rail-proxy','data-proxy="Combate"','Combate','Iniciativa oficial, turnos e rodada')+
    fxHubBtn('rail-proxy','data-proxy="Fichas"','Fichas das peças',
      'Nome, PV e atributos compartilhados de cada peça do mapa')+
    (host?'':fxHubBtn('rail-proxy','data-proxy="Cenas"','Cena ao vivo',
      'Qual cena o mestre está mostrando agora'))+
    fxHubBtn('rail-proxy','data-proxy="Mais"','Quadro, missões e campanha',
      'Avisos do mestre, missões, presença, convite, mesa pública e backup')+
    fxHubBtn('open-sheet','data-tab="sessao"','Sessão e presença',
      'Quem está na mesa, papéis, sussurro e exportar sua camada')+
    '</div></div>'+
    '<div class="fx-card"><h3>Meu personagem</h3><div class="fx-hub-grid">'+
    fxHubBtn('open-sheet','data-tab="tokens"','Tokens','Foto ou personagem de corpo inteiro vira peça do mapa')+
    fxHubBtn('open-sheet','data-tab="caderno"','Caderno','Notas e pistas, privadas ou compartilhadas')+
    fxHubBtn('open-sheet','data-tab="macros"','Macros de dados',
      'Rolagens salvas com nome — pelo mesmo registro oficial')+
    (host?'':fxHubBtn('open-sheet','data-tab="preparacao"','Ferramentas da cena',
      'Só o que o mestre revelou para você'))+
    '</div></div>'+
    '<div class="fx-card"><h3>Configurações</h3><div class="fx-hub-grid">'+
    fxHubBtn('open-sheet','data-tab="imersao"','Imersão',
      'Luz, clima, paredes, portas e documentos da cena')+
    fxHubBtn('open-sheet','data-tab="plugins"','Plugins',
      'Ferramentas que ligam e desligam: calendário, PDF, música e mais')+
    fxHubBtn('open-sheet','data-tab="aparencia"','Aparência',
      'Tema, cor, tamanho da fonte e densidade da tela')+
    fxHubBtn('nav-conta','','Conta e minhas mesas',
      'Entrar, suas mesas salvas e continuar de outro aparelho')+
    fxHubBtn('fx-help','','Ajuda rápida ?','Onde fica cada coisa, em 6 linhas')+
    '</div></div>'+
    '<div class="fx-card"><h3>Avançado</h3><div class="fx-hub-grid">'+
    fxHubBtn('open-sheet','data-tab="testes"','Testes de aceitação',
      'Conferências do próprio site — não precisa para jogar')+
    '</div></div>';
  return html;
}
/* ---------- ajuda curta (?) ---------- */
function fxNavHelpOpen(){
  fxNavHelpClose();
  var wrap=document.createElement('div');
  wrap.id='fx-nav-help';wrap.className='fx-nav-help-fundo';
  wrap.innerHTML='<div class="fx-nav-help-card" role="dialog" aria-modal="true" aria-label="Ajuda rápida">'+
    '<div class="fx-row" style="justify-content:space-between;align-items:center">'+
    '<h2 style="margin:0">Onde fica cada coisa</h2>'+
    '<button type="button" class="fx-x" data-act="fx-help-close" aria-label="Fechar ajuda">×</button></div>'+
    '<ul class="fx-nav-help-list">'+
    '<li><strong>Mapa</strong> — o tabuleiro; tocar fecha qualquer painel.</li>'+
    '<li><strong>Ficha</strong> — a sua, livre e só sua; o <b>+</b> adiciona blocos.</li>'+
    '<li><strong>Dados</strong> — toque no dado, depois em <b>Rolar</b>; fica registrado.</li>'+
    '<li><strong>Chat</strong> — mensagens da mesa; “Só para o mestre” é reservado.</li>'+
    '<li><strong>Mais</strong> — combate, cenas, tokens, caderno e configurações.</li>'+
    '<li>Uma gaveta por vez: abrir outra fecha a anterior. <b>Esc</b> fecha.</li>'+
    '</ul></div>';
  wrap.addEventListener('click',function(e){if(e.target===wrap)fxNavHelpClose()});
  document.body.appendChild(wrap);
  var x=wrap.querySelector('.fx-x');if(x)x.focus({preventScroll:true});
}
function fxNavHelpClose(){
  var el=document.getElementById('fx-nav-help');if(el)el.remove();
}
function repairStackedLayouts(){
  /* versões antigas nasciam com painéis um sobre o outro; se o layout salvo
     tem origens quase idênticas, reencaixa lado a lado uma única vez */
  try{
    if(S.settings&&S.settings.layoutRepaired)return;
    var layout=S.layouts[S.profile]||{};
    var vis=S.panels.filter(function(p){var l=layout[p.id];return !l||!l.hidden});
    var stacked=false;
    for(var i=0;i<vis.length&&!stacked;i++)for(var j=i+1;j<vis.length;j++){
      var a=layout[vis[i].id]||{},b=layout[vis[j].id]||{};
      if(Math.abs((a.x||0)-(b.x||0))<44&&Math.abs((a.y||0)-(b.y||0))<44){stacked=true;break}
    }
    if(stacked){
      var vw=window.innerWidth||1024,colW=292;
      var cols=Math.max(1,Math.floor((vw-170)/colW));
      vis.forEach(function(p,idx){
        var l=layout[p.id]||(layout[p.id]={});
        l.x=vw<760?8:68+(idx%cols)*colW;
        l.y=76+Math.floor(idx/cols)*44+(vw<760?(idx%4)*36:0);
        if(!l.w)l.w=Math.min(280,Math.max(220,vw-84));
      });
    }
    S.settings=S.settings||{};S.settings.layoutRepaired=true;save();
  }catch(e){}
}
function init(){
  var dock=document.createElement('nav');dock.id='fx-dock';dock.setAttribute('aria-label','Navegação da mesa');
  document.body.appendChild(dock);
  var widgets=document.createElement('div');widgets.id='fx-widgets';document.body.appendChild(widgets);
  var sheet=document.createElement('section');sheet.id='fx-sheet';sheet.className='fx-sheet';sheet.hidden=true;
  sheet.setAttribute('role','dialog');sheet.setAttribute('aria-label','Frontiers — mesa individual');
  document.body.appendChild(sheet);
  var tray=document.createElement('section');tray.id='fx-tray';tray.hidden=true;
  tray.setAttribute('role','dialog');tray.setAttribute('aria-label','Bandeja de dados oficiais');
  document.body.appendChild(tray);
  var live=document.createElement('section');live.id='fx-stage-live';live.hidden=true;
  live.setAttribute('aria-label','Narrativa ao vivo');
  document.body.appendChild(live);
  ensureMap();
  renderCurtain();
  repairStackedLayouts();
  renderDock();renderWidgets();applyAmbience(false);
  setInterval(syncRail,650);
  setInterval(tickTimers,500);
  startNet();
  observeLegacy();
  /* identidade/campanha podem mudar ao entrar na mesa: relê periodicamente */
  setInterval(function(){
    syncIdentity();
    var fresh=readCampaignInfo();
    if(fresh.hostCode!==CAMP.hostCode||fresh.guestCode!==CAMP.guestCode){
      CAMP=fresh;ME=readIdentity();startNet();renderDock();
    }
  },4000);
}
/* Os dois sistemas antigos de dados foram removidos do pacote:
   existe um só, a bandeja oficial desta camada. Aqui sobra só
   esconder Cenário/Narrativa da navegação e trocar a nota fixa
   pelo relatório de testes honesto. */
var legacyDiceSeen={};
function observeLegacy(){
  var evalDone=false;
  function scan(){
    $$('button').forEach(function(btn){
      if(btn.closest('#fx-sheet,#fx-tray,#fx-dock,#fx-widgets'))return;
      var text=(btn.textContent||'').trim();
      var aria=btn.getAttribute('aria-label')||'';
      if(text==='Scene'||text==='Scenes'||text==='Narrativa'||
               /narrativa cinematográfica|controles da scene|editor de mapas/i.test(aria)||
               /^editor de mapas/i.test(text)){
        /* cenário e narrativa removidos da navegação (dados preservados) */
        btn.style.display='none';btn.setAttribute('aria-hidden','true');
      }
    });
    /* notas fixas e cartão de avaliação só existem na tela inicial */
    if(!evalDone&&document.querySelector('input[aria-label="Código da mesa"]')){
      $$('li,strong,span').forEach(function(el){
        if(el.children.length||el.closest('#fx-sheet,#fx-tray,#fx-dock'))return;
        var t=(el.textContent||'').trim();
        if(/^Como (jogador|mestre) —/.test(t)||/^\d+,\d+\/10$/.test(t)){
          var target=el.closest('li')||el;target.style.display='none';
        }
        if(t==='Avaliação completa · tudo mesmo'&&!el.dataset.fxDone){
          var card=el.closest('div');
          for(var i=0;i<4&&card;i++){
            if(card.textContent&&card.textContent.indexOf('/10')>=0&&card.textContent.length<600)break;
            card=card.parentElement;
          }
          if(card&&!card.dataset.fxDone){
            card.dataset.fxDone='1';el.dataset.fxDone='1';evalDone=true;
            card.innerHTML='<div style="text-align:center;padding:6px 2px"><strong style="font-family:Cinzel,Georgia,serif;font-size:19px">Testes, não nota fixa</strong>'+
              '<p style="color:var(--dim,#a9bfae);font-size:14px;line-height:1.5">Nenhum recurso é declarado pronto por ter botão. Veja o que passou, o que falhou e o que ainda não foi testado.</p>'+
              '<button class="fx-btn primary" data-act="open-sheet" data-tab="testes">Abrir testes de aceitação</button></div>';
          }
        }
      });
      $$('button').forEach(function(btn){
        if(/Baixar avaliação/.test(btn.textContent||''))btn.style.display='none';
      });
    }
  }
  var timer=null;
  var observer=new MutationObserver(function(){
    if(timer)return;
    timer=setTimeout(function(){timer=null;scan()},420);
  });
  observer.observe(document.body,{childList:true,subtree:true});
  scan();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
else init();

/* A camada Plus continua nos módulos 19+; o fechamento do escopo
   fica no último módulo (Frente 6), para nuvem/contas/facilidade/
   preparação enxergarem o mesmo estado da mesa. */
