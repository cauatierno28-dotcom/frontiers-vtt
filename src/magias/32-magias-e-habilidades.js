/* ============================================================
   MAGIAS E HABILIDADES (Frente 13) — comportamento estilo Foundry,
   sem sistema imposto: biblioteca por personagem, modelo em
   branco + exemplos genéricos editáveis (nada de conteúdo oficial
   de terceiros), custo ligado a um recurso da ficha livre (+),
   alcance/área em texto livre e rolagem associada pelo registro
   oficial (pública / reservada / cega, com sigilo do servidor).
   Usar posta um cartão no chat da mesa e gasta o recurso só
   depois que a rolagem oficial confirma — sem saldo, sem gasto
   e sem rolagem. Só 2D: a área é marcada no mapa de cima.
   ============================================================ */
/*PURE-BEGIN*/
var FX_SPELL_KINDS=[['magia','Magia'],['habilidade','Habilidade'],['item','Item'],['outra','Outra']];
var FX_SPELL_AUDIENCES=[['publica','Pública — mesa toda vê'],['reservada','Reservada — eu + mestre'],['cega','Cega — só o mestre vê o resultado']];
function fxSpellStr(v,max){return String(v==null?'':v).slice(0,max||200)}
function fxSpellNum(v,def){
  var n=Number(v);
  return Number.isFinite(n)?n:(def==null?0:def);
}
function fxSpellNormalize(raw,owner){
  raw=(raw&&typeof raw==='object')?raw:{};
  var kind=FX_SPELL_KINDS.some(function(k){return k[0]===raw.kind})?raw.kind:'magia';
  var audience=FX_SPELL_AUDIENCES.some(function(a){return a[0]===raw.audience})?raw.audience:'publica';
  var visibility=['privada','mestre','grupo'].indexOf(raw.visibility)>=0?raw.visibility:'privada';
  var usesMax=Math.max(0,Math.round(fxSpellNum(raw.usesMax,0)));
  var usesLeft=raw.usesLeft==null?usesMax:Math.max(0,Math.min(usesMax||9999,Math.round(fxSpellNum(raw.usesLeft,usesMax))));
  return{
    id:fxSpellStr(raw.id,80)||('magia-'+Math.random().toString(36).slice(2,10)),
    ownerId:fxSpellStr(raw.ownerId||(owner&&owner.playerId)||'',80),
    ownerName:fxSpellStr(raw.ownerName||(owner&&owner.name)||'',60),
    characterId:fxSpellStr(raw.characterId,80),
    characterName:fxSpellStr(raw.characterName,60),
    name:fxSpellStr(raw.name,80)||'Sem nome',
    kind:kind,
    icon:fxSpellStr(raw.icon,4)||'✦',
    color:/^#[0-9a-fA-F]{6}$/.test(String(raw.color||''))?raw.color:'#7d3ff2',
    description:fxSpellStr(raw.description,2000),
    costAmount:Math.max(0,fxSpellNum(raw.costAmount,0)),
    costLabel:fxSpellStr(raw.costLabel,60),
    resourceTrackerId:fxSpellStr(raw.resourceTrackerId,80),
    range:fxSpellStr(raw.range,60),
    area:fxSpellStr(raw.area,60),
    duration:fxSpellStr(raw.duration,60),
    formula:fxSpellStr(raw.formula,60).trim(),
    audience:audience,
    visibility:visibility,
    usesMax:usesMax,
    usesLeft:usesLeft,
    favorite:!!raw.favorite,
    example:!!raw.example,
    createdAt:fxSpellNum(raw.createdAt,Date.now()),
    updatedAt:fxSpellNum(raw.updatedAt,Date.now())
  };
}
function fxSpellBlank(owner,character){
  return fxSpellNormalize({
    name:'Nova magia',kind:'magia',description:'',
    characterId:character?character.id:'',characterName:character?character.name:'',
    costAmount:0,costLabel:'',range:'',area:'',formula:'',audience:'publica',visibility:'privada'
  },owner);
}
/* exemplos GENÉRICOS e editáveis — ponto de partida, não catálogo */
function fxSpellExamples(owner,character){
  var base={characterId:character?character.id:'',characterName:character?character.name:'',example:true};
  return[
    Object.assign({},base,{name:'Rajada simples (exemplo)',kind:'magia',icon:'⚡',color:'#2b5fc7',
      description:'Exemplo editável: um disparo direto no alvo. Troque nome, custo e rolagem pelo que a sua mesa usa.',
      costAmount:1,costLabel:'de energia',range:'18 m',area:'alvo único',formula:'1d8',audience:'publica'}),
    Object.assign({},base,{name:'Cura breve (exemplo)',kind:'magia',icon:'✚',color:'#2f7d5b',
      description:'Exemplo editável: recupera um pouco de fôlego de um aliado perto de você.',
      costAmount:1,costLabel:'de energia',range:'toque',area:'alvo único',formula:'1d6+2',audience:'publica'}),
    Object.assign({},base,{name:'Passo rápido (exemplo)',kind:'habilidade',icon:'➤',color:'#d9a441',
      description:'Exemplo editável: movimento extra sem rolagem — só o cartão no chat e o custo.',
      costAmount:0,costLabel:'',range:'pessoal',area:'—',formula:'',audience:'publica',usesMax:2,usesLeft:2}),
    Object.assign({},base,{name:'Explosão em área (exemplo)',kind:'magia',icon:'✦',color:'#c0392b',
      description:'Exemplo editável: dano em todo mundo dentro do círculo. Marque a área no mapa antes de rolar.',
      costAmount:2,costLabel:'de energia',range:'24 m',area:'círculo de 3 casas',formula:'2d6',audience:'publica'})
  ].map(function(raw){return fxSpellNormalize(raw,owner)});
}
/* pode usar? devolve {ok} ou {ok:false,error} — sem saldo/uso,
   não gasta nem rola (quem chama obedece antes de qualquer gasto) */
function fxSpellCanCast(spell,tracker,opts){
  opts=opts||{};
  if(!spell)return{ok:false,error:'Magia não encontrada.'};
  if(opts.spectator)return{ok:false,error:'Espectador assiste: usar magia é de quem está jogando.'};
  if(!opts.isOwner&&!opts.isHost)return{ok:false,error:'Essa magia é de outra pessoa — só o dono (ou o mestre) usa.'};
  if(spell.usesMax>0&&spell.usesLeft<=0)return{ok:false,error:'Sem usos restantes de “'+spell.name+'”. Descanse/recarregue na biblioteca.'};
  if(spell.costAmount>0&&spell.resourceTrackerId){
    if(!tracker)return{ok:false,error:'O recurso ligado a “'+spell.name+'” sumiu da ficha. Religue na edição da magia.'};
    if(tracker.value<spell.costAmount){
      return{ok:false,error:'Sem saldo: “'+spell.name+'” custa '+spell.costAmount+' de '+tracker.title+
        ' e você tem '+tracker.value+'. Nada foi gasto nem rolado.'};
    }
  }
  return{ok:true};
}
/* cartão textual do chat: legível sem enfeite e cabendo nos 500
   caracteres que o servidor aceita. Cega nunca leva total/fórmula. */
function fxSpellCardText(spell,roll,spent){
  var kindLabel=(FX_SPELL_KINDS.filter(function(k){return k[0]===spell.kind})[0]||['','Magia'])[1];
  var lines=[];
  lines.push('✦ '+kindLabel.toUpperCase()+' · '+spell.name);
  var meta=[];
  if(spell.characterName)meta.push(spell.characterName);
  if(spell.costAmount>0){
    var cost='Custo: '+spell.costAmount+(spell.costLabel?' '+spell.costLabel:'');
    if(spent)cost+=' ('+spent.title+' '+spent.from+' → '+spent.to+')';
    meta.push(cost);
  }
  if(spell.range)meta.push('Alcance: '+spell.range);
  if(spell.area)meta.push('Área: '+spell.area);
  if(spell.duration)meta.push('Duração: '+spell.duration);
  if(meta.length)lines.push(meta.join(' · '));
  var desc=String(spell.description||'').replace(/\s+/g,' ').trim();
  if(desc)lines.push(desc);
  if(roll){
    if(spell.audience==='cega'||roll.receiptOnly){
      lines.push('🎲 Rolagem cega registrada ('+(roll.id||'registro oficial')+') — resultado só para o mestre.');
    }else{
      lines.push('🎲 '+(roll.formula||spell.formula)+' = '+roll.total+
        (roll.detail?' ('+roll.detail+')':'')+' · registro '+(roll.id||'oficial'));
    }
  }
  var text=lines.join('\n');
  if(text.length>500){
    /* corta a descrição, nunca o custo nem o registro */
    var head=lines.slice(0,2).join('\n');
    var tail=lines.length>2?lines[lines.length-1]:'';
    var room=500-head.length-tail.length-4;
    text=head+'\n'+desc.slice(0,Math.max(0,room))+'…\n'+tail;
    if(text.length>500)text=text.slice(0,500);
  }
  return text;
}
function fxSpellParseCard(text){
  var s=String(text||'');
  var at=s.indexOf('✦ ');
  if(at<0)return null;
  var lines=s.slice(at).split('\n').filter(function(l){return l.trim()});
  if(!lines.length)return null;
  var title=lines[0].replace(/^✦\s*/,'');
  var sep=title.indexOf(' · ');
  return{
    kind:sep>=0?title.slice(0,sep):'MAGIA',
    name:sep>=0?title.slice(sep+3):title,
    meta:lines[1]&&lines[1].indexOf('🎲')!==0?lines[1]:'',
    body:lines.slice(lines[1]&&lines[1].indexOf('🎲')!==0?2:1)
      .filter(function(l){return l.indexOf('🎲')!==0}).join(' '),
    roll:(lines.filter(function(l){return l.indexOf('🎲')===0})[0]||'').replace(/^🎲\s*/,'')
  };
}
/* forma da área a partir do texto livre, p/ armar a ferramenta */
function fxSpellAreaShape(area){
  var a=String(area||'').toLowerCase();
  if(/cone|leque/.test(a))return'cone';
  if(/linha|raio|corredor/.test(a))return'linha';
  return'circulo';
}
/*PURE-END*/

/* ---------- estado e biblioteca ---------- */
var FX_SPELLS_UI={editing:null,editingNew:null,character:'',q:'',kind:'',lastCard:''};
function ensureSpells(){
  if(!Array.isArray(S.spells))S.spells=[];
  S.spells=S.spells.map(function(sp){return fxSpellNormalize(sp,null)});
  return S.spells;
}
function spellById(id){return ensureSpells().filter(function(sp){return sp.id===id})[0]||null}
function mySpells(){
  return ensureSpells().filter(function(sp){return sp.ownerId===ME.playerId});
}
function visibleSpells(){
  return ensureSpells().filter(function(sp){
    return sp.ownerId===ME.playerId||isHost()||sp.visibility==='grupo';
  });
}
function spellCharacters(){
  var out=[],seen={};
  function add(id,name){
    if(!name||seen[id+'|'+name])return;
    seen[id+'|'+name]=true;out.push({id:id||'',name:name});
  }
  var scene=(typeof coreSceneNow==='function')?coreSceneNow():null;
  if(scene)(scene.tokens||[]).forEach(function(t){
    if(isHost()||t.ownerId===ME.playerId)add(t.id,t.name);
  });
  (S.tokens||[]).forEach(function(t){add(t.id,t.name)});
  (S.board&&S.board.placed||[]).forEach(function(pl){
    if(isHost()||pl.ownerId===ME.playerId)add(pl.tokenId||pl.id,(pl.snapshot||{}).name||'');
  });
  mySpells().forEach(function(sp){add(sp.characterId,sp.characterName)});
  return out;
}
function spellResourceTrackers(){
  return (S.trackers||[]).filter(function(t){
    return (t.ownerId===ME.playerId||t.editableBy==='grupo'||isHost())&&
      ['barra','icones','caixas','contagem','contador','relogio'].indexOf(t.format)>=0;
  });
}
function spellSave(){
  ensureSpells();
  save();
  renderWidgets();
  if(SHEET.open&&(SHEET.tab==='magias'||SHEET.tab==='minha-mesa'))renderSheetBody();
}

/* ---------- usar: rolagem oficial -> gasto -> cartão ---------- */
function fxCastSpell(id){
  var spell=spellById(id);
  if(!spell){toast('Magia não encontrada.');return Promise.resolve(false)}
  if(typeof playerSeesCurtain==='function'&&playerSeesCurtain()){
    toast('O tabuleiro está oculto: a magia espera a cena abrir, sem spoiler.');
    return Promise.resolve(false);
  }
  var tracker=spell.resourceTrackerId?trackerById(spell.resourceTrackerId):null;
  var check=fxSpellCanCast(spell,tracker,{
    spectator:typeof isSpectator==='function'&&isSpectator(),
    isOwner:spell.ownerId===ME.playerId,
    isHost:isHost()
  });
  if(!check.ok){toast(check.error);return Promise.resolve(false)}
  if(spell.formula&&window.__frontiersDice&&!window.__frontiersDice.validate(spell.formula)){
    toast('A rolagem associada (“'+spell.formula+'”) não é uma fórmula válida. Corrija na edição — nada foi gasto.');
    return Promise.resolve(false);
  }
  var rollPromise=spell.formula
    ?rollFromApp(spell.formula,{
        reason:spell.name,
        character:spell.characterName||ME.name,
        origin:'magia',
        audience:spell.audience
      })
    :Promise.resolve(null);
  return rollPromise.then(function(roll){
    /* gasto só depois da confirmação oficial */
    var spent=null;
    if(spell.costAmount>0&&tracker){
      var from=tracker.value;
      setTrackerValue(tracker,tracker.value-spell.costAmount,ME.name);
      spent={title:tracker.title,from:from,to:tracker.value};
    }
    if(spell.usesMax>0)spell.usesLeft=Math.max(0,spell.usesLeft-1);
    spell.updatedAt=Date.now();
    var text=fxSpellCardText(spell,roll,spent);
    FX_SPELLS_UI.lastCard=text;
    fxPostSpellCard(spell,text);
    autoLog('Usou '+spell.name+(roll&&!roll.receiptOnly&&spell.audience!=='cega'
      ?': '+roll.formula+' = '+roll.total:''));
    spellSave();
    if(!roll)toast(spell.name+' usada — cartão postado no chat.');
    return true;
  }).catch(function(err){
    toast('A rolagem oficial não confirmou ('+((err&&err.message)||'erro')+'). Nada foi gasto.');
    return false;
  });
}
function fxPostSpellCard(spell,text){
  var visibility=spell.audience==='publica'?'publica':'mestre';
  var msg={id:uid('magia-cartao'),kind:'chat',author:ME.name,authorId:ME.playerId,
    at:Date.now(),text:text,visibility:visibility};
  if(typeof CORE!=='undefined'&&CORE.campaign){
    CORE.campaign.state.log=CORE.campaign.state.log||[];
    CORE.campaign.state.log.push(msg);
    CORE.campaign.state.log=CORE.campaign.state.log.slice(-400);
    if(typeof coreRender==='function')coreRender();
    if(coreIsGm()){
      if(typeof coreChanged==='function')coreChanged();
    }else if(typeof coreSendAction==='function'){
      coreSendAction({type:'chat',message:msg});
    }
    fxEnhanceSpellCards();
    return true;
  }
  toast('Cartão de '+spell.name+' pronto, mas não há mesa/chat aberto — abra uma mesa para postar.');
  return false;
}
/* cartão bonito: o chat guarda texto (servidor limita a 500), a
   tela transforma o marcador ✦ em cartão, sempre escapando tudo. */
function fxEnhanceSpellCards(){
  document.querySelectorAll('.core-chat p:not([data-fx-spell-card])').forEach(function(p){
    var parsed=fxSpellParseCard(p.textContent||'');
    if(!parsed)return;
    p.dataset.fxSpellCard='1';
    p.classList.add('fx-spell-chat');
    var author=(p.querySelector('strong')||{}).textContent||'Mesa';
    var secret=/só mestre/.test(p.textContent||'');
    p.innerHTML='<span class="fx-spell-card">'+
      '<span class="fx-spell-card-head"><span class="fx-spell-card-kind">✦ '+esc(parsed.kind)+'</span>'+
      '<strong>'+esc(parsed.name)+'</strong>'+
      '<span class="fx-spell-card-author">'+esc(author)+'</span>'+
      (secret?'<span class="fx-pill warn">só mestre</span>':'')+'</span>'+
      (parsed.meta?'<span class="fx-spell-card-meta">'+esc(parsed.meta)+'</span>':'')+
      (parsed.body?'<span class="fx-spell-card-body">'+esc(parsed.body)+'</span>':'')+
      (parsed.roll?'<span class="fx-spell-card-roll">🎲 '+esc(parsed.roll)+'</span>':'')+
      '</span>';
  });
}
if(typeof MutationObserver!=='undefined'){
  var fxSpellObserver=new MutationObserver(function(){fxEnhanceSpellCards()});
  fxSpellObserver.observe(document.documentElement,{childList:true,subtree:true});
}

/* ---------- tela da biblioteca ---------- */
function spellCostText(sp){
  if(!(sp.costAmount>0))return'sem custo';
  var t=sp.resourceTrackerId?trackerById(sp.resourceTrackerId):null;
  return sp.costAmount+(sp.costLabel?' '+sp.costLabel:'')+
    (t?' · '+t.title+' '+t.value+'/'+t.max:' · sem recurso ligado');
}
function spellCardHtml(sp){
  var mine=sp.ownerId===ME.playerId;
  var canUse=(mine||isHost())&&!(typeof isSpectator==='function'&&isSpectator());
  var kindLabel=(FX_SPELL_KINDS.filter(function(k){return k[0]===sp.kind})[0]||['','Magia'])[1];
  return '<article class="fx-spell" style="--fx-spell-color:'+esc(sp.color)+'">'+
    '<div class="fx-spell-top"><span class="fx-spell-icon" aria-hidden="true">'+esc(sp.icon)+'</span>'+
    '<div class="fx-spell-title"><strong>'+esc(sp.name)+'</strong>'+
    '<span class="fx-muted">'+kindLabel+(sp.characterName?' · '+esc(sp.characterName):'')+
    (mine?'':' · de '+esc(sp.ownerName||'outra pessoa'))+(sp.example?' · exemplo editável':'')+'</span></div>'+
    (mine?'<button type="button" class="fx-spell-fav" data-act="spell-fav" data-id="'+sp.id+'" aria-pressed="'+!!sp.favorite+'" aria-label="Favoritar '+esc(sp.name)+'">'+(sp.favorite?'★':'☆')+'</button>':'')+
    '</div>'+
    (sp.description?'<p class="fx-spell-desc">'+esc(sp.description)+'</p>':'')+
    '<div class="fx-spell-meta">'+
    '<span class="fx-pill copper">'+esc(spellCostText(sp))+'</span>'+
    (sp.range?'<span class="fx-pill">Alcance: '+esc(sp.range)+'</span>':'')+
    (sp.area?'<span class="fx-pill">Área: '+esc(sp.area)+'</span>':'')+
    (sp.duration?'<span class="fx-pill">'+esc(sp.duration)+'</span>':'')+
    (sp.formula?'<span class="fx-pill">🎲 '+esc(sp.formula)+'</span>':'')+
    (sp.usesMax>0?'<span class="fx-pill'+(sp.usesLeft<=0?' warn':'')+'">Usos: '+sp.usesLeft+'/'+sp.usesMax+'</span>':'')+
    (sp.audience!=='publica'?'<span class="fx-pill warn">'+(sp.audience==='cega'?'rolagem cega':'reservada')+'</span>':'')+
    '</div>'+
    '<div class="fx-row fx-spell-actions">'+
    (canUse?'<button type="button" class="fx-btn primary" data-act="spell-use" data-id="'+sp.id+'">Usar</button>':'')+
    (sp.area?'<button type="button" class="fx-btn" data-act="spell-area" data-id="'+sp.id+'">Marcar área no mapa</button>':'')+
    (mine
      ?'<button type="button" class="fx-btn" data-act="spell-edit" data-id="'+sp.id+'">Editar</button>'+
       '<button type="button" class="fx-btn" data-act="spell-dup" data-id="'+sp.id+'">Duplicar</button>'+
       '<button type="button" class="fx-btn danger" data-act="spell-del" data-id="'+sp.id+'">Excluir</button>'
      :'<span class="fx-muted">Biblioteca compartilhada — leitura.</span>')+
    '</div></article>';
}
function spellEditorHtml(sp){
  var chars=spellCharacters();
  var resources=spellResourceTrackers();
  function field(label,inner){return '<label class="fx-field">'+label+inner+'</label>'}
  return '<div class="fx-card fx-spell-editor" id="fx-spell-editor"><h3>'+(sp._new?'Nova magia/habilidade':'Editar: '+esc(sp.name))+'</h3>'+
    '<p class="fx-muted">Modelo livre, sem sistema imposto: preencha só o que a sua mesa usa. '+
    'Ligando um recurso da ficha, usar gasta dele; com rolagem associada, o resultado sai pelo registro oficial.</p>'+
    '<div class="fx-grid2">'+
    field('Nome','<input id="sp-name" value="'+esc(sp.name)+'" maxlength="80">')+
    field('Tipo','<select id="sp-kind">'+FX_SPELL_KINDS.map(function(k){
      return '<option value="'+k[0]+'"'+(sp.kind===k[0]?' selected':'')+'>'+k[1]+'</option>'}).join('')+'</select>')+
    field('Personagem','<input id="sp-character" list="sp-characters" value="'+esc(sp.characterName)+'" placeholder="Nome do personagem" maxlength="60">'+
      '<datalist id="sp-characters">'+chars.map(function(c){return '<option value="'+esc(c.name)+'">'}).join('')+'</datalist>')+
    field('Ícone','<input id="sp-icon" value="'+esc(sp.icon)+'" maxlength="4" style="text-align:center">')+
    field('Cor','<input type="color" id="sp-color" value="'+esc(sp.color)+'">')+
    field('Quem vê na biblioteca','<select id="sp-visibility">'+
      [['privada','Só eu'],['mestre','Eu + mestre'],['grupo','Grupo (leitura)']].map(function(o){
        return '<option value="'+o[0]+'"'+(sp.visibility===o[0]?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select>')+
    '</div>'+
    field('Descrição','<textarea id="sp-description" rows="3" maxlength="2000" placeholder="O que acontece quando usa…">'+esc(sp.description)+'</textarea>')+
    '<div class="fx-grid2">'+
    field('Custo (quantidade)','<input type="number" id="sp-cost" min="0" step="1" value="'+sp.costAmount+'">')+
    field('Custo (rótulo)','<input id="sp-cost-label" value="'+esc(sp.costLabel)+'" placeholder="de mana, de fôlego…" maxlength="60">')+
    field('Recurso da ficha que gasta','<select id="sp-resource"><option value="">Não gastar de nenhum bloco</option>'+
      resources.map(function(t){
        return '<option value="'+t.id+'"'+(sp.resourceTrackerId===t.id?' selected':'')+'>'+
          esc(t.title)+' ('+t.value+'/'+t.max+')</option>'}).join('')+'</select>')+
    field('Usos (0 = sem limite)','<input type="number" id="sp-uses" min="0" step="1" value="'+sp.usesMax+'">')+
    field('Alcance','<input id="sp-range" value="'+esc(sp.range)+'" placeholder="18 m, toque, pessoal…" maxlength="60">')+
    field('Área','<input id="sp-area" value="'+esc(sp.area)+'" placeholder="círculo de 3 casas, cone…" maxlength="60">')+
    field('Duração','<input id="sp-duration" value="'+esc(sp.duration)+'" placeholder="instantânea, 1 minuto…" maxlength="60">')+
    field('Rolagem associada (opcional)','<input id="sp-formula" value="'+esc(sp.formula)+'" placeholder="1d8+3 — vazio = só cartão" maxlength="60">')+
    field('Quem vê a rolagem','<select id="sp-audience">'+FX_SPELL_AUDIENCES.map(function(a){
      return '<option value="'+a[0]+'"'+(sp.audience===a[0]?' selected':'')+'>'+a[1]+'</option>'}).join('')+'</select>')+
    '</div>'+
    '<div class="fx-row" style="margin-top:10px">'+
    '<button type="button" class="fx-btn primary" data-act="spell-save" data-id="'+sp.id+'">Salvar na biblioteca</button>'+
    '<button type="button" class="fx-btn" data-act="spell-cancel">Cancelar</button></div></div>';
}
function tabMagias(){
  ensureSpells();
  var chars=spellCharacters();
  var q=FX_SPELLS_UI.q.toLowerCase();
  var list=visibleSpells().filter(function(sp){
    if(FX_SPELLS_UI.character&&sp.characterName!==FX_SPELLS_UI.character)return false;
    if(FX_SPELLS_UI.kind&&sp.kind!==FX_SPELLS_UI.kind)return false;
    if(q&&(sp.name+' '+sp.description+' '+sp.characterName).toLowerCase().indexOf(q)<0)return false;
    return true;
  }).sort(function(a,b){
    return (b.favorite-a.favorite)||
      String(a.characterName).localeCompare(String(b.characterName))||
      String(a.name).localeCompare(String(b.name));
  });
  var editing=FX_SPELLS_UI.editing?spellById(FX_SPELLS_UI.editing):null;
  var html='<div class="fx-card fx-spells-hero"><h3>Magias e habilidades</h3>'+
    '<p class="fx-muted">Biblioteca por personagem, do seu jeito: nome, descrição, custo, alcance/área e rolagem associada. '+
    'Usar posta o cartão no chat, gasta o recurso da ficha quando ligado e rola pelo registro oficial — pública, reservada ou cega.</p>'+
    '<div class="fx-row">'+
    '<button type="button" class="fx-btn primary" data-act="spell-new">+ Nova em branco</button>'+
    '<button type="button" class="fx-btn" data-act="spell-examples">Adicionar exemplos genéricos</button>'+
    '<button type="button" class="fx-btn" data-act="spell-rest">Recarregar usos</button>'+
    '<button type="button" class="fx-btn" data-act="spell-panel-add">Pôr na ficha (+)</button>'+
    '</div>'+
    '<div class="fx-row" style="margin-top:10px">'+
    '<input class="fx-input" id="fx-spell-search" placeholder="Buscar magia…" value="'+esc(FX_SPELLS_UI.q)+'" style="flex:1;min-width:140px" aria-label="Buscar magia">'+
    '<select class="fx-input" id="fx-spell-character" aria-label="Filtrar por personagem" style="flex:1;min-width:140px">'+
    '<option value="">Todos os personagens</option>'+
    chars.map(function(c){
      return '<option value="'+esc(c.name)+'"'+(FX_SPELLS_UI.character===c.name?' selected':'')+'>'+esc(c.name)+'</option>'}).join('')+
    '</select>'+
    '<select class="fx-input" id="fx-spell-kind" aria-label="Filtrar por tipo" style="flex:1;min-width:120px">'+
    '<option value="">Todos os tipos</option>'+
    FX_SPELL_KINDS.map(function(k){
      return '<option value="'+k[0]+'"'+(FX_SPELLS_UI.kind===k[0]?' selected':'')+'>'+k[1]+'</option>'}).join('')+
    '</select></div></div>';
  if(editing)html+=spellEditorHtml(editing);
  if(FX_SPELLS_UI.lastCard){
    html+='<div class="fx-card"><h3>Último cartão usado</h3><pre class="fx-spell-last">'+esc(FX_SPELLS_UI.lastCard)+'</pre></div>';
  }
  html+='<div class="fx-spell-list">'+(list.length?list.map(spellCardHtml).join('')
    :'<div class="fx-card"><p class="fx-muted" style="margin:0">Nenhuma magia aqui ainda. Comece com <strong>+ Nova em branco</strong> '+
     'ou adicione os exemplos genéricos e edite do seu jeito — nada vem de catálogo oficial.</p></div>')+'</div>';
  return html;
}
function magiasPanelHtml(panel){
  var list=mySpells().slice().sort(function(a,b){
    return (b.favorite-a.favorite)||String(a.name).localeCompare(String(b.name));
  }).slice(0,6);
  var html='<div class="fx-spell-panel">';
  if(!list.length){
    html+='<p class="fx-muted">Nenhuma magia ainda. Crie a primeira em branco ou a partir de um exemplo genérico editável.</p>';
  }else{
    html+=list.map(function(sp){
      return '<div class="fx-row" style="justify-content:space-between;margin:4px 0">'+
        '<span><span aria-hidden="true">'+esc(sp.icon)+'</span> <strong>'+esc(sp.name)+'</strong> '+
        '<span class="fx-muted">'+esc(spellCostText(sp))+(sp.formula?' · 🎲 '+esc(sp.formula):'')+'</span></span>'+
        '<button type="button" class="fx-btn small primary" data-act="spell-use" data-id="'+sp.id+'">Usar</button></div>';
    }).join('');
  }
  html+='<div class="fx-row" style="margin-top:8px">'+
    '<button type="button" class="fx-btn small" data-act="open-sheet" data-tab="magias">Biblioteca</button>'+
    '<button type="button" class="fx-btn small" data-act="spell-new">+ Nova</button></div></div>';
  return html;
}

/* ---------- ações (captura: vale p/ painel, aba e chat) ---------- */
function fxSpellReadEditor(sp){
  var get=function(id){var el=document.getElementById(id);return el?el.value:''};
  var charName=get('sp-character').trim();
  var chars=spellCharacters();
  var found=chars.filter(function(c){return c.name===charName})[0];
  var usesMax=Math.max(0,Math.round(Number(get('sp-uses'))||0));
  return fxSpellNormalize(Object.assign({},sp,{
    name:get('sp-name').trim()||'Sem nome',
    kind:get('sp-kind'),
    characterName:charName,
    characterId:found?found.id:(charName===sp.characterName?sp.characterId:''),
    icon:get('sp-icon').trim()||'✦',
    color:get('sp-color'),
    visibility:get('sp-visibility'),
    description:get('sp-description'),
    costAmount:Math.max(0,Number(get('sp-cost'))||0),
    costLabel:get('sp-cost-label').trim(),
    resourceTrackerId:get('sp-resource'),
    usesMax:usesMax,
    usesLeft:sp.usesMax===usesMax?sp.usesLeft:usesMax,
    range:get('sp-range').trim(),
    area:get('sp-area').trim(),
    duration:get('sp-duration').trim(),
    formula:get('sp-formula').trim(),
    audience:get('sp-audience'),
    example:false,
    updatedAt:Date.now()
  }),{playerId:ME.playerId,name:ME.name});
}
var fxSpellDeleteArm=null;
document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('[data-act]');
  if(!btn)return;
  var act=btn.dataset.act,id=btn.dataset.id;
  function handled(){e.preventDefault();e.stopPropagation()}
  if(act==='trk-line'){
    handled();
    var t=trackerById(id);
    if(!t)return;
    t.lineValues=t.lineValues||[];
    var i=Number(btn.dataset.i)||0;
    t.lineValues[i]=(t.lineValues[i]||0)+(Number(btn.dataset.amount)||0);
    save();syncTracker(t);renderWidgets();
    return;
  }
  if(act==='out-open-magias'){handled();openSheet('magias');return}
  if(act&&act.indexOf('spell-')===0){
    handled();
    if(act==='spell-use'){fxCastSpell(id);return}
    if(act==='spell-new'){
      var blank=fxSpellBlank({playerId:ME.playerId,name:ME.name},
        FX_SPELLS_UI.character?{id:'',name:FX_SPELLS_UI.character}:null);
      ensureSpells().push(blank);
      FX_SPELLS_UI.editing=blank.id;
      FX_SPELLS_UI.editingNew=blank.id;
      openSheet('magias');
      spellSave();
      return;
    }
    if(act==='spell-examples'){
      var chars=spellCharacters();
      var ch=FX_SPELLS_UI.character?{id:'',name:FX_SPELLS_UI.character}:(chars[0]||null);
      var examples=fxSpellExamples({playerId:ME.playerId,name:ME.name},ch);
      examples.forEach(function(sp){ensureSpells().push(sp)});
      spellSave();
      toast('Exemplos genéricos adicionados — edite nome, custo e rolagem do seu jeito.');
      return;
    }
    if(act==='spell-rest'){
      var n=0;
      mySpells().forEach(function(sp){if(sp.usesMax>0&&sp.usesLeft<sp.usesMax){sp.usesLeft=sp.usesMax;n++}});
      spellSave();
      toast(n?'Usos recarregados em '+n+' magia(s)/habilidade(s).':'Nada para recarregar.');
      return;
    }
    if(act==='spell-panel-add'){
      var existing=S.panels.filter(function(p){return p.type==='magias'})[0];
      if(existing){
        var l=S.layouts[S.profile][existing.id]||(S.layouts[S.profile][existing.id]={x:16,y:80,w:280});
        l.hidden=false;save();renderWidgets();
        toast('Painel de magias de volta à sua ficha.');
      }else{
        addPanel('magias');
        toast('Painel de magias adicionado à ficha (+).');
      }
      return;
    }
    if(act==='spell-edit'){FX_SPELLS_UI.editing=id;openSheet('magias');renderSheetBody();return}
    if(act==='spell-cancel'){
      if(FX_SPELLS_UI.editingNew){
        S.spells=S.spells.filter(function(sp){return sp.id!==FX_SPELLS_UI.editingNew});
      }
      FX_SPELLS_UI.editing=null;FX_SPELLS_UI.editingNew=null;spellSave();return;
    }
    if(act==='spell-save'){
      var sp=spellById(id);
      if(!sp)return;
      var next=fxSpellReadEditor(sp);
      if(next.formula&&window.__frontiersDice&&!window.__frontiersDice.validate(next.formula)){
        toast('Rolagem associada inválida: “'+next.formula+'”. Ex.: 1d8+3, 2d6, 1d20.');
        return;
      }
      S.spells=S.spells.map(function(x){return x.id===id?next:x});
      FX_SPELLS_UI.editing=null;FX_SPELLS_UI.editingNew=null;
      spellSave();
      toast('“'+next.name+'” guardada na biblioteca'+(next.characterName?' de '+next.characterName:'')+'.');
      return;
    }
    if(act==='spell-dup'){
      var src=spellById(id);
      if(!src||src.ownerId!==ME.playerId)return;
      var copy=fxSpellNormalize(Object.assign({},src,{
        id:uid('magia'),name:src.name+' (cópia)',example:false,
        createdAt:Date.now(),updatedAt:Date.now()
      }),null);
      ensureSpells().push(copy);
      spellSave();
      toast('Cópia criada: '+copy.name);
      return;
    }
    if(act==='spell-fav'){
      var fav=spellById(id);
      if(fav&&fav.ownerId===ME.playerId){fav.favorite=!fav.favorite;spellSave()}
      return;
    }
    if(act==='spell-del'){
      if(fxSpellDeleteArm!==id){
        fxSpellDeleteArm=id;
        toast('Toque em Excluir de novo para apagar essa magia da biblioteca.');
        setTimeout(function(){if(fxSpellDeleteArm===id)fxSpellDeleteArm=null},4000);
        return;
      }
      fxSpellDeleteArm=null;
      S.spells=ensureSpells().filter(function(sp){return !(sp.id===id&&sp.ownerId===ME.playerId)});
      if(FX_SPELLS_UI.editing===id)FX_SPELLS_UI.editing=null;
      spellSave();
      toast('Magia excluída da biblioteca.');
      return;
    }
    if(act==='spell-area'){
      var areaSpell=spellById(id);
      if(!areaSpell)return;
      if(typeof setPlugin==='function'&&!pluginOn('area-efeito'))setPlugin('area-efeito',true);
      if(typeof MAPUI!=='undefined'){MAPUI.tool='area';MAPUI.areaShape=fxSpellAreaShape(areaSpell.area)}
      openSheet('mapa');
      toast('Área de '+areaSpell.name+' ('+areaSpell.area+'): clique na origem no mapa e arraste para medir.');
      return;
    }
    return;
  }
  /* ferramentas sociais na nuvem: o caminho antigo só andava no
     aparelho do mestre; aqui o servidor entrega com destinatário. */
  if(typeof CLOUD==='undefined'||!CLOUD.on)return;
  if(act==='whisper-send'){
    handled();
    var toEl=document.getElementById('fx-whisper-to');
    var textEl=document.getElementById('fx-whisper-text');
    var to=toEl?toEl.value:'',text=textEl?textEl.value.trim():'';
    if(!to||!text){toast('Escolha quem recebe e escreva a mensagem.');return}
    var whisper={id:uid('sussurro'),fromId:ME.playerId,fromName:ME.name,toId:to,text:text,at:Date.now()};
    S.whispers.push(whisper);save();
    cloudRelay('whisper',{id:whisper.id,toId:to,text:text})
      .then(function(){toast('Sussurro enviado. O mestre também lê — isso é declarado na mesa.')})
      .catch(function(err){toast('Sussurro não chegou: '+err.message)});
    renderSheetBody();
    return;
  }
  if(act==='discomfort'&&!isHost()){
    handled();
    cloudRelay('discomfort',{})
      .then(function(){toast('Sinal enviado ao mestre. A autoria fica registrada só para ele.')})
      .catch(function(err){toast('Sinal não chegou: '+err.message)});
    return;
  }
  if(act==='suggest-send'&&isHost()){
    handled();
    var typeEl=document.getElementById('fx-suggest-type');
    var titleEl=document.getElementById('fx-suggest-title');
    cloudRelay('suggest',{type:typeEl?typeEl.value:'',title:(titleEl&&titleEl.value)||'Painel sugerido'})
      .then(function(){toast('Sugestão enviada — cada pessoa decide se adiciona.')})
      .catch(function(err){toast('Sugestão não chegou: '+err.message)});
    return;
  }
  if(act==='roll-reroll-ask'&&!isHost()){
    handled();
    cloudRelay('reroll-ask',{recordId:id,reason:''})
      .then(function(){toast('Pedido de nova rolagem enviado ao mestre. A tentativa original continua registrada.')})
      .catch(function(err){toast('Pedido não chegou: '+err.message)});
    return;
  }
  if(act==='note-share'){
    handled();
    if(typeof saveNoteFromEditor==='function')saveNoteFromEditor();
    var note=S.notes.filter(function(x){return x.id===id})[0];
    if(!note)return;
    var ta=document.getElementById('ne-text');
    var selected=ta&&ta.selectionStart!==ta.selectionEnd?ta.value.slice(ta.selectionStart,ta.selectionEnd):'';
    var titleInput=document.getElementById('ne-share-title');
    var toInput=document.getElementById('ne-share-to');
    var share={id:uid('compartilhada'),title:(titleInput&&titleInput.value)||note.title,
      text:selected||note.text,toName:toInput?toInput.value.trim():'',fromName:ME.name,at:Date.now()};
    cloudRelay('note-share',{share:share})
      .then(function(){
        if(!share.toName||share.toName.toLowerCase()===ME.name.toLowerCase())receiveNoteShare(share);
        S.reveals.push({id:share.id,title:share.title,toName:share.toName||'grupo',from:ME.name,at:Date.now(),delivered:true});
        save();renderSheetBody();
        toast('Trecho enviado para '+(share.toName||'o grupo')+'. O restante ficou privado.');
      })
      .catch(function(err){toast('Trecho não enviado: '+err.message+'. A nota continua privada aqui.')});
    return;
  }
},true);
document.addEventListener('input',function(e){
  if(e.target.id==='fx-spell-search'){FX_SPELLS_UI.q=e.target.value;renderSheetBody();
    var el=document.getElementById('fx-spell-search');
    if(el){el.focus();el.setSelectionRange(el.value.length,el.value.length)}}
});
document.addEventListener('change',function(e){
  if(e.target.id==='fx-spell-character'){FX_SPELLS_UI.character=e.target.value;renderSheetBody()}
  if(e.target.id==='fx-spell-kind'){FX_SPELLS_UI.kind=e.target.value;renderSheetBody()}
});

/* ---------- integração: aba, hub Mais e ajuda ---------- */
if(!TABS.some(function(t){return t[0]==='magias'}))TABS.splice(1,0,['magias','Magias e habilidades']);
if(typeof FX5_HELP!=='undefined'){
  FX5_HELP.magias={title:'Magias e habilidades',
    body:'Biblioteca por personagem, modelo em branco e exemplos genéricos editáveis. Usar posta o cartão no chat, gasta o recurso da ficha quando ligado e rola pelo registro oficial (pública, reservada ou cega). Sem saldo, nada é gasto nem rolado.'};
}
var _renderSheetBodyMagias=renderSheetBody;
renderSheetBody=function(){
  if(SHEET.open&&SHEET.tab==='magias'){
    var el=document.getElementById('fx-sheet');
    var body=document.getElementById('fx-sheet-body');
    if(el){el.dataset.tab='magias';el.className='fx-sheet fx-drawer'}
    if(body)body.innerHTML=tabMagias();
    var head=document.querySelector('#fx-sheet .fx-head h2');
    if(head)head.textContent='Magias e habilidades';
    return;
  }
  _renderSheetBodyMagias();
  if(SHEET.open&&SHEET.tab==='mais'){
    /* entrada no hub sem mexer na navegação dos outros */
    var grids=document.querySelectorAll('#fx-sheet-body .fx-hub-grid');
    var target=null;
    document.querySelectorAll('#fx-sheet-body .fx-card').forEach(function(card){
      var h=card.querySelector('h3');
      if(h&&/Meu personagem/.test(h.textContent))target=card.querySelector('.fx-hub-grid');
    });
    if(!target&&grids.length)target=grids[0];
    if(target&&!target.querySelector('[data-tab="magias"]')){
      var btn=document.createElement('button');
      btn.type='button';btn.className='fx-hub-btn';
      btn.dataset.act='open-sheet';btn.dataset.tab='magias';
      /* Frente 14: mesmo símbolo+tooltip do resto do hub */
      btn.classList.add('fx-icon-btn');
      btn.setAttribute('aria-label','Magias e habilidades — Biblioteca por personagem: usar posta o cartão no chat e gasta o recurso da ficha');
      btn.dataset.fxTip='Magias e habilidades';
      btn.dataset.fxTipDesc='Biblioteca por personagem: usar posta o cartão no chat e gasta o recurso da ficha';
      btn.innerHTML=fxIcon('magias');
      target.appendChild(btn);
    }
  }
  fxEnhanceSpellCards();
};
ensureSpells();
