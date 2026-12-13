/* a parte dos grids */
  html+='<div class="fx-card"><h3>Meus grids</h3>'+
    '<p class="fx-muted">Todos os seus grids guardados num lugar só. Toque num grid para aplicar na hora'+(host?' — vale para todo mundo.':'.')+'</p>'+
    '<div class="fx-preset-list" role="group" aria-label="Grids salvos">'+
    m.grids.map(function(gr){
      var active=gr.id===m.activeGridId;
      return '<button type="button" class="fx-preset'+(active?' active':'')+'" data-act="grid-apply-preset" data-id="'+gr.id+'" aria-pressed="'+active+'" '+(host?'':'disabled')+'>'+
        '<span class="fx-preset-swatch" style="background:'+esc(gr.color||'#fff')+';opacity:'+(gr.type==='livre'?0.15:0.35+(gr.opacity||0.4))+'"></span>'+
        '<strong>'+esc(gr.name)+'</strong>'+
        '<span class="fx-muted">'+({quadrada:'quadrado','hex-ponta':'hexagonal','hex-lado':'hexagonal',livre:'sem grade'}[gr.type]||gr.type)+' · '+gr.cols+' casas</span>'+
        (active?'<span class="fx-pill ok">em uso</span>':'')+'</button>';
    }).join('')+'</div>';
  if(host){
    html+='<div class="fx-row" style="margin-top:10px">'+
      '<button class="fx-btn small primary" data-act="grid-new">+ Novo grid</button>'+
      '<button class="fx-btn small" data-act="grid-duplicate">Duplicar este</button>'+
      (m.grids.length>1?'<button class="fx-btn small danger" data-act="grid-delete">Excluir este</button>':'')+
      '</div>';
    html+='<h3 style="margin-top:16px">Customizar “'+esc(g.name)+'”</h3>'+
    '<div class="fx-grid2">'+
      '<label class="fx-field">Nome do grid<input id="gr-name" value="'+esc(g.name)+'" data-grid-field="name"></label>'+
      '<label class="fx-field">Formato<select id="gr-type" data-grid-field="type">'+
        [['quadrada','Quadrada'],['hex-ponta','Hexagonal (ponta p/ cima)'],['hex-lado','Hexagonal (lado p/ cima)'],['livre','Livre (sem grade)']].map(function(o){
          return '<option value="'+o[0]+'"'+(g.type===o[0]?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label>'+
      '<label class="fx-field">Tamanho da casa — '+g.cols+' casas na largura<input type="range" id="gr-cols" min="4" max="60" step="1" value="'+g.cols+'" data-grid-field="cols"></label>'+
      '<label class="fx-field">Cor das linhas<input type="color" id="gr-color" value="'+esc(g.color||'#ffffff')+'" data-grid-field="color"></label>'+
      '<label class="fx-field">Espessura<input type="range" id="gr-width" min="0.5" max="4" step="0.25" value="'+g.width+'" data-grid-field="width"></label>'+
      '<label class="fx-field">Transparência<input type="range" id="gr-opacity" min="0.05" max="1" step="0.05" value="'+g.opacity+'" data-grid-field="opacity"></label>'+
      '<label class="fx-field">Traço<select id="gr-dash" data-grid-field="dash">'+
        [['solida','Sólida'],['tracejada','Tracejada'],['pontilhada','Pontilhada']].map(function(o){
          return '<option value="'+o[0]+'"'+(g.dash===o[0]?' selected':'')+'>'+o[1]+'</option>'}).join('')+'</select></label>'+
      '<label class="fx-field">Alinhar ↔ sobre a foto<input type="range" id="gr-offset-x" min="-100" max="100" step="1" value="'+Math.round((g.offsetX||0)*100)+'" data-grid-field="offsetX"></label>'+
      '<label class="fx-field">Alinhar ↕ sobre a foto<input type="range" id="gr-offset-y" min="-100" max="100" step="1" value="'+Math.round((g.offsetY||0)*100)+'" data-grid-field="offsetY"></label>'+
    '</div>'+
    '<div class="fx-row" style="margin-top:10px">'+
      '<button class="fx-chip" data-act="map-align-toggle" aria-pressed="'+MAPUI.align+'">Alinhar arrastando no mapa</button>'+
      '<button class="fx-chip" data-act="grid-toggle-field" data-field="coords" aria-pressed="'+!!g.coords+'">Coordenadas (A1, B2…)</button>'+
      '<button class="fx-chip" data-act="grid-toggle-field" data-field="snap" aria-pressed="'+!!g.snap+'">Tokens encaixam na casa</button>'+
    '</div>'+
    '<p class="fx-muted">Tudo que você muda aqui aparece na hora na tela dos jogadores. Esconder o grid não apaga nada — é só apertar o botão grande de novo.</p>';
  }
  html+='</div>';
  if(pluginOn('camadas')){
    html+='<div class="fx-card"><h3>Camada interativa</h3>'+
      '<p class="fx-muted">Uma imagem por cima do mapa — telhado, copa de árvore, tampa da masmorra. Some com um toque quando o grupo passa embaixo.</p>'+
      (host
        ?'<label class="fx-dropzone" style="padding:14px"><strong>'+(m.overlay&&m.overlay.image?'Trocar a camada':'Adicionar camada (imagem)')+'</strong>'+
         '<input type="file" id="fx-overlay-file" accept="image/png,image/jpeg,image/webp" hidden></label>'+
         (m.overlay&&m.overlay.image
           ?'<div class="fx-row" style="margin-top:10px"><button class="fx-btn primary" data-act="overlay-toggle">'+(m.overlay.visible?'Esconder camada':'Mostrar camada')+'</button>'+
            '<label class="fx-field" style="flex:1">Opacidade<input type="range" id="fx-overlay-opacity" min="0.1" max="1" step="0.05" value="'+(m.overlay.opacity==null?0.92:m.overlay.opacity)+'"></label></div>'
           :'')
        :'<p class="fx-muted">O mestre controla a camada.</p>')+
      '</div>';
  }
  if(pluginOn('notas-adesivas')&&(m.pins||[]).length){
    html+='<div class="fx-card"><h3>Notas adesivas no mapa</h3><div class="fx-list">'+
      m.pins.map(function(pin){
        return '<div class="fx-item"><div class="fx-row" style="justify-content:space-between"><span>'+esc(pin.text||'(sem texto)')+'</span>'+
        (host?'<button class="fx-btn small danger" data-act="pin-remove" data-id="'+pin.id+'">Apagar</button>':'')+'</div></div>';
      }).join('')+'</div></div>';
  }
  return html;
}

