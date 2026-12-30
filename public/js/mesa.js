/* Frontiers VTT — a mesa: mapa 2D, tokens, paredes/visão, clima, pistas, música, gavetas.
   Navegação só símbolos (nome em tooltip/hover/toque). Jogador nunca vê controle de mestre:
   o papel vem de state.me.role (servidor), nunca de escolha local. */
(function () {
  'use strict';
  var App = window.App;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = App.esc;

  var mounted = false, fitted = false;
  var view = { x: 0, y: 0, scale: 0.6 };
  var world = { w: 1600, h: 1000 };
  var mapImg = null, mapImgSrc = null;
  var tokenEls = {};           // id -> elemento
  var propEls = {};            // id -> elemento do prop
  var selectedPropId = null, propDragging = null;
  var propStyle = 'medieval';  // estilo dos props no hub
  try { propStyle = localStorage.getItem('fvtt:prop-style') === 'cartoon' ? 'cartoon' : 'medieval'; } catch (e) {}
  var selectedId = null, tapMoveId = null;
  var dragging = null;         // {id, dx, dy, lastSent}
  var activeLayer = 'tokens';  // camada de trabalho do mestre: map | tokens | secret
  var tool = 'move';           // move | wall | door | erase (só mestre)
  var draft = null;            // {x,y} primeiro ponto da parede/porta
  var sightGeometryCache = null, sightPreviewOwner = null, sightPreviewSig = null;
  var chatSeen = 0, chatInit = false, chatTo = ''; // '' = todos; id = sussurro
  var handoutsSeen = null;     // Set de ids já conhecidos (p/ pop só de pista nova)
  var secretsSeen = null;      // ids de segredos já revelados vistos (pop só na revelação)
  var musicSrc = null, ambienceSrc = null, musicMuted = false;
  var musicVolume = 0.8, ambienceVolume = 0.6; // volume é de cada pessoa
  try {
    var mv = parseFloat(localStorage.getItem('fvtt:music-volume'));
    if (isFinite(mv)) musicVolume = Math.min(1, Math.max(0, mv));
    var av = parseFloat(localStorage.getItem('fvtt:ambience-volume'));
    if (isFinite(av)) ambienceVolume = Math.min(1, Math.max(0, av));
  } catch (e) {}
  var hubSig = '';
  var snap = true, propSnap = false;
  var measureOn = false, measureShape = 'line', measureDraft = null, ruler = null;
  var selectedAreaId = null, areaDrag = null, presetArea = null; // {meters,label}
  var undoStack = [], undoing = false; // só ações próprias; rolagem/chat nunca entram
  var conditionOpen = false, conditionSig = ''; // painel de condições do token selecionado
  var hpOpen = false, hpSig = '';               // painel da barra de vida
  var lightOpen = false, lightSig = '';         // painel da luz da tocha
  var npcOpen = false, npcSig = '';             // painel da ficha rápida de NPC (mestre)
  var lightRAF = null;                          // tremular da chama (só com luz ativa)
  var pingOn = false, pingDrag = false; // apontador efêmero, rede independente da animação
  var drawOn = false, drawMode = 'pencil', drawColor = null; // desenho/texto
  var fogOn = false, fogMode = 'reveal', fogBrush = 38, fogDraft = null, fogCursor = null;
  var fogShape = 'brush', fogPreview = false, fogManualCanvas = null, fogPaintBase = null, fogPaintKey = null;
  var fogQueue = [], fogAck = [], fogSaving = false, fogRetry = null, fogRoomKey = '', fogBackoff = 500;
  var fogRedraw = null, fogRedrawFull = false, fogOpacity = 55, fogGuideCanvas = null;
  var fogPrepareName = '', fogReshape = null, fogRegionBusy = false, fogRegionSig = '';
  try { var alphaFog = parseInt(localStorage.getItem('fvtt:fog-opacity'), 10);
    if (Number.isFinite(alphaFog)) fogOpacity = Math.max(5, Math.min(95, alphaFog));
    var savedBrush = parseInt(localStorage.getItem('fvtt:fog-brush'),10);
    if (Number.isFinite(savedBrush)) fogBrush = Math.max(2, Math.min(512,savedBrush)); } catch (_) {}

  var drawDraft = null, textDrag = null, erasing = false, textPoint = null;
  var pingEls = Object.create(null); // authorId -> marcador
  var pingFrame = null, pingPending = null, pingVisual = null, pingTimer = null, pingFlight = null, pingLast = -Infinity;
  var PING_GAP = 250, PING_LINGER = 2600; // servidor aceita a cada 200 ms; 4 envios/s, desenho a cada frame
  try {
    var savedSnap = localStorage.getItem('fvtt:snap');
    snap = savedSnap !== '0';
    var savedPropSnap = localStorage.getItem('fvtt:prop-snap');
    propSnap = savedPropSnap === null ? savedSnap === '1' : savedPropSnap === '1';
    if (savedPropSnap === null) localStorage.setItem('fvtt:prop-snap',propSnap ? '1' : '0');
  } catch (e) {}
  var followMaster = false, hubSearch = '', hubGroup = '', hubRole = 'player';
  var breathing = true; // preferência da pessoa (Mais > Mesa); padrão ligado, bem sutil
  try { breathing = localStorage.getItem('fvtt:breathing') !== '0'; } catch (e) {}
  var weatherOn = true; // clima na tela é de cada pessoa (Mais > Mesa)
  try { weatherOn = localStorage.getItem('fvtt:weather') !== '0'; } catch (e) {}

  function S() { return App.state() || {}; }
  function me() { return App.me() || {}; }
  function isMaster() { return App.isMaster(); }
  function isSpectator() { var r = me().role; return r === 'espectador' || r === 'spectator' || r === 'viewer'; }
  function members() { return S().members || []; }
  function memberName(id) {
    var m = members().filter(function (x) { return x.id === id; })[0];
    return m ? m.name : null;
  }
  function roleLabel(r) {
    return { mestre: 'mestre', master: 'mestre', host: 'mestre', gm: 'mestre', jogador: 'jogador', player: 'jogador', espectador: 'espectador',
             spectator: 'espectador', viewer: 'espectador' }[r] || r || 'jogador';
  }
  function grid() {
    var g = (S().map && S().map.grid) || {};
    return { size: g.size || 64, offsetX: g.offsetX || 0, offsetY: g.offsetY || 0,
             visible: g.visible !== false,
             metersPerCell: (g.metersPerCell > 0 ? +g.metersPerCell : 1.5),
             diagonal: g.diagonal === 'one-cell' ? 'one-cell' : 'euclidean' };
  }
  function tokenSize(t) {
    var s = t.size || 64;
    return s <= 4 ? s * grid().size : s; // tamanho em casas ou em px do mundo
  }
  function canMove(t) {
    if (isSpectator()) return false;
    return !!t && (isMaster() || t.ownerId === me().id);
  }
  /* condições: só dono e mestre mexem (servidor valida igual) */
  function canCondition(t) {
    return !!t && !isSpectator() && (isMaster() || t.ownerId === me().id);
  }
  function conditionsOf(t) {
    return (t && Array.isArray(t.conditions) ? t.conditions : [])
      .filter(function (c) { return c && c.id && c.nome && (c.icone || c.emoji); });
  }
  /* vida: mesmo dono/mestre das condições (servidor valida igual) */
  function canHp(t) { return canCondition(t); }
  function hpOf(t) {
    var h = t && t.hp;
    if (!h || !(h.max > 0)) return null;
    return { current: Math.max(0, Math.min(+h.current || 0, +h.max)),
             max: +h.max, visible: h.visible !== false };
  }
  /* luz da tocha: mesmo dono/mestre das condições (servidor valida igual) */
  function canLight(t) { return canCondition(t); }
  function lightOf(t) {
    var l = t && t.light;
    if (!l || typeof l !== 'object') return null;
    var radius = Math.round(+l.radius);
    if (!(radius >= 1 && radius <= 20)) radius = 4;
    var rangeM = +l.rangeM;
    if (!(rangeM >= 1 && rangeM <= 60)) rangeM = radius * grid().metersPerCell;
    var angle = Math.round(+l.angle);
    if (!(angle >= 15 && angle <= 360)) angle = 360;
    var direction = ((Math.round(+l.direction || 0) % 360) + 360) % 360;
    return { on: l.on !== false, radius: radius, rangeM: rangeM, angle: angle,
      direction: direction,
      edge: l.edge === 'pontilhada' ? 'pontilhada' : 'suave',
      kind: ['tocha', 'lanterna', 'sol', 'magica'].indexOf(l.kind) >= 0 ? l.kind : 'tocha' };
  }
  function alcanceLuz(luz) { // mundo (px): metros -> casas -> px
    return luz.rangeM / grid().metersPerCell * grid().size;
  }
  function caminhoCone(ctx, cx, cy, raioTela, luz) {
    if (!luz || luz.angle >= 360) { ctx.arc(cx, cy, raioTela, 0, 7); return; }
    var dir = (luz.direction - 90) * Math.PI / 180;
    var metade = luz.angle * Math.PI / 360;
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, raioTela, dir - metade, dir + metade);
    ctx.closePath();
  }
  /* ficha ligada tem barra "Vida"? então token e ficha são o mesmo número */
  function sheetLife(t) {
    var ownerId = t && (t.sheetId || t.ownerId);
    var sheet = ownerId && S().sheets ? S().sheets[ownerId] : null;
    var blocos = sheet ? (sheet.blocos || sheet.blocks || []) : [];
    return blocos.some(function (b) {
      return b && (b.tipo === 'barra' || b.type === 'bar' || !b.tipo) &&
        ['vida', 'hp', 'pv', 'pontos de vida'].indexOf(
          String(b.nome || b.name || b.label || '').normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()) >= 0;
    });
  }

  /* ================= voltar (Ctrl+Z): só a última ação própria ================= */
  function registrarDesfazer(rotulo, desfazer, grupo) {
    if (undoing) return;
    undoStack.push({ rotulo: rotulo, desfazer: desfazer, grupo: grupo });
    if (undoStack.length > 40) undoStack.shift();
    atualizarUndo();
  }
  function atualizarUndo() {
    var btn = $('#undo-btn'); if (!btn) return;
    btn.disabled = !undoStack.length;
    btn.setAttribute('data-label', undoStack.length
      ? 'Voltar: ' + undoStack[undoStack.length - 1].rotulo + ' (Ctrl+Z)' : 'Voltar (Ctrl+Z)');
    btn.setAttribute('aria-label', btn.getAttribute('data-label'));
    atualizarUndoNevoa();
  }
  async function voltar() {
    if (undoing) return;
    var pending=undoStack[undoStack.length-1];
    if(pending&&pending.grupo==='fog'&&(fogPreview||fogSaving||fogTogglePending||fogRegionBusy||fogDraft||fogQueue.length)){App.toast(fogText('Termine ou cancele a edição da névoa primeiro.','Finish or cancel the fog edit first.'));return;}
    var item = undoStack.pop(); atualizarUndo();
    if (!item) { App.toast('Nada pra voltar.'); return; }
    undoing = true; atualizarUndo();
    try { await item.desfazer(); App.toast('Voltou: ' + item.rotulo + '.'); }
    catch (e) {
      undoStack.push(item); atualizarUndo();
      App.toast('Não consegui voltar isso agora.');
    } finally { undoing = false; atualizarUndo(); }
  }
  function snapshotToken(t) { return t ? JSON.parse(JSON.stringify(t)) : null; }

  /* ================= normalização paredes/portas ================= */
  function seg(w) {
    if (!w) return null;
    if (Array.isArray(w)) return { x1: +w[0], y1: +w[1], x2: +w[2], y2: +w[3] };
    if (w.a && w.b) return { x1: +w.a.x, y1: +w.a.y, x2: +w.b.x, y2: +w.b.y };
    if (w.x1 != null) return { x1: +w.x1, y1: +w.y1, x2: +w.x2, y2: +w.y2 };
    if (w.x != null && w.x2 != null) return { x1: +w.x, y1: +w.y, x2: +w.x2, y2: +w.y2 };
    return null;
  }
  function walls() { return (S().walls || []).map(seg).filter(Boolean); }
  function doors() {
    return (S().doors || []).map(function (d) {
      var s = seg(d);
      if (!s && d.x != null) s = { x1: +d.x - 32, y1: +d.y, x2: +d.x + 32, y2: +d.y };
      return s ? Object.assign({}, d, s) : null;
    }).filter(Boolean);
  }
  function visionOn() {
    if (S().vision != null) return !!S().vision;
    return (S().walls || []).length > 0 || (S().doors || []).length > 0;
  }
  function sightGeometry() {
    var st = S();
    if (sightGeometryCache && st.walls === sightGeometryCache.w && st.doors === sightGeometryCache.d)
      return sightGeometryCache;
    var ds = doors();
    var pieces = walls().flatMap(function (w) {
      var dx = w.x2 - w.x1, dy = w.y2 - w.y1, len = Math.hypot(dx, dy);
      if (!len) return [];
      var cuts = [];
      ds.forEach(function (d) {
        function off(x, y) { return Math.abs((x - w.x1) * dy - (y - w.y1) * dx) / len; }
        // Recorta só portas alinhadas, nunca as que apenas cruzam a parede.
        if (off(d.x1, d.y1) > 1 || off(d.x2, d.y2) > 1) return;
        function project(x, y) { return ((x - w.x1) * dx + (y - w.y1) * dy) / (len * len); }
        var a = project(d.x1, d.y1), b = project(d.x2, d.y2);
        var l = Math.max(0, Math.min(a, b)), h = Math.min(1, Math.max(a, b));
        if (l < h) cuts.push([l, h]);
      });
      if (!cuts.length) return [w];
      cuts.sort(function (a, b) { return a[0] - b[0]; });
      function part(a, b) { return {x1:w.x1+dx*a,y1:w.y1+dy*a,x2:w.x1+dx*b,y2:w.y1+dy*b}; }
      var from = 0, out = [];
      cuts.forEach(function (cut) {
        if (cut[0] > from) out.push(part(from, cut[0]));
        from = Math.max(from, cut[1]);
      });
      if (from < 1) out.push(part(from, 1));
      return out;
    });
    return sightGeometryCache = { w:st.walls, d:st.doors, walls:pieces,
      blockers:pieces.concat(ds.filter(function (d) { return !d.open; })) };
  }
  function tokenPublicoVisao(t) { return t.layer !== 'secreta' && t.layer !== 'secret'; }
  function sightParty() {
    return members().filter(function (m) { return ['jogador','player'].indexOf(m.role) >= 0; });
  }
  function sightRangeOf(t) {
    var m = t && t.sightRangeM;
    return typeof m === 'number' && m >= 1.5 && m <= 60 ? m : null;
  }

  /* ================= vista (pan/zoom) =================
     Suavizacao: pan/pinca/zoom coalescem em 1 applyView por frame (rAF),
     token/prop/ping se movem por transform (sem layout) e movimento
     remoto interpola entre os ecos do servidor (~160ms) em vez de pular. */
  var viewRAF = null, fogLightRAF = null, animRAF = null, lastAreaScale = null;
  function scheduleView() {
    if (viewRAF) return;
    viewRAF = requestAnimationFrame(function () { viewRAF = null; applyView(); });
  }
  function scheduleFogLight() {
    if (fogLightRAF) return;
    fogLightRAF = requestAnimationFrame(function () {
      fogLightRAF = null; drawFog(); drawLight();
    });
  }
  function placeEl(el, x, y) {
    el._pos = { x: x, y: y };
    el.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%)';
  }
  function animateElTo(el, x, y) {
    var atual = el._pos;
    if (!atual || reducedMotion() ||
        Math.hypot(x - atual.x, y - atual.y) > 1500 ||
        Math.hypot(x - atual.x, y - atual.y) < 0.5) {
      el._anim = null; placeEl(el, x, y); return;
    }
    if (el._anim && el._anim.para.x === x && el._anim.para.y === y) return;
    el._anim = { de: { x: atual.x, y: atual.y }, para: { x: x, y: y },
      inicio: performance.now(), dur: 190 };
    if (!animRAF) animRAF = requestAnimationFrame(passoAnimacao);
  }
  function passoAnimacao(agora) {
    animRAF = null;
    var ativo = false, tokenMexeu = false;
    [tokenEls, propEls].forEach(function (mapa, indice) {
      Object.keys(mapa).forEach(function (id) {
        var el = mapa[id], a = el._anim;
        if (!a) return;
        var k = Math.min(1, (agora - a.inicio) / a.dur);
        var e = 1 - Math.pow(1 - k, 3); // easeOutCubic
        placeEl(el, a.de.x + (a.para.x - a.de.x) * e,
          a.de.y + (a.para.y - a.de.y) * e);
        if (indice === 0) tokenMexeu = true;
        if (k < 1) ativo = true; else el._anim = null;
      });
    });
    if (tokenMexeu) {
      drawFog();
      // Lights without cosmetic flicker have no autonomous rAF to follow tokens.
      if (!lightRAF) drawLight();
    }
    if (ativo) animRAF = requestAnimationFrame(passoAnimacao);
  }
  function posExibida(t) {
    if (dragging && dragging.id === t.id) return { x: dragging.x, y: dragging.y };
    var el = tokenEls[t.id];
    return el && el._pos ? el._pos : { x: t.x, y: t.y };
  }
  var cameraTimer = 0, lastMasterCamera = null;
  function fitScale(r) { return Math.min(r.width / world.w, r.height / world.h) * .98; }
  function shareCamera() {
    clearTimeout(cameraTimer);
    if (!isMaster()) return Promise.resolve();
    var r = $('#stage').getBoundingClientRect(), base = fitScale(r);
    if (!base) return Promise.resolve();
    return App.api('camera.share', { x: view.x, y: view.y, scale: view.scale,
      centerX: (r.width / 2 - view.x) / view.scale,
      centerY: (r.height / 2 - view.y) / view.scale,
      relativeZoom: view.scale / base });
  }
  function applyMasterCamera(cam) {
    if (!cam || !followMaster || isMaster() || dragging || propDragging ||
        areaDrag || drawDraft || measureDraft || textDrag) return;
    var r = $('#stage').getBoundingClientRect(), base = fitScale(r);
    if (!base) return;
    if ([cam.centerX, cam.centerY, cam.relativeZoom].every(Number.isFinite)) {
      view.scale = Math.max(.06, Math.min(3.5, base * cam.relativeZoom));
      view.x = r.width / 2 - cam.centerX * view.scale;
      view.y = r.height / 2 - cam.centerY * view.scale;
    } else {
      view.x = cam.x; view.y = cam.y; view.scale = cam.scale;
    }
    scheduleView();
  }
  function applyView() {
    if (isMaster() && App && App.api) {
      clearTimeout(cameraTimer);
      cameraTimer = setTimeout(function () { shareCamera().catch(function () {}); }, 350);
    }
    $('#world').style.transform =
      'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.scale + ')';
    drawFog();
    drawLight();
    renderCompass();
    // Pan translates the existing world SVG. Its labels only need resizing on zoom.
    if (lastAreaScale !== view.scale) {
      lastAreaScale = view.scale;
      $('#ping-layer')?.style.setProperty('--ping-inverse', String(1 / view.scale));
      renderAreas();
    }
  }
  function fitView(usePortrait) {
    if (viewRAF) { cancelAnimationFrame(viewRAF); viewRAF = null; }
    var stage = $('#stage'), r = stage.getBoundingClientRect();
    if (!r.width) return;
    view.scale = fitScale(r);
    var box = {left:0, top:0, width:r.width, height:r.height};
    // On portrait, frame the playable area between the real header and footer.
    // Keep the original world dimensions and uniform transform for grid, tokens,
    // fog and synced camera. A blank grid fills the play area; an imported
    // drawing opens in full so neither edge of the scene is cut off.
    if (usePortrait === true && window.matchMedia('(max-width:680px) and (orientation:portrait)').matches) {
      var top = $('#table-top').getBoundingClientRect(), bottom = $('#main-nav').getBoundingClientRect();
      box.top = Math.max(0, Math.min(r.height, top.bottom - r.top));
      var floor = bottom.height ? Math.min(r.height,bottom.top-r.top) : r.height;
      box.height = Math.max(1, floor-box.top);
      if (box.height > r.height*.25) {
        view.scale = mapImg
          ? Math.min(3.5,Math.min(box.width/world.w,box.height/world.h)*.98)
          : Math.max(view.scale, Math.min(3.5, Math.max(box.width/world.w,box.height/world.h)));
      } else {box.top=0;box.height=r.height;}
    }
    view.x = box.left + (box.width - world.w * view.scale) / 2;
    view.y = box.top + (box.height - world.h * view.scale) / 2;
    applyView();
  }
  function zoomAt(cx, cy, factor) {
    var next = Math.max(0.06, Math.min(3.5, view.scale * factor));
    var k = next / view.scale;
    view.x = cx - (cx - view.x) * k;
    view.y = cy - (cy - view.y) * k;
    view.scale = next;
    scheduleView();
  }
  function screenToWorld(cx, cy) {
    var r = $('#stage').getBoundingClientRect();
    return { x: (cx - r.left - view.x) / view.scale, y: (cy - r.top - view.y) / view.scale };
  }
  function centerWorld() {
    var r = $('#stage').getBoundingClientRect();
    return screenToWorld(r.left + r.width / 2, r.top + r.height / 2);
  }

  /* ================= mapa (canvas do mundo) ================= */
  function ensureMapImage() {
    var src = (S().map && S().map.image) || null;
    if (src === mapImgSrc) return;
    mapImgSrc = src || null; mapImg = null;
    fitted = false;
    if (!src) { sizeWorld(1600, 1000); drawMap(); return; }
    var img = new Image();
    img.onload = function () {
      if (src !== mapImgSrc) return;
      mapImg = img;
      sizeWorld(img.naturalWidth || 1600, img.naturalHeight || 1000);
      drawMap();
      renderEmptyMap();
      if (!fitted) { fitted = true; fitView(true); }
    };
    img.onerror = function () {
      if (src !== mapImgSrc) return;
      App.toast('O mapa não carregou. Confira a imagem.');
      sizeWorld(1600, 1000); drawMap(); fitView(true);
    };
    img.src = src;
  }
  function sizeWorld(w, h) {
    var canvas = $('#map-canvas');
    if (world.w === w && world.h === h && canvas.width === w && canvas.height === h) return;
    world = { w: w, h: h };
    var c = $('#map-canvas');
    c.width = w; c.height = h; c.style.width = w + 'px'; c.style.height = h + 'px';
    $('#world').style.width = w + 'px'; $('#world').style.height = h + 'px';
    var svg = $('#area-layer');
    if (svg) { svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      svg.style.width = w + 'px'; svg.style.height = h + 'px'; }
    var dsvg = $('#draw-layer');
    if (dsvg) { dsvg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      dsvg.style.width = w + 'px'; dsvg.style.height = h + 'px'; }
  }
  var mapSig = '';
  function drawMap() {
    var c = $('#map-canvas'); sizeWorld(world.w, world.h);
    var sigMapa = [mapImgSrc || '', !!mapImg, world.w, world.h,
      JSON.stringify(grid()), JSON.stringify(S().walls || []),
      JSON.stringify(S().doors || []), JSON.stringify(draft || null),
      (S().tokens || []).length, (S().props || []).length,
      Math.round(view.scale * 20)].join('|');
    if (sigMapa === mapSig) return;
    mapSig = sigMapa;
    var ctx = c.getContext('2d'), g = grid();
    ctx.clearRect(0, 0, world.w, world.h);
    if (mapImg) ctx.drawImage(mapImg, 0, 0, world.w, world.h);
    else {
      // O cenário cósmico está no palco, não no canvas: a grade vazia deixa
      // passar o fundo leve e mantém todas as coordenadas do mundo intactas.
      ctx.save();
      ctx.strokeStyle='#ccae7fb3';ctx.lineWidth=1.35;ctx.lineCap='square';ctx.beginPath();
      var pad=9,l=30;
      [[pad,pad,1,1],[world.w-pad,pad,-1,1],[pad,world.h-pad,1,-1],[world.w-pad,world.h-pad,-1,-1]].forEach(function(v){
        ctx.moveTo(v[0]+v[2]*l,v[1]);ctx.lineTo(v[0],v[1]);ctx.lineTo(v[0],v[1]+v[3]*l);
      });
      ctx.stroke();ctx.restore();
    }
    if (g.visible && g.size >= 8) {
      ctx.strokeStyle = mapImg?'rgba(238,243,236,.20)':'rgba(215,229,249,.32)'; ctx.lineWidth = 1 / Math.max(view.scale, .35);
      ctx.beginPath();
      for (var gx = g.offsetX % g.size; gx <= world.w; gx += g.size) { ctx.moveTo(gx, 0); ctx.lineTo(gx, world.h); }
      for (var gy = g.offsetY % g.size; gy <= world.h; gy += g.size) { ctx.moveTo(0, gy); ctx.lineTo(world.w, gy); }
      ctx.stroke();
    }
    // paredes
    ctx.lineCap = 'round';
    sightGeometry().walls.forEach(function (w) {
      ctx.strokeStyle = 'rgba(8,10,14,.9)'; ctx.lineWidth = 11;
      ctx.beginPath(); ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke();
      ctx.strokeStyle = '#c98a4b'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke();
    });
    doors().forEach(function (d) {
      ctx.strokeStyle = d.open ? 'rgba(127,201,127,.85)' : '#e6b07a';
      ctx.lineWidth = 7; ctx.setLineDash(d.open ? [10, 8] : []);
      ctx.beginPath(); ctx.moveTo(d.x1, d.y1); ctx.lineTo(d.x2, d.y2); ctx.stroke();
      ctx.setLineDash([]);
    });
    if (draft) {
      ctx.fillStyle = '#a68bff';
      ctx.beginPath(); ctx.arc(draft.x, draft.y, 9, 0, 7); ctx.fill();
      if (draft.hover) {
        ctx.strokeStyle = 'rgba(166,139,255,.85)'; ctx.lineWidth = 5; ctx.setLineDash([12, 8]);
        ctx.beginPath(); ctx.moveTo(draft.x, draft.y); ctx.lineTo(draft.hover.x, draft.hover.y); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }
  function renderEmptyMap() {
    var empty = $('#empty-map'), st = S();
    empty.hidden = !!(mapImg || (st.map && st.map.blank === true) ||
      (st.tokens || []).length || (st.props || []).length);
    if (!empty.hidden) $('#empty-map-text').textContent = isMaster()
      ? UI('Por onde quer começar?')
      : UI('O mestre ainda está montando o mapa…');
    $('#empty-map-actions').hidden = empty.hidden || !isMaster();
  }

  /* ================= névoa / visão dinâmica (raycast leve) ================= */
  function rayHit(ox, oy, dx, dy, segs, maxDist) {
    var best = maxDist;
    for (var i = 0; i < segs.length; i++) {
      var s = segs[i], ex = s.x2 - s.x1, ey = s.y2 - s.y1;
      var den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      var t = ((s.x1 - ox) * ey - (s.y1 - oy) * ex) / den;
      var u = ((s.x1 - ox) * dy - (s.y1 - oy) * dx) / den;
      if (t > 0.01 && t < best && u >= 0 && u <= 1) best = t;
    }
    return best;
  }
  // World geometry does not change when the camera moves. Invalidate on
  // walls/doors changes (sightGeometry supplies a new blockers array), and
  // key by exact origin and range so this never reuses a stale sight mask.
  var visibilityCacheWalls = null, visibilityCache = new Map();
  function cachedVisibilityPolygon(o, segs, radius) {
    if (segs !== visibilityCacheWalls) { visibilityCacheWalls = segs; visibilityCache.clear(); }
    var key = o.x + ':' + o.y + ':' + radius;
    var cached = visibilityCache.get(key);
    if (cached) return cached;
    var poly = visibilityPolygon(o, segs, radius);
    if (visibilityCache.size >= 160) visibilityCache.delete(visibilityCache.keys().next().value);
    visibilityCache.set(key, poly);
    return poly;
  }
  function visibilityPolygon(o, segs, radius) {
    var angles = [];
    segs = segs.filter(function (s) {
      return o.x + radius >= Math.min(s.x1, s.x2) && o.x - radius <= Math.max(s.x1, s.x2) &&
        o.y + radius >= Math.min(s.y1, s.y2) && o.y - radius <= Math.max(s.y1, s.y2);
    });
    segs.forEach(function (s) {
      [[s.x1, s.y1], [s.x2, s.y2]].forEach(function (p) {
        var a = Math.atan2(p[1] - o.y, p[0] - o.x);
        angles.push(a - 0.0008, a, a + 0.0008);
      });
    });
    for (var i = 0; i < 72; i++) angles.push((i / 72) * Math.PI * 2);
    angles.sort(function (a, b) { return a - b; });
    return angles.map(function (a) {
      var d = rayHit(o.x, o.y, Math.cos(a), Math.sin(a), segs, radius);
      return { x: o.x + Math.cos(a) * d, y: o.y + Math.sin(a) * d };
    });
  }
  function nevoaManual() { return S().fog || { on: false, cells: [] }; }
  function fogText(pt, en) { return window.FrontiersIdioma?.lang?.() === 'en' ? en : pt; }
  function fogLabel(id, pt, en) {
    var el = $(id); if (el) { var value=fogText(pt,en); if(el.textContent!==value)el.textContent=value; }
  }
  function atualizarUndoNevoa() {
    var b = $('#fog-undo'); if (!b) return;
    var top = undoStack[undoStack.length - 1];
    b.disabled = !fogOn || !isMaster() || fogPreview || undoing || fogSaving ||
      fogRegionBusy || fogTogglePending || fogDraft || fogQueue.length > 0 || !top || top.grupo !== 'fog';
    b.title = b.disabled ? fogText('Só desfaz o último traço confirmado da névoa.',
      'Only the last confirmed fog stroke can be undone here.') :
      fogText('Desfazer último traço da névoa (Ctrl+Z)', 'Undo last fog stroke (Ctrl+Z)');
  }
  function fogPanelBuild() {
    var panel = $('#fog-tools'); if (!panel || panel.dataset.qol) return;
    panel.dataset.qol = '1';
    var el = function (tag, id, cls) {
      var n = document.createElement(tag); if (id) n.id=id; if (cls) n.className=cls; return n;
    };
    var button = function(id) { var b=el('button', id, 'btn fog-qol-btn'); b.type='button'; return b; };
    var action = function(b,id) {
      b.classList.add('fog-qol-action'); var label=el('span',id,'fog-qol-label'); b.append(label); return b;
    };
    var header=el('div',null,'fog-qol-header'), identity=el('div',null,'fog-qol-title');
    identity.append(el('span', 'fog-kicker','fog-qol-kicker'),el('strong','fog-title'));
    var compact=button('fog-compact');
    compact.classList.add('fog-compact-button');compact.setAttribute('aria-pressed','false');
    compact.addEventListener('click',function(){
      if(!isMaster()||!fogOn)return;
      var folded=panel.classList.toggle('fog-compact');
      compact.setAttribute('aria-pressed',String(folded));refreshFogTools();
    });
    header.append(identity, action($('#fog-preview'),'fog-preview-copy'),compact,$('#fog-close'));
    var primary=el('div',null,'fog-qol-primary'), modes=el('div',null,'fog-qol-modes');
    modes.setAttribute('role','group'); modes.id='fog-mode-group';
    modes.append(action($('[data-fog-mode="reveal"]'),'fog-reveal-copy'),
      action($('[data-fog-mode="hide"]'),'fog-hide-copy'));
    var shape=el('label',null,'fog-qol-shape');
    shape.append(el('span','fog-shape-copy'),$('#fog-shape'));
    primary.append(modes,shape);
    var settings=el('div',null,'fog-qol-settings'), sizes=$('#fog-size-box');
    var head=el('span',null,'fog-qol-size-head');
    head.append(el('span','fog-size-copy'),$('#fog-radius'));
    var slider=$('#fog-size');var sizeWrap=el('div','fog-size-box','fog-setting');sizes.replaceWith(sizeWrap);sizes=sizeWrap;
    sizes.append(head,slider);
    var presets=el('div','fog-presets','fog-qol-presets');presets.setAttribute('role','group');presets.setAttribute('aria-label','Tamanhos rápidos');
    [.5,1,3].forEach(function(n,i) {
      var b=button('fog-brush-'+i); b.dataset.brushDiameter=n;
      b.setAttribute('aria-pressed','false');
      b.addEventListener('click',function(){
        if(!fogPreview&&isMaster()&&fogOn) ajustarPincelNevoa(grid().size*n*.5);
      });
      presets.append(b);
    });
    sizes.append(presets); settings.append(sizes,$('#fog-opacity').closest('label'));
    var tools=el('div',null,'fog-qol-tools');
    var undo=button('fog-undo'), cancel=button('fog-cancel-draft'), back=button('fog-back-vertex');
    undo.addEventListener('click',function(){if(!undo.disabled) voltar();});
    cancel.addEventListener('click',function(){if(!isMaster()||fogPreview)return;cancelarPreparoNevoa();cancelarRascunhoNevoa();});
    back.addEventListener('click',function(){
      if(!isMaster()||fogPreview||!fogDraft||fogDraft.kind!=='polygon')return;
      fogDraft.points.pop(); if(!fogDraft.points.length)fogDraft=null; refreshFogTools(); drawFog();
    });
    tools.append(action($('#fog-toggle'),'fog-toggle-copy'),undo,action($('#fog-finish'),'fog-finish-copy'),back,cancel,$('#fog-regions-btn'));
    var advanced=el('details','fog-advanced','fog-qol-advanced'), summary=el('summary','fog-advanced-copy');
    advanced.append(summary,el('small','fog-clear-help'),action($('#fog-clear'),'fog-clear-copy'));
    panel.replaceChildren(header,el('div','fog-qol-status','fog-qol-status'),primary,settings,tools,
      $('#fog-sight-viewer'),$('#fog-regions'),$('#fog-sync'),$('#fog-hint'),advanced);
    // #fog-layer-state is created at refresh. The viewer and sync status
    // remain in this same toolbar, never in the player's controls.
    window.addEventListener('frontiers:language', function(){if(fogOn)refreshFogTools();});
    ajustarPincelNevoa(fogBrush);
  }
  function mascaraNevoaCanvas(canvas, r, dpr) {
    var w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    return ctx;
  }
  function pintarTraçoVetorial(ctx, op) {
    var p = op.points;
    if (!p.length) return;
    var x = function (a) { return view.x + a[0] * view.scale; };
    var y = function (a) { return view.y + a[1] * view.scale; };
    ctx.globalCompositeOperation = op.mode === 'hide' ? 'source-over' : 'destination-out';
    ctx.fillStyle = 'rgb(7,4,18)'; ctx.strokeStyle = ctx.fillStyle;
    ctx.beginPath();
    if (op.kind === 'brush') {
      var raio = op.radius * view.scale;
      if (p.length === 1) { ctx.arc(x(p[0]), y(p[0]), raio, 0, Math.PI * 2); ctx.fill(); }
      else {
        ctx.lineWidth = raio * 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.moveTo(x(p[0]), y(p[0]));
        for (var i = 1; i < p.length; i++) ctx.lineTo(x(p[i]), y(p[i]));
        ctx.stroke();
      }
    } else if (p.length > 1) {
      if (op.kind === 'rect') ctx.rect(x(p[0]), y(p[0]), x(p[1]) - x(p[0]), y(p[1]) - y(p[0]));
      else if (op.kind === 'circle') {
        var r = Math.hypot(x(p[1]) - x(p[0]), y(p[1]) - y(p[0]));
        if (r > 0) ctx.arc(x(p[0]), y(p[0]), r, 0, Math.PI * 2);
      } else if (op.kind === 'polygon' && p.length >= 3) {
        ctx.moveTo(x(p[0]), y(p[0]));
        for (var j = 1; j < p.length; j++) ctx.lineTo(x(p[j]), y(p[j]));
        ctx.closePath();
      }
      ctx.fill('evenodd');
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  function desenharNevoaManual(ctx, r) {
    var fog = nevoaManual(), dpr = ctx.getTransform().a || 1;
    var showDraft = isMaster() && !fogPreview && fogOn;
    var savedIds = new Set((fog.ops || []).map(function (op) { return op.id; }));
    var local = showDraft ? fogAck.concat(fogQueue).flatMap(function (batch) { return batch.ops; })
      .filter(function (op) { return !savedIds.has(op.id); }) : [];
    if (showDraft && fogDraft && fogDraft.points.length && !fogPrepareName) local.push(fogDraft);
    if (!fog.on && !local.some(function (op) { return op.mode === 'reveal'; })) return;
    if (!fogPaintBase) fogPaintBase = document.createElement('canvas');
    var key = [fog, view.x, view.y, view.scale, grid().size, dpr, r.width, r.height];
    if (!fogPaintKey || key.some(function (v, i) { return v !== fogPaintKey[i]; })) {
      var base = mascaraNevoaCanvas(fogPaintBase, r, dpr);
      base.clearRect(0, 0, r.width, r.height);
      base.fillStyle = 'rgb(7,4,18)'; base.fillRect(0, 0, r.width, r.height);
      // Campanhas antigas preservam exatamente as casas descobertas.
      var step = grid().size * view.scale, half = step / 2;
      base.globalCompositeOperation = 'destination-out'; base.fillStyle = '#000';
      base.beginPath();
      (fog.cells || []).forEach(function (cell) {
        var x = view.x + cell[0] * view.scale, y = view.y + cell[1] * view.scale;
        if (x + half < 0 || x - half > r.width || y + half < 0 || y - half > r.height) return;
        var l = Math.round((x - half) * dpr) / dpr, t = Math.round((y - half) * dpr) / dpr;
        base.rect(l, t, Math.round((x + half) * dpr) / dpr - l, Math.round((y + half) * dpr) / dpr - t);
      });
      base.fill(); base.globalCompositeOperation = 'source-over';
      (fog.ops || []).forEach(function (op) { pintarTraçoVetorial(base, op); });
      fogPaintKey = key;
    }
    var pixels = fogPaintBase;
    if (local.length) {
      if (!fogManualCanvas) fogManualCanvas = document.createElement('canvas');
      var preview = mascaraNevoaCanvas(fogManualCanvas, r, dpr);
      preview.clearRect(0, 0, r.width, r.height);
      preview.drawImage(fogPaintBase, 0, 0, r.width, r.height);
      local.forEach(function (op) { pintarTraçoVetorial(preview, op); });
      pixels = fogManualCanvas;
    }
    ctx.save();
    ctx.globalAlpha = isMaster() && !fogPreview ? fogOpacity / 100 : 1;
    ctx.drawImage(pixels, 0, 0, r.width, r.height);
    ctx.restore();
  }
  function mudarFormaNevoa(kind) {
    fogShape = kind;
    var shape = $('#fog-shape'); if (shape) shape.value = kind;
    cancelarRascunhoNevoa();
  }
  function refreshRegioesNevoa() {
    var box = $('#fog-region-list'), panel = $('#fog-regions'); if (!box || !panel) return;
    var visible = isMaster() && fogOn && !fogPreview;
    var btn = $('#fog-regions-btn'); btn.disabled = !visible;
    if (!visible) { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
    $('#fog-region-armed').hidden = !fogPrepareName;
    if (fogPrepareName) $('#fog-region-armed-name').textContent = (fogReshape ? 'Redesenhando: ' : 'Desenhando: ') + fogPrepareName;
    if (panel.hidden) return;
    var fog = nevoaManual(), regions = fog.regions || [], modes = new Map((fog.ops || [])
      .filter(function (op) { return op.id.indexOf('fog-region-') === 0; })
      .map(function (op) { return [op.id.slice(11), op.mode]; }));
    var busy = fogRegionBusy || fogSaving || fogTogglePending || undoing || fogQueue.length > 0;
    var sig = JSON.stringify([regions, Array.from(modes), fog.on, busy]);
    if (sig === fogRegionSig) return;
    fogRegionSig = sig;
    var focus = box.contains(document.activeElement) && document.activeElement.dataset.regionKey;
    box.replaceChildren();
    if (!regions.length) {
      var empty = document.createElement('p'); empty.className = 'muted'; empty.textContent = 'Nenhuma área preparada.';
      box.append(empty);
    }
    var create = function (li, region, action, label, title, disabled) {
      var b = document.createElement('button');
      b.className = 'btn'; b.type = 'button'; b.textContent = label; b.title = title;
      b.dataset.regionId = region.id; b.dataset.regionAction = action;
      b.dataset.regionKey = region.id + ':' + action;
      b.setAttribute('aria-label', title + ' ' + region.name);
      if (disabled) b.disabled = true;
      li.append(b);
      if (focus === b.dataset.regionKey && !disabled) b.focus({ preventScroll: true });
    };
    regions.forEach(function (r) {
      var li = document.createElement('li'), name = document.createElement('span'), status = document.createElement('small');
      var mode = fog.on ? modes.get(r.id) : null;
      name.className = 'fog-region-title'; name.textContent = r.name;
      status.textContent = mode === 'reveal' ? 'Revelada' : mode === 'hide' ? 'Coberta' : 'Preparada';
      name.append(status); li.append(name); box.append(li);
      create(li, r, mode === 'reveal' ? 'hide' : 'reveal', mode === 'reveal' ? 'Cobrir' : 'Revelar',
        mode === 'reveal' ? 'Cobrir' : 'Revelar', busy);
      create(li, r, 'reshape', 'Redesenhar', 'Redesenhar', busy);
      create(li, r, 'rename', '✎', 'Renomear', busy);
      create(li, r, 'remove', '×', 'Excluir', busy);
    });
  }
  function cancelarPreparoNevoa() { fogPrepareName = ''; fogReshape = null; }
  function modoRegiaoNevoa(id) {
    var fog = nevoaManual();
    var op = fog.on && (fog.ops || []).find(function (o) { return o.id === 'fog-region-' + id; });
    return op ? op.mode : null;
  }
  function atuarRegiaoNevoa(type, payload, done) {
    if (!isMaster() || fogPreview || fogRegionBusy || fogSaving || fogTogglePending || undoing || fogQueue.length) return;
    fogRegionBusy = true; refreshFogTools();
    App.api('fog.region.' + type, Object.assign({ sceneKey: S().fogScene }, payload)).then(function () {
      if (done) done();
      return App.refresh().catch(function () {});
    }).catch(function (e) { App.toast(e.message || 'A região não foi salva.'); })
      .finally(function () { fogRegionBusy = false; refreshFogTools(); });
  }
  var fogTogglePending = false;
  function refreshFogTools() {
    var finish = $('#fog-finish'), polygon = fogShape === 'polygon';
    if (finish) {
      finish.hidden = !polygon || fogPreview;
      finish.disabled = !(fogDraft && !fogPreview && polygon && fogDraft.points.length >= 3);
    }
    var shape = $('#fog-shape'), size = $('#fog-size'), sizeBox = $('#fog-size-box');
    if (shape) shape.disabled = fogPreview;
    if (sizeBox) sizeBox.hidden = fogShape !== 'brush';
    if (size) size.disabled = fogPreview;
    var sync = $('#fog-sync'), n = fogQueue.length;
    if (sync) sync.textContent = n ? (fogRetry ? fogText('Aguardando conexão · ', 'Waiting for connection · ') :
      fogText('Salvando · ', 'Saving · ')) + n : '';
    var cancel = $('#fog-cancel-draft'), back = $('#fog-back-vertex');
    if(cancel) cancel.hidden = fogPreview || !(fogDraft || fogPrepareName);
    if(back) back.hidden = fogPreview || !polygon || !fogDraft || !fogDraft.points.length;
    atualizarUndoNevoa();
    ['#fog-toggle', '#fog-clear'].forEach(function (s) {
      var btn = $(s); if (btn) btn.disabled = fogPreview || fogSaving || fogTogglePending || undoing || fogRegionBusy || n > 0;
    });
    $$('[data-fog-mode]').forEach(function (b) { b.disabled = fogPreview; });
    refreshRegioesNevoa();
    var status = $('#fog-hint');
    if (status) {
      var layer = $('#fog-layer-state'), on = nevoaManual().on;
      if (!layer) {
        layer = document.createElement('strong'); layer.id = 'fog-layer-state'; layer.setAttribute('role', 'status');
        ($('#fog-qol-status') || status.parentElement).prepend(layer);
      }
      var label = on ? fogText('Ligada para a mesa', 'On for the table') :
        fogText('Desligada · recortes guardados', 'Off · revealed areas saved');
      if (fogPreview) label = fogText('PRÉVIA SÓ NESTE APARELHO', 'PREVIEW ON THIS DEVICE ONLY') + ' · ' + label;
      if (layer.textContent !== label) layer.textContent = label;
      layer.dataset.state = on ? 'on' : 'off';
    }
    if (status) {
      var dica = fogPreview ? fogText('Simulação da máscara e visão, não das permissões. Volte a editar para alterar a névoa.',
        'Preview of fog and vision, not permissions. Exit to edit the fog.') :
        fogPrepareName ? (fogReshape ? fogText('Trace a nova área. O recorte atual só muda ao confirmar.',
          'Draw the new area. The existing shape only changes on confirmation.') :
          (fogText('Delimite «', 'Outline «') + fogPrepareName + fogText('». Salvar não revela nada.', '». Saving reveals nothing.'))) :
        fogShape === 'polygon' ? fogText('Marque 3 ou mais pontos, depois Finalizar ↵. ', 'Mark 3 or more points, then Finish ↵. ') +
          (fogDraft ? fogText('Pontos: ', 'Points: ') + fogDraft.points.length : '') :
        fogShape === 'rect' ? fogText('Arraste entre os cantos da área.', 'Drag between the corners of the area.') :
        fogShape === 'circle' ? fogText('Arraste do centro até a borda.', 'Drag from the center to the edge.') :
        fogText('Pinte no mapa · [ e ] para tamanho · Alt inverte.', 'Paint on the map · [ and ] for size · Alt reverses.');
      if (!fogPreview && !nevoaManual().on && !fogPrepareName) dica +=
        fogText(' Revelar liga a névoa automaticamente.', ' Revealing turns fog on automatically.');
      if (status.textContent !== dica) status.textContent = dica;
    }
    var viewer = $('#fog-sight-viewer');
    if (viewer) {
      viewer.hidden = !(isMaster() && fogPreview && visionOn() && !S().visionShared);
      if (!viewer.hidden) {
        var party = sightParty(), sig = JSON.stringify(party.map(function (m) { return [m.id,m.name]; }));
        if (sig !== sightPreviewSig) {
          sightPreviewSig = sig;
          viewer.replaceChildren();
          if (!party.length) viewer.add(new Option('Nenhum jogador na mesa', ''));
          party.forEach(function (m) { viewer.add(new Option(UI("Visão: ") + m.name, m.id)); });
        }
        if (!party.some(function (m) { return m.id === sightPreviewOwner; }))
          sightPreviewOwner = party.length ? party[0].id : null;
        viewer.value = sightPreviewOwner || '';
        viewer.disabled = !party.length;
      }
    }
    var preview = $('#fog-preview');
    if (preview) { preview.classList.toggle('active', fogPreview); preview.setAttribute('aria-pressed', fogPreview); }
    var panel=$('#fog-tools'); if(panel) {
      panel.classList.toggle('fog-is-preview',fogPreview);
      panel.classList.toggle('fog-is-hide',fogMode==='hide'&&!fogPreview);
    }
    var compactBtn=$('#fog-compact');
    if (compactBtn&&panel) {
      var folded=panel.classList.contains('fog-compact');
      compactBtn.textContent=folded?'＋':'−';
      compactBtn.title=fogText(folded?'Expandir controles da névoa':'Recolher controles da névoa',folded?'Expand fog controls':'Collapse fog controls');
      compactBtn.setAttribute('aria-label',compactBtn.title);
      compactBtn.setAttribute('aria-pressed',String(folded));
      compactBtn.hidden=fogPreview;
    }
    fogLabel('#fog-kicker','PREPARAÇÃO · MESTRE','SETUP · GM');
    fogLabel('#fog-title','Névoa de guerra','Fog of war');
    fogLabel('#fog-preview-copy',fogPreview?'Voltar a editar':'Prévia local',fogPreview?'Edit again':'Local preview');
    fogLabel('#fog-reveal-copy','Revelar','Reveal'); fogLabel('#fog-hide-copy','Cobrir','Cover');
    fogLabel('#fog-shape-copy','Forma','Shape');
    fogLabel('#fog-size-copy','Tamanho do pincel','Brush size');
    fogLabel('#fog-undo','↶ Desfazer','↶ Undo');
    fogLabel('#fog-finish-copy','Finalizar','Finish');
    fogLabel('#fog-back-vertex','− Último ponto','− Last point');
    fogLabel('#fog-cancel-draft','Cancelar traço','Cancel stroke');
    fogLabel('#fog-regions-btn','Salas','Rooms');
    fogLabel('#fog-advanced-copy','Opções da máscara','Mask options');
    fogLabel('#fog-clear-help','Limpa os recortes e desliga a névoa para todos. Mantém as regiões preparadas.',
      'Clears revealed areas and turns fog off for everyone. Keeps prepared regions.');
    fogLabel('#fog-clear-copy','Limpar e desligar','Clear & turn off');
    fogLabel('#fog-toggle-copy',nevoaManual().on?'Pausar névoa':'Ligar névoa',nevoaManual().on?'Pause fog':'Enable fog');
    var advanced=$('#fog-advanced'); if(advanced){advanced.hidden=fogPreview;if(fogPreview)advanced.open=false;}
    if(preview){preview.setAttribute('aria-label',fogText(fogPreview?'Voltar a editar':'Prévia local da névoa',fogPreview?'Edit again':'Local fog preview'));}
    if(shape) Array.from(shape.options).forEach(function(o,i){
      var label=fogText(['Pincel livre','Retângulo','Círculo','Polígono'][i],['Free brush','Rectangle','Circle','Polygon'][i]);if(o.textContent!==label)o.textContent=label;
    });
    atualizarTamanhoNevoa();
    var toggle = $('#fog-toggle');
    if (toggle) {
      toggle.classList.toggle('active', nevoaManual().on);
      toggle.setAttribute('aria-pressed', nevoaManual().on);
      toggle.setAttribute('aria-describedby', 'fog-layer-state');
      toggle.setAttribute('aria-label', UI(nevoaManual().on ? 'Desligar névoa da mesa' : 'Ligar névoa da mesa'));
      toggle.dataset.label = toggle.getAttribute('aria-label');
      var opacity = $('#fog-opacity');
      if (opacity) {
        opacity.disabled = fogPreview || !nevoaManual().on;
        opacity.setAttribute('aria-label', UI('Opacidade só para o mestre'));
        opacity.closest('label').firstChild.nodeValue = UI('Opacidade só para o mestre');
      }
    }
  }
  function identidadeFilaNevoa() {
    var scene = S().fogScene;
    return (App.roomCode() || '') + ':' + (App.memberId() || '') + (scene ? ':' + scene : '');
  }
  function restaurarFilaNevoa() {
    var key = identidadeFilaNevoa();
    if (key === fogRoomKey) return;
    clearTimeout(fogRetry); fogRetry = null; fogAck = []; fogQueue = []; fogSaving = false;
    fogRoomKey = key; fogDraft = null; fogCursor = null; cancelarPreparoNevoa();
    try { fogQueue = JSON.parse(localStorage.getItem('fvtt:fog-queue:' + key) || '[]'); }
    catch (_) { fogQueue = []; }
    if (!Array.isArray(fogQueue)) fogQueue = [];
    if (isMaster()) enviarFilaNevoa();
  }
  function guardarFilaNevoa() {
    try {
      if (fogQueue.length) localStorage.setItem('fvtt:fog-queue:' + fogRoomKey, JSON.stringify(fogQueue));
      else localStorage.removeItem('fvtt:fog-queue:' + fogRoomKey);
    } catch (_) { /* fila continua disponível em memória */ }
  }
  function nevoaConfirmada() {
    var ids = new Set((nevoaManual().ops || []).map(function (op) { return op.id; }));
    fogAck = fogAck.filter(function (batch) { return !batch.ops.every(function (op) { return ids.has(op.id); }); });
  }
  function enviarFilaNevoa() {
    if (fogSaving || fogRetry || !fogQueue.length || !isMaster()) return;
    var key = fogRoomKey, batch = fogQueue[0], sceneKey = S().fogScene;
    fogSaving = true; refreshFogTools();
    App.api('fog.edit', { ops: batch.ops, sceneKey: sceneKey }).then(function () {
      if (fogRoomKey !== key) return;
      fogQueue.shift(); fogAck.push(batch); guardarFilaNevoa(); nevoaConfirmada();
      fogBackoff = 500;
      var ids = batch.ops.map(function (op) { return op.id; });
      registrarDesfazer(batch.ops[0].mode === 'hide' ? 'cobrir área' : 'revelar área', function () {
        if (identidadeFilaNevoa() !== key || !isMaster() || fogQueue.length || fogSaving)
          return Promise.reject(new Error('Outra mesa ou traços ainda pendentes.'));
        return App.api('fog.undo', { ids: ids, sceneKey: sceneKey }).then(function () {
          fogAck = fogAck.filter(function (item) { return item !== batch; });
          return App.refresh();
        });
      }, 'fog');
    }).catch(function (e) {
      if (fogRoomKey !== key) return;
      if (e.status >= 400 && e.status < 500 && e.status !== 429 && e.status !== 409) {
        fogQueue.shift(); guardarFilaNevoa(); App.toast(e.message || 'O servidor rejeitou o traço.');
      } else {
        fogRetry = setTimeout(function () { fogRetry = null; enviarFilaNevoa(); }, fogBackoff);
        fogBackoff = Math.min(12000, fogBackoff * 2);
      }
    }).finally(function () {
      if (fogRoomKey !== key) return;
      fogSaving = false; refreshFogTools(); drawFog();
      if (fogQueue.length) enviarFilaNevoa();
      else if (fogAck.length) App.refresh().catch(function () {});
    });
  }
  function atualizarTamanhoNevoa() {
    var range=$('#fog-size'), output=$('#fog-radius'), squares=2*fogBrush/grid().size;
    if(range)range.value=fogBrush;
    if(output){var value='Ø '+squares.toLocaleString(window.FrontiersIdioma?.lang?.()==='en'?'en':'pt-BR',
      {maximumFractionDigits:1})+' '+fogText(squares===1?'casa':'casas',squares===1?'square':'squares');if(output.textContent!==value)output.textContent=value;}
    $$('[data-brush-diameter]').forEach(function(b,i) {
      var wanted=Math.round(Math.max(2,Math.min(512,grid().size*Number(b.dataset.brushDiameter)*.5)));
      b.disabled=fogPreview;
      b.setAttribute('aria-pressed',String(wanted===fogBrush));
      var label=fogText(['½ casa','1 casa','3 casas'][i],['½ square','1 square','3 squares'][i]);if(b.textContent!==label)b.textContent=label;
    });
  }
  function ajustarPincelNevoa(value) {
    if(!Number.isFinite(value))return;
    fogBrush = Math.round(Math.max(2, Math.min(512, value)));
    try { localStorage.setItem('fvtt:fog-brush',fogBrush); } catch (_) {}
    atualizarTamanhoNevoa();
    agendarNevoa(true);
  }
  function agendarNevoa(guiaSomente) {
    if (!guiaSomente) fogRedrawFull=true;
    if (fogRedraw !== null) return;
    fogRedraw = requestAnimationFrame(function () {
      fogRedraw = null;
      var full=fogRedrawFull; fogRedrawFull=false;
      if(full)drawFog();else desenharGuiaSeparada();
    });
  }
  function cancelarRascunhoNevoa() { fogDraft = null; refreshFogTools(); drawFog(); }
  function pontoNevoa(p) {
    return [Math.round(Math.max(-20000, Math.min(40000, p.x)) * 10) / 10,
      Math.round(Math.max(-20000, Math.min(40000, p.y)) * 10) / 10];
  }
  function pintarNevoa(p, comecar, inverter) {
    if (!isMaster() || !fogOn || fogPreview || fogTogglePending || undoing || (fogRegionBusy && fogPrepareName)) return;
    var point = pontoNevoa(p);
    if (!fogDraft) {
      if (!comecar) return;
      fogDraft = { mode: inverter ? (fogMode === 'hide' ? 'reveal' : 'hide') : fogMode,
        kind: fogShape, radius: fogBrush, points: [] };
      atualizarUndoNevoa();
    }
    var op = fogDraft;
    if (op.kind === 'polygon') {
      if (!comecar || op.points.length >= 256) return;
      op.points.push(point); refreshFogTools();
    } else if (op.kind === 'rect' || op.kind === 'circle') {
      if (!op.points.length) op.points.push(point);
      else op.points[1] = point;
    } else {
      var old = op.points[op.points.length - 1];
      if (!old || (op.points.length < 61441 && Math.hypot(point[0] - old[0], point[1] - old[1]) >=
          Math.max(.3, Math.min(op.radius*.11, 1.2 / Math.max(.06,view.scale)))))
        op.points.push(point);
      else if (op.points.length >= 61441) op.points[op.points.length - 1] = point;
    }
    agendarNevoa();
  }
  function concluirNevoa() {
    if (!fogDraft || !isMaster() || fogPreview) return;
    var op = fogDraft; fogDraft = null; refreshFogTools();
    if ((op.kind === 'polygon' && op.points.length < 3) ||
        ((op.kind === 'rect' || op.kind === 'circle') &&
          (op.points.length < 2 || op.points[0].join(',') === op.points[1].join(',')))) { drawFog(); return; }
    if (fogPrepareName && op.kind !== 'brush') {
      var name = fogPrepareName;
      if (fogReshape) {
        var prev = fogReshape, sceneKey = S().fogScene;
        if (prev.mode && !confirm('Aplicar a nova forma de «' + name + '» para todo mundo?')) { drawFog(); return; }
        atuarRegiaoNevoa('reshape', {id:prev.id, kind:op.kind, points:op.points,
          baseKind:prev.kind, basePoints:prev.points, baseMode:prev.mode}, function () {
          if (S().fogScene !== sceneKey) return;
          cancelarPreparoNevoa();
          registrarDesfazer('ajustar a área ' + name, function () {
            if (S().fogScene !== sceneKey) return Promise.reject(new Error('Outra cena.'));
            return App.api('fog.region.reshape', {sceneKey:sceneKey,id:prev.id,kind:prev.kind,points:prev.points,
              baseKind:op.kind,basePoints:op.points,baseMode:prev.mode});
          });
          refreshFogTools(); drawFog(); App.toast('Área ajustada.');
        });
        drawFog(); return;
      }
      var id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() :
        'room-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
      if (fogRegionBusy || fogSaving || fogQueue.length) {
        App.toast('Aguarde salvar os traços e desenhe a região novamente.'); drawFog(); return;
      }
      atuarRegiaoNevoa('add', { region: { id: id, name: name, kind: op.kind, points: op.points } },
        function () { fogPrepareName = ''; $('#fog-region-name').value = ''; App.toast('Região preparada.'); });
      drawFog(); return;
    }
    if (op.mode === 'hide' && !nevoaManual().on &&
        !fogQueue.concat(fogAck).some(function (batch) { return batch.ops.some(function (edit) { return edit.mode === 'reveal'; }); })) {
      App.toast('Cubra a mesa com névoa primeiro.'); drawFog(); return;
    }
    var ops = [], uuid = function () {
      return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() :
        'fog-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    };
    // Compartilhar o último ponto entre trechos mantém uma pincelada longa contínua.
    for (var i = 0; i < op.points.length; i += 4095) {
      ops.push(Object.assign({}, op, { id: uuid(), points: op.points.slice(i, i + 4096) }));
      if (i + 4096 >= op.points.length) break;
    }
    fogQueue.push({ ops: ops }); guardarFilaNevoa();
    drawFog(); enviarFilaNevoa();
  }
  function desenharGuiaNevoa(ctx) {
    if (!fogOn || fogPreview || !isMaster()) return;
    var op = fogDraft;
    ctx.save();
    if (fogReshape) {
      var points = fogReshape.points.map(function (p) { return [view.x + p[0] * view.scale, view.y + p[1] * view.scale]; });
      var a0 = points[0], a1 = points[1];
      ctx.beginPath(); ctx.strokeStyle = '#f3bf72'; ctx.lineWidth = 2; ctx.setLineDash([4, 5]);
      if (fogReshape.kind === 'rect') ctx.rect(a0[0], a0[1], a1[0]-a0[0], a1[1]-a0[1]);
      else if (fogReshape.kind === 'circle') ctx.arc(a0[0],a0[1],Math.hypot(a1[0]-a0[0],a1[1]-a0[1]),0,Math.PI*2);
      else { points.forEach(function (p,i) { if (i) ctx.lineTo(p[0],p[1]); else ctx.moveTo(p[0],p[1]); }); ctx.closePath(); }
      ctx.stroke(); ctx.setLineDash([]);
    }
    if (fogShape === 'brush' && fogCursor) {
      var centro = fogCursor.point;
      ctx.beginPath();
      ctx.arc(view.x + centro.x * view.scale, view.y + centro.y * view.scale,
        (op ? op.radius : fogBrush) * view.scale, 0, Math.PI * 2);
      ctx.strokeStyle = '#100b1b'; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = (op ? op.mode === 'hide' : (fogMode === 'hide') !== fogCursor.invert)
        ? '#ff9da8' : '#90efdd';
      ctx.lineWidth = 1.3; ctx.stroke();
    } else if (op && op.points.length > 1 && (op.kind === 'rect' || op.kind === 'circle')) {
      var corners = op.points.map(function (p) { return [view.x + p[0] * view.scale, view.y + p[1] * view.scale]; });
      var a = corners[0], b = corners[1];
      ctx.strokeStyle = op.mode === 'hide' ? '#ffa0af' : '#90efdd'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]); ctx.beginPath();
      if (op.kind === 'rect') ctx.rect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
      else ctx.arc(a[0], a[1], Math.hypot(b[0] - a[0], b[1] - a[1]), 0, Math.PI * 2);
      ctx.stroke();
    } else if (op && op.kind === 'polygon' && op.points.length) {
      ctx.strokeStyle = op.mode === 'hide' ? '#ff9da8' : '#90efdd'; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 2;
      ctx.beginPath();
      op.points.forEach(function (p, i) {
        var x = view.x + p[0] * view.scale, y = view.y + p[1] * view.scale;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      });
      ctx.stroke();
      if(fogCursor) {
        var last=op.points[op.points.length-1];
        ctx.setLineDash([6,4]);ctx.lineWidth=1.4;ctx.beginPath();
        ctx.moveTo(view.x+last[0]*view.scale,view.y+last[1]*view.scale);
        ctx.lineTo(view.x+fogCursor.point.x*view.scale,view.y+fogCursor.point.y*view.scale);
        ctx.stroke();
      }
      if (op.points.length >= 3) {
        var first=op.points[0], end=op.points[op.points.length-1];ctx.setLineDash([4,5]);ctx.beginPath();
        ctx.moveTo(view.x+end[0]*view.scale,view.y+end[1]*view.scale);
        ctx.lineTo(view.x+first[0]*view.scale,view.y+first[1]*view.scale);ctx.stroke();
      }
      ctx.setLineDash([]);
      op.points.forEach(function (p) {
        ctx.beginPath(); ctx.arc(view.x + p[0] * view.scale, view.y + p[1] * view.scale, 3, 0, Math.PI * 2); ctx.fill();
      });
    }
    ctx.restore();
  }
  function desenharGuiaSeparada() {
    var show = fogOn && !fogPreview && isMaster();
    // Keep the player's actual dark mask untouched. Hovering a brush should
    // not re-rasterize fog masks, token vision, and raycasts on every move.
    if(!show) { if(fogGuideCanvas)fogGuideCanvas.hidden=true; return; }
    var r=$('#stage').getBoundingClientRect(), dpr=Math.min(window.devicePixelRatio||1,2);
    if(!fogGuideCanvas) {
      fogGuideCanvas=document.createElement('canvas');fogGuideCanvas.id='fog-guide-canvas';
      fogGuideCanvas.setAttribute('aria-hidden','true');$('#fog-canvas').after(fogGuideCanvas);
    }
    fogGuideCanvas.hidden=false;
    var ctx=mascaraNevoaCanvas(fogGuideCanvas,r,dpr);
    ctx.clearRect(0,0,r.width,r.height);desenharGuiaNevoa(ctx);
  }
  function setFog(on, mode) {
    fogOn = !!on && isMaster();
    if (mode && mode !== fogMode) { fogMode = mode; fogDraft = null; }
    if (fogOn) { if (measureOn) setMeasure(false); if (pingOn) setPing(false); if (drawOn) setDraw(false); }
    if (!fogOn) { fogDraft = null; fogCursor = null; fogPreview = false; cancelarPreparoNevoa(); }
    var tools = $('#fog-tools'); if (tools) tools.hidden = !fogOn;
    var btn = $('#fog-btn');
    if (btn) { btn.classList.toggle('active', fogOn); btn.setAttribute('aria-pressed', fogOn); }
    $$('[data-fog-mode]').forEach(function (b) {
      var active = b.getAttribute('data-fog-mode') === fogMode;
      b.classList.toggle('active', active); b.setAttribute('aria-pressed', active);
    });
    $('#stage').classList.toggle('fogging', fogOn && !fogPreview);
    refreshFogTools(); drawFog();
  }
  function drawFog() {
    var c = $('#fog-canvas'); if (!c) return;
    var stage = $('#stage'), r = stage.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (c.width !== Math.round(r.width * dpr) || c.height !== Math.round(r.height * dpr)) {
      c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
    }
    var ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, r.width, r.height);
    if (S().curtain && !isMaster()) { desenharGuiaSeparada(); return; }
    // A visão dinâmica não pode apagar os setores cobertos manualmente.
    var fog = nevoaManual();
    var fechado = fog.on && !(fog.cells || []).length && !(fog.ops || []).length;
    if (fechado && !(isMaster() && (fogQueue.length || fogAck.length || fogDraft || !fogPreview))) {
      ctx.fillStyle = 'rgb(7,4,18)'; ctx.fillRect(0, 0, r.width, r.height);
    } else {
      if (visionOn() && !S().curtain) desenharVisaoDinamica(ctx, r);
      desenharNevoaManual(ctx, r);
    }
    desenharGuiaSeparada();
  }
  function desenharVisaoDinamica(ctx, r) {
    var segs = sightGeometry().blockers;
    var gm = isMaster() && !fogPreview;
    var toks = (S().tokens || []).filter(tokenPublicoVisao);
    var party = new Set(sightParty().map(function (m) { return m.id; }));
    var shared = S().visionShared === true;
    var origins = gm ? toks : toks.filter(function (t) {
      if (isMaster() && fogPreview && !shared) return party.has(t.ownerId) && t.ownerId === sightPreviewOwner;
      return ((isSpectator() || shared) && party.has(t.ownerId)) ||
        (!isMaster() && !isSpectator() && t.ownerId === me().id);
    });
    origins = origins.map(function (t) {
      var p = posExibida(t), luz = lightOf(t), sight = sightRangeOf(t);
      return { x: p.x, y: p.y, range: sight === null ? null : alcanceLuz({rangeM:sight}),
        luz: sight === null && luz && luz.on ? luz : null };
    });
    var radiusPadrao = Math.max(grid().size * 9, 480);
    ctx.fillStyle = gm ? 'rgba(6,12,10,.34)' : 'rgb(4,10,8)';
    ctx.fillRect(0, 0, r.width, r.height);
    ctx.globalCompositeOperation = 'destination-out';
    origins.forEach(function (t) {
      var radius = t.range || (t.luz ? Math.max(alcanceLuz(t.luz), grid().size * 1.5) : radiusPadrao);
      var cx = view.x + t.x * view.scale, cy = view.y + t.y * view.scale;
      var rr = radius * view.scale;
      if (cx + rr < -2 || cy + rr < -2 || cx - rr > r.width + 2 || cy - rr > r.height + 2) return;
      var poly = cachedVisibilityPolygon(t, segs, radius);
      ctx.beginPath();
      poly.forEach(function (p, i) {
        var sx = view.x + p.x * view.scale, sy = view.y + p.y * view.scale;
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      if (t.luz && t.luz.angle < 360) { // cone da lanterna recorta a visão
        ctx.save();
        ctx.beginPath();
        caminhoCone(ctx, cx, cy, radius * view.scale, t.luz);
        ctx.clip();
        ctx.beginPath();
        poly.forEach(function (p, i) {
          var sx2 = view.x + p.x * view.scale, sy2 = view.y + p.y * view.scale;
          if (i === 0) ctx.moveTo(sx2, sy2); else ctx.lineTo(sx2, sy2);
        });
        ctx.closePath();
      }
      var grad = ctx.createRadialGradient(cx, cy, Math.min(10, radius * view.scale * .2), cx, cy, radius * view.scale);
      grad.addColorStop(0, 'rgba(0,0,0,1)'); grad.addColorStop(.78, 'rgba(0,0,0,.96)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad; ctx.fill();
      if (t.luz && t.luz.angle < 360) ctx.restore();
    });
    ctx.globalCompositeOperation = 'source-over';
  }

  /* ================= luz da tocha =================
     Círculo quente ao redor do token, resto do mapa escurecido de leve.
     Reaproveita o polígono de visão: parede e porta fechada cortam a luz.
     Token secreto/cortina já vêm filtrados do servidor; aqui só desenha o
     que a pessoa pode ver. Tremular sutil via rAF só com luz ativa. */
  function luzesAtivas() {
    if (S().curtain && !isMaster()) return [];
    return (S().tokens || []).filter(function (t) {
      var l = lightOf(t);
      return l && l.on && (isMaster() && !fogPreview || tokenPublicoVisao(t));
    }).map(function (t) {
      var pos = posExibida(t), luz = lightOf(t);
      return { x: pos.x, y: pos.y, radius: alcanceLuz(luz), id: t.id, luz: luz };
    });
  }
  var lightSnapshot=null;
  var crowdedLightScreen=window.matchMedia('(max-width:680px)');
  function drawLight(t) {
    var c = $('#light-canvas'); if (!c) return;
    var stage = $('#stage'), r = stage.getBoundingClientRect();
    if(!r.width||!r.height){lightSnapshot=null;return;}
    var luzes = luzesAtivas(), segs = sightGeometry().blockers;
    var economia = crowdedLightScreen.matches && luzes.length >= 6;
    // This is a cosmetic light canvas, not the fog/visibility mask.
    var dpr = Math.min(window.devicePixelRatio || 1, economia ? 1 : 1.5);
    var semMovimento = economia || reducedMotion() || stage.classList.contains('panning');
    var key = null;
    if(!luzes.length || semMovimento){
      if(lightRAF){cancelAnimationFrame(lightRAF);lightRAF=null;}
      key = luzes.length ? JSON.stringify([r.width,r.height,dpr,isMaster(),view.x,view.y,view.scale,
        luzes.map(function(l){return [l.id,l.x,l.y,l.radius,l.luz.kind,l.luz.angle,l.luz.direction,l.luz.edge];})])
        : 'empty:' + r.width + ':' + r.height + ':' + dpr;
      if(lightSnapshot && lightSnapshot.key===key && lightSnapshot.segs===segs)return;
    }
    lightSnapshot = key===null?null:{key:key,segs:segs};
    if (c.width !== Math.round(r.width * dpr) || c.height !== Math.round(r.height * dpr)) {
      c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
    }
    var ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, r.width, r.height);
    if (!luzes.length) return;
    var agora = typeof t === 'number' ? t : performance.now();
    // escurece o resto de leve (mestre vê um pouco mais)
    ctx.fillStyle = isMaster() ? 'rgba(8,4,20,.30)' : 'rgba(6,3,18,.46)';
    ctx.fillRect(0, 0, r.width, r.height);
    luzes.forEach(function (luz, i) {
      // tremular da chama: ±3% do raio, ritmo próprio por luz
      var tremor = semMovimento ? 1
        : 1 + Math.sin(agora / 140 + i * 1.7) * .018 +
              Math.sin(agora / 57 + i * 3.1) * .012;
      var raio = luz.radius * tremor;
      var cx = view.x + luz.x * view.scale, cy = view.y + luz.y * view.scale;
      var raioTela = raio * view.scale;
      // Offscreen circles cannot affect the current pixels or their occlusion.
      if(cx+raioTela<-3||cy+raioTela<-3||cx-raioTela>r.width+3||cy-raioTela>r.height+3)return;
      var poly = segs.length ? (semMovimento ? cachedVisibilityPolygon(luz, segs, raio) : visibilityPolygon(luz, segs, raio)) : null;
      function caminho() {
        ctx.beginPath();
        if (poly) {
          poly.forEach(function (p, j) {
            var sx = view.x + p.x * view.scale, sy = view.y + p.y * view.scale;
            if (j === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
          });
          ctx.closePath();
        } else {
          caminhoCone(ctx, cx, cy, raioTela, luz.luz);
        }
      }
      function recorteCone() {
        if (luz.luz && luz.luz.angle < 360) {
          ctx.save();
          ctx.beginPath();
          caminhoCone(ctx, cx, cy, raioTela, luz.luz);
          ctx.clip();
          return true;
        }
        return false;
      }
      // abre o escuro onde a luz alcança
      var recortou = recorteCone();
      ctx.globalCompositeOperation = 'destination-out';
      caminho();
      var abre = ctx.createRadialGradient(cx, cy, raioTela * .12, cx, cy, raioTela);
      abre.addColorStop(0, 'rgba(0,0,0,1)');
      abre.addColorStop(.72, 'rgba(0,0,0,.92)');
      abre.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = abre; ctx.fill();
      if (luz.luz && luz.luz.edge === 'pontilhada') { // borda pontilhada
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = 'rgba(255,210,140,.85)';
        ctx.lineWidth = 2.4; ctx.setLineDash([3, 9]);
        caminho(); ctx.stroke(); ctx.setLineDash([]);
      }
      // brilho quente por cima
      ctx.globalCompositeOperation = 'source-over';
      caminho();
      var cores = { tocha: ['255,190,90', '255,150,50', '255,120,30'],
        lanterna: ['255,240,190', '255,225,150', '255,210,110'],
        sol: ['255,250,220', '255,244,190', '255,238,160'],
        magica: ['200,160,255', '170,120,255', '140,90,255'] }[luz.luz.kind] ||
        ['255,190,90', '255,150,50', '255,120,30'];
      var quente = ctx.createRadialGradient(cx, cy, 0, cx, cy, raioTela);
      quente.addColorStop(0, 'rgba(' + cores[0] + ',.34)');
      quente.addColorStop(.45, 'rgba(' + cores[1] + ',.17)');
      quente.addColorStop(1, 'rgba(' + cores[2] + ',0)');
      ctx.fillStyle = quente; ctx.fill();
      if (recortou) ctx.restore();
    });
    ctx.globalCompositeOperation = 'source-over';
    if (!semMovimento && !lightRAF && !document.hidden) {
      lightRAF = requestAnimationFrame(function (tt) {
        lightRAF = null; drawLight(tt);
      });
    }
  }

  /* ================= clima =================
     Desenhado por código, com cuidado: gota com rastro e respingo, floco de
     cristal de 6 braços (sprite pré-desenhado), névoa em camadas e noite com
     estrelas e lua. Leve: DPR limitado, partículas pela área da tela.
     Desligável por pessoa; reduced-motion = quadro parado, sem animar. */
  var weatherKind = 'none', particles = [], ripples = [], stars = [];
  var weatherRAF = null, lastWeatherT = 0, weatherSize = '';
  var flakeSprites = null;
  function normWeather(w) {
    var k = String((w && (w.kind || w.type)) || w || 'none').toLowerCase();
    return { rain: 'rain', chuva: 'rain', snow: 'snow', neve: 'snow', fog: 'fog', nevoa: 'fog',
             'névoa': 'fog', clouds: 'fog', nuvens: 'fog', night: 'night', noite: 'night',
             none: 'none', nenhum: 'none', limpo: 'none' }[k] || 'none';
  }
  var systemReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var liteTable = false;
  try {liteTable=localStorage.getItem('fvtt:table-lite')==='1';}catch(e){}
  function reducedMotion() {
    return liteTable || systemReducedMotion.matches;
  }
  function paintLiteTable() {
    document.documentElement.toggleAttribute('data-table-lite',liteTable);
    var b=$('#table-lite');
    if(b)b.setAttribute('aria-pressed',String(liteTable));
  }
  function setLiteTable(on) {
    liteTable=on;paintLiteTable();
    if (!App.state() || $('#table').hidden) return;
    // Only client-side visuals. Keep fog, lights, token state and dice active.
    drawLight();setWeather(normWeather(S().weather),true);renderTokens();
  }
  function flakeSprite(variante) { // cristal de neve: 6 braços com raminhos
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var x = c.getContext('2d');
    x.translate(32, 32); x.strokeStyle = 'rgba(255,255,255,.95)';
    x.lineCap = 'round'; x.lineWidth = 3;
    for (var i = 0; i < 6; i++) {
      x.save(); x.rotate(i * Math.PI / 3);
      x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -27); x.stroke();
      [10, 18].forEach(function (d, j) {
        var len = (variante === 1 ? 11 : 8) - j * 2.5;
        x.beginPath();
        x.moveTo(0, -d); x.lineTo(-len * .7, -d - len * .7);
        x.moveTo(0, -d); x.lineTo(len * .7, -d - len * .7);
        x.stroke();
      });
      x.restore();
    }
    x.fillStyle = 'rgba(255,255,255,.95)';
    x.beginPath(); x.arc(0, 0, 3.4, 0, 7); x.fill();
    return c;
  }
  function seedWeather(w, h) {
    var area = Math.max(1, w * h);
    var n = { rain: Math.min(150, Math.round(area / 8500)),
              snow: Math.min(120, Math.round(area / 11000)),
              fog: 22, night: 0 }[weatherKind] || 0;
    particles = []; ripples = [];
    for (var i = 0; i < n; i++) particles.push({
      x: Math.random() * w, y: Math.random() * h,
      s: .45 + Math.random() * 1.05,          // profundidade/tamanho
      o: .25 + Math.random() * .55,           // opacidade
      ph: Math.random() * 7,                  // fase do balanço
      rot: Math.random() * 7, vr: (Math.random() - .5) * .012,
      v: Math.random() % 3 | 0                // variante do floco
    });
    stars = [];
    if (weatherKind === 'night') {
      var ns = Math.min(170, Math.round(area / 7500));
      for (var j = 0; j < ns; j++) stars.push({
        x: Math.random() * w, y: Math.random() * h * .92,
        r: .6 + Math.random() * 1.5, ph: Math.random() * 7,
        o: .35 + Math.random() * .65
      });
    }
    if (weatherKind === 'snow' && !flakeSprites)
      flakeSprites = [flakeSprite(0), flakeSprite(1), flakeSprite(2)];
  }
  function setWeather(kind, force) {
    var c = $('#weather-canvas'), r = $('#stage').getBoundingClientRect();
    var size = Math.round(r.width) + 'x' + Math.round(r.height);
    if (!force && kind === weatherKind && size === weatherSize) return;
    weatherKind = kind; weatherSize = size;
    cancelAnimationFrame(weatherRAF); weatherRAF = null;
    if (!weatherOn || kind === 'none') {
      particles = []; ripples = []; stars = [];
      c.getContext('2d').clearRect(0, 0, c.width, c.height);
      return;
    }
    seedWeather(r.width, r.height);
    if (reducedMotion()) { weatherFrame(0, true); return; } // quadro parado
    lastWeatherT = performance.now();
    weatherRAF = requestAnimationFrame(weatherLoop);
  }
  function weatherLoop(t) {
    weatherRAF = requestAnimationFrame(weatherLoop);
    if (document.hidden || S().curtain) return;
    weatherFrame(t, false);
  }
  function weatherFrame(t, estatico) {
    var c = $('#weather-canvas'), r = $('#stage').getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5); // leve no celular
    var W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    var ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, r.width, r.height);
    var dt = estatico ? 0 : Math.min((t - lastWeatherT) / 16.7, 3);
    lastWeatherT = t;
    if (weatherKind === 'rain') drawRain(ctx, r, dt, estatico);
    else if (weatherKind === 'snow') drawSnow(ctx, r, t, dt);
    else if (weatherKind === 'fog') drawFogWeather(ctx, r, dt);
    else if (weatherKind === 'night') drawNight(ctx, r, t, estatico);
  }
  function drawRain(ctx, r, dt, estatico) {
    ctx.lineCap = 'round';
    particles.forEach(function (p) {
      var len = 11 + 15 * p.s, slant = len * .16; // gota inclinada pelo vento
      ctx.strokeStyle = 'rgba(160,195,255,' + (p.o * .38) + ')';
      ctx.lineWidth = 1 + p.s * 1.1;
      ctx.beginPath(); ctx.moveTo(p.x - slant, p.y - len); ctx.lineTo(p.x, p.y); ctx.stroke();
      ctx.strokeStyle = 'rgba(205,228,255,' + (p.o * .8) + ')'; // cabeça brilhante
      ctx.beginPath(); ctx.moveTo(p.x - slant * .3, p.y - len * .3); ctx.lineTo(p.x, p.y); ctx.stroke();
      p.y += (10 + 9 * p.s) * dt; p.x += 1.7 * p.s * dt;
      if (p.y > r.height - 4) { // respingo onde a gota cai
        if (!estatico && ripples.length < 46)
          ripples.push({ x: p.x, y: r.height - 3 - Math.random() * 26, r: 1, o: .5 });
        p.y = -24; p.x = Math.random() * (r.width + 60) - 30;
      }
      if (p.x > r.width + 30) p.x = -30;
    });
    ripples = ripples.filter(function (rp) {
      rp.r += .55 * dt; rp.o -= .022 * dt;
      if (rp.o <= 0) return false;
      ctx.strokeStyle = 'rgba(180,212,255,' + rp.o + ')'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(rp.x, rp.y, rp.r * 1.7, rp.r * .5, 0, 0, 7); ctx.stroke();
      return true;
    });
  }
  function drawSnow(ctx, r, t, dt) {
    particles.forEach(function (p) {
      var tam = 7 + 17 * p.s; // perto = floco grande e cristal; longe = pontinho
      ctx.save();
      ctx.globalAlpha = p.o;
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.drawImage(flakeSprites[p.v], -tam / 2, -tam / 2, tam, tam);
      ctx.restore();
      p.y += (.7 + 1.5 * p.s) * dt;
      p.x += Math.sin(t / 1100 + p.ph) * .55 * dt + .18 * dt;
      p.rot += p.vr * dt;
      if (p.y > r.height + 18) { p.y = -18; p.x = Math.random() * r.width; }
      if (p.x > r.width + 18) p.x = -18;
    });
    ctx.globalAlpha = 1;
  }
  function drawFogWeather(ctx, r, dt) {
    var base = ctx.createLinearGradient(0, r.height * .45, 0, r.height);
    base.addColorStop(0, 'rgba(196,205,232,0)');
    base.addColorStop(1, 'rgba(196,205,232,.20)'); // manto baixo de névoa
    ctx.fillStyle = base; ctx.fillRect(0, 0, r.width, r.height);
    particles.forEach(function (p, i) {
      var rad = (90 + 150 * p.s), dir = i % 2 ? 1 : -1; // camadas cruzando
      var g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
      g.addColorStop(0, 'rgba(205,214,240,' + (p.o * .17) + ')');
      g.addColorStop(.65, 'rgba(205,214,240,' + (p.o * .07) + ')');
      g.addColorStop(1, 'rgba(205,214,240,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, rad * 1.5, rad * .55, 0, 0, 7); ctx.fill();
      p.x += dir * .32 * p.s * dt;
      if (p.x > r.width + rad * 1.6) p.x = -rad * 1.6;
      if (p.x < -rad * 1.6) p.x = r.width + rad * 1.6;
    });
  }
  function drawNight(ctx, r, t, estatico) {
    var tint = ctx.createLinearGradient(0, 0, 0, r.height);
    tint.addColorStop(0, 'rgba(18,13,52,.46)');
    tint.addColorStop(.6, 'rgba(13,9,40,.52)');
    tint.addColorStop(1, 'rgba(7,5,26,.60)');
    ctx.fillStyle = tint; ctx.fillRect(0, 0, r.width, r.height);
    stars.forEach(function (st) {
      var tw = estatico ? 1 : .72 + .28 * Math.sin(t / 900 + st.ph); // cintila devagar
      ctx.fillStyle = 'rgba(238,240,255,' + (st.o * tw) + ')';
      ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, 7); ctx.fill();
      if (st.r > 1.7) { // estrela maior ganha cruzinhas de brilho
        ctx.strokeStyle = 'rgba(238,240,255,' + (st.o * tw * .45) + ')';
        ctx.lineWidth = 1;
        var b = st.r * 4;
        ctx.beginPath();
        ctx.moveTo(st.x - b, st.y); ctx.lineTo(st.x + b, st.y);
        ctx.moveTo(st.x, st.y - b); ctx.lineTo(st.x, st.y + b);
        ctx.stroke();
      }
    });
    var mx = r.width - 74, my = 76, mr = 27; // lua crescente com halo
    var halo = ctx.createRadialGradient(mx, my, mr * .4, mx, my, mr * 3.4);
    halo.addColorStop(0, 'rgba(226,230,255,.30)');
    halo.addColorStop(1, 'rgba(226,230,255,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(mx, my, mr * 3.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#eef0ff';
    ctx.beginPath(); ctx.arc(mx, my, mr, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(24,18,58,.94)';
    ctx.beginPath(); ctx.arc(mx + mr * .48, my - mr * .30, mr * .88, 0, 7); ctx.fill();
  }

  // Interface cues do not drive the turn, token position, sound, or dice.
  function mesaTemAnimacao() {
    return !reducedMotion() && document.documentElement.dataset.hMotion !== 'reduce' &&
      !document.hidden && !document.body.classList.contains('live-mode');
  }
  function mesaFaiscas(parent, kind, count) {
    var pontos=document.createElement('span');
    pontos.className='mesa-faiscas';pontos.dataset.tom=kind;pontos.setAttribute('aria-hidden','true');
    for(var i=0;i<count;i++){
      var spark=document.createElement('i'),angle=(i/count)*Math.PI*2,alt=i%2===0;
      spark.style.setProperty('--p-x',Math.round(Math.cos(angle)*(alt?90:119))+'cqw');
      spark.style.setProperty('--p-y',Math.round(Math.sin(angle)*(alt?82:107))+'cqw');
      spark.style.setProperty('--p-r',(i*53)+'deg');
      spark.style.setProperty('--p-d',(i%3)*22+'ms');
      pontos.appendChild(spark);
    }
    parent.appendChild(pontos);
  }
  function pulsoMesa(el,kind) {
    if(!el||!mesaTemAnimacao())return;
    var existing=el.querySelector(':scope > .mesa-pulso[data-tom="'+kind+'"]');
    if(existing)existing.remove();
    var pulse=document.createElement('span');
    pulse.className='mesa-pulso';pulse.dataset.tom=kind;pulse.setAttribute('aria-hidden','true');
    if(el.classList.contains('token')){
      var core=document.createElement('span');core.className='mesa-pulso-nucleo';pulse.appendChild(core);
      mesaFaiscas(pulse,kind,kind==='selecionado'?4:8);
    }
    el.appendChild(pulse);
    pulse.addEventListener('animationend',function(e){if(e.target===pulse)pulse.remove();});
    setTimeout(function(){pulse.remove();},925);
  }
  function cartelaMesa(tipo,titulo,detalhe) {
    if(!mesaTemAnimacao())return;
    var area=$('#mesa-cues');if(!area)return;
    var cue=document.createElement('div');cue.className='mesa-cartela';cue.dataset.tipo=tipo;
    var marca=document.createElement('i');marca.className='mesa-cartela-selo';
    var grupo=document.createElement('span'),strong=document.createElement('b'),small=document.createElement('small');
    strong.textContent=titulo;small.textContent=detalhe;
    grupo.append(strong,small);cue.append(marca,grupo);area.replaceChildren(cue);
    setTimeout(function(){cue.remove();},2100);
  }
  function setMesaLabel(id,text) {
    var el=$(id);if(el&&el.textContent!==text)el.textContent=text;
  }
  function renderCompass(){
    var g=grid();
    setMesaLabel('#mesa-escala',g.visible?'1 casa · '+fmtNum(g.metersPerCell)+' m':UI("Grade oculta"));
    setMesaLabel('#mesa-zoom',Math.round(view.scale*100)+'% de zoom');
  }

  /* ================= tokens ================= */
  var hpVisto = {};
  function mostrarEfeito(effect) {
    if (!pluginOn('effects') || !effect) return;
    var tok = effect.tokenId ? currentToken(effect.tokenId) : null;
    var tokEl = tok ? tokenEls[tok.id] : null;
    if(effect.tokenId&&!tokEl)return;
    if(tok && !isMaster() && (effect.kind==='dano'||effect.kind==='cura') && !hpOf(tok)?.visible)return;
    var x = tok ? tok.x : +effect.x || 0, y = tok ? tok.y : +effect.y || 0;
    var layer=tokEl||$('#float-layer');if(!layer)return;
    var el=document.createElement('div');
    var rotulos={buff:'Buff',debuff:'Debuff',escudo:'Escudo',cura:'Cura',dano:'Dano'};
    var kind=Object.hasOwn(rotulos,effect.kind)?effect.kind:'buff';
    var n=Number(effect.amount), numeric=effect.amount!=null&&Number.isFinite(n);
    el.className='float-num fx-'+kind+(tokEl?' mesa-token-num':'');
    el.setAttribute('aria-hidden','true');
    if(numeric&&(kind==='cura'||kind==='dano')){
      el.textContent=(kind==='cura'?'+':'−')+Math.abs(n)+' PV';
    }else el.textContent=rotulos[kind]+(numeric?' '+n:'');
    if(tokEl) {
      // Attached to the token, so the same fog occludes both the portrait and its cue.
      el.style.fontSize=Math.round(Math.min(76,16/Math.max(.2,view.scale)))+'px';
      var prior=tokEl.querySelector(':scope > .mesa-token-num');
      if(prior)prior.remove();
      pulsoMesa(tokEl,kind);
    }else{
      el.style.left=(view.x+x*view.scale)+'px';
      el.style.top=(view.y+y*view.scale-34)+'px';
    }
    layer.appendChild(el);
    setTimeout(function(){el.remove();},mesaTemAnimacao()?1250:950);
  }
  function renderTokens() {
    var layer = $('#token-layer');
    var toks = (S().tokens || []).filter(function (t) {
      return isMaster() || t.layer !== 'secret'; // secreta nunca p/ jogador (servidor também filtra)
    });
    var seen = {}, ini=iniData();
    var idsAtivos = new Set(ini.activeEntryIds || (ini.turnId ? [ini.turnId] : []));
    var tokensAtivos = new Set((ini.entries || []).filter(function (e) { return idsAtivos.has(e.id); }).map(function (e) { return e.tokenId; }));
    toks.forEach(function (t) {
      seen[t.id] = true;
      var el = tokenEls[t.id];
      if (!el) { el = buildToken(t); tokenEls[t.id] = el; layer.appendChild(el); }
      var size = tokenSize(t);
      el.style.width = size + 'px'; el.style.height = size + 'px';
      if (!dragging || dragging.id !== t.id) animateElTo(el, t.x, t.y);
      el.style.zIndex = t.layer === 'secret' ? 20 : t.layer === 'map' ? 5 : 15;
      el.classList.toggle('mine', t.ownerId === me().id);
      el.classList.toggle('secret', t.layer === 'secret');
      el.classList.toggle('draggable', canMove(t));
      el.classList.toggle('selected', t.id === selectedId);
      var tokenAtivo=tokensAtivos.has(t.id);
      var turnoToken=tokenAtivo?String(ini.round)+'|'+String(ini.turnId):null;
      var entrouNoTurno=tokenAtivo&&el._turnoVisual!==turnoToken;
      el._turnoVisual=turnoToken;
      el.classList.toggle('ini-current',tokenAtivo);
      el.style.opacity = (t.layer === 'secret' && activeLayer !== 'secret') ? .55 : 1;
      var conds = conditionsOf(t);
      var hp = hpOf(t);
      var hpPin=hp&&(hp.visible||isMaster())?hp.current:null;
      if (hpPin !== null && hpVisto[t.id] != null && hpPin !== hpVisto[t.id] && pluginOn('effects')) {
        var deltaHp = hp.current - hpVisto[t.id];
        setTimeout(function () {
          mostrarEfeito({ kind: deltaHp > 0 ? 'cura' : 'dano', tokenId: t.id,
            x: t.x, y: t.y, amount: deltaHp });
        }, 30);
      }
      if (hpPin!==null) hpVisto[t.id]=hpPin;else delete hpVisto[t.id];
      var showHp = !!(hp && hp.visible);
      el.classList.toggle('has-hp', showHp);
      var caido = !!(hp && hp.current <= 0) ||
        conds.some(function (c) { return c.id === 'caido'; });
      el.classList.toggle('down', !!((showHp && hp.current <= 0) ||
        conds.some(function (c) { return c.id === 'caido'; })));
      if (!el._breath) { // ritmo próprio, estável por token (sem exército sincronizado)
        var h = 0, idTxt = String(t.id || '');
        for (var i = 0; i < idTxt.length; i++) h = (h * 31 + idTxt.charCodeAt(i)) >>> 0;
        var dur = 2.8 + (h % 9) * 0.18;
        el.style.setProperty('--breath-dur', dur.toFixed(2) + 's');
        el.style.setProperty('--breath-delay', (-((h % 100) / 100) * dur).toFixed(2) + 's');
        el._breath = true;
      }
      el.classList.toggle('breathing',
        breathing && !liteTable && !caido && !(dragging && dragging.id === t.id));
      var luz = lightOf(t);
      el.classList.toggle('lit', !!(luz && luz.on));
      var sig = (t.name || '') + '|' + (t.image || '') + '|' + size + '|' +
        JSON.stringify(conds) + '|' + JSON.stringify(hp) + '|' + t.defense + '|' + (luz && luz.on);
      if (el._sig !== sig) { el._sig = sig; fillToken(el, t, size); }
      if(entrouNoTurno)pulsoMesa(el,'turno');
      var vidaTxt = hp && hp.visible ? ' — vida ' + hp.current + '/' + hp.max +
        (hp.current <= 0 ? ' (caído)' : '') : '';
      var luzTxt = luz && luz.on ? ' — tocha acesa (' + luz.radius + ' casas)' : '';
      el.setAttribute('aria-label', 'Token ' + (t.name || 'sem nome') + vidaTxt + luzTxt +
        (conds.length ? ' — condições: ' +
          conds.map(function (c) { return c.nome; }).join(', ') : ''));
      el.title = (t.name || 'Token') + (t.npcPhrase ? '\n' + t.npcPhrase : '') +
        (hp && hp.visible ? '\nVida: ' + hp.current + '/' + hp.max : '') +
        (luz && luz.on ? '\nTocha acesa: ' + luz.radius + ' casas' : '') + (conds.length
        ? '\nCondições: ' + conds.map(function (c) { return c.nome; }).join(', ') : '');
    });
    Object.keys(tokenEls).forEach(function (id) {
      if (!seen[id]) { tokenEls[id].remove(); delete tokenEls[id]; delete hpVisto[id]; if (selectedId === id) select(null); }
    });
  }
  function fillToken(el, t, size) {
    el.innerHTML = '';
    var body = document.createElement('div'); body.className = 'token-body';
    var done = false;
    // corpo inteiro / arte do personagem vem do módulo de ficha, se ele oferecer
    if (window.FichaToken && typeof window.FichaToken.renderToken === 'function') {
      try { window.FichaToken.renderToken(body, t); done = body.childNodes.length > 0; } catch (e) {}
    }
    if (!done) {
      if (t.image) {
        var img = document.createElement('img'); img.src = t.image; img.alt = ''; img.draggable = false;
        body.appendChild(img);
      } else {
        var ini = document.createElement('span'); ini.className = 'token-initial';
        ini.style.fontSize = Math.max(16, size * .42) + 'px';
        ini.textContent = (t.name || '?').trim().charAt(0).toUpperCase() || '?';
        body.appendChild(ini);
      }
    }
    el.appendChild(body);
    if (t.name) {
      var nm = document.createElement('span'); nm.className = 'token-name'; nm.textContent = t.name;
      nm.style.fontSize = Math.max(12, Math.min(17, size * .24)) + 'px';
      el.appendChild(nm);
    }
    var hp = hpOf(t);
    var hud = document.createElement('span');
    hud.className = 'token-hud';
    if (hp && hp.visible) {
      var pct = Math.round((hp.current / hp.max) * 100);
      var bar = document.createElement('span');
      bar.className = 'token-hp' + (pct <= 30 ? ' low' : '');
      bar.title = 'Vida ' + hp.current + '/' + hp.max;
      var fill = document.createElement('span');
      fill.className = 'token-hp-fill'; fill.style.width = pct + '%';
      var num = document.createElement('span');
      num.className = 'token-hp-num'; num.textContent = hp.current + '/' + hp.max;
      bar.appendChild(fill); bar.appendChild(num);
      bar.setAttribute('aria-hidden', 'true');
      hud.appendChild(bar);
    }
    var conds = conditionsOf(t), luz = lightOf(t);
    var defesa = Number.isFinite(t.defense) && canCondition(t) ? t.defense : null;
    if (conds.length || (luz && luz.on) || defesa !== null) {
      var wrap = document.createElement('span'); wrap.className = 'token-conditions';
      var badge = Math.max(18, Math.min(30, Math.round(size * .36)));
      conds.slice(0, 4).forEach(function (c) {
        var b = document.createElement('span'); b.className = 'token-condition';
        b.style.width = badge + 'px'; b.title = c.nome;
        var svg = c.icone && window.FrontiersAssets
          ? window.FrontiersAssets.svgIcone(c.icone) : '';
        if (svg) b.innerHTML = svg; else b.textContent = c.emoji || '✨';
        wrap.appendChild(b);
      });
      if (conds.length > 4) {
        var mais = document.createElement('span');
        mais.className = 'token-condition more';
        mais.style.height = badge + 'px';
        mais.textContent = '+' + (conds.length - 4);
        mais.title = conds.slice(4).map(function (c) { return c.nome; }).join(', ');
        wrap.appendChild(mais);
      }
      if (defesa !== null || (luz && luz.on)) {
        var extra = document.createElement('span'); extra.className = 'token-status-chip';
        extra.textContent = (defesa !== null ? '🛡 ' + defesa : '') +
          (luz && luz.on ? (defesa !== null ? ' · ' : '') + '◈' : '');
        extra.title = (defesa !== null ? 'Defesa ' + defesa : '') +
          (luz && luz.on ? (defesa !== null ? ' · ' : '') + 'Luz acesa' : '');
        wrap.appendChild(extra);
      }
      hud.insertBefore(wrap, hud.firstChild);
    }
    if (hud.childNodes.length) el.appendChild(hud);
  }
  function cancelTokenDrag() {
    if (!dragging) return false;
    var d = dragging, el = tokenEls[d.id], t = currentToken(d.id);
    dragging = null;
    if (el) {
      el.classList.remove('dragging','grid-snapped');
      placeEl(el, t ? t.x : d.prevX, t ? t.y : d.prevY);
      if (el.hasPointerCapture(d.pointer)) el.releasePointerCapture(d.pointer);
    }
    scheduleFogLight();
    return true;
  }
  function tokenDestination(x, y, t, free) {
    var g = grid();
    if (snap && !free && g.size > 0) {
      // x/y are the CENTRE of the token. A whole 2×2 or 4×4 token
      // straddles a grid intersection, other tokens centre in one square.
      var cells = t ? tokenSize(t) / g.size : 1;
      var whole = Math.round(cells);
      var inset = whole >= 2 && Math.abs(cells - whole) < .011 && whole % 2 === 0 ? 0 : g.size / 2;
      var ax = g.offsetX + inset, ay = g.offsetY + inset;
      x = Math.round((x - ax) / g.size) * g.size + ax;
      y = Math.round((y - ay) / g.size) * g.size + ay;
      return {x:Math.round(x*1000)/1000,y:Math.round(y*1000)/1000};
    }
    return {x:Math.round(x),y:Math.round(y)};
  }
  function commitTokenMove(id, target, before, nome) {
    if (target.x === before.x && target.y === before.y) return;
    App.api('token.move', { id: id, tokenId: id, x: target.x, y: target.y }).then(function () {
      registrarDesfazer('mover ' + nome, function () {
        return App.api('token.move', { id: id, tokenId: id, x: before.x, y: before.y });
      });
    }).catch(function (e) {
      App.toast(e.message || 'Não consegui mover o token.');
      var atual = currentToken(id), el = tokenEls[id];
      if (atual && el) placeEl(el, atual.x, atual.y);
      scheduleFogLight();
    });
  }
  function setTapMove(id) {
    tapMoveId = id;
    var btn = $('#tt-tap-move');
    if (btn) {
      btn.setAttribute('aria-pressed', String(!!id));
      btn.textContent = id ? 'Cancelar' : 'Mover';
      btn.setAttribute('aria-label',id?'Cancelar movimento':'Mover por toque');
    }
    $('#stage').classList.toggle('tap-move', !!id);
  }
  function buildToken(t) {
    var el = document.createElement('div');
    el.className = 'token'; el.dataset.tokenGestureId = t.id; el.setAttribute('role', 'button'); el.tabIndex = 0;
    el.addEventListener('pointerdown', function (ev) {
      // Ferramentas de mapa continuam funcionando sobre tokens.
      if (drawOn || fogOn || pingOn || measureOn || tool !== 'move' || ev.button !== 0) return;
      if (tapMoveId) return; // um destino também pode conter outro token
      var tok = currentToken(t.id); if (!tok) return;
      // Um token de outra pessoa continua disponível para um toque, mas não
      // engole o arraste do mapa inteiro quando é o primeiro ponto do gesto.
      if (!canMove(tok)) return;
      ev.stopPropagation();
      select(t.id);
      if (dragging) return;
      el.setPointerCapture(ev.pointerId);
      var p = screenToWorld(ev.clientX, ev.clientY);
      dragging = { id: t.id, pointer: ev.pointerId, sx: ev.clientX, sy: ev.clientY,
        dx: tok.x - p.x, dy: tok.y - p.y, moved: false,
        x: tok.x, y: tok.y, prevX: tok.x, prevY: tok.y, nome: tok.name || 'token' };
      el.classList.add('dragging');
    });
    el.addEventListener('pointermove', function (ev) {
      if (!dragging || dragging.id !== t.id || dragging.pointer !== ev.pointerId) return;
      if (!dragging.moved && Math.hypot(ev.clientX - dragging.sx, ev.clientY - dragging.sy) < (ev.pointerType==='touch'?9:4)) return;
      var p = screenToWorld(ev.clientX, ev.clientY);
      var target = tokenDestination(p.x + dragging.dx, p.y + dragging.dy, currentToken(t.id), ev.altKey);
      var x = target.x, y = target.y;
      dragging.x = x; dragging.y = y; dragging.moved = true;
      el.classList.toggle('grid-snapped',snap&&!ev.altKey);
      el._anim = null; placeEl(el, x, y);
      scheduleFogLight();
    });
    function endDrag(ev) {
      if (!dragging || dragging.id !== t.id || dragging.pointer !== ev.pointerId) return;
      if (ev.type !== 'pointerup') { cancelTokenDrag(); return; }
      var d = dragging; dragging = null;
      el.classList.remove('dragging','grid-snapped');
      if (d.moved) commitTokenMove(t.id, {x:d.x,y:d.y},
        {x:d.prevX,y:d.prevY}, d.nome);
    }
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);
    el.addEventListener('lostpointercapture', endDrag);
    el.addEventListener('dblclick', function () { openSheet(t.id); });
    el.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); select(t.id); }
    });
    return el;
  }
  function currentToken(id) {
    return (S().tokens || []).filter(function (t) { return t.id === id; })[0] || null;
  }
  function select(id) {
    var escolhaNova=id!==selectedId;
    if (escolhaNova) $('#tt-hp-direct-input').value = '';
    if(escolhaNova){
      $('#token-tools').classList.remove('touch-expanded');
      $('#tt-more-mobile').setAttribute('aria-expanded','false');
    }
    if (tapMoveId && tapMoveId !== id) setTapMove(null);
    selectedId = id;
    if (id && selectedPropId) { selectedPropId = null; var pt = $('#prop-tools'); if (pt) pt.hidden = true; renderProps(); }
    var tools = $('#token-tools'), t = id ? currentToken(id) : null;
    if (!t || isSpectator()) {
      tools.hidden = true; conditionOpen = false; hpOpen = false; lightOpen = false; npcOpen = false;
    }
    else {
      tools.hidden = false;
      $('#token-tools-name').textContent = (t.name || 'Token') + (t.npcPhrase ? ' — ' + t.npcPhrase : '');
      var tapBtn = $('#tt-tap-move');
      if (tapBtn) tapBtn.hidden = !canMove(t);
      $('#tt-layer').hidden = !isMaster();
      var mine = isMaster() || t.ownerId === me().id;
      $('#tt-remove').hidden = !mine;
      $('#tt-bigger').hidden = $('#tt-smaller').hidden = !mine;
      $('#tt-conditions').hidden = !canCondition(t);
      $('#tt-hp').hidden = !canHp(t);
      var quickHp = hpOf(t);
      $('#tt-hp-direct').hidden = !canHp(t) || !quickHp;
      if (quickHp && $('#tt-hp-direct-current').textContent !== quickHp.current + '/' + quickHp.max)
        $('#tt-hp-direct-current').textContent = quickHp.current + '/' + quickHp.max;
      $('#tt-aura').hidden = !isMaster() || !pluginOn('vfx');
      $('#tt-light').hidden = !canLight(t);
      $('#tt-npc').hidden = !isMaster();
      var luzSel = lightOf(t);
      $('#tt-light').classList.toggle('active', !!(luzSel && luzSel.on));
      if (!canCondition(t)) conditionOpen = false;
      if (!canHp(t)) hpOpen = false;
      if (!canLight(t)) lightOpen = false;
      if (!isMaster()) npcOpen = false;
    }
    renderConditionPanel();
    renderHpPanel();
    renderLightPanel();
    renderNpcPanel();
    renderTokens();
    if(escolhaNova&&id)pulsoMesa(tokenEls[id],'selecionado');
  }

  /* ================= condições no token ================= */
  function toggleCondition(cond, on) {
    var t = currentToken(selectedId);
    if (!t || !canCondition(t)) return;
    var payload = { tokenId: t.id, condition: cond };
    if (typeof on === 'boolean') payload.on = on;
    App.act('token.condition', payload, UI("Não consegui mexer na condição."))
      .then(function (r) {
        var ficou = !!(r && r.on);
        registrarDesfazer((ficou ? 'ligar ' : 'desligar ') + cond.nome +
          ' em ' + (t.name || 'token'), function () {
            return App.api('token.condition',
              { tokenId: t.id, condition: cond, on: !ficou });
          });
      }).catch(function () {});
  }
  function renderConditionPanel() {
    var panel = $('#condition-panel'); if (!panel) return;
    var t = selectedId ? currentToken(selectedId) : null;
    var btn = $('#tt-conditions');
    if (btn) btn.setAttribute('aria-expanded', conditionOpen && canCondition(t) ? 'true' : 'false');
    if (!conditionOpen || !canCondition(t)) {
      panel.hidden = true; conditionSig = ''; return;
    }
    var conds = conditionsOf(t);
    var sig = t.id + '|' + window.FrontiersIdioma.lang() + '|' + JSON.stringify(conds);
    panel.hidden = false;
    if (sig === conditionSig) return; // não apaga o que a pessoa está digitando
    var nomeAntes = ($('#cond-custom-name') || {}).value || '';
    var emojiAntes = ($('#cond-custom-emoji') || {}).value || '';
    conditionSig = sig;
    var ativas = {};
    conds.forEach(function (c) { ativas[c.id] = c; });
    var icones = (window.FrontiersAssets && window.FrontiersAssets.ICONES) || [];
    var conhecidas = {};
    icones.forEach(function (i) { conhecidas[i.id] = true; });
    var html = '<div class="cond-grid" role="group" aria-label="' + UI("Ligar ou desligar condição") + '">' +
      icones.map(function (i) {
        var on = !!ativas[i.id];
        return '<button type="button" class="cond-btn' + (on ? ' on' : '') +
          '" data-cond-icon="' + esc(i.id) + '" data-cond-nome="' + esc(i.nome) +
          '" aria-pressed="' + on + '" aria-label="' +
          esc((on ? UI("Desligar ") : UI("Ligar ")) + UI(i.nome)) + '" data-label="' +
          esc(UI(i.nome)) + '">' + window.FrontiersAssets.svgIcone(i.id) + '</button>';
      }).join('') + '</div>';
    var proprias = conds.filter(function (c) { return !conhecidas[c.id]; });
    if (proprias.length) {
      html += '<div class="cond-active">' + proprias.map(function (c) {
        return '<button type="button" class="cond-chip" data-cond-off="' + esc(c.id) +
          '" aria-label="' + UI("Desligar ") + esc(c.nome) + '" data-label="' + UI("Desligar") + '">' +
          esc(c.emoji || '✨') + ' ' + esc(c.nome) + ' ✕</button>';
      }).join('') + '</div>';
    }
    html += '<form class="cond-custom" id="cond-custom-form">' +
      '<input id="cond-custom-name" maxlength="40" placeholder="' + UI("Condição própria…") + '" ' +
      'aria-label="' + UI("Nome da condição própria") + '" autocomplete="off">' +
      '<input id="cond-custom-emoji" maxlength="8" placeholder="✨" ' +
      'aria-label="' + UI("Emoji da condição própria") + '" autocomplete="off">' +
      '<button type="submit" class="btn primary" aria-label="' + UI("Adicionar condição própria") + '">+</button>' +
      '</form>';
    panel.innerHTML = html;
    $('#cond-custom-name').value = nomeAntes;
    $('#cond-custom-emoji').value = emojiAntes;
    $$('[data-cond-icon]', panel).forEach(function (b) {
      b.addEventListener('click', function () {
        toggleCondition({ id: b.getAttribute('data-cond-icon'),
          nome: b.getAttribute('data-cond-nome'),
          icone: b.getAttribute('data-cond-icon') });
      });
    });
    $$('[data-cond-off]', panel).forEach(function (b) {
      b.addEventListener('click', function () {
        var c = ativas[b.getAttribute('data-cond-off')];
        if (c) toggleCondition(c, false);
      });
    });
    $('#cond-custom-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var nome = $('#cond-custom-name').value.trim();
      var emoji = $('#cond-custom-emoji').value.trim() || '✨';
      if (!nome) { App.toast(UI("Dá um nome pra condição.")); return; }
      $('#cond-custom-name').value = ''; $('#cond-custom-emoji').value = '';
      conditionSig = ''; // força redesenhar já com a nova condição
      toggleCondition({ nome: nome, emoji: emoji }, true);
    });
  }

  /* ================= ficha rápida de NPC (só mestre) ================= */
  function renderNpcPanel() {
    var panel = $('#npc-panel'); if (!panel) return;
    var t = selectedId ? currentToken(selectedId) : null;
    var btn = $('#tt-npc');
    if (btn) btn.setAttribute('aria-expanded', npcOpen && isMaster() && t ? 'true' : 'false');
    if (!npcOpen || !isMaster() || !t) { panel.hidden = true; npcSig = ''; return; }
    var sig = t.id + '|' + (t.name || '') + '|' + (t.npcPhrase || '') + '|' + !!t.npcPhraseVisible;
    panel.hidden = false;
    if (sig === npcSig) return;
    npcSig = sig;
    panel.innerHTML = '<form class="npc-form" id="npc-form">' +
      '<label>Nome<input id="npc-name" maxlength="40" value="' + esc(t.name || '') + '"></label>' +
      '<label>Uma frase<input id="npc-phrase" maxlength="140" value="' + esc(t.npcPhrase || '') +
      '" placeholder="Ex.: foge se perder metade da vida"></label>' +
      '<label class="check"><input type="checkbox" id="npc-phrase-visible"' +
      (t.npcPhraseVisible ? ' checked' : '') + '> Mostrar a frase aos jogadores</label>' +
      '<button type="submit" class="btn primary">Salvar</button></form>';
    $('#npc-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      App.act('token.move', { id: t.id, name: $('#npc-name').value.trim() || t.name,
        npcPhrase: $('#npc-phrase').value.trim(),
        npcPhraseVisible: $('#npc-phrase-visible').checked },
        'Não consegui salvar o NPC.').then(function () { npcSig = ''; }).catch(function () {});
    });
  }

  /* ================= barra de vida no token ================= */
  var hpRapidoRascunho = { tokenId: '', value: '' };
  function ajusteHP(h) {
    return h && h.max > 0 ? { current: h.current, max: h.max, visible: h.visible !== false } : null;
  }
  function ajustarVida(payload, rotulo) {
    var t = currentToken(selectedId);
    if (!t || !canHp(t)) return Promise.resolve(null);
    var antesNaTela = hpOf(t);
    return App.act('token.hp', Object.assign({ tokenId: t.id }, payload),
      'Não consegui mexer na vida.').then(function (r) {
        var antes = Object.hasOwn(r, 'hpBefore') ? ajusteHP(r.hpBefore) : antesNaTela;
        var depois = ajusteHP(r.hp);
        if (JSON.stringify(antes) !== JSON.stringify(depois)) {
          registrarDesfazer(rotulo + ' de ' + (t.name || 'token'), function () {
            return App.api('token.hp', Object.assign({ tokenId: t.id, expected: depois },
              antes || { remove: true }));
          });
        }
        return r;
      }).catch(function () { return null; });
  }
  function renderHpPanel() {
    var panel = $('#hp-panel'); if (!panel) return;
    var t = selectedId ? currentToken(selectedId) : null;
    var btn = $('#tt-hp');
    if (btn) btn.setAttribute('aria-expanded', hpOpen && canHp(t) ? 'true' : 'false');
    if (!hpOpen || !canHp(t)) { panel.hidden = true; hpSig = ''; return; }
    var hp = hpOf(t), ligada = sheetLife(t);
    var sig = t.id + '|' + JSON.stringify(hp) + '|' + ligada;
    panel.hidden = false;
    if (sig === hpSig) return; // não apaga o máximo que a pessoa está digitando
    var maxAntes = ($('#hp-max-input') || {}).value || '';
    hpSig = sig;
    var html;
    if (!hp) {
      html = '<div class="hp-row"><strong>♥ Barra de vida</strong></div>' +
        '<form class="hp-form" id="hp-create-form">' +
        '<label>Atual<input id="hp-current-input" type="number" min="0" max="9999" value="10"></label>' +
        '<label>Máximo<input id="hp-max-input" type="number" min="1" max="9999" value="10"></label>' +
        '<button type="submit" class="btn primary">Criar</button></form>';
    } else {
      html = '<div class="hp-row">' +
        '<button type="button" class="hp-btn" id="hp-minus" aria-label="Diminuir vida" data-label="−1 vida">−</button>' +
        '<span class="hp-num">♥ ' + hp.current + '<small>/' + hp.max + '</small></span>' +
        '<button type="button" class="hp-btn" id="hp-plus" aria-label="Aumentar vida" data-label="+1 vida">+</button>' +
        '</div>' +
        '<div class="hp-fast" role="group" aria-label="Aplicar dano ou cura">' +
        '<label for="hp-fast-amount">Dano ou cura</label><div class="hp-fast-controls">' +
        '<input id="hp-fast-amount" type="number" inputmode="numeric" min="1" max="9999" step="1" placeholder="PV">' +
        '<button type="button" class="btn small danger" data-hp-fast="damage">Dano</button>' +
        '<button type="button" class="btn small primary" data-hp-fast="heal">Cura</button></div></div>' +
        '<form class="hp-form" id="hp-max-form">' +
        '<label>Máximo<input id="hp-max-input" type="number" min="1" max="9999" value="' + hp.max + '"></label>' +
        '<button type="submit" class="btn">Definir máximo</button></form>' +
        '<div class="hp-actions">' +
        '<button type="button" class="btn" id="hp-visible" aria-pressed="' + hp.visible + '">' +
          (hp.visible ? '👁 Barra visível' : '🙈 Barra oculta') + '</button>' +
        (ligada ? '' :
          '<button type="button" class="btn" id="hp-remove">Remover barra</button>') +
        '</div>' +
        (ligada ? '<p class="hp-note">Ligada à barra ♥ Vida da ficha: mexer aqui muda lá e vice-versa.</p>' : '') +
        (hp.current <= 0 ? '<p class="hp-note">Vida zerada: token caído no mapa.</p>' : '');
    }
    panel.innerHTML = html;
    if (maxAntes && $('#hp-max-input')) $('#hp-max-input').value = maxAntes;
    var criar = $('#hp-create-form');
    if (criar) criar.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var max = Math.max(1, Math.min(9999, Math.round(+$('#hp-max-input').value || 10)));
      var atual = Math.max(0, Math.min(max, Math.round(+$('#hp-current-input').value || 0)));
      hpSig = '';
      ajustarVida({ current: atual, max: max, visible: true }, 'criar barra de vida');
    });
    var menos = $('#hp-minus'), mais = $('#hp-plus');
    if (menos) menos.addEventListener('click', function () {
      ajustarVida({ delta: -1 }, 'diminuir vida');
    });
    if (mais) mais.addEventListener('click', function () {
      ajustarVida({ delta: 1 }, 'aumentar vida');
    });
    var amount = $('#hp-fast-amount');
    if (amount) {
      if (hpRapidoRascunho.tokenId === t.id) amount.value = hpRapidoRascunho.value;
      amount.addEventListener('input', function () { hpRapidoRascunho = { tokenId: t.id, value: amount.value }; });
      $$('[data-hp-fast]', panel).forEach(function (action) {
        action.addEventListener('click', function () {
          var atual = currentToken(selectedId);
          if (!atual || atual.id !== t.id || !canHp(atual) || !hpOf(atual)) return;
          var value = amount.valueAsNumber;
          if (!Number.isInteger(value) || value < 1 || value > 9999) {
            App.toast('Informe um valor inteiro entre 1 e 9999 PV.'); amount.focus(); return;
          }
          var heal = action.dataset.hpFast === 'heal';
          $$('[data-hp-fast]', panel).forEach(function (b) { b.disabled = true; });
          ajustarVida({ delta: heal ? value : -value }, heal ? 'curar' : 'aplicar dano').then(function (r) {
            $$('[data-hp-fast]', panel).forEach(function (b) { b.disabled = false; });
            if (!r || !r.hp) return;
            var anterior = r.hpBefore || hpOf(atual);
            var real = Math.abs(r.hp.current - anterior.current);
            App.toast(real ? (heal ? 'Cura: +' : 'Dano: −') + real + ' PV (' + r.hp.current + '/' + r.hp.max + ').'
              : 'A vida não mudou: o token já estava no limite.');
          });
        });
      });
    }
    var maxForm = $('#hp-max-form');
    if (maxForm) maxForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var max = Math.max(1, Math.min(9999, Math.round(+$('#hp-max-input').value || 1)));
      hpSig = '';
      ajustarVida({ max: max }, 'mudar máximo de vida');
    });
    var vis = $('#hp-visible');
    if (vis) vis.addEventListener('click', function () {
      ajustarVida({ visible: !(hp && hp.visible) },
        hp && hp.visible ? 'ocultar barra de vida' : 'mostrar barra de vida');
    });
    var rem = $('#hp-remove');
    if (rem) rem.addEventListener('click', function () {
      ajustarVida({ remove: true }, 'remover barra de vida');
    });
  }

  /* ================= luz da tocha no token ================= */
  function ajustarLuz(payload, rotulo) {
    var t = currentToken(selectedId);
    if (!t || !canLight(t)) return;
    var antes = lightOf(t); // null = nunca teve luz
    App.act('token.light', Object.assign({ tokenId: t.id }, payload),
      'Não consegui mexer na tocha.').then(function () {
        registrarDesfazer(rotulo + ' de ' + (t.name || 'token'), function () {
          return App.api('token.light', antes
            ? Object.assign({ tokenId:t.id }, antes)
            : { tokenId:t.id, on:false, remove:true });
        });
      }).catch(function () {});
  }
  function renderLightPanel() {
    var panel = $('#light-panel'); if (!panel) return;
    var t = selectedId ? currentToken(selectedId) : null;
    var btn = $('#tt-light');
    if (btn) btn.setAttribute('aria-expanded',
      lightOpen && canLight(t) ? 'true' : 'false');
    if (!lightOpen || !canLight(t)) { panel.hidden = true; lightSig = ''; return; }
    var luz = lightOf(t) || { on: false, radius: 4, rangeM: 6, angle: 360,
      direction: 0, edge: 'suave', kind: 'tocha' };
    var sightRange = sightRangeOf(t);
    var sig = t.id + '|' + JSON.stringify(luz) + '|' + (t.heightM || 0) + '|' + sightRange + '|' + isMaster();
    panel.hidden = false;
    if (sig === lightSig) return;
    lightSig = sig;
    var outros = (S().tokens || []).filter(function (o) {
      return o.id !== t.id && o.layer !== 'secret';
    }).map(function (o) {
      var casas = distanciaReta(o.x - t.x, o.y - t.y) / grid().size;
      return { nome: o.name || 'token', m: casas * grid().metersPerCell };
    }).sort(function (a, b) { return a.m - b.m; }).slice(0, 5);
    function opcoes(valores, atual, fmt) {
      return valores.map(function (v) {
        return '<button type="button" class="light-size' + (v === atual ? ' on' : '') +
          '" data-light-set="' + v + '" aria-pressed="' + (v === atual) + '">' +
          fmt(v) + '</button>';
      }).join('');
    }
    panel.innerHTML =
      '<div class="light-row"><span class="light-title">🔦 Luz e visão</span>' +
      '<button type="button" class="btn' + (luz.on ? '' : ' primary') + '" id="light-toggle" ' +
      'aria-pressed="' + luz.on + '">' + (luz.on ? UI("Apagar") : 'Acender') + '</button>' +
      '<button type="button" class="btn ghost" id="light-remove">Remover luz</button></div>' +
      '<label class="light-slider">Alcance: <b>' + luz.rangeM + ' m</b>' +
      '<input id="light-range" type="range" min="1.5" max="30" step="1.5" value="' + luz.rangeM + '"></label>' +
      ("<div class=\"light-sizes\" role=\"group\" aria-label=\"" + UI("Tipo de luz") + "\" data-light-group=\"kind\">") +
      opcoes(['tocha', 'lanterna', 'sol', 'magica'], luz.kind, function (v) {
        return { tocha: UI("🔥 Tocha"), lanterna: UI("🔦 Lanterna"), sol: UI("☀ Sol"), magica: UI("✨ Mágica") }[v];
      }) + '</div>' +
      ("<div class=\"light-sizes\" role=\"group\" aria-label=\"" + UI("Ângulo da luz") + "\" data-light-group=\"angle\">") +
      opcoes([360, 120, 90, 60, 45], luz.angle, function (v) {
        return v === 360 ? UI("◯ Volta toda") : '◐ Cone ' + v + '°';
      }) + '</div>' +
      (luz.angle < 360
        ? ("<label class=\"light-slider\">" + UI("Direção do cone:") + " <b>") + luz.direction + '°</b>' +
          '<input id="light-direction" type="range" min="0" max="359" step="5" value="' + luz.direction + '"></label>' +
          ("<div class=\"light-sizes\"><button type=\"button\" class=\"light-size\" id=\"light-rot-l\">" + UI("↺ Girar -15°") + "</button>") +
          ("<button type=\"button\" class=\"light-size\" id=\"light-rot-r\">" + UI("↻ Girar +15°") + "</button></div>")
        : '') +
      ("<div class=\"light-sizes\" role=\"group\" aria-label=\"" + UI("Borda da luz") + "\" data-light-group=\"edge\">") +
      opcoes(['suave', 'pontilhada'], luz.edge, function (v) {
        return v === 'suave' ? UI("Borda suave") : UI("Borda pontilhada");
      }) + '</div>' +
      ("<label class=\"light-slider\">" + UI("Altura do token:") + " <b>") + (t.heightM || 0) + ' m</b>' +
      '<input id="token-height" type="range" min="0" max="15" step="0.5" value="' + (t.heightM || 0) + '"></label>' +
      (outros.length
        ? ("<p class=\"light-note\">" + UI("Distâncias:") + " ") + outros.map(function (o) {
            return esc(o.nome) + ' a ' + o.m.toFixed(1).replace('.', ',') + ' m';
          }).join(' · ') + '</p>'
        : '') +
      ("<p class=\"light-note\">" + UI("A luz ilumina o mapa; paredes e portas fechadas cortam o feixe. A névoa manual continua por cima.") + "</p>") +
      (isMaster() ? ("<form id=\"token-sight-form\"><label class=\"light-slider\">" + UI("Visão própria (m)") + " ") +
        ("<input type=\"number\" id=\"token-sight-range\" min=\"1.5\" max=\"60\" step=\"0.1\" placeholder=\"" + UI("Automática") + "\" value=\"") +
        (sightRange === null ? '' : sightRange) + '"></label>' +
        ("<button class=\"btn small\" type=\"submit\">" + UI("Salvar visão") + "</button>") +
        ("<p class=\"light-note\">" + UI("Funciona com a Visão dinâmica ligada. Preencha para separar a visão da tocha; deixe vazio para manter o modo anterior.") + "</p></form>") : '');
    on('token-sight-form', 'submit', function (ev) {
      ev.preventDefault();
      var input = $('#token-sight-range');
      var value = input.value === '' ? null : input.valueAsNumber;
      App.act('token.move', { id:t.id, sightRangeM:value }, UI("Não consegui salvar a visão."))
        .then(function () { App.toast(UI("Alcance de visão salvo.")); }).catch(function () {});
    });
    function enviar(extra, rotulo) {
      ajustarLuz(Object.assign({}, luz, extra, { on: true }), rotulo);
    }
    $('#light-toggle').addEventListener('click', function () {
      ajustarLuz(Object.assign({}, luz, { on: !luz.on }),
        luz.on ? 'apagar a luz' : 'acender a luz');
    });
    $('#light-remove').addEventListener('click', function () {
      ajustarLuz({ on: false, remove: true }, 'remover a luz');
    });
    $('#light-range').addEventListener('change', function (ev) {
      enviar({ rangeM: +ev.target.value,
        radius: Math.max(1, Math.round(+ev.target.value / grid().metersPerCell)) },
        'mudar o alcance da luz');
    });
    var dir = $('#light-direction');
    if (dir) dir.addEventListener('change', function (ev) {
      enviar({ direction: +ev.target.value }, 'girar o cone');
    });
    var rl = $('#light-rot-l'), rr = $('#light-rot-r');
    if (rl) rl.addEventListener('click', function () {
      enviar({ direction: luz.direction - 15 }, 'girar o cone');
    });
    if (rr) rr.addEventListener('click', function () {
      enviar({ direction: luz.direction + 15 }, 'girar o cone');
    });
    $$('[data-light-group]', panel).forEach(function (grupo) {
      var campo = grupo.getAttribute('data-light-group');
      $$('[data-light-set]', grupo).forEach(function (b) {
        b.addEventListener('click', function () {
          var valor = b.getAttribute('data-light-set');
          var extra = {};
          extra[campo] = campo === 'angle' ? +valor : valor;
          enviar(extra, 'ajustar a luz');
        });
      });
    });
    $('#token-height').addEventListener('change', function (ev) {
      App.act('token.move', { id: t.id, tokenId: t.id, heightM: +ev.target.value },
        'Não consegui mudar a altura.').catch(function () {});
    });
  }

  /* ================= props de mapa =================
     Objetos de cena sob os tokens: medieval/cartoon (SVG próprio) ou imagem
     importada. Dono e mestre movem/redimensionam/apagam; secreta é do mestre;
     espectador só vê. Ctrl+Z desfaz pôr/mover/redimensionar/camada/apagar. */
  function props() { return S().props || []; }
  function currentProp(id) {
    return props().filter(function (p) { return p.id === id; })[0] || null;
  }
  function canEditProp(prop) {
    return !!prop && !isSpectator() && (isMaster() || prop.ownerId === me().id);
  }
  function renderTerrain() {
    var layer = $('#terrain-layer'); if (!layer) return;
    var zonas = S().terrain || [];
    layer.innerHTML = zonas.map(function (z) {
      var rotulo = z.kind === 'cobertura' ? '🧱 cobertura +2 defesa'
        : z.kind === 'dificil' ? '🪨 terreno difícil ×2 movimento' : '⚠ perigoso';
      return '<div class="terrain-zone terrain-' + esc(z.kind) + (z.secret ? ' secret' : '') +
        '" style="left:' + (+z.x) + 'px;top:' + (+z.y) + 'px;width:' + (+z.w) +
        'px;height:' + (+z.h) + 'px"><span>' + esc(z.name || rotulo) + '</span></div>';
    }).join('');
  }
  function renderProps() {
    renderTerrain();
    var layer = $('#prop-layer'); if (!layer) return;
    var lista = props().filter(function (prop) {
      return isMaster() || prop.layer !== 'secreta';
    });
    var seen = {};
    lista.forEach(function (prop) {
      seen[prop.id] = true;
      var el = propEls[prop.id];
      if (!el) { el = buildProp(prop); propEls[prop.id] = el; layer.appendChild(el); }
      var size = Math.max(24, Math.min(600, +prop.size || 96));
      el.style.width = size + 'px'; el.style.height = size + 'px';
      if (!propDragging || propDragging.id !== prop.id) animateElTo(el, prop.x, prop.y);
      el.classList.toggle('secret', prop.layer === 'secreta');
      el.classList.toggle('draggable', canEditProp(prop));
      el.classList.toggle('selected', prop.id === selectedPropId);
      el.style.opacity = (prop.layer === 'secreta' && activeLayer !== 'secret') ? .62 : 1;
      var sig = prop.kind + '|' + prop.style + '|' + (prop.image || '');
      if (el._sig !== sig) {
        el._sig = sig;
        el.innerHTML = '';
        if (prop.kind === 'imagem' && prop.image) {
          var img = document.createElement('img');
          img.src = prop.image; img.alt = ''; img.draggable = false;
          el.appendChild(img);
        } else if (window.FrontiersAssets) {
          el.innerHTML = window.FrontiersAssets.svgProp(prop.kind, prop.style);
        }
      }
      el.title = prop.name || 'Prop';
      el.setAttribute('aria-label', 'Prop ' + (prop.name || prop.kind) +
        (prop.layer === 'secreta' ? ' (camada secreta)' : ''));
    });
    Object.keys(propEls).forEach(function (id) {
      if (!seen[id]) {
        propEls[id].remove(); delete propEls[id];
        if (selectedPropId === id) selectProp(null);
      }
    });
  }
  function buildProp(prop) {
    var el = document.createElement('div');
    el.className = 'prop'; el.setAttribute('role', 'button'); el.tabIndex = 0;
    el.addEventListener('pointerdown', function (ev) {
      if (drawOn || fogOn) return;
      // Leave apontar to the stage's capture/drag lifecycle, including
      // over a prop; otherwise pointerup can strand pingDrag.
      if (pingOn) return;
      ev.stopPropagation();
      var atual = currentProp(prop.id); if (!atual) return;
      selectProp(prop.id);
      if (!canEditProp(atual) || tool !== 'move' || measureOn) return;
      el.setPointerCapture(ev.pointerId);
      var p = screenToWorld(ev.clientX, ev.clientY);
      propDragging = { id: prop.id, pointer:ev.pointerId, dx: atual.x - p.x, dy: atual.y - p.y,
        moved: false, lastSent: 0, x: atual.x, y: atual.y,
        prevX: atual.x, prevY: atual.y, nome: atual.name || 'prop' };
      el.classList.add('dragging');
    });
    el.addEventListener('pointermove', function (ev) {
      if (!propDragging || propDragging.id !== prop.id || propDragging.pointer!==ev.pointerId) return;
      var p = screenToWorld(ev.clientX, ev.clientY);
      var x = p.x + propDragging.dx, y = p.y + propDragging.dy;
      if (propSnap && grid().visible) {
        var g = grid();
        x = Math.round((x - g.offsetX) / g.size) * g.size + g.offsetX;
        y = Math.round((y - g.offsetY) / g.size) * g.size + g.offsetY;
      }
      propDragging.x = x; propDragging.y = y; propDragging.moved = true;
      el._anim = null; placeEl(el, x, y);
      var agora = Date.now();
      if (ev.pointerType!=='touch' && agora - propDragging.lastSent > 160) {
        propDragging.lastSent = agora;
        App.api('prop.move', { id: prop.id, x: Math.round(x), y: Math.round(y) })
          .catch(function () {});
      }
    });
    function endPropDrag(ev) {
      if (!propDragging || propDragging.id !== prop.id || propDragging.pointer!==ev.pointerId) return;
      var d = propDragging; propDragging = null;
      el.classList.remove('dragging');
      if(ev.type!=='pointerup'){var current=currentProp(d.id);if(current)placeEl(el,current.x,current.y);return;}
      if (d.moved) App.act('prop.move',
        { id: prop.id, x: Math.round(d.x), y: Math.round(d.y) },
        'Não consegui mover o prop.').then(function () {
          registrarDesfazer('mover ' + d.nome, function () {
            return App.api('prop.move', { id: prop.id,
              x: Math.round(d.prevX), y: Math.round(d.prevY) });
          });
        }).catch(function () {});
    }
    el.addEventListener('pointerup', endPropDrag);
    el.addEventListener('pointercancel', endPropDrag);
    el.addEventListener('lostpointercapture', endPropDrag);
    el.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selectProp(prop.id); }
    });
    return el;
  }
  function selectProp(id) {
    selectedPropId = id;
    var tools = $('#prop-tools'), prop = id ? currentProp(id) : null;
    if (!prop || !canEditProp(prop)) {
      if (tools) tools.hidden = true;
    } else {
      if (selectedId) select(null);
      tools.hidden = false;
      $('#prop-tools-name').textContent = prop.name || 'Prop';
      $('#pt-layer').hidden = !isMaster();
    }
    renderProps();
  }
  function wireProps() {
    function resizeProp(factor) {
      var prop = currentProp(selectedPropId); if (!prop) return;
      var antes = JSON.parse(JSON.stringify(prop));
      var size = Math.max(24, Math.min(600, Math.round((+prop.size || 96) * factor)));
      App.act('prop.move', { id: prop.id, x: prop.x, y: prop.y, size: size },
        'Não consegui redimensionar o prop.').then(function () {
          registrarDesfazer('redimensionar ' + (antes.name || 'prop'), function () {
            return App.api('prop.move', { id: antes.id, x: antes.x, y: antes.y,
              size: antes.size });
          });
        }).catch(function () {});
    }
    $('#pt-bigger').addEventListener('click', function () { resizeProp(1.25); });
    $('#pt-smaller').addEventListener('click', function () { resizeProp(0.8); });
    $('#pt-layer').addEventListener('click', function () {
      var prop = currentProp(selectedPropId); if (!prop) return;
      var antes = JSON.parse(JSON.stringify(prop));
      var next = prop.layer === 'secreta' ? 'publica' : 'secreta';
      App.act('prop.move', { id: prop.id, x: prop.x, y: prop.y, layer: next },
        'Não consegui trocar a camada do prop.').then(function () {
          registrarDesfazer('trocar camada de ' + (antes.name || 'prop'), function () {
            return App.api('prop.move', { id: antes.id, x: antes.x, y: antes.y,
              layer: antes.layer });
          });
          App.toast(next === 'secreta' ? 'Prop escondido na camada secreta.'
            : 'Prop visível pra mesa.');
        }).catch(function () {});
    });
    $('#pt-remove').addEventListener('click', function () {
      var prop = currentProp(selectedPropId); if (!prop) return;
      if (!confirm('Remover o prop ' + (prop.name || '') + ' do mapa?')) return;
      var copia = JSON.parse(JSON.stringify(prop));
      App.act('prop.remove', { id: prop.id }, 'Não consegui remover o prop.')
        .then(function () {
          registrarDesfazer('remover ' + (copia.name || 'prop'), function () {
            return App.api('prop.add', copia);
          });
          selectProp(null);
        }).catch(function () {});
    });
    $('#pt-close').addEventListener('click', function () { selectProp(null); });
  }

  /* ================= portas ================= */
  function renderDoors() {
    var layer = $('#door-layer');
    layer.innerHTML = '';
    doors().forEach(function (d) {
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'door' + (d.open ? ' open' : '');
      btn.style.left = ((d.x1 + d.x2) / 2) + 'px';
      btn.style.top = ((d.y1 + d.y2) / 2) + 'px';
      var hit = Math.max(44, Math.min(120, 46 / view.scale)); // alvo >=44px na tela
      btn.style.width = hit + 'px'; btn.style.height = hit + 'px';
      btn.setAttribute('aria-label', d.open ? 'Fechar porta' : 'Abrir porta');
      btn.title = d.open ? 'Fechar porta' : 'Abrir porta';
      btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21M3.5 21h17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="15" cy="12" r="1.4" fill="currentColor"/></svg>';
      btn.addEventListener('pointerdown', function (ev) { if (!drawOn) ev.stopPropagation(); });
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (measureOn || drawOn) return;
        if (isSpectator()) { App.toast('Espectador só assiste :)'); return; }
        App.act('door.toggle', { id: d.id, doorId: d.id },
          'Não consegui mexer na porta.').catch(function () {});
      });
      layer.appendChild(btn);
    });
  }

  /* ================= presença / topo / cortina ================= */
  var topSig = '';
  function renderTop() {
    setMesaLabel('#room-code-label',App.roomCode()||'');
    setMesaLabel('#mesa-titulo',S().name||'Frontiers');
    setMesaLabel('#mesa-papel',window.FrontiersIdioma.t(isMaster()?'MESTRE DA MESA':isSpectator()?'ESPECTADOR':'JOGADOR'));
    var chip = $('#table-online-count');
    var participantRoles = ['jogador', 'player', 'mestre', 'master', 'host', 'gm'];
    var active = new Set(members().filter(function (m) { return m.online && participantRoles.includes(m.role); }).map(function (m) { return m.id; })).size;
    var label = active + ' ' + window.FrontiersIdioma.t(active === 1 ? 'participante on-line' : 'participantes on-line');
    if (chip.title !== label) {
      chip.title = label;
      chip.setAttribute('aria-label', label);
      chip.querySelector('span').textContent = active + ' ' + window.FrontiersIdioma.t('on-line');
    }
    chip.hidden = false;
    var sigTopo = members().map(function (m) {
      return m.id + m.name + m.role + (m.online ? '1' : '0');
    }).join('|');
    if (sigTopo !== topSig) {
      topSig = sigTopo;
      $('#presence').innerHTML = members().map(function (m) {
      var master = ['mestre', 'master', 'host', 'gm'].indexOf(m.role) >= 0;
        return '<span class="presence-dot' + (master ? ' master' : '') + (m.online ? ' online' : ' offline') + '" title="' +
          esc(m.name) + ' · ' + esc(roleLabel(m.role)) + (m.online ? ' · online' : ' · offline') + '"><i>' +
          esc((m.name || '?').charAt(0).toUpperCase()) + '</i><span>' + esc(m.name) + '</span></span>';
      }).join('');
    }
    var curtainOn = !!S().curtain;
    $('#curtain').hidden = !(curtainOn && !isMaster()); // opaca p/ jogador; mestre continua vendo a cena
  }

  /* ================= chat ================= */
  function syncChatTo() {
    var sel = $('#chat-to'); if (!sel) return;
    var pessoas = members().filter(function (m) {
      return m.id !== me().id && m.role !== 'espectador' && m.role !== 'spectator';
    });
    var missing = chatTo && !pessoas.some(function (m) { return m.id === chatTo; });
    var html = '<option value="">' + esc(UI('👥 Todos')) + '</option>' + pessoas.map(function (m) {
      return '<option value="' + esc(m.id) + '">🤫 ' + esc(m.name) + '</option>';
    }).join('');
    if (missing) html += '<option value="' + esc(chatTo) + '">' +
      esc(chatLabel('Destinatário indisponível', 'Recipient unavailable')) + '</option>';
    if (sel.innerHTML !== html) sel.innerHTML = html;
    sel.value = chatTo;
    sel.classList.toggle('whispering', !!chatTo);
    var input = $('#chat-input');
    if (input) input.placeholder = chatTo
      ? UI('Sussurrar para ') + (memberName(chatTo) || UI('alguém')) + '…' : UI('Fala aí…');
  }
  var chatSig = '', pendingChatSeat = '', failedChat = [], failedChatSig = '';
  function chatLabel(pt,en) { return document.documentElement.lang === 'en' ? en : pt; }
  function chatSeat() { return (App.roomCode() || '') + ':' + (App.memberId() || ''); }
  function chatDestinationAvailable(id) {
    return !id || members().some(function (m) { return m.id === id && !/^(espectador|spectator)$/.test(m.role); });
  }
  function accountForChatSeat() {
    var key = chatSeat();
    if (key !== pendingChatSeat) {
      if (pendingChatSeat && $('#chat-input')) $('#chat-input').value = '';
      pendingChatSeat = key; failedChat = []; chatTo = '';
    }
    return key;
  }
  function renderFailedChat() {
    var box = $('#chat-retry'); if (!box) return;
    box.setAttribute('aria-label',chatLabel('Envios pendentes','Pending messages'));
    box.hidden = !failedChat.length;
    var sig = [document.documentElement.lang, failedChat.map(function (entry) {
      return [entry.id,entry.busy,chatDestinationAvailable(entry.payload.toId)];
    })];
    sig = JSON.stringify(sig);
    if (sig === failedChatSig) return;
    failedChatSig = sig;
    box.replaceChildren();
    if (!failedChat.length) return;
    failedChat.forEach(function (entry) {
      var item = document.createElement('div'); item.className = 'chat-retry-item';
      var dest = document.createElement('strong');
      dest.textContent = entry.payload.toId
        ? chatLabel('Sussurro para ', 'Whisper to ') + entry.toName
        : chatLabel('Mensagem para todos', 'Message to everyone');
      var line = document.createElement('p'); line.textContent = entry.payload.text;
      var tryAgain = document.createElement('button'); tryAgain.type = 'button'; tryAgain.className = 'btn small';
      var available = chatDestinationAvailable(entry.payload.toId);
      tryAgain.disabled = entry.busy || !available;
      tryAgain.textContent = !available ? chatLabel('Destinatário indisponível','Recipient unavailable')
        : entry.busy ? chatLabel('Enviando…','Sending…') : chatLabel('Reenviar ao mesmo destino','Retry to original recipient');
      tryAgain.onclick = function () { sendChatEntry(entry); };
      var dismiss = document.createElement('button'); dismiss.type = 'button'; dismiss.className = 'btn small';
      dismiss.textContent = chatLabel('Dispensar','Dismiss');
      dismiss.disabled = entry.busy;
      dismiss.onclick = function () {
        failedChat = failedChat.filter(function (m) { return m !== entry; }); renderFailedChat();
      };
      var actions = document.createElement('div'); actions.className = 'chat-retry-actions';
      actions.append(tryAgain,dismiss);
      item.append(dest,line,actions); box.append(item);
    });
  }
  async function sendChatEntry(entry) {
    if(entry.seat !== chatSeat() || entry.busy || !chatDestinationAvailable(entry.payload.toId)) return;
    entry.busy = true; renderFailedChat();
    try {
      // Se só o recibo se perdeu, reenviar a mesma tentativa não duplica o chat.
      await App.api('chat', entry.payload, {clientId:entry.id,signal:AbortSignal.timeout(12000)});
      if(entry.seat === chatSeat()) failedChat = failedChat.filter(function (m) { return m !== entry; });
    } catch (e) {
      if(entry.seat !== chatSeat()) return;
      if(!failedChat.includes(entry)) failedChat.push(entry);
      App.toast(chatLabel('Não confirmei o envio. Confira em Envios pendentes.', 'Delivery not confirmed. Check pending messages.'));
    } finally {
      entry.busy = false;
      if(entry.seat === chatSeat()) renderFailedChat();
    }
  }
  function renderChat() {
    accountForChatSeat();
    syncChatTo();
    renderFailedChat();
    var log = $('#chat-log'), msgs = S().chat || [];
    var sigChat = msgs.length + '|' +
      (msgs.length ? msgs[msgs.length - 1].id : '') + '|' +
      ($('#drawer-chat').hidden ? 'fechado' : 'aberto') + '|' + (me().id || '');
    if (sigChat === chatSig && chatInit) { updateBadge(msgs.length); return; }
    chatSig = sigChat;
    var nearBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 90;
    log.innerHTML = msgs.map(function (m) {
      var fromId = m.authorId || m.from || m.memberId;
      var from = m.authorName || memberName(fromId) || m.fromName || m.name || chatLabel('Alguém','Someone');
      var mine = fromId === me().id;
      if (m.kind === 'system') return '<div class="msg system">' + esc(m.text || '') + '</div>';
      if (m.kind === 'whisper') {
        var outro = mine ? m.toId : fromId;
        var rotulo = mine ? chatLabel('🤫 para ','🤫 to ') + (m.toName || memberName(m.toId) || UI('alguém'))
          : chatLabel('🤫 de ','🤫 from ') + from + chatLabel(' · só você',' · only you');
        return '<div class="msg whisper' + (mine ? ' mine' : '') + '" tabindex="0" role="button" ' +
          'data-whisper-to="' + esc(outro || '') + '" title="' + esc(chatLabel('Tocar para responder no sussurro','Tap to reply privately')) + '">' +
          '<span class="from">' + esc(rotulo) + '</span>' +
          '<span class="text">' + esc(m.text || '') + '</span></div>';
      }
      var card = m.card;
      if (card || m.kind === 'roll' || m.kind === 'spell') {
        card = card || {};
        var title = card.title || card.name || (m.kind === 'spell' ? UI('Magia') : chatLabel('Rolagem','Roll'));
        var total = card.total != null ? card.total : (card.result != null ? card.result : '');
        var detail = card.detail || card.formula || card.description || m.text || '';
        var roll = m.roll;
        if (roll && m.kind === 'roll') {
          if (roll.receipt) { title = chatLabel('Rolagem cega','Blind roll'); total = ''; detail = chatLabel('Enviada ao mestre.','Sent to the GM.'); }
          else if (window.Dados && Dados.isAnimating && Dados.isAnimating(roll.id)) {
            title = roll.label || chatLabel('Rolagem','Roll'); total = '🎲'; detail = chatLabel('rolando…','rolling…');
          } else {
            title = roll.label || chatLabel('Rolagem','Roll');
            total = roll.total;
            detail = (roll.dice || []).map(function (g) {
              return g.count + 'd' + g.sides + ' [' + (g.results || []).join(', ') + ']';
            }).join(' + ') + (roll.modifier ? (roll.modifier > 0 ? ' +' : ' ') + roll.modifier : '') +
              ' = ' + roll.total +
              (roll.mode === 'reservada' ? chatLabel(' · reservada',' · private') : roll.mode === 'cega' ? chatLabel(' · cega',' · blind') : '');
          }
        }
        return '<div class="msg card' + (mine ? ' mine' : '') + '"><span class="from">' + esc(from) +
          '</span><span class="card-title">' + esc(title) + '</span>' +
          (total !== '' ? '<div class="card-total">' + esc(total) + '</div>' : '') +
          (detail ? '<div class="card-detail">' + esc(detail) + '</div>' : '') + '</div>';
      }
      return '<div class="msg' + (mine ? ' mine' : '') + '"><span class="from">' + esc(from) +
        '</span><span class="text">' + esc(m.text || '') + '</span></div>';
    }).join('') || '<p class="muted" style="text-align:center">' + esc(UI('Ninguém falou ainda. Quebra o gelo!')) + '</p>';
    if (nearBottom || !chatInit) log.scrollTop = log.scrollHeight;
    if (!chatInit) { chatInit = true; chatSeen = msgs.length; }
    else if (!$('#drawer-chat').hidden) chatSeen = msgs.length;
    updateBadge(msgs.length);
  }
  function updateBadge(total) {
    var badge = $('#chat-badge'), unread = Math.max(0, (total != null ? total : (S().chat || []).length) - chatSeen);
    badge.hidden = unread === 0;
    badge.textContent = unread > 9 ? '9+' : String(unread);
  }

  /* ================= pistas / handouts ================= */
  var CLUE_KINDS = { jornal: 'Jornal', carta: 'Carta', documento: 'Documento',
    cartaz: 'Cartaz', celular: 'Conversa de celular' };
  function clueKind(h) { return CLUE_KINDS[h && h.kind] ? h.kind : 'documento'; }
  function handoutCard(h) {
    var kind = clueKind(h), body = h.body || h.text || '';
    var inner = '';
    if (kind === 'celular' && body) {
      inner = '<div class="clue-chat">' + body.split(/\n+/).filter(Boolean).map(function (linha, i) {
        return '<span class="clue-bubble' + (i % 2 ? ' other' : '') + '">' + esc(linha) + '</span>';
      }).join('') + '</div>';
    } else if (body) {
      inner = body.split(/\n\s*\n/).filter(Boolean).map(function (par) {
        return '<p>' + esc(par) + '</p>';
      }).join('');
    }
    return '<article class="clue-card clue-' + kind + '">' +
      '<span class="clue-kind">' + esc(UI(CLUE_KINDS[kind])) + '</span>' +
      '<h3>' + esc(h.title || UI('Pista')) + '</h3>' +
      (h.image ? '<img src="' + esc(h.image) + '" alt="">' : '') + inner + '</article>';
  }
  function renderHandouts() {
    var list = S().handouts || [];
    if (handoutsSeen === null) { handoutsSeen = {}; list.forEach(function (h) { handoutsSeen[h.id] = 1; }); return; }
    var fresh = list.filter(function (h) { return !handoutsSeen[h.id]; });
    list.forEach(function (h) { handoutsSeen[h.id] = 1; });
    if (fresh.length && !isMaster()) {
      var h = fresh[fresh.length - 1];
      $('#handout-pop-body').innerHTML = handoutCard(h);
      $('#handout-pop').hidden = false;
    }
  }

  /* ================= segredo revelado ================= */
  function secretCard(s) {
    var body = s.body || s.text || '';
    var inner = body ? body.split(/\n\s*\n/).filter(Boolean).map(function (par) {
      return '<p>' + esc(par) + '</p>';
    }).join('') : '';
    return '<article class="secret-card">' +
      '<span class="clue-kind">🔓 Segredo revelado</span>' +
      '<h3>' + esc(s.title || 'Segredo') + '</h3>' + inner + '</article>';
  }
  function showSecret(s) {
    var pop = $('#secret-pop');
    if (!pop || !s) return;
    $('#secret-pop-body').innerHTML = secretCard(s);
    pop.hidden = false;
    pop.classList.remove('secret-in');
    void pop.offsetWidth; // reinicia a animação de entrada
    pop.classList.add('secret-in');
  }
  function renderSecrets() {
    var list = (S().secrets || []).filter(function (s) { return s.revealed; });
    if (secretsSeen === null) {
      secretsSeen = {};
      list.forEach(function (s) { secretsSeen[s.id] = 1; });
      return;
    }
    var fresh = list.filter(function (s) { return !secretsSeen[s.id]; });
    list.forEach(function (s) { secretsSeen[s.id] = 1; });
    if (fresh.length) showSecret(fresh[fresh.length - 1]); // tela de todos, mestre incluído
  }

  /* ================= música + som de ambiente ================= */
  function tocarFaixa(audio, faixa, srcAtual, aviso) {
    var src = !faixa ? null : (typeof faixa === 'string' ? faixa : (faixa.url || faixa.src || null));
    if (src === srcAtual) return srcAtual;
    if (!src) { audio.pause(); audio.removeAttribute('src'); return null; }
    audio.src = src; audio.loop = true;
    var startedAt = faixa && faixa.startedAt;
    audio.addEventListener('loadedmetadata', function once() {
      audio.removeEventListener('loadedmetadata', once);
      if (startedAt && isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = ((Date.now() - startedAt) / 1000) % audio.duration;
      }
    });
    audio.play().catch(function () { App.toast(aviso); });
    return src;
  }
  function renderMusic() {
    musicSrc = tocarFaixa($('#music-audio'), S().music, musicSrc,
      'Tem som na mesa — toca em qualquer lugar pra ouvir.');
    ambienceSrc = tocarFaixa($('#ambience-audio'), S().ambience, ambienceSrc,
      'Tem som de ambiente na mesa — toca em qualquer lugar pra ouvir.');
    $('#music-mute').hidden = !(musicSrc || ambienceSrc);
    syncMute();
  }
  function syncMute() {
    var music = $('#music-audio'), amb = $('#ambience-audio');
    music.muted = musicMuted; amb.muted = musicMuted;
    music.volume = musicVolume; amb.volume = ambienceVolume;
    var btn = $('#music-mute');
    btn.querySelector('.snd-waves').toggleAttribute('hidden', musicMuted);
    btn.querySelector('.snd-x').toggleAttribute('hidden', !musicMuted);
    btn.setAttribute('aria-label', musicMuted ? 'Ouvir som da mesa' : 'Silenciar som da mesa');
    btn.classList.toggle('active', musicMuted);
  }

  /* ================= gavetas + navegação só símbolos ================= */
  var openedDrawer = null, drawerOpener = null;
  function drawerControl(id, which, selected) {
    var control = $(id);
    if (!control) return;
    control.setAttribute('aria-controls', 'drawer-' + which);
    control.setAttribute('aria-expanded', String(selected === which));
  }
  function openDrawer(which, trigger) { // uma gaveta por vez
    if (which) closeBoardTools();
    if (which && vfxAim) cancelarMiraVfx();
    var previous = openedDrawer ? $('#drawer-' + openedDrawer) : null;
    var returnFocus = !which && previous && previous.contains(document.activeElement);
    var opener = drawerOpener;
    if (which && which !== openedDrawer) {
      drawerOpener = trigger && trigger.currentTarget || $('#nav-' + which);
    }
    openedDrawer = which;
    ['chat', 'more', 'initiative'].forEach(function (name) {
      $('#drawer-' + name).hidden = which !== name;
      $('#nav-' + name).classList.toggle('active', which === name);
      drawerControl('#nav-' + name, name, which);
    });
    drawerControl('#combat-bar', 'initiative', which);
    $('#nav-map').classList.toggle('active', !which);
    if (which === 'initiative') { renderInitiative(true); $('#initiative-scroll').scrollTop = 0; }
    var desktopChat = window.innerWidth > 700 && !window.matchMedia('(pointer:coarse)').matches;
    if (which === 'chat') {
      chatSeen = (S().chat || []).length; updateBadge();
      renderChat();
      if (desktopChat) $('#chat-input').focus({ preventScroll: true });
    }
    if (which === 'more') {
      buildHub(true);
      if (openedDrawer && previous !== $('#drawer-more')) $('#drawer-more').scrollTop = 0;
    }
    if (which && trigger && trigger.detail === 0 && !(which === 'chat' && desktopChat)) {
      var title = $('#drawer-' + which).querySelector('.drawer-head h2');
      if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
    } else if (returnFocus) {
      var fallback = previous && $('#nav-' + previous.id.slice('drawer-'.length));
      var focus = opener && opener.isConnected && !opener.hidden ? opener : fallback;
      if (focus) focus.focus({ preventScroll: true });
    }
    if (!which) drawerOpener = null;
  }
  function toggleDrawer(which, trigger) {
    var el = $('#drawer-' + which);
    openDrawer(el.hidden ? which : null, trigger);
  }
  function openSheet(tokenId) {
    if (window.FichaToken && typeof window.FichaToken.abrirFicha === 'function') {
      try { window.FichaToken.abrirFicha(tokenId); return; }
      catch (e) { try { window.FichaToken.abrirFicha(); return; } catch (e2) {} }
    }
    App.toast('A ficha ainda está carregando… tenta de novo em instantes.');
  }
  function openDice() {
    if (window.Dados && typeof window.Dados.abrir === 'function') {
      try { window.Dados.abrir(); return; } catch (e) {}
    }
    App.toast('Os dados ainda estão carregando… tenta de novo em instantes.');
  }
  function wireNavButton(btn, action) {
    if (btn.closest('#main-nav')) {wireTouchControl(btn,action);return;}
    btn.addEventListener('click',action);
  }

  /* ================= iniciativa simples ================= */
  var iniSig = '', iniCallSig = '';
  function meuModificadorIniciativa() {
    var sheet = (S().sheets || {})[me().id] || {};
    var blocos = (sheet.blocos || []).concat(sheet.blocks || []);
    var atributo = blocos.filter(function (b) {
      return b && String(b.nome || b.name || '').toLowerCase() === 'iniciativa';
    })[0];
    if (atributo && isFinite(+atributo.bonus)) return +atributo.bonus;
    var token = (S().tokens || []).filter(function (t) {
      return t.sheetId === me().id || t.ownerId === me().id;
    })[0];
    var mod = token && (token.initiativeModifier != null ? token.initiativeModifier : token.modificador);
    return isFinite(+mod) && mod != null ? +mod : 0;
  }
  function renderIniCall() {
    var box = $('#ini-call'); if (!box) return;
    var ini = iniData(), call = ini.call;
    var pendente = !!(call && !isMaster() && !isSpectator() &&
      (call.pending || []).some(function (m) { return m.id === me().id; }));
    box.hidden = !pendente;
    if (!pendente) { iniCallSig = ''; return; }
    if (iniCallSig !== call.id) {
      iniCallSig = call.id;
      $('#ini-call-mod').value = meuModificadorIniciativa();
    }
  }
  function groupData() { return S().groupRoll || null; }
  function meuModificadorGrupo(label) {
    var sheet = (S().sheets || {})[me().id] || {};
    var blocos = (sheet.blocos || []).concat(sheet.blocks || []);
    var atributo = blocos.filter(function (b) {
      return b && String(b.nome || b.name || '').toLowerCase() ===
        String(label || '').toLowerCase();
    })[0];
    return atributo && isFinite(+atributo.bonus) ? +atributo.bonus : 0;
  }
  var grpCallSig = '';
  function renderGroupCall() {
    var box = $('#grp-call'); if (!box) return;
    var gr = groupData(), call = gr && gr.call;
    var pendente = !!(call && !call.closed && !isMaster() && !isSpectator() &&
      (call.pending || []).some(function (m) { return m.id === me().id; }));
    box.hidden = !pendente;
    if (!pendente) { grpCallSig = ''; return; }
    if (grpCallSig !== call.id) {
      grpCallSig = call.id;
      $('#grp-call-title').textContent = '🎲 Rolar ' + call.label +
        (call.dc != null ? ' (CD ' + call.dc + ')' : '');
      $('#grp-call-mod').value = meuModificadorGrupo(call.label);
    }
  }
  function groupSectionHtml() {
    var gr = groupData(), master = isMaster(), spec = isSpectator();
    var html = '<section class="hub-section"><h3>🎲 Rolagem em grupo</h3>';
    if (master) {
      html += '<label>Teste<input id="grp-label" maxlength="60" placeholder="Ex.: Furtividade"></label>' +
        '<label>Dificuldade (CD, opcional)<input id="grp-dc" type="number" min="-99" max="999" placeholder="Ex.: 15"></label>' +
        '<div class="hub-row"><button type="button" class="btn primary" id="grp-call-all" ' +
        'title="Chama todo mundo para rolar o teste">🎲 Chamar teste para todos</button></div>';
    }
    if (!gr) {
      html += '<p class="muted">Nenhum teste em grupo agora.' +
        (master ? ' Escreve o nome, a CD se quiser, e chama.' : '') + '</p>';
    } else {
      var call = gr.call;
      html += '<p class="ini-pending"><b>' + esc(call.label) + '</b>' +
        (call.dc != null ? ' · CD ' + esc(call.dc) : '') +
        (call.closed ? ' · encerrado' : '') + '</p>';
      if (!call.closed && (call.pending || []).length) {
        html += '<p class="ini-pending">⏳ Esperando rolar: ' +
          call.pending.map(function (m) { return esc(m.name); }).join(', ') + '</p>';
      } else if (!call.closed && gr.entries.length) {
        html += '<p class="ini-pending">✓ Todo mundo rolou.</p>';
      }
      if (gr.entries.length) {
        html += '<ol class="ini-list">' + gr.entries.map(function (e) {
          var badge = e.passed === true ? '<span class="grp-badge grp-pass" title="Passou">✓</span>'
            : e.passed === false ? '<span class="grp-badge grp-fail" title="Falhou">✗</span>' : '';
          return '<li class="ini-row"><span class="ini-total" title="Total oficial">' + esc(e.total) + '</span>' +
            '<span class="who"><b>' + esc(e.name) + (e.secret ? ' 🔒' : '') + '</b>' +
            '<span>d20' + (e.modifier ? (e.modifier > 0 ? ' +' : ' ') + esc(e.modifier) : '') + '</span></span>' +
            badge + '</li>';
        }).join('') + '</ol>';
      } else {
        html += '<p class="muted">Ninguém rolou ainda.</p>';
      }
      if (master && !call.closed) {
        html += '<div class="hub-row"><button type="button" class="btn" id="grp-npcs" ' +
          'title="Rolar pelos seus tokens e NPCs">⚄ Meus tokens/NPCs</button>' +
          '<button type="button" class="btn primary" id="grp-close" ' +
          'title="Encerrar e resumir no chat">Encerrar teste</button></div>';
      }
      if (master) {
        html += '<div class="hub-row"><button type="button" class="btn ghost" id="grp-clear" ' +
          'title="Limpar o teste em grupo">Limpar teste</button></div>';
      }
      if (spec) html += '<p class="muted">Espectador só assiste aos resultados públicos.</p>';
    }
    return html + '</section>';
  }
  function clockSvg(c) {
    var partes = '';
    for (var i = 0; i < c.segments; i++) {
      var a1 = (i / c.segments) * Math.PI * 2 - Math.PI / 2;
      var a2 = ((i + 1) / c.segments) * Math.PI * 2 - Math.PI / 2;
      var x1 = 17 + Math.cos(a1) * 14, y1 = 17 + Math.sin(a1) * 14;
      var x2 = 17 + Math.cos(a2) * 14, y2 = 17 + Math.sin(a2) * 14;
      partes += '<path d="M17 17 L' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
        ' A14 14 0 0 1 ' + x2.toFixed(1) + ' ' + y2.toFixed(1) + ' Z" fill="' +
        (i < c.filled ? '#8b5cf6' : 'rgba(166,139,255,.16)') +
        '" stroke="#0a0616" stroke-width="1.4"/>';
    }
    return '<svg viewBox="0 0 34 34" aria-hidden="true">' + partes + '</svg>';
  }
  function renderClocks() {
    var box = $('#clocks'); if (!box) return;
    var clocks = S().clocks || [];
    box.innerHTML = clocks.map(function (c) {
      return '<span class="clock' + (c.filled >= c.segments ? ' full' : '') +
        '" title="' + esc(c.name) + ': ' + c.filled + '/' + c.segments + '">' +
        clockSvg(c) + '<span class="clock-name">' + esc(c.name) + '</span>' +
        '<span>' + c.filled + '/' + c.segments + '</span></span>';
    }).join('');
  }
  function clocksSectionHtml() {
    var clocks = S().clocks || [], master = isMaster();
    var html = '<section class="hub-section"><h3>◔ Relógios de tensão</h3>';
    if (!clocks.length) html += '<p class="muted">Nenhum relógio agora.</p>';
    html += clocks.map(function (c) {
      return '<div class="ini-row"><span>' + clockSvg(c) + '</span>' +
        '<span class="who"><b>' + esc(c.name) + '</b><span>' + c.filled + '/' + c.segments +
        (c.filled >= c.segments ? ' · completo!' : '') + '</span></span>' +
        (master
          ? '<button type="button" class="icon-btn" data-clock-delta="-1" data-clock-id="' + esc(c.id) + '" aria-label="Esvaziar um pedaço" data-label="Esvaziar">−</button>' +
            '<button type="button" class="icon-btn" data-clock-delta="1" data-clock-id="' + esc(c.id) + '" aria-label="Encher um pedaço" data-label="Encher">+</button>' +
            '<button type="button" class="icon-btn danger" data-clock-remove="' + esc(c.id) + '" aria-label="Apagar relógio" data-label="Apagar">✕</button>'
          : '') + '</div>';
    }).join('');
    if (master) {
      html += '<label>Nome<input id="clock-name" maxlength="60" placeholder="Ex.: O ritual completa"></label>' +
        '<label>Pedaços<select id="clock-segments">' +
        [4, 6, 8, 10].map(function (n) {
          return '<option value="' + n + '"' + (n === 6 ? ' selected' : '') + '>' + n + '</option>';
        }).join('') + '</select></label>' +
        '<div class="hub-row"><button type="button" class="btn primary" id="clock-add">Criar relógio</button></div>';
    }
    return html + '</section>';
  }
  var macroReviewDrafts = new Map();
  function chaveRevisaoMacro(useId, tokenId) {
    return (App.roomCode() || '') + ':' + useId + ':' + tokenId;
  }
  var combatUndoRequest = '', combatUndoTimer, combatUndoState = null, combatUndoBusy = false;
  function montarCombatUndo() {
    var panel = $('#combat-undo-actions'); if (!panel) return;
    panel.replaceChildren();
    var r = combatUndoState, detail = document.createElement('p');
    detail.className = 'muted';
    detail.textContent = r && r.status === 'ok'
      ? r.label + ' · ' + r.count + (r.count === 1 ? ' alvo' : ' alvos') + ' · ' + (r.actor || 'Mestre')
      : r && r.status === 'stale' ? 'A cena ou os alvos mudaram; a ação não pode mais ser desfeita.'
      : r && r.status === 'undone' ? 'A última alteração foi desfeita. O histórico foi mantido.'
      : r && r.status === 'unavailable' ? 'Entre pelo navegador original do mestre para desfazer.'
      : 'Nenhuma alteração de combate recente nesta cena.';
    panel.append(detail);
    if (!r || r.status !== 'ok') return;
    var button = document.createElement('button');
    button.type = 'button'; button.className = 'btn small'; button.id = 'combat-undo-last';
    button.textContent = 'Desfazer última alteração';
    button.disabled = combatUndoBusy;
    button.addEventListener('click', function () {
      if (combatUndoBusy) return;
      combatUndoBusy = true; montarCombatUndo();
      App.api('combat.undo', { id: r.id }).then(function () {
        App.toast('Alteração desfeita. Histórico preservado.');
      }).catch(function (e) { App.toast(e.message || 'Não consegui desfazer.'); }).finally(function () {
        combatUndoBusy = false; combatUndoRequest = ''; atualizarCombatUndo();
      });
    });
    panel.append(button);
  }
  function atualizarCombatUndo() {
    if (!isMaster() || !$('#combat-undo-actions')) return;
    var room = App.roomCode() || '';
    var key = room + ':' + (S().boardEpoch || '') + ':' + S().revision;
    if (key === combatUndoRequest) return;
    combatUndoRequest = key;
    combatUndoState = null; montarCombatUndo();
    clearTimeout(combatUndoTimer);
    combatUndoTimer = setTimeout(function () {
      App.api('combat.undo.peek', {}).then(function (data) {
        if (key !== combatUndoRequest || room !== App.roomCode() || !isMaster()) return;
        combatUndoState = data.receipt; montarCombatUndo();
      }).catch(function () {
        if (key !== combatUndoRequest || room !== App.roomCode()) return;
        combatUndoState = {status:'unavailable'}; montarCombatUndo();
      });
    }, 120);
  }
  function resumoRevisaoPv(tokenId, mode, amount) {
    var tok = currentToken(tokenId), hp = tok && tok.hp;
    if (!hp) return UI("PV indisponíveis");
    if (amount === '' || !Number.isInteger(Number(amount)) || Number(amount)<0 || Number(amount)>9999) return UI("Valor inválido");
    var next = Math.max(0,Math.min(hp.max,hp.current + (mode === 'cura' ? 1 : -1) * Number(amount)));
    return hp.current + '/' + hp.max + ' → ' + next + '/' + hp.max + UI(" PV previstos");
  }
  function revisaoMacroHtml(uso) {
    var targets = Array.isArray(uso.targets) ? uso.targets : [];
    return targets.filter(function (alvo) { return alvo.hit; }).map(function (alvo) {
      var key = chaveRevisaoMacro(uso.id, alvo.tokenId);
      var amount = macroReviewDrafts.has(key) ? macroReviewDrafts.get(key) : Math.max(0, Math.min(9999, Number(alvo.amount) || 0));
      var kind = uso.kind === 'cura' ? UI("Cura") : UI("Dano");
      return '<label class="macro-review-field"><span>' + esc(alvo.targetName || UI("Alvo")) +
        ' <small>' + UI("· Rolado: ") + esc(alvo.amount) + '</small><small class="macro-preview-pv" style="display:block">' +
        esc(resumoRevisaoPv(alvo.tokenId, uso.kind, amount)) + '</small></span>' +
        '<input aria-label="' + esc(kind + UI(" a aplicar em ") + (alvo.targetName || UI("alvo"))) +
        '" data-macro-review-use="' + esc(uso.id) + '" data-macro-review-target="' + esc(alvo.tokenId) +
        '" data-macro-preview-mode="' + esc(uso.kind) + '" data-macro-suggested="' + esc(Number(alvo.amount) || 0) +
        '" type="number" min="0" max="9999" step="1" inputmode="numeric" required value="' + esc(amount) + '"></label>';
    }).join('');
  }
  function macrosSectionHtml() {
    var master = isMaster(), spec = isSpectator();
    var macros = S().macros || [], usos = S().macroUses || [];
    var minhas = macros.filter(function (m) { return m.ownerId === me().id; });
    var alvos = (S().tokens || []).filter(function (t) { return t.hp; });
    var combate = pluginOn('combat');
    var html = '<section class="hub-section combat-section"><h3>' + (combate ? UI("⚔ Ações de combate") : UI("⚔ Macros de combate")) + '</h3>';
    var pendentes = usos.filter(function (u) { return u.status === 'pending'; });
    pendentes.forEach(function (u) {
      var detalhe = (u.targets && u.targets.length)
        ? u.targets.map(function (a) {
            return a.targetName + UI(": ataque ") + a.attackTotal +
              (a.defense != null ? UI(" vs defesa ") + a.defense : '') +
              (a.hit ? ' · ' + (u.kind === 'cura' ? UI("cura ") : UI("dano ")) + a.amount : UI(" · escapou"));
          }).join(' · ')
        : UI("ataque ") + u.attackTotal + UI(" · dano ") + u.damage;
      var revisao = master ? revisaoMacroHtml(u) : '';
      if (master && u.authorName) detalhe = u.authorName + ' · ' + detalhe;
      html += '<div class="ini-row macro-pending"><span class="ini-total" title="' + UI("Aguardando confirmação") + '">' +
        esc(u.damage) + '</span><span class="who"><b>' + esc(u.name) + '</b>' +
        '<span>' + esc(detalhe) + ' · ' +
        (master ? UI("confirma pra aplicar na vida") : UI("esperando o mestre confirmar")) + '</span></span>' +
        (master
          ? '<button type="button" class="btn small primary" data-macro-confirm="' + esc(u.id) + '">' + UI("Confirmar") + '</button>' +
            '<button type="button" class="btn small danger" data-macro-reject="' + esc(u.id) + '">' + UI("Recusar") + '</button>'
          : '') + (revisao ? '<div class="macro-review" aria-label="' + UI("Ajustar antes de confirmar") + '">' +
            '<p class="muted">' + UI("Revise o resultado e os PV previstos. Ajustar não muda a rolagem; use 0 para ignorar um alvo.") + '</p>' +
            revisao + '</div>' : '') + '</div>';
    });
    var resolvidos = usos.filter(function (u) { return u.status !== 'pending'; }).slice(-3);
    resolvidos.forEach(function (u) {
      var alvos = Array.isArray(u.targets) ? u.targets : [];
      var resultado = alvos.length ? alvos.map(function (t) {
        return (t.targetName || UI("Alvo")) + (Number.isInteger(t.appliedAmount)
          ? ': ' + (u.kind === 'cura' ? '+' : '−') + t.appliedAmount + UI(" PV") : UI(": confirmado"));
      }).join(' · ') : (u.targetName || UI("Alvo"));
      html += '<p class="muted" style="margin:.25rem 0">' +
        (u.status === 'confirmed' ? '✅ ' : '✖ ') + esc(u.name) +
        ': ' + esc(u.status === 'confirmed' ? resultado : UI("recusado, sem alterar PV")) + '.</p>';
    });
    if (spec) return html + '<p class="muted">Espectador só assiste às rolagens públicas.</p></section>';
    if (minhas.length) {
      if (combate) {
        html += '<p class="muted" style="margin:.2rem 0">Selecione os alvos ou uma área. O mestre revisa o resultado antes de alterar os PV.</p><div class="combat-targets">' +
          alvos.map(function (t) {
            return '<label class="check"><input type="checkbox" data-macro-target-check="' + esc(t.id) + '"> ' +
              esc(t.name || 'Token') + ' · ♥ ' + esc(t.hp.current) + '/' + esc(t.hp.max) +
              (t.defense != null ? ' · 🛡 ' + esc(t.defense) : '') + '</label>';
          }).join('') +
          '</div><label>Área de efeito<select id="macro-area"><option value="">Sem área</option>' +
          (S().areas || []).map(function (a) {
            return '<option value="' + esc(a.id) + '">' + esc(a.label || a.shape || 'Área') + '</option>';
          }).join('') + '</select></label>';
      } else {
        html += '<label>Alvo<select id="macro-target">' +
          (alvos.length
            ? alvos.map(function (t) {
                return '<option value="' + esc(t.id) + '">' + esc(t.name || 'Token') +
                  ' · ♥ ' + esc(t.hp.current) + '/' + esc(t.hp.max) + '</option>';
              }).join('')
            : '<option value="">— nenhum token com vida —</option>') + '</select></label>';
      }
      html += minhas.map(function (m) {
        return '<div class="ini-row"><span class="who"><b>' + esc(m.name) + '</b>' +
          '<span>ataque ' + esc(m.attack.text) + ' · ' + (m.kind === 'cura' ? 'cura ' : 'dano ') + esc(m.damage.text) + '</span></span>' +
          '<button type="button" class="btn small primary" data-macro-use="' + esc(m.id) +
          '" title="Rolar ataque e dano; o mestre confirma o dano">Usar</button>' +
          '<button type="button" class="icon-btn danger" data-macro-remove="' + esc(m.id) +
          '" aria-label="Apagar macro ' + esc(m.name) + '" data-label="Apagar">✕</button></div>';
      }).join('');
      if (!alvos.length) html += '<p class="muted">Põe barra de vida no token alvo pra macro aplicar o dano.</p>';
    } else {
      html += '<p class="muted">Crie uma ação para reutilizar suas fórmulas de ataque, dano ou cura.</p>';
    }
    html += '<fieldset class="combat-fields"><legend>Nova ação</legend>' +
      '<label>Nome da ação<input id="macro-name" maxlength="60" placeholder="Ex.: Espada longa"></label>' +
      (combate ? '<label>Tipo<select id="macro-kind"><option value="dano">Dano</option><option value="cura">Cura</option></select></label>' : '') +
      '<div class="ini-form-row">' +
      '<label>Fórmula de ataque<input id="macro-attack" maxlength="20" spellcheck="false" autocomplete="off" value="1d20+5"></label>' +
      '<label>Fórmula de dano ou cura<input id="macro-damage" maxlength="20" spellcheck="false" autocomplete="off" value="2d6+3"></label></div>' +
      '<div class="hub-row"><button type="button" class="btn primary" id="macro-add">Salvar ação</button></div></fieldset>';
    return html + '</section>';
  }
  var timerAvisado = null; // endsAt já avisado (toast uma vez só)
  function turnTimer() {
    var t = iniData().timer;
    return t && typeof t === 'object' ? t : { on: false, seconds: 60, endsAt: null };
  }
  function fmtTimer(ms) {
    var total = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(total / 60) + ':' + ('0' + (total % 60)).slice(-2);
  }
  function renderTurnTimer() {
    var el = document.getElementById('turn-timer');
    var t = turnTimer(), ini = iniData();
    var atual = (ini.entries || []).filter(function (e) { return e.id === ini.turnId; })[0];
    if (t.on && t.endsAt && atual) {
      var resta = t.endsAt - Date.now();
      if (el) {
        el.hidden = false;
        el.classList.toggle('ended', resta <= 0);
        el.textContent = resta > 0
          ? '⏱ ' + fmtTimer(resta) + ' · vez de ' + atual.name
          : '⏱ Tempo de ' + atual.name + ' acabou — mestre decide o próximo passo';
      }
      if (resta <= 0 && timerAvisado !== t.endsAt) {
        timerAvisado = t.endsAt;
        App.toast('⏱ Tempo de ' + atual.name + ' acabou! Sem forçar: o mestre decide.');
        if (navigator.vibrate) navigator.vibrate(60);
      }
    } else if (el) {
      el.hidden = true;
    }
  }
  function iniData() { return S().initiative || { round: 1, turnId: null, entries: [] }; }
  function textoMovimentoAtivo() {
    var ml = S().moveLimit, ini = iniData();
    if (!pluginOn('movelimit') || !ml || !ini.turnId) return '';
    var ids = ini.activeEntryIds || [ini.turnId];
    var list = (ml.activeMembers || (ml.active ? [ml.active] : [])).filter(function (e) { return ids.indexOf(e.turnId)>=0; });
    if (!list.length) return '';
    return 'Movimento restante: ' + list.map(function (e) {
      return (ids.length > 1 && e.name ? e.name + ': ' : '') + medidaTexto(e.remaining * grid().size) +
        ' (' + fmtNum(e.used) + ' de ' + fmtNum(e.budget) + ' casas usadas)' +
        (e.budget < ml.cells ? ' · limitado pela carga' : '');
    }).join(' · ');
  }
  function refreshMovimentoAtivo() {
    var el = $('#turn-movement'); if (!el) return;
    var texto = textoMovimentoAtivo();
    if (el.textContent !== texto) el.textContent = texto;
    el.hidden = !texto;
  }
  function renderInitiative(force) {
    var box = $('#initiative-scroll'); if (!box) return;
    var ini = iniData(), master = isMaster(), spec = isSpectator();
    $('#ini-round').textContent = ini.entries.length ? UI("· Rodada ") + ini.round : '';
    var naLista = {};
    ini.entries.forEach(function (e) { if (e.tokenId) naLista[e.tokenId] = 1; });
    var tokensLivres = (S().tokens || []).filter(function (t) {
      if (naLista[t.id]) return false;
      return master || (t.layer !== 'secret' && t.layer !== 'secreta' &&
        t.ownerId === me().id);
    });
    var sig = JSON.stringify([ini, groupData(), S().clocks || [], S().macros || [], S().macroUses || [],
      (S().tokens || []).map(function (t) { return t.id + t.name + (t.hp ? t.hp.current + '/' + t.hp.max : '') + (t.defense != null ? 'd' + t.defense : ''); }), JSON.stringify(S().plugins || {}), JSON.stringify(S().areas || []),
      master, spec, tokensLivres.map(function (t) { return t.id + t.name; })]);
    if (!force && sig === iniSig) { refreshMovimentoAtivo(); atualizarCombatUndo(); return; }
    // preserva o que a pessoa está digitando no formulário
    var antes = {};
    ['ini-token', 'ini-name', 'ini-mod', 'ini-sides', 'grp-label', 'grp-dc', 'clock-name', 'clock-segments',
     'macro-target', 'macro-area', 'macro-kind', 'macro-name', 'macro-attack', 'macro-damage', 'ini-timer-seconds', 'ini-group-name'].forEach(function (id) {
      var el = document.getElementById(id); if (el) antes[id] = el.value;
    });
    var checks = $$('[data-macro-target-check]:checked', box).map(function (input) {
      return input.getAttribute('data-macro-target-check');
    });
    var checksGrupo = new Set($$('input[data-ini-group-entry]:checked',box).map(function(input){return input.value;}));
    var ativo = document.activeElement;
    var foco = ativo && ativo.id && box.contains(ativo) ? ativo.id : null;
    var cursor = foco && ativo.selectionStart != null ? [ativo.selectionStart, ativo.selectionEnd] : null;
    var settingsOpen = !!$('#ini-settings')?.open;
    iniSig = sig;
    var cur = ini.entries.find(function (e) { return e.id === ini.turnId; });
    var group = cur && (ini.turns || []).find(function (turn) { return turn.ids.indexOf(cur.id) >= 0; });
    var count = ini.entries.length;
    var status = cur ? UI("Vez de ") + (group?.name || cur.name)
      : master && ini.call && count ? UI("Aguardando o mestre iniciar o combate.")
      : count ? UI("Resultados confirmados.") : UI("Nenhuma iniciativa rolada.");
    var html = '<section class="hub-section ini-main" aria-labelledby="ini-order-heading">' +
      '<div class="ini-summary"><h3 id="ini-order-heading" tabindex="-1" aria-describedby="ini-order-status">' +
      UI("Ordem de combate") + '</h3><p id="ini-order-status"><b>' + esc(status) + '</b><span> · ' +
      (count ? UI("Rodada ") + esc(ini.round) + ' · ' : '') + count + ' ' + UI("na ordem") + '</span></p></div>';
    if (master && count) {
      var inicioChamado = Boolean(ini.call && !ini.turnId);
      html += '<div class="hub-row"><button type="button" class="btn primary" id="ini-next" ' +
        ('title="' + UI(inicioChamado ? "Começar pelo maior resultado de iniciativa" : "Passar para o próximo turno") + '">' +
          UI(inicioChamado ? "▶ Iniciar combate" : "▶ Próximo turno") + '</button></div>');
    }
    if (master) {
      html += '<div class="hub-row ini-roll-actions"><button type="button" class="btn" id="ini-call-all" ' +
        ('title="' + UI(count ? "Reinicia a ordem e pede novas rolagens" : "Chama todo mundo para rolar iniciativa") + '">' +
          UI(count ? "Reiniciar iniciativa…" : "Pedir rolagens aos jogadores") + '</button>') +
        '<button type="button" class="btn" id="ini-npcs" ' +
        ('title="' + UI("Rolar pelos seus tokens e NPCs") + '">' + UI("Rolar meus tokens e NPCs") + '</button></div>');
    }
    html += '<p id="turn-timer" class="turn-timer" hidden></p>' +
      '<p id="turn-movement" class="turn-timer" hidden></p>';
    if (ini.call && (ini.call.pending || []).length) {
      html += ("<p class=\"ini-pending\">" + UI("⏳ Esperando rolar:") + " ") +
        ini.call.pending.map(function (m) { return esc(m.name); }).join(', ') + '</p>';
    } else if (ini.call && ini.entries.length) {
      html += ("<p class=\"ini-pending\">" + UI("✓ Todo mundo rolou.") + "</p>");
    }
    var livres = master ? ini.entries.filter(function (e) { return e.tokenId && !e.groupId; }).length : 0;
    if (!ini.entries.length) {
      if (!spec && !master) html += '<p class="muted">' + UI(" Escolhe o personagem, ajusta o modificador e rola.") + '</p>';
    } else {
      var firsts=new Map((ini.turns||[]).filter(function(turn){return turn.ids.length>1;}).map(function(turn){return [turn.ids[0],turn];}));
      var idsAtivos=new Set(ini.activeEntryIds||(ini.turnId?[ini.turnId]:[]));
      html += '<ol class="ini-list">' + ini.entries.map(function (e) {
        var atual = idsAtivos.has(e.id), block=firsts.get(e.id), group='';
        var meta=(ini.groups||[]).find(function(g){return g.id===e.groupId&&g.ids.indexOf(e.id)>=0;});
        if (block || (master && e.groupId && !meta)) {
          var title=block&&block.name || e.groupName || 'Criaturas';
          group='<li class="ini-row"><span class="who"><b>Grupo: '+esc(title)+'</b>'+
            (block ? '<span>'+esc(block.ids.length)+' na mesma vez</span>' : '')+'</span>'+
            (master && e.groupId ? ((ini.pendingUngroup||[]).indexOf(e.groupId)>=0
              ? '<small>Divisão na próxima rodada</small>'
              : '<button type="button" class="btn small" id="ini-ungroup-'+esc(e.id)+'" data-ini-ungroup="'+esc(e.groupId)+'" aria-label="Dissolver '+esc(title)+'">Dissolver</button>') : '')+'</li>';
        }
        var pick = master && livres >= 2 && e.tokenId && !e.groupId
          ? '<input type="checkbox" id="ini-select-'+esc(e.id)+'" style="width:auto" aria-label="Agrupar '+esc(e.name)+'" data-ini-group-entry value="'+esc(e.id)+'"'+(checksGrupo.has(e.id)?' checked':'')+'>'
          : '';
        var podeRemover = !spec && (master || !e.ownerId || e.ownerId === me().id);
        return group + '<li class="ini-row' + (atual ? ' current' : '') + '"' + (atual ? ' aria-current="true"' : '') + '>' + pick +
          '<span class="ini-turn" aria-hidden="true">' + (atual ? '▶' : '') + '</span>' +
          ("<span class=\"ini-total\" title=\"" + UI("Total oficial da rolagem") + "\">") + esc(e.total) + '</span>' +
          '<span class="who"><b>' + esc(e.name) + (e.secret ? ' 🔒' : '') + '</b>' +
          '<span>d' + esc(e.sides) + (e.modifier ? (e.modifier > 0 ? ' +' : ' ') + esc(e.modifier) : '') +
          (atual ? UI(" · vez dele") : '') + '</span></span>' +
          (podeRemover
            ? '<button type="button" class="icon-btn ini-remove" id="ini-remove-'+esc(e.id)+'" data-ini-remove="' + esc(e.id) +
              '" aria-label="Remover ' + esc(e.name) + (" da iniciativa\" data-label=\"" + UI("Remover") + "\" title=\"" + UI("Remover") + "\">✕</button>")
            : '') + '</li>';
      }).join('') + '</ol>';
      if (livres >= 2) {
        html += '<form id="ini-group-form"><label>Nome do grupo<input id="ini-group-name" maxlength="48" placeholder="Ex.: Guardas do cais" required></label>' +
          '<button type="submit" class="btn small">Agrupar selecionados</button>' +
          '<p class="muted">Marque de 2 a 20 tokens. O grupo age junto na posição do maior resultado, mas cada criatura mantém seu próprio PV, condições e movimento.</p></form>';
      }
    }
    if (master) {
      var tt = turnTimer();
      html += '<details id="ini-settings" class="ini-settings"' + (settingsOpen ? ' open' : '') + '>' +
        '<summary>' + UI("Configurar turnos") + '</summary>' +
        switchRow('ini-timer-on', UI("Timer de turno"),
          UI("Opcional: conta o tempo da vez e avisa no fim, sem passar o turno sozinho"), !!tt.on) +
        ("<label>" + UI("Segundos por turno") + "<select id=\"ini-timer-seconds\">") +
        [30, 60, 90, 120, 180].map(function (n) {
          return '<option value="' + n + '"' + (n === tt.seconds ? ' selected' : '') + '>' + n + 's</option>';
        }).join('') + '</select></label>';
      if (count) html += '<button type="button" class="btn small ghost" id="ini-clear">' +
        UI("Limpar a iniciativa") + '</button>';
      html += '</details>';
    }
    if (!spec) {
      html += ("<section class=\"hub-section\"><h3>" + UI("Entrar na ordem") + "</h3>") +
        ("<label>" + UI("Personagem") + "<select id=\"ini-token\">") +
          tokensLivres.map(function (t) {
            return '<option value="' + esc(t.id) + '">' + esc(t.name || 'Token') + '</option>';
          }).join('') +
          ("<option value=\"\">" + UI("— só o nome, sem token —") + "</option></select></label>") +
        ("<label>" + UI("Nome (se não usar token)") + "<input id=\"ini-name\" maxlength=\"60\" placeholder=\"Ex.: ") +
          esc(me().name || UI("Meu personagem")) + '"></label>' +
        '<div class="ini-form-row">' +
          ("<label>" + UI("Dado") + "<select id=\"ini-sides\">") +
            [20, 6, 10, 12, 100].map(function (d) {
              return '<option value="' + d + '"' + (d === 20 ? ' selected' : '') + '>d' + d + '</option>';
            }).join('') + '</select></label>' +
          ("<label>" + UI("Modificador") + "<input id=\"ini-mod\" type=\"number\" min=\"-99\" max=\"99\" value=\"0\"></label>") +
        '</div>' +
        '<div class="hub-row"><button type="button" class="btn primary" id="ini-add" ' +
          ("title=\"" + UI("Rolar pelo registro oficial e entrar na ordem") + "\">" + UI("⚄ Rolar e entrar") + "</button></div>") +
        ("<p class=\"muted\" style=\"margin:.2rem 0\">" + UI("A rolagem é oficial do servidor e aparece no chat.") + " ") +
        (UI("Token secreto só o mestre vê na lista.") + "</p></section>");
    } else {
      html += ("<p class=\"muted\">" + UI("Espectador só assiste à ordem de turno.") + "</p>");
    }
    html += '</section>' + (master ? '<section class="hub-section"><h3>Última alteração de combate</h3>' +
      '<div id="combat-undo-actions" aria-live="polite"></div></section>' : '') +
      clocksSectionHtml() + groupSectionHtml() + macrosSectionHtml();
    box.innerHTML = html;
    montarCombatUndo(); atualizarCombatUndo();
    refreshMovimentoAtivo();
    Object.keys(antes).forEach(function (id) {
      var el = document.getElementById(id);
      if (el && (el.tagName !== 'SELECT' || Array.from(el.options).some(function (o) { return o.value === antes[id]; }))) {
        el.value = antes[id];
      }
    });
    $$('[data-macro-target-check]', box).forEach(function (input) {
      input.checked = checks.indexOf(input.getAttribute('data-macro-target-check')) >= 0;
    });
    var campoAtivo = foco && document.getElementById(foco);
    if (!campoAtivo && foco && /^ini-(?:remove|select|ungroup)-/.test(foco)) {
      campoAtivo = $('#ini-order-heading', box);
    }
    if (campoAtivo) {
      campoAtivo.focus({ preventScroll: true });
      if (cursor) campoAtivo.setSelectionRange(cursor[0], cursor[1]);
    }
    wireInitiative();
    renderTurnTimer();
  }
  function mostrarOrdemIniciativa(result, room, member) {
    function sameSeat() { return room === App.roomCode() && member === App.memberId(); }
    function mostrar() {
      if (!sameSeat() || openedDrawer !== 'initiative' || !iniData().entries.length) return;
      var heading = $('#ini-order-heading'), box = $('#initiative-scroll');
      if (!heading || !box) return;
      box.scrollTop = 0;
      heading.focus({preventScroll:true});
    }
    if (!sameSeat() || openedDrawer !== 'initiative') return;
    var expected = result?.initiative?.entries;
    if (expected?.length && expected.some(function (e) {
      return !iniData().entries.some(function (atual) { return atual.id === e.id; });
    })) App.refresh().catch(function () {}).finally(mostrar);
    else mostrar();
  }
  function wireInitiative() {
    on('ini-timer-on', 'click', function () {
      var seconds = +((document.getElementById('ini-timer-seconds') || {}).value || 60);
      App.act('initiative.timer', { on: !turnTimer().on, seconds: seconds },
        'Não consegui mexer no timer de turno.')
        .then(function () {
          App.toast(turnTimer().on ? '⏱ Timer de turno ligado (' + seconds + 's).'
            : 'Timer de turno desligado.');
        }).catch(function () {});
    });
    on('ini-timer-seconds', 'change', function (ev) {
      if (!turnTimer().on) return;
      App.act('initiative.timer', { on: true, seconds: +ev.target.value || 60 },
        'Não consegui ajustar o timer.').catch(function () {});
    });
    on('macro-add', 'click', function () {
      var name = (($('#macro-name') || {}).value || '').trim();
      var attack = (($('#macro-attack') || {}).value || '').trim();
      var damage = (($('#macro-damage') || {}).value || '').trim();
      if (!name || !attack || !damage) { App.toast('Macro precisa de nome, ataque e dano.'); return; }
      App.act('macro.add', { name: name, attack: attack, damage: damage, kind: (($('#macro-kind') || {}).value || 'dano') },
        'Fórmula inválida: usa tipo 1d20+5 e 2d6+3.')
        .then(function () { var n = $('#macro-name'); if (n) n.value = ''; App.toast('Macro ' + name + ' criada!'); })
        .catch(function () {});
    });
    $$('[data-macro-use]').forEach(function (b) {
      b.addEventListener('click', function () {
        var target = (($('#macro-target') || {}).value || '');
        var checks = $$('[data-macro-target-check]').filter(function (c) { return c.checked; })
          .map(function (c) { return c.getAttribute('data-macro-target-check'); });
        var areaId = (($('#macro-area') || {}).value || '');
        if (!target && !checks.length && !areaId) { App.toast('Escolhe um alvo com barra de vida.'); return; }
        App.act('macro.use', { macroId: b.getAttribute('data-macro-use'),
            targetTokenId: target || undefined, targetTokenIds: checks,
            areaId: areaId || undefined },
          'Não consegui usar a macro.')
          .then(function () { App.toast('⚔ Rolado contra a defesa! Esperando o mestre confirmar.'); })
          .catch(function () {});
      });
    });
    $$('[data-macro-remove]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('macro.remove', { id: b.getAttribute('data-macro-remove') },
          'Não consegui apagar a macro.').catch(function () {});
      });
    });
    $$('[data-macro-review-target]').forEach(function (input) {
      input.addEventListener('input', function () {
        if (macroReviewDrafts.size >= 400) macroReviewDrafts.delete(macroReviewDrafts.keys().next().value);
        macroReviewDrafts.set(chaveRevisaoMacro(input.dataset.macroReviewUse, input.dataset.macroReviewTarget), input.value);
        var output = input.closest('.macro-review-field').querySelector('.macro-preview-pv');
        if (output) output.textContent = resumoRevisaoPv(input.dataset.macroReviewTarget, input.dataset.macroPreviewMode, input.value);
      });
    });
    $$('[data-macro-confirm]').forEach(function (b) {
      b.addEventListener('click', function () {
        var row = b.closest('.macro-pending'), inputs = $$('[data-macro-review-target]', row);
        var useId = b.getAttribute('data-macro-confirm'), ajustes = [];
        for (var i = 0; i < inputs.length; i++) {
          var input = inputs[i], value = input.valueAsNumber;
          if (!Number.isInteger(value) || value < 0 || value > 9999) {
            App.toast('Use um valor inteiro de 0 a 9999 PV.'); input.focus(); return;
          }
          var base = Number(input.getAttribute('data-macro-suggested'));
          if (value !== base) ajustes.push({ tokenId: input.dataset.macroReviewTarget, amount: value });
        }
        b.disabled = true;
        App.api('macro.confirm', { useId: useId, adjustments: ajustes })
          .then(function () {
            inputs.forEach(function (input) {
              macroReviewDrafts.delete(chaveRevisaoMacro(useId, input.dataset.macroReviewTarget));
            });
            App.toast('Confirmado pelo mestre.');
          }).catch(function (e) { App.toast(e.message || 'Não consegui confirmar a ação.'); })
          .finally(function () { b.disabled = false; });
      });
    });
    $$('[data-macro-reject]').forEach(function (b) {
      b.addEventListener('click', function () {
        var useId = b.getAttribute('data-macro-reject');
        var inputs = $$('[data-macro-review-target]', b.closest('.macro-pending'));
        App.act('macro.reject', { useId: useId }, 'Não consegui recusar.')
          .then(function () {
            inputs.forEach(function (input) {
              macroReviewDrafts.delete(chaveRevisaoMacro(useId, input.dataset.macroReviewTarget));
            });
            App.toast('Recusado: nenhum PV alterado.');
          }).catch(function () {});
      });
    });
    on('clock-add', 'click', function () {
      var name = (($('#clock-name') || {}).value || '').trim();
      if (!name) { App.toast('Dá um nome ao relógio.'); return; }
      App.act('clock.add', { name: name, segments: +($('#clock-segments') || {}).value || 6 },
        'Não consegui criar o relógio.').catch(function () {});
    });
    $$('[data-clock-delta]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('clock.set', { id: b.getAttribute('data-clock-id'),
          delta: +b.getAttribute('data-clock-delta') }, 'Não consegui mexer no relógio.')
          .catch(function () {});
      });
    });
    $$('[data-clock-remove]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('clock.remove', { id: b.getAttribute('data-clock-remove') },
          'Não consegui apagar o relógio.').catch(function () {});
      });
    });
    on('grp-call-all', 'click', function () {
      var label = (($('#grp-label') || {}).value || '').trim();
      var dcRaw = (($('#grp-dc') || {}).value || '').trim();
      if (!label) { App.toast('Escreve o nome do teste, ex.: Furtividade.'); return; }
      App.act('groupRoll.call', { label: label, dc: dcRaw === '' ? null : +dcRaw },
        'Não consegui chamar o teste.')
        .then(function () { App.toast('🎲 Chamado enviado: rolar ' + label + '!'); })
        .catch(function () {});
    });
    on('grp-npcs', 'click', function () {
      App.act('groupRoll.rollNpcs', {}, 'Nenhum token seu fora do teste.').catch(function () {});
    });
    on('grp-close', 'click', function () {
      App.act('groupRoll.close', {}, 'Não consegui encerrar o teste.').catch(function () {});
    });
    on('grp-clear', 'click', function () {
      if (!confirm('Limpar o teste em grupo?')) return;
      App.act('groupRoll.clear', {}, 'Não consegui limpar o teste.').catch(function () {});
    });
    on('ini-call-all', 'click', function () {
      if (iniData().entries.length && !confirm(UI("Reiniciar iniciativa? As rolagens, o turno e o cronômetro atuais serão limpos. Os jogadores receberão um novo pedido."))) return;
      App.act('initiative.call', {}, 'Não consegui chamar a iniciativa.')
        .then(function () { App.toast(UI("Pedido enviado. As respostas aparecem aqui na ordem de combate.")); })
        .catch(function () {});
    });
    on('ini-npcs', 'click', function () {
      var room=App.roomCode(), member=App.memberId();
      App.act('initiative.rollNpcs', {}, UI("Nenhum token seu fora da iniciativa."))
        .then(function (r) {
          if (room !== App.roomCode() || member !== App.memberId()) return;
          App.toast(r.rolled + ' ' + UI("rolagem(ns) adicionada(s) à ordem."));
          mostrarOrdemIniciativa(r,room,member);
        }).catch(function () {});
    });
    on('ini-group-form', 'submit', function (ev) {
      ev.preventDefault();
      var form = ev.currentTarget, name = ($('#ini-group-name') || {}).value;
      var ids = $$('input[data-ini-group-entry]:checked').map(function (b) { return b.value; });
      if (ids.length < 2) { App.toast('Marque pelo menos dois tokens na iniciativa.'); return; }
      var submit = form.querySelector('button'); submit.disabled=true;
      App.api('initiative.group', { name:name, entryIds:ids }).then(function () {
        App.toast('Grupo criado sem alterar nenhuma rolagem.');
      }).catch(function (e) { App.toast(e.message || 'Não consegui criar o grupo.'); })
        .finally(function () { submit.disabled=false; });
    });
    $$('[data-ini-ungroup]').forEach(function (b) {
      b.addEventListener('click', function () {
        b.disabled=true;
        App.api('initiative.ungroup', { id:b.dataset.iniUngroup }).then(function (r) {
          App.toast(r.scheduled ? 'O grupo será dividido ao iniciar a próxima rodada.' : 'Grupo dissolvido.');
        }).catch(function (e) { App.toast(e.message || 'Não consegui dissolver o grupo.'); })
          .finally(function () { b.disabled=false; });
      });
    });
    on('ini-next', 'click', function () {
      App.act('initiative.next', {}, 'Não consegui avançar o turno.').catch(function () {});
    });
    on('ini-clear', 'click', function () {
      if (!confirm('Limpar a iniciativa inteira?')) return;
      App.act('initiative.clear', {}, 'Não consegui limpar.').catch(function () {});
    });
    on('ini-add', 'click', function () {
      var room=App.roomCode(), member=App.memberId();
      var tokenId = ($('#ini-token') || {}).value || '';
      var nome = (($('#ini-name') || {}).value || '').trim();
      App.act('initiative.add', {
        tokenId: tokenId || null,
        name: nome || undefined,
        sides: +($('#ini-sides') || {}).value || 20,
        modifier: Math.max(-99, Math.min(99, +($('#ini-mod') || {}).value || 0))
      }, 'Não consegui entrar na iniciativa.').then(function (r) {
        if (room !== App.roomCode() || member !== App.memberId()) return;
        var n = $('#ini-name'); if (n) n.value = '';
        App.toast('Entrou na ordem de turno!');
        mostrarOrdemIniciativa(r,room,member);
      }).catch(function () {});
    });
    $$('[data-ini-remove]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('initiative.remove', { id: b.getAttribute('data-ini-remove') },
          'Não consegui remover.').catch(function () {});
      });
    });
  }


  /* ================= régua e área de magia ================= */
  function areas() { return S().areas || []; }
  function podeEditarArea(a) {
    return !isSpectator() && (isMaster() || a.ownerId === me().id);
  }
  function fmtNum(n) {
    return (Math.round(n * 10) / 10).toLocaleString('pt-BR',
      { minimumFractionDigits: 0, maximumFractionDigits: 1 });
  }
  function medidaTexto(distPx, prefixo) {
    var casas = distPx / grid().size;
    return (prefixo || '') + fmtNum(casas) + (casas === 1 ? ' casa' : ' casas') +
      ' · ' + fmtNum(casas * grid().metersPerCell) + ' m';
  }
  function distanciaReta(dx, dy) {
    return grid().diagonal === 'one-cell' ? Math.max(Math.abs(dx), Math.abs(dy)) : Math.hypot(dx, dy);
  }
  function areaDist(a) { return Math.hypot(a.x2 - a.x, a.y2 - a.y); }
  function areaRotulo(a) {
    var base;
    if (a.shape === 'circle') base = medidaTexto(areaDist(a), 'r ');
    else if (a.shape === 'cone') base = medidaTexto(areaDist(a));
    else {
      var w = Math.abs(a.x2 - a.x) / grid().size, h = Math.abs(a.y2 - a.y) / grid().size;
      base = fmtNum(w) + '×' + fmtNum(h) + ' casas · ' +
        fmtNum(w * grid().metersPerCell) + '×' + fmtNum(h * grid().metersPerCell) + ' m';
    }
    return (a.label ? a.label + ' · ' : '') + base;
  }
  function conePontos(a) {
    var ang = Math.atan2(a.y2 - a.y, a.x2 - a.x), r = areaDist(a), meio = Math.PI / 6;
    var pts = [[a.x, a.y]];
    for (var i = 0; i <= 12; i++) {
      var t = ang - meio + (2 * meio * i) / 12;
      pts.push([a.x + Math.cos(t) * r, a.y + Math.sin(t) * r]);
    }
    return pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
  }
  function formaSvg(a, extra) {
    var cls = 'area-shape' + (a.layer === 'secreta' ? ' secret' : '') +
      (a.id === selectedAreaId ? ' selected' : '') +
      (measureOn && podeEditarArea(a) ? ' editable' : '');
    var attrs = ' class="' + cls + '" data-area-id="' + esc(a.id || '') + '"' + (extra || '');
    if (a.shape === 'circle') return '<circle' + attrs + ' cx="' + a.x + '" cy="' + a.y +
      '" r="' + areaDist(a) + '"></circle>';
    if (a.shape === 'cone') return '<polygon' + attrs + ' points="' + conePontos(a) + '"></polygon>';
    return '<rect' + attrs + ' x="' + Math.min(a.x, a.x2) + '" y="' + Math.min(a.y, a.y2) +
      '" width="' + Math.abs(a.x2 - a.x) + '" height="' + Math.abs(a.y2 - a.y) + '"></rect>';
  }
  function rotuloSvg(x, y, texto) {
    var fs = Math.max(13, Math.min(34, 16 / Math.max(view.scale, .2)));
    return '<text class="measure-label" x="' + x + '" y="' + y + '" font-size="' + fs + '">' +
      esc(texto) + '</text>';
  }
  function renderAreas() {
    var svg = $('#area-layer'); if (!svg) return;
    if (!svg.getAttribute('viewBox')) sizeWorld(world.w, world.h);
    var html = '';
    var lista = areas().slice();
    if (areaDrag && areaDrag.preview) {
      lista = lista.map(function (a) { return a.id === areaDrag.id ? areaDrag.preview : a; });
    }
    lista.forEach(function (a) {
      html += formaSvg(a);
      var lx = a.shape === 'square' ? (a.x + a.x2) / 2 : a.x;
      var ly = a.shape === 'square' ? (a.y + a.y2) / 2 : a.y;
      html += rotuloSvg(lx, ly, areaRotulo(a));
      if (measureOn && podeEditarArea(a)) {
        var hr = Math.max(9, 11 / Math.max(view.scale, .2));
        html += '<circle class="area-handle" data-area-handle="' + esc(a.id) + '" cx="' + a.x2 +
          '" cy="' + a.y2 + '" r="' + hr + '"></circle>';
      }
    });
    if (vfxAim && vfxAim.start && vfxAim.end) {
      var a = vfxAim.start, b = vfxAim.end;
      html += '<line class="vfx-aim-line" x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '"></line>' +
        '<circle class="vfx-aim-dot" cx="' + a.x + '" cy="' + a.y + '" r="' + (9 / view.scale) + '"></circle>' +
        '<circle class="vfx-aim-dot" cx="' + b.x + '" cy="' + b.y + '" r="' + (5 / view.scale) + '"></circle>';
    }
    var d = measureDraft || ruler;
    if (d) {
      if (d.shape === 'line') {
        html += '<line class="ruler-line" x1="' + d.x + '" y1="' + d.y + '" x2="' + d.x2 +
          '" y2="' + d.y2 + '"></line>' +
          '<circle class="measure-dot" cx="' + d.x + '" cy="' + d.y + '" r="7"></circle>' +
          '<circle class="measure-dot" cx="' + d.x2 + '" cy="' + d.y2 + '" r="7"></circle>' +
          rotuloSvg((d.x + d.x2) / 2, (d.y + d.y2) / 2, medidaTexto(distanciaReta(d.x2 - d.x, d.y2 - d.y)));
      } else {
        html += formaSvg(Object.assign({ id: '__draft' }, d)) +
          rotuloSvg(d.x, d.y, areaRotulo(d));
      }
    }
    if (svg._html !== html) { svg._html = html; svg.innerHTML = html; }
    var del = $('#measure-delete');
    if (del) {
      var sel = areas().filter(function (a) { return a.id === selectedAreaId; })[0];
      del.disabled = !(sel && podeEditarArea(sel));
    }
  }
  function setMeasure(on, shape) {
    if (shape) measureShape = shape;
    measureOn = !!on;
    if (measureOn && pingOn) setPing(false);
    if (measureOn && drawOn) setDraw(false);
    if (measureOn && fogOn) setFog(false);
    if (!measureOn) { measureDraft = null; presetArea = null; selectedAreaId = null; }
    $('#measure-tools').hidden = !measureOn;
    $('#measure-btn').classList.toggle('active', measureOn);
    $('#measure-btn').setAttribute('aria-pressed', measureOn);
    $('#stage').classList.toggle('measuring', measureOn);
    $$('#measure-tools [data-measure-shape]').forEach(function (b) {
      var ativo = b.getAttribute('data-measure-shape') === measureShape;
      b.classList.toggle('active', ativo);
      b.setAttribute('aria-pressed', ativo);
      if (isSpectator() && b.getAttribute('data-measure-shape') !== 'line') b.hidden = true;
    });
    if (measureOn) {
      openDrawer(null);
      App.toast(measureShape === 'line'
        ? 'Arrasta no mapa pra medir.'
        : 'Arrasta no mapa pra marcar a área. Toca numa área tua pra mover.');
    }
    renderAreas();
  }
  function pontoComPreset(inicio, p) {
    if (!presetArea || measureShape === 'line') return p;
    var dx = p.x - inicio.x, dy = p.y - inicio.y;
    var dist = Math.hypot(dx, dy) || 1;
    var alvo = presetArea.meters / grid().metersPerCell * grid().size;
    if (measureShape === 'square') {
      return { x: inicio.x + Math.sign(dx || 1) * alvo, y: inicio.y + Math.sign(dy || 1) * alvo };
    }
    return { x: inicio.x + dx / dist * alvo, y: inicio.y + dy / dist * alvo };
  }
  async function concluirDesenho(d) {
    if (areaDist(d) < 8) return;
    if (d.shape === 'line') { ruler = d; renderAreas(); return; }
    if (isSpectator()) return;
    var payload = { shape: d.shape, x: Math.round(d.x), y: Math.round(d.y),
      x2: Math.round(d.x2), y2: Math.round(d.y2),
      layer: isMaster() && activeLayer === 'secret' ? 'secreta' : 'publica',
      label: presetArea ? presetArea.label : null };
    presetArea = null;
    try {
      var r = await App.api('area.add', payload);
      var id = r.areaId || (r.area && r.area.id);
      selectedAreaId = id;
      registrarDesfazer('marcar área', function () {
        return App.api('area.remove', { id: id });
      });
      await App.refresh();
    } catch (e) { App.toast(e.message || 'Não consegui marcar a área.'); }
  }
  function wireMeasure() {
    wireNavButton($('#measure-btn'), function () { setMeasure(!measureOn); });
    wireNavButton($('#undo-btn'), function () { voltar(); });
    $$('#measure-tools [data-measure-shape]').forEach(function (b) {
      wireNavButton(b, function () {
        presetArea = null;
        setMeasure(true, b.getAttribute('data-measure-shape'));
      });
    });
    wireNavButton($('#measure-close'), function () { setMeasure(false); });
    wireNavButton($('#measure-delete'), async function () {
      var a = areas().filter(function (x) { return x.id === selectedAreaId; })[0];
      if (!a || !podeEditarArea(a)) return;
      var copia = JSON.parse(JSON.stringify(a));
      try {
        await App.api('area.remove', { id: a.id });
        selectedAreaId = null;
        registrarDesfazer('apagar área', function () { return App.api('area.add', copia); });
        await App.refresh();
      } catch (e) { App.toast(e.message || 'Não consegui apagar a área.'); }
    });
    wireNavButton($('#measure-clear'), async function () {
      ruler = null; renderAreas();
      var minhas = areas().filter(function (a) { return isMaster() || a.ownerId === me().id; });
      if (!minhas.length || isSpectator()) return;
      if (!confirm(isMaster() ? 'Limpar todas as áreas da mesa?' : 'Limpar as tuas áreas?')) return;
      var copias = JSON.parse(JSON.stringify(minhas));
      try {
        await App.api('area.clear', {});
        selectedAreaId = null;
        registrarDesfazer('limpar áreas', async function () {
          for (var i = 0; i < copias.length; i++) await App.api('area.add', copias[i]);
        });
        await App.refresh();
      } catch (e) { App.toast(e.message || 'Não consegui limpar as áreas.'); }
    });
    var svg = $('#area-layer');
    svg.addEventListener('pointerdown', function (ev) {
      if (!measureOn || isSpectator()) return;
      var handle = ev.target.getAttribute && ev.target.getAttribute('data-area-handle');
      var id = handle || (ev.target.getAttribute && ev.target.getAttribute('data-area-id'));
      if (!id || id === '__draft') return;
      var a = areas().filter(function (x) { return x.id === id; })[0];
      if (!a || !podeEditarArea(a)) return;
      ev.stopPropagation(); ev.preventDefault();
      selectedAreaId = id;
      var p = screenToWorld(ev.clientX, ev.clientY);
      areaDrag = { id: id, handle: !!handle, start: p, original: JSON.parse(JSON.stringify(a)),
        preview: JSON.parse(JSON.stringify(a)), moved: false };
      renderAreas();
    });
    window.addEventListener('pointermove', function (ev) {
      if (!areaDrag) return;
      var p = screenToWorld(ev.clientX, ev.clientY);
      var o = areaDrag.original, prev = JSON.parse(JSON.stringify(o));
      if (areaDrag.handle) { prev.x2 = p.x; prev.y2 = p.y; }
      else {
        var dx = p.x - areaDrag.start.x, dy = p.y - areaDrag.start.y;
        prev.x = o.x + dx; prev.y = o.y + dy; prev.x2 = o.x2 + dx; prev.y2 = o.y2 + dy;
      }
      areaDrag.preview = prev;
      areaDrag.moved = areaDrag.moved || Math.hypot(p.x - areaDrag.start.x, p.y - areaDrag.start.y) > 3;
      renderAreas();
    });
    window.addEventListener('pointerup', async function () {
      if (!areaDrag) return;
      var d = areaDrag; areaDrag = null;
      if (!d.moved) { renderAreas(); return; }
      try {
        await App.api('area.move', Object.assign({}, d.preview, { id: d.id }));
        registrarDesfazer(d.handle ? 'redimensionar área' : 'mover área', function () {
          return App.api('area.move', Object.assign({}, d.original, { id: d.id }));
        });
        await App.refresh();
      } catch (e) { App.toast(e.message || 'Não consegui mover a área.'); renderAreas(); }
    });
    window.addEventListener('frontiers:marcar-area', function (ev) {
      var d = ev.detail || {};
      if (isSpectator()) return;
      presetArea = { meters: d.meters, label: d.label || null };
      setMeasure(true, d.shape || 'circle');
      App.toast('Marca a área de ' + (d.label || 'magia') + ': arrasta no mapa.');
    });
  }

  /* ================= ping no mapa (pointer) ================= */
  // Independent clocks: the local marker follows the actual pointer each
  // repaint; remote markers interpolate from the last displayed position.
  // The network sends only the latest valid sample, not every pixel event.
  function pingScope() {
    if ($('#table').hidden || !App.roomCode() || !me().id || (S().curtain && !isMaster())) return '';
    return App.roomCode() + ':' + me().id + ':' + (S().boardEpoch || '');
  }
  function pingColor(id) {
    var cores = ['#a68bff','#7fc97f','#e6b07a','#6ec3df','#e0655a','#f2d16b','#e58fd0','#8fe3c0'], h=0;
    for (var ch of String(id)) h=(h*31+ch.codePointAt(0))>>>0;
    return cores[h%cores.length];
  }
  function pingMarker(ping, own) {
    var layer = $('#ping-layer'); if (!layer) return null;
    var id = String(ping.authorId), el = pingEls[id];
    if (!el) {
      el = document.createElement('div'); el.className = 'ping-marker';
      el.innerHTML = '<span class="ping-content"><span class="ping-ring"></span><span class="ping-ring r2"></span>' +
        '<span class="ping-dot"></span><span class="ping-name"></span></span>';
      pingEls[id] = el; layer.appendChild(el);
    }
    var who = ping.authorName || '', name = el.querySelector('.ping-name');
    if (name.textContent !== who) name.textContent = who;
    var color = /^#[0-9a-f]{6}$/i.test(ping.color || '') ? ping.color : pingColor(id);
    if (el._pingColor !== color) { el._pingColor = color; el.style.setProperty('--ping-cor',color); }
    el.classList.toggle('ping-own', own);
    el.classList.toggle('ping-secret', ping.layer === 'secreta');
    el.classList.remove('ping-fading');
    // Refresh a single lifetime clock instead of scheduling/clearing timers
    // for each raw pointer movement. Opacity fades independently of motion.
    el._pingUntil = performance.now() + PING_LINGER;
    if (!el._pingTimer) {
      var lifecycle = function () {
        el._pingTimer = null;
        var remaining = el._pingUntil - performance.now();
        if (remaining <= 0) {
          el.remove(); if (pingEls[id] === el) delete pingEls[id]; return;
        }
        if (remaining <= 320) el.classList.add('ping-fading');
        el._pingTimer = setTimeout(lifecycle, Math.max(1, remaining > 320 ? remaining - 320 : remaining));
      };
      el._pingTimer = setTimeout(lifecycle, PING_LINGER - 320);
    }
    return el;
  }
  function schedulePingFrame() {
    if (pingFrame === null) pingFrame = requestAnimationFrame(passoPing);
  }
  function passoPing(now) {
    pingFrame = null;
    var visual = pingVisual; pingVisual = null;
    if (visual && visual.scope === pingScope()) {
      var local = pingMarker(visual, true);
      if (local) {
        local._localPing = true; local._tween = null;
        placeEl(local, visual.x, visual.y);
      }
    }
    var pending = false;
    Object.keys(pingEls).forEach(function (id) {
      var el = pingEls[id], tween = el._tween;
      if (!tween) return;
      var q = Math.max(0, Math.min(1, (now - tween.at) / tween.duration));
      // Interpolation, not extrapolation: a delayed packet never guesses
      // on the far side of a wall. Rebase each sample from rendered coords.
      var ease = q * (2 - q);
      placeEl(el, tween.x0 + (tween.x - tween.x0) * ease, tween.y0 + (tween.y - tween.y0) * ease);
      if (q >= 1 || reducedMotion()) { el._tween = null; placeEl(el, tween.x, tween.y); }
      else pending = true;
    });
    if (pending || pingVisual) schedulePingFrame();
  }
  function mostrarPing(ping) {
    var scope = pingScope();
    if (!scope || !ping || !ping.authorId || !Number.isFinite(ping.x) || !Number.isFinite(ping.y)) return;
    if (ping.layer === 'secreta' && !isMaster()) return;
    var existing = pingEls[String(ping.authorId)];
    // An echoed sample is older than the local pointer. Never snap
    // ourselves backwards, extend a stale lifetime, or overwrite secret
    // marker styling when switching to a public layer.
    if (ping.authorId === me().id && ((existing && existing._localPing) || pingVisual)) return;
    var el = pingMarker(ping, false); if (!el) return;
    var now = performance.now(), old = el._pos, prevPacket = el._lastPacket;
    el._lastPacket = now;
    if (!old || !prevPacket || now-prevPacket > 550 || reducedMotion() ||
        Math.hypot(ping.x-old.x,ping.y-old.y) < .2 ||
        Math.hypot(ping.x-old.x,ping.y-old.y) > 4500) {
      el._tween = null; placeEl(el,ping.x,ping.y); return;
    }
    el._tween = { x0: old.x, y0: old.y, x: ping.x, y: ping.y, at: now,
      duration: Math.max(160, Math.min(270, now-prevPacket)) };
    schedulePingFrame();
  }
  function dispararPing() {
    if (pingTimer !== null || pingFlight || !pingPending) return;
    if (pingPending.scope !== pingScope()) { pingPending = null; return; }
    var wait = PING_GAP - (performance.now() - pingLast);
    if (wait > 0) {
      pingTimer = setTimeout(function () { pingTimer = null; dispararPing(); }, Math.ceil(wait));
      return;
    }
    var sample = pingPending; pingPending = null;
    // Do not replay an old secret/public sample when the user switches layer.
    var layer = isMaster() && activeLayer === 'secret' ? 'secreta' : 'publica';
    if (sample.layer !== layer) return;
    var flight = { abort: typeof AbortController === 'function' ? new AbortController() : null };
    pingFlight = flight; pingLast = performance.now();
    App.api('ping', { x: Math.round(sample.x), y: Math.round(sample.y), layer: sample.layer },
      flight.abort ? { signal: flight.abort.signal } : undefined).catch(function () {}).finally(function () {
      if (pingFlight !== flight) return;
      pingFlight = null; dispararPing();
    });
  }
  function enviarPing(ponto) {
    var scope = pingScope(); if (!scope || !ponto || !Number.isFinite(ponto.x) || !Number.isFinite(ponto.y)) return;
    var x = Math.max(-20000, Math.min(40000, ponto.x)), y = Math.max(-20000, Math.min(40000, ponto.y));
    var layer = isMaster() && activeLayer === 'secret' ? 'secreta' : 'publica';
    var sample = { x:x, y:y, layer:layer, scope:scope, authorId:me().id, authorName:me().name, color:pingColor(me().id) };
    pingVisual = sample; pingPending = sample;
    schedulePingFrame(); dispararPing();
  }
  function cancelarEnviosPing() {
    pingPending = pingVisual = null;
    if (pingTimer !== null) { clearTimeout(pingTimer); pingTimer = null; }
    // In-flight request is already in progress and may have reached the
    // server. Abort its response on scope changes, never send it again.
    if (pingFlight && pingFlight.abort) pingFlight.abort.abort();
    pingFlight = null;
  }
  function limparPings() {
    cancelarEnviosPing(); pingDrag = false; pingLast = -Infinity;
    if (pingFrame !== null) { cancelAnimationFrame(pingFrame); pingFrame = null; }
    Object.keys(pingEls).forEach(function (id) {
      var el = pingEls[id]; clearTimeout(el._pingTimer); el.remove(); delete pingEls[id];
    });
  }
  function setPing(on) {
    pingOn = !!on;
    if (!pingOn) { pingDrag = false; cancelarEnviosPing(); }
    if (pingOn && measureOn) setMeasure(false);
    if (pingOn && drawOn) setDraw(false);
    if (pingOn && fogOn) setFog(false);
    var btn = $('#ping-btn');
    if (btn) { btn.classList.toggle('active', pingOn); btn.setAttribute('aria-pressed', pingOn); }
    $('#stage').classList.toggle('pinging', pingOn);
    if (pingOn) App.toast(fogText('Clique ou arraste para apontar.', 'Click or drag to point.'));
  }
  function wirePing() {
    wireNavButton($('#ping-btn'), function () { setPing(!pingOn); });
    window.addEventListener('frontiers:ping', function (ev) { mostrarPing(ev.detail); });
  }

  /* ================= reações rápidas =================
     Um símbolo só abre a fileira: emojis + pixel art do BaKz.
     Flutua subindo na tela de todos e some; efêmero, não grava. */
  var reactAberto = false, reacoesVistas = new Set();
  function fecharReacoes() {
    reactAberto = false;
    var bar = $('#react-bar'); if (bar) bar.hidden = true;
    var btn = $('#react-btn');
    if (btn) { btn.classList.remove('active'); btn.setAttribute('aria-pressed', 'false'); }
  }
  function enviarReacao(valor) {
    fecharReacoes();
    App.api('reaction', { reaction: valor }).then(function (r) {
      if (r && r.reaction) mostrarReacao(r.reaction);
    }).catch(function (e) {
      App.toast((e && e.message) || 'Não deu para reagir agora.');
    });
  }
  function mostrarReacao(reaction) {
    var layer = $('#react-layer');
    if (!layer || !reaction) return;
    // O recibo da própria reação e a conexão ao vivo podem chegar juntos.
    if (reaction.at && reaction.authorId) {
      var chave=JSON.stringify([reaction.authorId,reaction.at,reaction.kind,reaction.value]);
      if(reacoesVistas.has(chave))return;
      reacoesVistas.add(chave);setTimeout(function(){reacoesVistas.delete(chave);},5000);
    }
    while (layer.children.length >= 24) layer.removeChild(layer.firstChild);
    var el = document.createElement('div');
    el.className = 'react-float';
    el.style.left = (18 + Math.random() * 64) + '%';
    el.style.setProperty('--react-cor', reaction.color || '#a68bff');
    if (reaction.kind === 'pixel' && window.FrontiersAssets) {
      var achou = (window.FrontiersAssets.REACOES || []).filter(function (r) {
        return r.id === reaction.value;
      })[0];
      if (!achou) return;
      var img = document.createElement('img');
      img.src = achou.img; img.alt = achou.nome;
      el.appendChild(img);
    } else {
      var em = document.createElement('span');
      em.className = 'react-emoji';
      em.textContent = reaction.value || '✨';
      el.appendChild(em);
    }
    var nome = document.createElement('span');
    nome.className = 'react-name';
    nome.textContent = reaction.authorName || '';
    el.appendChild(nome);
    layer.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3000);
  }
  function wireQuickReactions() {
    var btn = $('#react-btn'), bar = $('#react-bar');
    if (!btn || !bar || bar.children.length) return;
    var linhaEmoji = document.createElement('div');
    linhaEmoji.className = 'react-row';
    ['❤️', '🔥', '😂', '😱', '👏', '🎲', '💀', '✨'].forEach(function (em) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'react-btn'; b.textContent = em;
      b.title = 'Reagir ' + em; b.setAttribute('aria-label', 'Reagir ' + em);
      b.addEventListener('click', function () { enviarReacao(em); });
      linhaEmoji.appendChild(b);
    });
    bar.appendChild(linhaEmoji);
    var linhaPixel = document.createElement('div');
    linhaPixel.className = 'react-row';
    ((window.FrontiersAssets && window.FrontiersAssets.REACOES) || []).forEach(function (r) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'react-btn';
      b.title = r.nome + ' (reação do BaKz)';
      b.setAttribute('aria-label', 'Reagir: ' + r.nome);
      var img = document.createElement('img');
      img.src = r.img; img.alt = r.nome;
      b.appendChild(img);
      b.addEventListener('click', function () { enviarReacao(r.id); });
      linhaPixel.appendChild(b);
    });
    bar.appendChild(linhaPixel);
    btn.addEventListener('click', function () {
      reactAberto = !reactAberto;
      bar.hidden = !reactAberto;
      btn.classList.toggle('active', reactAberto);
      btn.setAttribute('aria-pressed', String(reactAberto));
    });
    window.addEventListener('frontiers:reaction', function (ev) {
      mostrarReacao(ev.detail);
    });
  }

  /* ================= desenho e texto no mapa =================
     Um símbolo só (lápis) abre a barra: lápis, texto, borracha, cores.
     Traço e rótulo ficam na mesa p/ todos; dono move/apaga o seu, mestre
     apaga qualquer um; espectador só vê. Secreta/cortina filtram no servidor. */
  function drawings() { return S().drawings || []; }
  function podeEditarDesenho(d) {
    return !isSpectator() && (isMaster() || d.ownerId === me().id);
  }
  function corDaPessoa() {
    var cores = ['#a68bff', '#7fc97f', '#e6b07a', '#6ec3df', '#e0655a',
      '#f2d16b', '#e58fd0', '#ffffff'];
    var h = 0, id = String(me().id || '');
    for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return cores[h % cores.length];
  }
  function caminhoTraco(points) {
    if (!points || !points.length) return '';
    if (points.length === 1) {
      return 'M' + points[0][0] + ' ' + points[0][1] +
        ' L' + (points[0][0] + 0.1) + ' ' + points[0][1];
    }
    var d = 'M' + points[0][0] + ' ' + points[0][1];
    for (var i = 1; i < points.length - 1; i++) {
      var mx = (points[i][0] + points[i + 1][0]) / 2;
      var my = (points[i][1] + points[i + 1][1]) / 2;
      d += ' Q' + points[i][0] + ' ' + points[i][1] + ' ' + mx + ' ' + my;
    }
    var ultimo = points[points.length - 1];
    return d + ' L' + ultimo[0] + ' ' + ultimo[1];
  }
  function renderDrawings() {
    var svg = $('#draw-layer'); if (!svg) return;
    if (!svg.getAttribute('viewBox')) sizeWorld(world.w, world.h);
    svg.classList.toggle('editing', drawOn && !isSpectator());
    var html = '';
    var lista = drawings().slice();
    if (textDrag && textDrag.preview) {
      lista = lista.map(function (d) {
        return d.id === textDrag.id ? textDrag.preview : d;
      });
    }
    lista.forEach(function (d) {
      var editavel = drawOn && podeEditarDesenho(d) ? ' editable' : '';
      var secreta = d.layer === 'secreta' ? ' secret' : '';
      var titulo = '<title>' + esc(d.ownerName || '') + '</title>';
      if (d.kind === 'text') {
        html += '<text class="draw-text' + secreta + editavel + '" data-draw-id="' +
          esc(d.id) + '" x="' + d.x + '" y="' + d.y + '" font-size="' +
          (d.size || 30) + '" fill="' + esc(d.color || '#a68bff') + '">' +
          titulo + esc(d.text || '') + '</text>';
      } else {
        var caminho = caminhoTraco(d.points || []);
        var hitW = Math.max(d.width || 6, 20 / Math.max(view.scale, .2));
        html += '<path class="draw-hit' + editavel + '" data-draw-id="' + esc(d.id) +
          '" d="' + caminho + '" stroke-width="' + hitW + '">' + titulo + '</path>' +
          '<path class="draw-stroke' + secreta + '" d="' + caminho + '" stroke="' +
          esc(d.color || '#a68bff') + '" stroke-width="' + (d.width || 6) + '"></path>';
      }
    });
    if (drawDraft && drawDraft.points.length) {
      html += '<path class="draw-stroke" d="' + caminhoTraco(drawDraft.points) +
        '" stroke="' + esc(drawDraft.color) + '" stroke-width="' +
        drawDraft.width + '"></path>';
    }
    if (svg._html !== html) { svg._html = html; svg.innerHTML = html; }
    var btn = $('#draw-btn');
    if (btn) btn.hidden = isSpectator(); // espectador só vê
  }
  function setDraw(on, mode) {
    if (on && isSpectator()) { App.toast('Espectador só assiste :)'); return; }
    if (mode) drawMode = mode;
    drawOn = !!on;
    if (!drawColor) drawColor = corDaPessoa();
    if (drawOn && measureOn) setMeasure(false);
    if (drawOn && pingOn) setPing(false);
    if (drawOn && fogOn) setFog(false);
    if (!drawOn) { drawDraft = null; erasing = false; fecharTexto(); }
    $('#draw-tools').hidden = !drawOn;
    var btn = $('#draw-btn');
    btn.classList.toggle('active', drawOn);
    btn.setAttribute('aria-pressed', drawOn);
    $('#stage').classList.toggle('drawing-map', drawOn);
    $$('#draw-tools [data-draw-mode]').forEach(function (b) {
      var ativo = b.getAttribute('data-draw-mode') === drawMode;
      b.classList.toggle('active', ativo);
      b.setAttribute('aria-pressed', ativo);
    });
    $$('#draw-tools [data-draw-color]').forEach(function (b) {
      var ativo = b.getAttribute('data-draw-color') === drawColor;
      b.classList.toggle('active', ativo);
      b.setAttribute('aria-pressed', ativo);
    });
    if (drawOn) {
      openDrawer(null);
      App.toast(drawMode === 'text'
        ? 'Toca no mapa onde o texto vai ficar. Arrasta um texto teu pra mover.'
        : drawMode === 'eraser'
          ? 'Toca ou arrasta sobre o desenho pra apagar.'
          : 'Arrasta no mapa pra desenhar.');
    }
    renderDrawings();
  }
  function camadaDesenho() {
    return isMaster() && activeLayer === 'secret' ? 'secreta' : 'publica';
  }
  async function concluirTraco() {
    var d = drawDraft; drawDraft = null;
    if (!d || !d.points.length) { renderDrawings(); return; }
    // simplifica: ponto novo só a cada ~4px do mundo, teto de 600
    var pontos = [d.points[0]];
    d.points.forEach(function (p) {
      var ultimo = pontos[pontos.length - 1];
      if (Math.hypot(p[0] - ultimo[0], p[1] - ultimo[1]) >= 4) pontos.push(p);
    });
    var fim = d.points[d.points.length - 1];
    if (pontos[pontos.length - 1] !== fim) pontos.push(fim);
    while (pontos.length > 600) {
      pontos = pontos.filter(function (_, i) { return i % 2 === 0 || i === pontos.length - 1; });
    }
    try {
      var r = await App.api('draw.add', { kind: 'stroke', points: pontos,
        color: d.color, width: d.width, layer: camadaDesenho() });
      var id = r.drawingId || (r.drawing && r.drawing.id);
      if (id) registrarDesfazer('desenhar no mapa', function () {
        return App.api('draw.remove', { id: id });
      });
      await App.refresh();
    } catch (e) { App.toast(e.message || 'Não consegui desenhar.'); renderDrawings(); }
  }
  async function apagarDesenho(d) {
    if (!d || !podeEditarDesenho(d)) return;
    var copia = JSON.parse(JSON.stringify(d));
    try {
      await App.api('draw.remove', { id: d.id });
      registrarDesfazer(d.kind === 'text' ? 'apagar texto' : 'apagar desenho',
        function () { return App.api('draw.add', copia); });
      await App.refresh();
    } catch (e) { App.toast(e.message || 'Não consegui apagar.'); }
  }
  function fecharTexto() {
    textPoint = null;
    var form = $('#draw-text-form'); if (form) form.hidden = true;
  }
  function abrirTexto(ponto) {
    textPoint = ponto;
    var form = $('#draw-text-form');
    form.hidden = false;
    var input = $('#draw-text-input');
    input.value = '';
    setTimeout(function () { input.focus(); }, 30);
  }
  function wireDraw() {
    wireNavButton($('#draw-btn'), function () { setDraw(!drawOn); });
    $$('#draw-tools [data-draw-mode]').forEach(function (b) {
      wireNavButton(b, function () { setDraw(true, b.getAttribute('data-draw-mode')); });
    });
    $$('#draw-tools [data-draw-color]').forEach(function (b) {
      wireNavButton(b, function () {
        drawColor = b.getAttribute('data-draw-color');
        if (drawMode === 'eraser') drawMode = 'pencil';
        setDraw(true);
      });
    });
    wireNavButton($('#draw-close'), function () { setDraw(false); });
    wireNavButton($('#draw-clear'), async function () {
      var meus = drawings().filter(function (d) {
        return isMaster() || d.ownerId === me().id;
      });
      if (!meus.length) { App.toast('Nada teu pra limpar.'); return; }
      if (!confirm(isMaster() ? 'Limpar todos os desenhos e textos da mesa?'
        : 'Limpar os teus desenhos e textos?')) return;
      var copias = JSON.parse(JSON.stringify(meus));
      try {
        await App.api('draw.clear', {});
        registrarDesfazer('limpar desenhos', async function () {
          for (var i = 0; i < copias.length; i++) await App.api('draw.add', copias[i]);
        });
        await App.refresh();
      } catch (e) { App.toast(e.message || 'Não consegui limpar.'); }
    });
    $('#draw-text-cancel').addEventListener('click', fecharTexto);
    $('#draw-text-form').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var texto = ($('#draw-text-input').value || '').trim();
      if (!texto || !textPoint) { fecharTexto(); return; }
      var ponto = textPoint; fecharTexto();
      try {
        var r = await App.api('draw.add', { kind: 'text', text: texto,
          x: Math.round(ponto.x), y: Math.round(ponto.y),
          size: Math.max(18, Math.min(48, Math.round(grid().size * 0.5))),
          color: drawColor || corDaPessoa(), layer: camadaDesenho() });
        var id = r.drawingId || (r.drawing && r.drawing.id);
        if (id) registrarDesfazer('escrever no mapa', function () {
          return App.api('draw.remove', { id: id });
        });
        await App.refresh();
      } catch (e) { App.toast(e.message || 'Não consegui pôr o texto.'); }
    });
    var svg = $('#draw-layer');
    function desenhoDoEvento(ev) {
      var id = ev.target.getAttribute && ev.target.getAttribute('data-draw-id');
      return id ? drawings().filter(function (d) { return d.id === id; })[0] : null;
    }
    svg.addEventListener('pointerdown', function (ev) {
      if (!drawOn || isSpectator()) return;
      var d = desenhoDoEvento(ev);
      if (!d) return;
      if (drawMode === 'eraser') {
        ev.stopPropagation(); ev.preventDefault();
        try { ev.target.releasePointerCapture(ev.pointerId); } catch (e) {}
        erasing = true;
        apagarDesenho(d);
      } else if (drawMode === 'text' && d.kind === 'text' && podeEditarDesenho(d)) {
        ev.stopPropagation(); ev.preventDefault();
        var p = screenToWorld(ev.clientX, ev.clientY);
        textDrag = { id: d.id, dx: d.x - p.x, dy: d.y - p.y,
          original: JSON.parse(JSON.stringify(d)),
          preview: JSON.parse(JSON.stringify(d)), moved: false };
      }
    });
    svg.addEventListener('pointerover', function (ev) {
      if (!erasing || drawMode !== 'eraser') return;
      var d = desenhoDoEvento(ev);
      if (d) apagarDesenho(d);
    });
    window.addEventListener('pointermove', function (ev) {
      if (!textDrag) return;
      var p = screenToWorld(ev.clientX, ev.clientY);
      textDrag.preview.x = Math.round(p.x + textDrag.dx);
      textDrag.preview.y = Math.round(p.y + textDrag.dy);
      textDrag.moved = textDrag.moved ||
        Math.hypot(textDrag.preview.x - textDrag.original.x,
          textDrag.preview.y - textDrag.original.y) > 3;
      renderDrawings();
    });
    window.addEventListener('pointerup', async function () {
      erasing = false;
      if (!textDrag) return;
      var d = textDrag; textDrag = null;
      if (!d.moved) { renderDrawings(); return; }
      try {
        await App.api('draw.move', { id: d.id, x: d.preview.x, y: d.preview.y });
        registrarDesfazer('mover texto', function () {
          return App.api('draw.move',
            { id: d.id, x: d.original.x, y: d.original.y });
        });
        await App.refresh();
      } catch (e) { App.toast(e.message || 'Não consegui mover o texto.'); renderDrawings(); }
    });
  }

  /* ================= loja simples ================= */
  function meuDinheiro() {
    var sheet = (S().sheets || {})[me().id] || {};
    var blocos = (sheet.blocos || []).concat(sheet.blocks || []);
    var nomes = ['dinheiro', 'ouro', 'moeda', 'gold', 'coins', 'grana', 'reais'];
    for (var i = 0; i < blocos.length; i++) {
      var b = blocos[i] || {};
      var nome = String(b.nome || b.name || b.titulo || b.title || '').toLowerCase();
      if (nomes.some(function (n) { return nome.indexOf(n) >= 0; })) {
        var v = Number(b.valor != null ? b.valor : b.value);
        if (isFinite(v)) return v;
      }
    }
    return null;
  }
  function shopSectionHtml() {
    var st = S(), master = isMaster(), shop = st.shop || { items: [], sales: [] };
    var dinheiro = meuDinheiro();
    var html = '<section class="hub-section"><h3>' + UI("Loja") + '</h3>';
    if (!isSpectator()) {
      html += '<p class="muted" style="margin:.2rem 0">' + (dinheiro === null
        ? UI("Sua ficha ainda não tem bloco de dinheiro (Dinheiro, Ouro ou Moedas).")
        : UI("Seu dinheiro na ficha: ") + '<b>' + esc(dinheiro) + '</b>' + UI(". Comprar debita sozinho e o item cai no Inventário.")) + '</p>';
    }
    if ((shop.items || []).length) {
      html += shop.items.map(function (item) {
        var acabou = item.stock !== null && item.stock !== undefined && item.stock <= 0;
        return '<div class="shop-row"><span class="who"><b>' + esc(item.name) + '</b><span>' +
          esc(item.price) + UI(" de dinheiro") +
          (item.stock === null || item.stock === undefined ? '' : UI(" · estoque ") + esc(item.stock)) +
          (item.description ? ' · ' + esc(item.description) : '') + '</span></span>' +
          (!isSpectator()
            ? '<button type="button" class="btn small primary" data-shop-buy="' + esc(item.id) + '"' +
              (acabou ? ' disabled' : '') + '>' + (acabou ? UI("Acabou") : UI("Comprar")) + '</button>' : '') +
          (master ? '<button type="button" class="btn small danger" data-shop-remove="' +
            esc(item.id) + '">' + UI("Tirar") + '</button>' : '') + '</div>';
      }).join('');
    } else html += '<p class="muted">' + UI("Nenhum item na loja ainda.") + '</p>';
    if (master) {
      html += '<label>' + UI("Item") + '<input id="hub-shop-name" maxlength="80" placeholder="' + UI("Ex.: Poção de cura") + '"></label>' +
        '<label>' + UI("Preço") + '<input id="hub-shop-price" type="number" min="0" step="1" value="10"></label>' +
        '<label>' + UI("Estoque (vazio = sem limite)") + '<input id="hub-shop-stock" type="number" min="0" step="1" placeholder="∞"></label>' +
        '<label>' + UI("Descrição") + '<input id="hub-shop-desc" maxlength="140" placeholder="' + UI("Opcional") + '"></label>' +
        '<div class="hub-row"><button type="button" class="btn primary" id="hub-shop-add">' + UI("Pôr na loja") + '</button></div>';
      if ((shop.sales || []).length) {
        html += '<h3 style="margin-top:.8rem">' + UI("Vendas") + '</h3>' + shop.sales.slice().reverse().map(function (v) {
          return '<div class="shop-row"><span class="who"><b>' + esc(v.itemName) + '</b><span>' +
            esc(v.buyerName) + UI(" pagou ") + esc(v.price) + '</span></span></div>';
        }).join('');
      }
    }
    return html + '</section>';
  }

  /* ================= calendário da campanha =================
     Dia + hora do mundo; a lua deriva do dia num ciclo de 28 dias.
     Chip discreto no topo para todos; só o mestre avança o tempo. */
  var MOON_CYCLE = 28;
  var MOON_PHASES = [
    ['🌑', 'Lua nova'], ['🌒', 'Lua crescente'], ['🌓', 'Quarto crescente'],
    ['🌔', 'Gibosa crescente'], ['🌕', 'Lua cheia'], ['🌖', 'Gibosa minguante'],
    ['🌗', 'Quarto minguante'], ['🌘', 'Lua minguante']
  ];
  function moonPhase(day) {
    var frac = ((day - 1) % MOON_CYCLE) / MOON_CYCLE;
    return MOON_PHASES[Math.round(frac * 8) % 8];
  }
  function clockLabel(minutes) {
    var h = Math.floor(minutes / 60), m = minutes % 60;
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }
  function periodLabel(minutes) {
    return minutes < 300 ? 'madrugada' : minutes < 720 ? 'manhã'
      : minutes < 1080 ? 'tarde' : 'noite';
  }
  function renderCalendar() {
    var chip = $('#calendar-chip'); if (!chip) return;
    var cal = S().calendar;
    if (!cal || !(cal.day >= 1)) { chip.hidden = true; return; }
    var lua = moonPhase(cal.day);
    chip.hidden = false;
    chip.innerHTML = '<span aria-hidden="true">' + lua[0] + '</span><span>Dia ' +
      cal.day + ' · ' + clockLabel(cal.minutes) + '</span>';
    chip.title = 'Dia ' + cal.day + ', ' + clockLabel(cal.minutes) + ' (' +
      periodLabel(cal.minutes) + ') · ' + lua[1];
    chip.setAttribute('aria-label', chip.title);
  }
  function calendarSectionHtml() {
    var cal = S().calendar;
    var html = '<section class="hub-section"><h3>🗓 Calendário da campanha</h3>';
    if (!cal) {
      html += '<p class="muted">Sem calendário ainda. Começa no dia 1, de manhã, com lua nova — ' +
        'a fase muda sozinha conforme os dias passam (ciclo de 28).</p>' +
        '<div class="hub-row"><button type="button" class="btn primary" id="hub-cal-start">' +
        'Começar o calendário</button></div>';
    } else {
      var lua = moonPhase(cal.day);
      html += '<p class="muted" style="margin:.2rem 0">' + lua[0] + ' <b>Dia ' + cal.day +
        ' · ' + clockLabel(cal.minutes) + '</b> (' + periodLabel(cal.minutes) + ') · ' + lua[1] + '</p>' +
        '<div class="hub-row">' +
        '<button type="button" class="btn small" data-cal-advance="10">+10 min</button>' +
        '<button type="button" class="btn small" data-cal-advance="60">+1 hora</button>' +
        '<button type="button" class="btn small" data-cal-advance="360">+6 horas</button>' +
        '<button type="button" class="btn small" data-cal-advance="1440">+1 dia</button></div>' +
        '<div class="hub-row">' +
        '<button type="button" class="btn small" id="hub-cal-dawn">🌅 Amanhecer</button>' +
        '<button type="button" class="btn small" id="hub-cal-dusk">🌙 Anoitecer</button></div>' +
        '<label>Dia<input id="hub-cal-day" type="number" min="1" max="99999" value="' + cal.day + '"></label>' +
        '<label>Hora<input id="hub-cal-time" type="time" value="' + clockLabel(cal.minutes) + '"></label>' +
        '<div class="hub-row"><button type="button" class="btn primary" id="hub-cal-save">Salvar dia e hora</button>' +
        '<button type="button" class="btn ghost" id="hub-cal-off">Desligar</button></div>';
    }
    return html + '</section>';
  }

  /* ================= diário duplo =================
     Resumo do mestre para a mesa toda + diário pessoal de cada jogador.
     O pessoal já chega filtrado do servidor: aqui só aparecem as suas notas. */
  function journalDate(ts) {
    if (!ts) return '';
    var d = new Date(ts);
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' +
      d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }
  function journalSectionHtml() {
    var j = S().journal || {}, master = isMaster(), spec = isSpectator();
    var html = '<section class="hub-section"><h3>' + UI("📖 Diário da campanha") + '</h3>';
    html += '<h4 class="journal-sub">' + UI("Resumo da mesa") + '</h4>';
    if (j.summary && j.summary.text) {
      html += '<div class="journal-summary">' + esc(j.summary.text).replace(/\n/g, '<br>') +
        '<span class="journal-meta">— ' + esc(j.summary.authorName || UI("Mestre")) +
        (j.summary.updatedAt ? ' · ' + journalDate(j.summary.updatedAt) : '') + '</span></div>';
    } else {
      html += '<p class="muted">' + (master
        ? UI("Nenhum resumo ainda. Escreve o que aconteceu na sessão pra mesa toda ler.")
        : UI("O mestre ainda não escreveu o resumo da mesa.")) + '</p>';
    }
    if (master) {
      html += '<label>' + UI("Resumo do mestre") + '<textarea id="hub-journal-summary" maxlength="4000" ' +
        'placeholder="' + UI("Ex.: O grupo entrou na cripta, achou a chave de osso e fugiu do guardião…") + '">' +
        esc(j.summary ? j.summary.text : '') + '</textarea></label>' +
        '<div class="hub-row"><button type="button" class="btn primary" id="hub-journal-save">' +
        'Salvar resumo</button></div>';
    }
    if (!spec) {
      var notas = (j.entries || []).slice().reverse(); // mais nova primeiro
      html += '<h4 class="journal-sub">' + UI("Meu diário pessoal 🔒") + '</h4>' +
        '<p class="muted" style="margin:.2rem 0">' + UI("Só você lê. Nem o mestre vê suas notas.") + '</p>';
      html += notas.length ? notas.map(function (e) {
        return '<div class="journal-entry"><p>' + esc(e.text).replace(/\n/g, '<br>') + '</p>' +
          '<span class="journal-meta">' + journalDate(e.createdAt) + '</span>' +
          '<button type="button" class="btn small danger" data-journal-remove="' + esc(e.id) +
          '">' + UI("Apagar") + '</button></div>';
      }).join('') : '<p class="muted">' + UI("Nenhuma nota sua ainda.") + '</p>';
      html += '<label>' + UI("Nova nota") + '<textarea id="hub-journal-note" maxlength="2000" ' +
        'placeholder="' + UI("Ex.: Desconfio do taverneiro. Guardar a poção pro chefe.") + '"></textarea></label>' +
        '<div class="hub-row"><button type="button" class="btn primary" id="hub-journal-add">' +
        'Guardar no meu diário</button></div>';
    }
    return html + '</section>';
  }

  /* ================= biblioteca da conta =================
     Conta opcional: guarda token/mapa/música/pista/prop e reusa em qualquer
     mesa. Sem conta, tudo continua igual (entrar só com nome). Usar um item
     passa pelas ações normais da mesa, então papel/camada seguem valendo. */
  var LIBRARY_KINDS = {
    token: ['🧑', 'Token'], map: ['🗺️', 'Mapa'], music: ['🎵', 'Música'],
    handout: ['🃏', 'Pista'], prop: ['🪑', 'Prop']
  };
  function librarySectionHtml() {
    var conta = App.account ? App.account() : null;
    var html = '<section class="hub-section"><h3>📚 Biblioteca da conta</h3>';
    if (!conta) {
      html += '<p class="muted" style="margin:.2rem 0">Conta opcional, só para guardar ' +
        'tokens, mapas, músicas, pistas e props e reusar em qualquer mesa. ' +
        'Entrar na mesa continua sem login, só com seu nome.</p>' +
        '<label>Usuário<input id="hub-account-user" maxlength="24" autocomplete="username" ' +
        'placeholder="Ex.: bakz"></label>' +
        '<label>Senha<input id="hub-account-pass" type="password" maxlength="128" ' +
        'autocomplete="current-password" placeholder="Mínimo 8 caracteres"></label>' +
        '<div class="hub-row"><button type="button" class="btn primary" id="hub-account-login">Entrar</button>' +
        '<button type="button" class="btn" id="hub-account-register">Criar conta</button></div>';
      return html + '</section>';
    }
    var st = S(), master = isMaster(), spec = isSpectator();
    var tok = selectedId ? currentToken(selectedId) : null;
    var prop = selectedPropId ? currentProp(selectedPropId) : null;
    html += '<p class="muted" style="margin:.2rem 0">Conta de <b>' +
      esc(conta.displayName || conta.username) + '</b> · ' +
      (conta.library || []).length + ' item(ns) guardado(s).</p>' +
      '<div class="hub-row">' +
      (master && st.map && st.map.image
        ? '<button type="button" class="btn small" id="hub-library-save-map">Salvar mapa atual</button>' : '') +
      (master && st.music && st.music.url
        ? '<button type="button" class="btn small" id="hub-library-save-music">Salvar música atual</button>' : '') +
      (tok ? '<button type="button" class="btn small" id="hub-library-save-token">Salvar token selecionado</button>' : '') +
      (prop ? '<button type="button" class="btn small" id="hub-library-save-prop">Salvar prop selecionado</button>' : '') +
      '<button type="button" class="btn small ghost" id="hub-account-logout">Sair da conta</button></div>';
    if (master && (st.handouts || []).length) {
      html += '<p class="muted" style="margin:.35rem 0">Salvar pista:</p>' +
        st.handouts.map(function (h) {
          return '<div class="library-row"><span class="library-kind">🃏</span>' +
            '<span class="who"><b>' + esc(h.title || UI('Pista')) + '</b><span>' +
            esc(UI(CLUE_KINDS[clueKind(h)])) + '</span></span>' +
            '<button type="button" class="btn small" data-library-save-handout="' +
            esc(h.id) + '">Salvar</button></div>';
        }).join('');
    }
    var itens = (conta.library || []).slice().reverse();
    if (!itens.length) {
      html += '<p class="muted">Nada guardado ainda. Salva o mapa, um token ou um prop ' +
        'desta mesa e ele aparece aqui em qualquer sala.</p>';
    } else {
      html += itens.map(function (item) {
        var meta = LIBRARY_KINDS[item.kind] || ['📦', item.kind];
        var precisaMestre = ['map', 'music', 'handout'].indexOf(item.kind) >= 0;
        var podeUsar = !spec && (!precisaMestre || master);
        return '<div class="library-row"><span class="library-kind">' + meta[0] + '</span>' +
          '<span class="who"><b>' + esc(item.name) + '</b><span>' + meta[1] +
          (precisaMestre && !master ? ' · só o mestre põe na mesa' : '') + '</span></span>' +
          '<button type="button" class="btn small primary" data-library-use="' + esc(item.id) + '"' +
          (podeUsar ? '' : ' disabled') + '>Usar</button>' +
          '<button type="button" class="btn small danger" data-library-remove="' +
          esc(item.id) + '">Apagar</button></div>';
      }).join('');
    }
    return html + '</section>';
  }
  async function usarItemBiblioteca(item) {
    var c = centerWorld();
    var camada = isMaster() && activeLayer === 'secret' ? 'secreta' : 'publica';
    if (item.kind === 'token') {
      var criado = await App.api('token.add', {
        name: item.data.name || item.name, image: item.data.image || null,
        size: item.data.size || grid().size,
        x: Math.round(c.x), y: Math.round(c.y),
        layer: isMaster() ? activeLayer : 'tokens',
        ownerId: isMaster() ? null : me().id
      });
      var id = criado.tokenId || (criado.token && criado.token.id);
      if (id) registrarDesfazer('colocar ' + item.name, function () {
        return App.api('token.remove', { id: id, tokenId: id });
      });
    } else if (item.kind === 'map') {
      await App.api('map.set', { image: item.data.image, grid: item.data.grid });
      fitted = false;
    } else if (item.kind === 'music') {
      await App.api('music', { url: item.data.url, src: item.data.url });
    } else if (item.kind === 'handout') {
      await App.api('handout.add', {
        kind: item.data.kind, title: item.data.title, body: item.data.body,
        image: item.data.image || null, to: null
      });
      App.toast('Pista guardada escondida. Revela quando quiser em Cartas de pista.');
      buildHub(true);
      return;
    } else if (item.kind === 'prop') {
      var propCriado = await App.api('prop.add', {
        kind: item.data.kind, style: item.data.style, name: item.data.name || item.name,
        image: item.data.image || null, size: item.data.size || Math.round(grid().size * 1.5),
        x: Math.round(c.x), y: Math.round(c.y), layer: camada
      });
      var propId = propCriado.propId || (propCriado.prop && propCriado.prop.id);
      if (propId) registrarDesfazer('colocar ' + item.name, function () {
        return App.api('prop.remove', { id: propId });
      });
    }
    App.toast(item.name + ' entrou na mesa.');
    openDrawer(null);
  }
  function wireLibrary() {
    function credenciais() {
      return { user: (($('#hub-account-user') || {}).value || '').trim(),
        pass: ($('#hub-account-pass') || {}).value || '' };
    }
    on('hub-account-login', 'click', async function () {
      var c = credenciais();
      if (!c.user || !c.pass) { App.toast('Preenche usuário e senha.'); return; }
      try {
        await App.loginAccount(c.user, c.pass);
        App.toast('Conta conectada. Biblioteca liberada!');
        buildHub(true);
      } catch (e) { App.toast(e.message || 'Não consegui entrar na conta.'); }
    });
    on('hub-account-register', 'click', async function () {
      var c = credenciais();
      if (!c.user || c.pass.length < 8) {
        App.toast('Usuário e senha de pelo menos 8 caracteres.'); return;
      }
      try {
        await App.registerAccount(c.user, c.pass);
        App.toast('Conta criada! Agora dá pra guardar coisas na biblioteca.');
        buildHub(true);
      } catch (e) { App.toast(e.message || 'Não consegui criar a conta.'); }
    });
    on('hub-account-logout', 'click', async function () {
      await App.logoutAccount();
      App.toast('Saiu da conta. A mesa continua sem login.');
      buildHub(true);
    });
    function salvar(kind, name, data) {
      App.saveToLibrary(kind, name, data).then(function () {
        App.toast(name + ' guardado na biblioteca 📚');
        buildHub(true);
      }).catch(function (e) {
        App.toast(e.message || 'Não consegui guardar na biblioteca.');
      });
    }
    on('hub-library-save-map', 'click', function () {
      var st = S();
      if (st.map && st.map.image)
        salvar('map', 'Mapa de ' + (st.name || 'mesa'),
          { image: st.map.image, grid: st.map.grid });
    });
    on('hub-library-save-music', 'click', function () {
      var st = S();
      if (st.music && st.music.url)
        salvar('music', 'Música de ' + (st.name || 'mesa'), { url: st.music.url });
    });
    on('hub-library-save-token', 'click', function () {
      var tok = selectedId ? currentToken(selectedId) : null;
      if (tok) salvar('token', tok.name || 'Token',
        { name: tok.name || 'Token', image: tok.image || null, size: tokenSize(tok) });
    });
    on('hub-library-save-prop', 'click', function () {
      var prop = selectedPropId ? currentProp(selectedPropId) : null;
      if (prop) salvar('prop', prop.name || 'Prop',
        { kind: prop.kind, style: prop.style, name: prop.name,
          image: prop.image || null, size: prop.size });
    });
    $$('[data-library-save-handout]').forEach(function (b) {
      b.addEventListener('click', function () {
        var h = (S().handouts || []).filter(function (x) {
          return x.id === b.getAttribute('data-library-save-handout');
        })[0];
        if (h) salvar('handout', h.title || 'Pista',
          { kind: clueKind(h), title: h.title || 'Pista',
            body: h.body || h.text || '', image: h.image || null });
      });
    });
    $$('[data-library-use]').forEach(function (b) {
      b.addEventListener('click', async function () {
        var conta = App.account();
        var item = conta && (conta.library || []).filter(function (i) {
          return i.id === b.getAttribute('data-library-use');
        })[0];
        if (!item) return;
        try { await usarItemBiblioteca(item); }
        catch (e) { App.toast(e.message || 'Não consegui usar esse item.'); }
      });
    });
    $$('[data-library-remove]').forEach(function (b) {
      b.addEventListener('click', async function () {
        var id = b.getAttribute('data-library-remove');
        if (!confirm('Apagar esse item da biblioteca?')) return;
        try {
          await App.removeFromLibrary(id);
          App.toast('Item apagado da biblioteca.');
          buildHub(true);
        } catch (e) { App.toast(e.message || 'Não consegui apagar.'); }
      });
    });
  }


  /* ================= biblioteca de VFX (plugin) =================
     IDs antigos preservados: 32 famílias × 8 moldes visuais; as seis
     intensidades continuam opcionais. Canvas sincronizado, sem arte externa. */
  var VFX_GROUPS = [
    ['sentidos', 'Sentidos'], ['combate', 'Combate'], ['magia', 'Magia'],
    ['ambiente', 'Ambiente'], ['oficina', 'Oficina e ilusão']
  ];
  var VFX_FAMILIES = [
    ['fogo', 'Fogo', '🔥', '#ff7a3c', 'combate'], ['gelo', 'Gelo', '❄️', '#7fd4ff', 'combate'],
    ['raio', 'Raio', '⚡', '#ffe45e', 'combate'], ['cura', 'Cura', '💚', '#62e39a', 'magia'],
    ['escudo', 'Escudo', '🛡', '#8fb7ff', 'combate'], ['veneno', 'Veneno', '☠', '#9be15d', 'combate'],
    ['explosao', 'Explosão', '💥', '#ff9f43', 'combate'], ['portal', 'Portal', '🌀', '#b388ff', 'magia'],
    ['flechas', 'Chuva de flechas', '🏹', '#ffd28f', 'combate'], ['sombra', 'Sombra', '🌑', '#8e7cc3', 'magia'],
    ['luz', 'Luz sagrada', '✨', '#fff3b0', 'magia'], ['terra', 'Terra', '🪨', '#c9a06c', 'ambiente'],
    ['visao', 'Cone de visão', '👁', '#74efbc', 'sentidos'],
    ['sonar', 'Eco de sonar', '◉', '#75ddf4', 'sentidos'],
    ['rastros', 'Rastro de pegadas', '👣', '#e5c78d', 'sentidos'],
    ['pressentir', 'Pressentimento', '◈', '#e6b5ff', 'sentidos'],
    ['teleporte', 'Transposição', '⇄', '#bd9bfa', 'magia'],
    ['correntes', 'Correntes arcanas', '⛓', '#b6d7fa', 'combate'],
    ['nevoeiro', 'Névoa baixa', '≋', '#a3c5d8', 'ambiente'],
    ['corte', 'Arco cortante', '✦', '#ffc8ab', 'combate'],
    ['agua', 'Onda d’água', '🌊', '#7cecff', 'ambiente'],
    ['vendaval', 'Vendaval', '💨', '#b9e7e2', 'ambiente'],
    ['gravidade', 'Poço gravitacional', '⊙', '#cc9bff', 'magia'],
    ['selo', 'Selo rúnico', '✧', '#eed39b', 'magia'],
    ['fuligem', 'Fuligem', '⋰', '#bc916d', 'ambiente'],
    ['sinos', 'Sinos e ecos', '♬', '#f1d498', 'sentidos'],
    ['fitas', 'Fitas dançantes', '∿', '#ff9ad0', 'oficina'],
    ['vidro', 'Vidro refratado', '◇', '#9fe9de', 'oficina'],
    ['flora', 'Ramos vivos', '❧', '#b5e484', 'ambiente'],
    ['engrenagem', 'Engrenagens', '⚙', '#ddb37f', 'oficina'],
    ['origami', 'Origami encantado', '◩', '#f2d1a0', 'oficina'],
    ['plasma', 'Plasma vivo', '⟐', '#fb7de5', 'magia']
  ];
  var VFX_VARIANTS = [
    ['clássico', 1, 0], ['intenso', 1.5, 18], ['suave', .7, -18],
    ['amplo', 1.25, 36], ['denso', 1.8, -36], ['lendário', 2.2, 54]
  ];
  var VFX_LIBRARY = [], vfxCatalog = Object.create(null);
  VFX_FAMILIES.forEach(function (f, index) {
    VFX_VARIANTS.forEach(function (v, i) {
      var effect = { id: f[0] + '-' + (i + 1), family: f[0], group: f[4], novo: index >= 12,
        name: f[1] + ' ' + v[0], icon: f[2], color: f[3], power: v[1], hue: v[2] };
      VFX_LIBRARY.push(effect);
      vfxCatalog[effect.id] = effect;
    });
  });
  var selectedVfxId = 'fogo-1';
  var vfxGroup = '';
  try {
    selectedVfxId = localStorage.getItem('fvtt:vfx') || selectedVfxId;
    if (!vfxCatalog[selectedVfxId]) selectedVfxId = 'fogo-1';
  } catch (e) {}
  function vfxById(id) { return vfxCatalog[id] || VFX_LIBRARY[0]; }
  function vfxNormalize(value) {
    return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  }

  /* Renderização e catálogo são separados: todos os IDs da mesa continuam válidos. */
  var vfxQualidade = 'normal'; // normal | reduzida (menos partículas/flash)
  try { vfxQualidade = localStorage.getItem('fvtt:vfx-q') || 'normal'; } catch (e) {}

  var vfxAtivos = [], vfxRAF = null, vfxAim = null, vfxConfig = {}, vfxRecipe = '';
  try { vfxConfig = JSON.parse(localStorage.getItem('fvtt:vfx-layout') || '{}'); } catch (e) {}
  function vfxStyle() { return window.FrontiersVfxMoldes ? window.FrontiersVfxMoldes.valid(vfxConfig) : null; }
  function pintarVfx(ctx,v,x,y,size,t,options,style,destination) {
    if (window.FrontiersVfxMoldes) window.FrontiersVfxMoldes.render(ctx,v,x,y,size,t,options,style,destination);
    else if (window.FrontiersVfx) window.FrontiersVfx.paint(ctx,v,x,y,size,t,options);
  }
  function moldeComDestino(style) {
    return !!style && ['disparo','feixe','cone','barreira','varredura'].indexOf(style.layout)>=0;
  }
  function tocarVfx(vfxId, x, y, id, style, destination) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    var v = vfxById(vfxId), seed = Math.random() * 1000;
    if (typeof id === 'string' && id) {
      var hash = 2166136261;
      for (var i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
      seed = (hash >>> 0) / 4294967.296;
    }
    var end=moldeComDestino(style) && destination && Number.isFinite(destination.x) && Number.isFinite(destination.y)
      ? {x:destination.x,y:destination.y} : null;
    vfxAtivos.push({ v: v, x: x, y: y, start: performance.now(), seed: seed, style: style || null, end:end });
    if (vfxAtivos.length > 12) vfxAtivos.splice(0, vfxAtivos.length - 12);
    if (!vfxRAF) vfxRAF = requestAnimationFrame(desenharVfx);
  }
  function desenharVfx(agora) {
    vfxRAF = null;
    var canvas = $('#vfx-canvas'), stage = $('#stage');
    if (!canvas || !stage) { vfxAtivos = []; return; }
    var rect = stage.getBoundingClientRect(), ctx = canvas.getContext('2d');
    if (!ctx || rect.width <= 0 || rect.height <= 0) { vfxAtivos = []; return; }
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var pw = Math.round(rect.width * dpr), ph = Math.round(rect.height * dpr);
    if (canvas.width !== pw) canvas.width = pw;
    if (canvas.height !== ph) canvas.height = ph;
    canvas.style.width = rect.width + 'px';
    canvas.style.height = rect.height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    var renderer = window.FrontiersVfx, motion = reducedMotion();
    var quality = vfxQualidade === 'reduzida' || vfxAtivos.length > 4;
    vfxAtivos = vfxAtivos.filter(function (effect) {
      var duration = renderer ? renderer.duration(effect.v.family, motion) : 625;
      var elapsed = Math.max(0, agora - effect.start);
      if (elapsed >= duration) return false;
      var x = view.x + effect.x * view.scale, y = view.y + effect.y * view.scale;
      var size = Math.min(150, Math.max(23, 63 * view.scale) * Math.sqrt(effect.v.power));
      var end=effect.end && {x:view.x+effect.end.x*view.scale,y:view.y+effect.end.y*view.scale};
      var margin = size * (effect.style ? 6.4 : 2.5), xx=end?end.x:x, yy=end?end.y:y;
      // Uma origem fora da tela não esconde um disparo que cruza a câmera.
      if (Math.max(x,xx)<-margin || Math.min(x,xx)>rect.width+margin ||
          Math.max(y,yy)<-margin || Math.min(y,yy)>rect.height+margin) return true;
      if (renderer) {
        pintarVfx(ctx, effect.v, x, y, size, elapsed / duration,
          { seed: effect.seed, reducedMotion: motion, reducedQuality: quality },effect.style,end);
      } else {
        ctx.save();
        ctx.globalAlpha = 1 - elapsed / duration;
        ctx.strokeStyle = effect.v.color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, size * .59, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      return true;
    });
    if (vfxAtivos.length) vfxRAF = requestAnimationFrame(desenharVfx);
  }
  var vfxBusca = '', vfxFavs = [], vfxRecentes = [], vfxPreviewRAF = null;
  try {
    var savedVfxFavs = JSON.parse(localStorage.getItem('fvtt:vfx-favs') || '[]');
    var savedVfxRecentes = JSON.parse(localStorage.getItem('fvtt:vfx-recentes') || '[]');
    if (Array.isArray(savedVfxFavs)) vfxFavs = savedVfxFavs;
    if (Array.isArray(savedVfxRecentes)) vfxRecentes = savedVfxRecentes;
  } catch (e) {}
  function vfxList() {
    var q = vfxNormalize(vfxBusca);
    return VFX_LIBRARY.filter(function (v) {
      if (vfxGroup === 'favoritos' && vfxFavs.indexOf(v.id) < 0) return false;
      if (vfxGroup === 'novos' && !v.novo) return false;
      if (vfxGroup === 'recentes' && vfxRecentes.indexOf(v.id) < 0) return false;
      if (vfxGroup && vfxGroup !== 'novos' && vfxGroup !== 'favoritos' && vfxGroup !== 'recentes' && v.group !== vfxGroup) return false;
      return !q || vfxNormalize(v.name).indexOf(q) >= 0;
    }).sort(function (a, b) {
      var fa = vfxFavs.indexOf(a.id) >= 0 ? 0 : 1, fb = vfxFavs.indexOf(b.id) >= 0 ? 0 : 1;
      if (vfxGroup !== 'recentes' && fa !== fb) return fa - fb;
      var ra = vfxRecentes.indexOf(a.id), rb = vfxRecentes.indexOf(b.id);
      return (ra < 0 ? 99 : ra) - (rb < 0 ? 99 : rb);
    });
  }
  function vfxWorkshopHtml() {
    var box = window.FrontiersVfxMoldes, v = vfxStyle();
    if (!box || !v) return '';
    function opts(list,key) {return list.map(function(x){
      return '<option value="' + x.id + '"' + (x.id === v[key] ? ' selected' : '') + '>' + esc(x.label) + '</option>';
    }).join('');}
    var caption=box.modes.find(function(m){return m.id===v.layout;}).help;
    var recipe=box.recipes.find(function(r){return r.id===vfxRecipe;});
    var recipeOptions=box.recipes.map(function(r){
      return '<option value="' + r.id + '"' + (recipe === r ? ' selected' : '') + '>' + esc(r.group + ' · ' + r.label) + '</option>';
    }).join('');
    return '<div class="vfx-workshop"><div class="vfx-workshop-title"><b>Molde de lançamento</b><small>Não altera as regras</small></div>' +
      '<label>Receitas prontas<select id="vfx-recipe"><option value="">Escolher uma combinação pronta</option>' + recipeOptions +
      '</select></label>' + (recipe ? '<p class="muted">Usos: ' + esc(recipe.examples) + '</p>' : '') +
      '<div class="vfx-workshop-grid"><label>Como aparece<select id="vfx-layout">' + opts(box.modes,'layout') +
      '</select></label><label>Paleta<select id="vfx-tint">' + opts(box.palette,'tint') +
      '</select></label><label>Tamanho<select id="vfx-scale">' +
      [[.65,'Discreto'],[1,'Padrão'],[1.5,'Grande'],[1.8,'Épico']].map(function(x){
        return '<option value="' + x[0] + '"' + (x[0]===v.scale?' selected':'') + '>' + x[1] + '</option>';
      }).join('') + '</select></label><label>Direção no mapa<select id="vfx-angle">' +
      [[0,'Direita'],[45,'Baixo / direita'],[90,'Baixo'],[135,'Baixo / esquerda'],[180,'Esquerda'],
       [225,'Cima / esquerda'],[270,'Cima'],[315,'Cima / direita']].map(function(x) {
        return '<option value="' + x[0] + '"' + (x[0]===Math.round(v.angle/45)*45%360?' selected':'') + '>' + x[1] + '</option>';
      }).join('') + '</select></label></div><p id="vfx-layout-help" class="muted">' + esc(caption) + '</p></div>';
  }
  var vfxPinEls = Object.create(null), vfxPinExpiry = null;
  var pinDuration = '0', pinCondition = '', pinPrivate = false;
  function vfxPinsVivos() {
    if (!pluginOn('vfx') || (S().curtain && !isMaster())) return [];
    var now=Date.now();
    return (S().vfxPins || []).filter(function(p){
      return !!p && vfxCatalog[p.vfxId] && (p.expiresAt == null || p.expiresAt > now) &&
        (!p.tokenId || !!currentToken(p.tokenId));
    });
  }
  function renderVfxPins() {
    clearTimeout(vfxPinExpiry);vfxPinExpiry=null;
    var live=vfxPinsVivos(), worldNode=$('#world'), layer=$('#vfx-pin-layer');
    var used=Object.create(null), counts=Object.create(null), expiry=Infinity;
    if(!layer && worldNode && live.some(function(p){return !p.tokenId;})) {
      layer=document.createElement('div');layer.id='vfx-pin-layer';
      layer.setAttribute('aria-hidden','true');worldNode.appendChild(layer);
    }
    live.forEach(function(p){
      var parent=p.tokenId ? tokenEls[p.tokenId] : layer;
      if(!parent)return;
      if(p.expiresAt!=null)expiry=Math.min(expiry,p.expiresAt);
      used[p.id]=true;
      var mark=vfxPinEls[p.id], fx=vfxById(p.vfxId), style=p.style||{};
      if(!mark){
        mark=document.createElement('i');mark.dataset.vfxFixed=p.id;
        mark.setAttribute('aria-hidden','true');
        mark.appendChild(document.createElement('span'));vfxPinEls[p.id]=mark;
      }
      mark.className='vfx-pin-marker vfx-pin-'+(style.layout||'aura')+(vfxQualidade==='reduzida'?' vfx-pin-calm':'');
      var tints={rubra:'#fb8e7d',glacial:'#a1eaff',esmeralda:'#a0f4b8',violeta:'#dab0f9',dourada:'#ffe6a1'};
      mark.style.setProperty('--pin-color',tints[style.tint]||fx.color);
      mark.firstChild.textContent=fx.icon;
      if(p.tokenId){
        var slot=counts[p.tokenId]||0;counts[p.tokenId]=slot+1;
        mark.style.left='50%';mark.style.top='50%';
        mark.style.width=(112+slot*18)+'%';mark.style.height=(112+slot*18)+'%';
        mark.style.setProperty('--pin-label-angle',(slot*60)+'deg');
      }else{
        var diameter=80*(style.scale||1);
        mark.style.left=p.x+'px';mark.style.top=p.y+'px';
        mark.style.width=diameter+'px';mark.style.height=diameter+'px';
      }
      if(mark.parentNode!==parent)parent.appendChild(mark);
    });
    Object.keys(vfxPinEls).forEach(function(id){
      if(!used[id]){vfxPinEls[id].remove();delete vfxPinEls[id];}
    });
    if(Number.isFinite(expiry))vfxPinExpiry=setTimeout(function(){
      renderVfxPins();var drawer=$('#drawer-more');if(drawer&&!drawer.hidden)syncVfxPinList();
    },Math.max(15,expiry-Date.now()+5));
  }
  function vfxPinListHtml() {
    var pins=vfxPinsVivos();
    return pins.length ? pins.map(function(p){
      var fx=vfxById(p.vfxId), token=p.tokenId&&currentToken(p.tokenId);
      var anchor=token ? (token.name||'Token') : 'Ponto no mapa';
      var duracao = p.lifetimeMode === 'turn' ? 'até o fim do turno'
        : p.lifetimeMode === 'condition' ? 'enquanto ' + (p.conditionName || 'a condição') + ' durar'
        : p.expiresAt == null ? 'até remover' : 'temporário';
      return '<li><div><strong>'+fx.icon+' '+esc(fx.name)+'</strong><small>'+esc(anchor)+
        ' · '+esc(duracao)+(p.private?' · só o mestre':'')+'</small></div>'+
        (isMaster()?'<button class="btn ghost" type="button" data-vfx-unpin="'+esc(p.id)+
          '" aria-label="Remover '+esc(fx.name)+' de '+esc(anchor)+'">Remover</button>':'')+'</li>';
    }).join(''):'<li class="muted">Nenhum efeito persistente visível.</li>';
  }
  function syncVfxPinList() {
    var list=$('#vfx-pin-list'); if(!list)return;
    var html=vfxPinListHtml();if(list._vfxMarkup!==html){list._vfxMarkup=html;list.innerHTML=html;}
  }
  function vfxPinsHtml() {
    return '<details class="vfx-pins" open><summary>Efeitos persistentes</summary>'+
      '<p class="muted vfx-intro">'+(isMaster()
        ? 'Marcadores visuais sem efeito nas regras. Até três por token.'
        : 'Você vê os efeitos que o mestre compartilha. Só o mestre fixa ou remove marcadores.')+'</p>'+
      (isMaster()?'<div class="vfx-pin-options"><label>Duração<select id="vfx-pin-seconds">'+
        [['0','Até remover'],['15','15 segundos'],['60','1 minuto'],['180','3 minutos'],['600','10 minutos'],
         ['turn','Até o fim do turno atual'],['condition','Enquanto a condição estiver ativa']].map(function(x){
          return '<option value="'+x[0]+'"'+(x[0]===pinDuration?' selected':'')+'>'+x[1]+'</option>';
        }).join('')+'</select></label><label id="vfx-pin-condition-label" hidden>Condição do token'+
        '<select id="vfx-pin-condition" aria-describedby="vfx-pin-duration-help"></select></label>'+
        '<label class="check"><input type="checkbox" id="vfx-pin-private"'+
        (pinPrivate?' checked':'')+'> Só para o mestre</label></div>'+
        '<p class="muted" id="vfx-pin-duration-help" role="status"></p>'+
        '<div class="hub-row"><button type="button" class="btn" id="hub-vfx-pin-token">Fixar no token</button>'+
        '<button type="button" class="btn" id="hub-vfx-pin-map">Fixar no mapa</button></div>':'')+
      '<ul id="vfx-pin-list" class="vfx-pin-list" aria-label="Efeitos persistentes ativos">'+vfxPinListHtml()+'</ul></details>';
  }
  function estadoPinVfx(){
    var t=selectedId&&currentToken(selectedId), ini=iniData();
    return {t:t,ini:ini,conditions:conditionsOf(t)};
  }
  function syncVfxPinOptions(){
    var token=$('#hub-vfx-pin-token'), map=$('#hub-vfx-pin-map');if(!token||!map)return;
    var s=estadoPinVfx(), cond=pinDuration==='condition', turno=pinDuration==='turn';
    var help=$('#vfx-pin-duration-help'), sel=$('#vfx-pin-condition');
    $('#vfx-pin-condition-label').hidden=!cond;
    var sig=JSON.stringify(s.conditions.map(function(c){return [c.id,c.nome];}));
    if(sel._sig!==sig){
      sel._sig=sig;
      sel.replaceChildren(new Option(s.conditions.length?'Selecione…':'Nenhuma condição ativa',''));
      s.conditions.forEach(function(c){sel.append(new Option(c.nome,c.id));});
    }
    sel.value=s.conditions.some(function(c){return c.id===pinCondition;})?pinCondition:'';
    var msg=cond?'Selecione um token com uma condição ativa. O efeito termina quando ela for removida.'
      : turno&&!s.ini.turnId?'Comece um turno na iniciativa para usar essa duração.'
      : turno?'O efeito termina quando você avançar a iniciativa.':'';
    if(help.textContent!==msg)help.textContent=msg;
    token.disabled=!s.t||(cond&&!sel.value)||(turno&&!s.ini.turnId);
    map.disabled=cond||(turno&&!s.ini.turnId);
  }
  function configPinVfx(){
    var s=estadoPinVfx(), lifetime=null, seconds=Number(pinDuration)||0;
    if(pinDuration==='turn'){
      if(!s.ini.turnId){App.toast('Inicie um turno antes de fixar o efeito.');return null;}
      lifetime={kind:'turn',round:s.ini.round,turnId:s.ini.turnId};
    }else if(pinDuration==='condition'){
      var condition=$('#vfx-pin-condition');
      if(!s.t||!condition||!condition.value){App.toast('Selecione uma condição ativa do token.');return null;}
      lifetime={kind:'condition',conditionId:condition.value};
    }
    return {seconds:seconds,private:pinPrivate,lifetime:lifetime};
  }
  function fixarVfx(id, target, style, cfg) {
    if (!isMaster() || !pluginOn('vfx') || !cfg) return;
    var point=target.tokenId ? {tokenId:target.tokenId} : {x:target.x,y:target.y};
    return App.api('vfx.pin.add',Object.assign(point,{vfxId:id,style:style||{},seconds:cfg.seconds,private:cfg.private,lifetime:cfg.lifetime}))
      .then(function(){App.toast('Efeito fixado.');}).catch(function(e){App.toast(e.message||'Não consegui fixar o efeito.');});
  }

  function vfxFavoritosRapidos(sel) {
    var favs=vfxFavs.filter(function(id){return !!vfxCatalog[id];}).slice(-4).reverse();
    if(!favs.length)return '';
    return '<div class="vfx-fast-favs" role="group" aria-label="Favoritos rápidos">'+
      favs.map(function(id){
        var fx=vfxById(id);
        return '<button class="btn vfx-fast-btn" type="button" data-vfx-fast="'+esc(id)+'" aria-pressed="'+
          (id===sel.id)+'" title="'+esc(fx.name)+'"><span aria-hidden="true">'+fx.icon+
          '</span><span>'+esc(fx.name)+'</span></button>';
      }).join('')+'</div>';
  }
  function vfxSectionHtml() {
    if (!pluginOn('vfx') || isSpectator()) return '';
    var sel = vfxById(selectedVfxId), lista = vfxList();
    var grupos = [['', 'Todas'], ['novos', 'Novos']].concat(VFX_GROUPS, [['favoritos', 'Favoritos'], ['recentes','Recentes']]);
    var chosenStyle=vfxStyle(), definitions=window.FrontiersVfxMoldes;
    var moldLabel=chosenStyle && definitions ? definitions.modes.find(function(m){return m.id===chosenStyle.layout;}).label : 'Impacto';
    return '<section class="hub-section vfx-library"><h3>🎆 Biblioteca de VFX</h3>' +
      '<div class="vfx-cast-dock" role="group" aria-label="Controles de lançamento de VFX">' +
      '<div class="vfx-current"><div><small class="muted">' + esc(moldLabel) + '</small><strong>' +
      sel.icon + ' ' + esc(sel.name) + '</strong></div>' +
      '<label class="vfx-variant">Variante<select id="vfx-variant">' +
      VFX_VARIANTS.map(function(row,i) {
        var id=sel.family+'-'+(i+1);
        return '<option value="' + id + '"' + (id===sel.id?' selected':'') + '>' + esc(row[0]) + '</option>';
      }).join('') + '</select></label></div>' +
      '<div class="hub-row vfx-actions"><button type="button" class="btn" id="hub-vfx-preview">Prévia privada</button>' +
      '<button type="button" class="btn primary" id="hub-vfx-play">Lançar na mesa</button>' +
      '<button type="button" class="btn" id="hub-vfx-aim">Mirar no mapa</button></div>' +
      vfxFavoritosRapidos(sel) + '</div>' +
      '<p class="muted vfx-intro">32 bases × 8 moldes = 256 combinações. ' + VFX_LIBRARY.length + ' efeitos em ' + VFX_FAMILIES.length +
      ' famílias. Efeitos são visuais; não mudam a iluminação nem revelam áreas escondidas.</p>' +
      '<div class="vfx-filters"><label>Categoria<select id="vfx-group">' +
      grupos.map(function (g) {
        return '<option value="' + g[0] + '"' + (g[0] === vfxGroup ? ' selected' : '') + '>' + g[1] + '</option>';
      }).join('') + '</select></label><label>Buscar VFX' +
      '<input id="vfx-search" type="search" placeholder="Ex.: visão ou fogo" value="' + esc(vfxBusca) + '"></label></div>' +
      '<p class="muted vfx-count" aria-live="polite">' + lista.length +
        (lista.length === 1 ? ' efeito encontrado' : ' efeitos encontrados') + '</p>' +
      '<div class="vfx-grid">' + (lista.length ? lista.map(function (v) {
        var fav = vfxFavs.indexOf(v.id) >= 0;
        return '<button type="button" class="vfx-btn' + (v.id === sel.id ? ' active' : '') +
          '" data-vfx-pick="' + v.id + '" title="' + esc(v.name) + '" aria-pressed="' + (v.id === sel.id) +
          '" aria-label="Escolher VFX ' + esc(v.name) + (fav ? ' (favorito)' : '') + '" style="--vfx:' + v.color + '">' +
          '<span aria-hidden="true">' + v.icon + (fav ? ' ⭐' : '') +
          '</span><small>' + esc(v.name) + '</small></button>';
      }).join('') : '<p class="muted vfx-empty">' +
        (vfxGroup === 'favoritos' && !vfxBusca ? 'Marque um efeito como favorito para encontrá-lo aqui.' : 'Nenhum efeito corresponde. Tente outra busca ou categoria.') +
        '</p>') + '</div>' +
      '<div class="hub-row"><button type="button" class="btn" id="hub-vfx-fav" aria-pressed="' + (vfxFavs.indexOf(sel.id) >= 0) + '">' +
      (vfxFavs.indexOf(sel.id) >= 0 ? '⭐ Favorito' : '☆ Favoritar') + '</button></div>' +
      vfxWorkshopHtml() + '<canvas id="vfx-preview-canvas" aria-hidden="true"></canvas>' + vfxPinsHtml() +
      '<p class="muted vfx-intro">Lançar usa o token selecionado ou o centro. Em moldes direcionais, arraste da origem até o destino exato. A prévia não aparece para os outros.</p>' +
      '<div class="hub-row"><button type="button" class="btn ghost" id="hub-vfx-quality" aria-pressed="' +
      (vfxQualidade === 'reduzida') + '">Qualidade reduzida' + (vfxQualidade === 'reduzida' ? ': ligada' : ': desligada') +
      '</button></div></section>';
  }
  function vfxAtSelection() {
    var tok = selectedId ? currentToken(selectedId) : null;
    return tok ? { x: Number(tok.x), y: Number(tok.y), tokenId: tok.id } : centerWorld();
  }
  function previewSelectedVfx(onBoard) {
    var target = vfxAtSelection();
    if (onBoard) tocarVfx(selectedVfxId, target.x, target.y, null, vfxStyle());
    var c = $('#vfx-preview-canvas'), renderer = window.FrontiersVfx;
    if (!c || !renderer) return;
    var rect = c.getBoundingClientRect(), w = rect.width, h = rect.height;
    if (!(w > 0 && h > 0)) return;
    if (vfxPreviewRAF) cancelAnimationFrame(vfxPreviewRAF);
    var dpr = Math.min(1.5, window.devicePixelRatio || 1);
    c.width = Math.round(w*dpr); c.height = Math.round(h*dpr);
    var ctx = c.getContext('2d'), effect = vfxById(selectedVfxId);
    if (!ctx) return;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    var start = performance.now(), motion = reducedMotion();
    var length = renderer.duration(effect.family, motion), seed = Math.random() * 1000;
    function frame(ts) {
      vfxPreviewRAF = null;
      if (!c.isConnected) return;
      ctx.clearRect(0,0,w,h);
      var t = Math.max(0, (ts-start)/length);
      if (t >= 1) return;
      var style=vfxStyle(), directional=style && ['disparo','feixe','cone','varredura'].indexOf(style.layout)>=0;
      var size=Math.min(w*.14,h*(directional ? .26 : .34)) * Math.min(1.1, Math.sqrt(effect.power));
      var x=w*.5, y=h*.51;
      if (directional) {var angle=style.angle/180*Math.PI; x-=Math.cos(angle)*size*style.reach*.39; y-=Math.sin(angle)*size*style.reach*.39;}
      pintarVfx(ctx,effect,x,y,size,t,
        {seed:seed,reducedMotion:motion,reducedQuality:vfxQualidade === 'reduzida'},style);
      vfxPreviewRAF = requestAnimationFrame(frame);
    }
    vfxPreviewRAF = requestAnimationFrame(frame);
  }
  function vfxRebuild(focusId, preserveGrid) {
    var grid = $('.vfx-grid'), top = grid && preserveGrid ? grid.scrollTop : 0;
    buildHub(true);
    grid = $('.vfx-grid'); if (grid) grid.scrollTop = top;
    var focus = focusId && $(focusId);
    if (focus) focus.focus({ preventScroll: true });
  }
  function wireVfx() {
    $$('[data-vfx-fast]').forEach(function(btn){
      btn.addEventListener('click',function(){
        var id=btn.getAttribute('data-vfx-fast');
        if(!vfxCatalog[id])return;
        selectedVfxId=id;vfxRecipe='';
        try {localStorage.setItem('fvtt:vfx',id);}catch(e){}
        vfxRebuild('[data-vfx-fast="'+id+'"]',true);
      });
    });
    $$('[data-vfx-pick]').forEach(function (b) {
      b.addEventListener('click', function (ev) {
        selectedVfxId = b.getAttribute('data-vfx-pick');vfxRecipe='';
        try { localStorage.setItem('fvtt:vfx', selectedVfxId); } catch (e) {}
        vfxRebuild(ev.detail === 0 ? '[data-vfx-pick="' + selectedVfxId + '"]' : null, true);
        previewSelectedVfx(true);
      });
    });
    on('vfx-search', 'input', function (ev) {
      vfxBusca = ev.target.value;
      var pos = ev.target.selectionStart;
      vfxRebuild('#vfx-search', false);
      var campo = document.getElementById('vfx-search');
      if (campo) { try { campo.setSelectionRange(pos, pos); } catch (e) {} }
    });
    on('vfx-group', 'change', function (ev) {
      vfxGroup = ev.target.value;
      vfxRebuild('#vfx-group', false);
    });
    on('vfx-variant','change',function(ev){
      if(!vfxCatalog[ev.target.value]) return;
      selectedVfxId=ev.target.value;vfxRecipe='';
      try {localStorage.setItem('fvtt:vfx',selectedVfxId);}catch(e){}
      vfxRebuild('#vfx-variant',true);previewSelectedVfx(false);
    });
    on('hub-vfx-preview', 'click', function () {
      var c=$('#vfx-preview-canvas');if(c)c.scrollIntoView({block:'nearest'});
      previewSelectedVfx(true);
    });
    on('hub-vfx-fav', 'click', function () {
      var i = vfxFavs.indexOf(selectedVfxId);
      if (i >= 0) vfxFavs.splice(i, 1); else vfxFavs.push(selectedVfxId);
      try { localStorage.setItem('fvtt:vfx-favs', JSON.stringify(vfxFavs)); } catch (e) {}
      vfxRebuild('#hub-vfx-fav', true);
    });
    on('hub-vfx-quality', 'click', function () {
      vfxQualidade = vfxQualidade === 'reduzida' ? 'normal' : 'reduzida';
      try { localStorage.setItem('fvtt:vfx-q', vfxQualidade); } catch (e) {}
      renderVfxPins();
      vfxRebuild('#hub-vfx-quality', true);
    });
    on('vfx-recipe','change',function(ev){
      var defs=window.FrontiersVfxMoldes;
      var r=defs && defs.recipes.find(function(x){return x.id===ev.target.value;});
      vfxRecipe=r?r.id:'';
      if(r){selectedVfxId=r.effect;vfxConfig=defs.valid(r);
        try {localStorage.setItem('fvtt:vfx',selectedVfxId);localStorage.setItem('fvtt:vfx-layout',JSON.stringify(vfxConfig));}catch(e){}}
      vfxRebuild('#vfx-recipe',true);if(r)previewSelectedVfx(false);
    });
    [['vfx-layout','layout'],['vfx-tint','tint'],['vfx-scale','scale'],['vfx-angle','angle']].forEach(function(pair){
      on(pair[0],'change',function(ev) {
        var state=vfxStyle() || {};
        state[pair[1]]=pair[1] === 'scale' || pair[1] === 'angle' ? Number(ev.target.value) : ev.target.value;
        vfxConfig=state;
        vfxRecipe='';var recipeSelect=$('#vfx-recipe');if(recipeSelect)recipeSelect.value='';
        try { localStorage.setItem('fvtt:vfx-layout',JSON.stringify(state)); } catch (e) {}
        var tip=$('#vfx-layout-help'), defs=window.FrontiersVfxMoldes;
        if (tip && defs) {
          var mold=defs.modes.find(function(m){return m.id===state.layout;});
          if(mold){tip.textContent=mold.help;var label=$('.vfx-cast-dock .vfx-current small');if(label)label.textContent=mold.label;}
        }
        previewSelectedVfx(false);
      });
    });
    on('vfx-pin-seconds','change',function(ev){pinDuration=ev.target.value;syncVfxPinOptions();});
    on('vfx-pin-condition','change',function(ev){pinCondition=ev.target.value;syncVfxPinOptions();});
    on('vfx-pin-private','change',function(ev){pinPrivate=ev.target.checked;});
    on('hub-vfx-pin-token','click',function(){
      var target=vfxAtSelection(),cfg=configPinVfx();if(target.tokenId&&cfg)fixarVfx(selectedVfxId,target,vfxStyle(),cfg);
    });
    on('hub-vfx-pin-map','click',function(){
      var cfg=configPinVfx();if(cfg&&cfg.lifetime?.kind!=='condition')armVfxAim(cfg);
    });
    syncVfxPinOptions();
    on('vfx-pin-list','click',function(ev){
      var button=ev.target.closest('[data-vfx-unpin]');
      if(!button||!isMaster())return;
      button.disabled=true;
      App.act('vfx.pin.remove',{id:button.getAttribute('data-vfx-unpin')},'Não consegui remover o efeito.')
        .catch(function(){button.disabled=false;});
    });
    on('hub-vfx-play', 'click', function () { soltarVfx(selectedVfxId,vfxAtSelection(),vfxStyle()); });
    on('hub-vfx-aim','click',function(){armVfxAim(null);});
  }
  function soltarVfx(id,target,style,destination) {
    var payload=target.tokenId ? {vfxId:id,tokenId:target.tokenId} : {vfxId:id,x:target.x,y:target.y};
    if(style)payload.style=style;
    if(destination && moldeComDestino(style))payload.destination=destination;
    return App.api('vfx.play',payload).then(function(){
      vfxRecentes=[id].concat(vfxRecentes.filter(function(old){return old!==id;})).slice(0,16);
      try { localStorage.setItem('fvtt:vfx-recentes',JSON.stringify(vfxRecentes)); } catch(e) {}
    }).catch(function(e){App.toast(e.message || 'Não consegui soltar o VFX.');});
  }
  function armVfxAim(pin) {
    if (pin && !isMaster()) return;
    if (isSpectator() || !pluginOn('vfx') || !window.FrontiersVfxMoldes) return;
    if(measureOn)setMeasure(false);
    if(drawOn)setDraw(false);
    if(fogOn)setFog(false);
    if(pingOn)setPing(false);
    cancelarMiraVfx();
    openDrawer(null);
    vfxAim={style:vfxStyle(),id:selectedVfxId,start:null,end:null,pointer:null,pin:pin||null};
    $('#stage').classList.add('vfx-aiming');
    var help=$('#vfx-aim-help'), message=help.querySelector('[role="status"]');
    if(message)message.textContent=pin ? 'Toque no ponto em que quer fixar o efeito.' : moldeComDestino(vfxAim.style)
      ? 'Arraste da origem ao destino. Um toque usa a direção do molde.'
      : 'Toque onde o efeito vai aparecer.';
    help.hidden=false;
    $('#vfx-aim-cancel').focus({preventScroll:true});
  }
  function cancelarMiraVfx() {
    if (!vfxAim) return;
    vfxAim=null;
    $('#stage').classList.remove('vfx-aiming');
    $('#vfx-aim-help').hidden=true;renderAreas();
  }
  function finalizarMiraVfx(ev) {
    var aim=vfxAim;if(!aim||aim.pointer!==ev.pointerId)return;
    if (ev.type!=='pointerup') {cancelarMiraVfx();return;}
    var p=screenToWorld(ev.clientX,ev.clientY), dx=p.x-aim.start.x,dy=p.y-aim.start.y;
    var destination=moldeComDestino(aim.style) && Math.hypot(dx,dy)*view.scale>7 ? p : null;
    cancelarMiraVfx();
    var shortcut=$('#quick-fx');if(shortcut && !shortcut.hidden)shortcut.focus({preventScroll:true});
    if(aim.pin)fixarVfx(aim.id,aim.start,aim.style,aim.pin);
    else soltarVfx(aim.id,aim.start,aim.style,destination);
  }
  function wireVfxEvents() {
    window.addEventListener('frontiers:vfx', function (ev) {
      var d = ev.detail || {};
      if (d.vfxId) tocarVfx(d.vfxId, +d.x || 0, +d.y || 0, d.id, d.style, d.destination);
    });
  }


  /* ================= habilidades/magias custom (plugin) ================= */
  function abilitiesSectionHtml() {
    if (!pluginOn('abilities') || isSpectator()) return '';
    var master = isMaster();
    var minhas = (S().abilities || []).filter(function (h) { return h.ownerId === me().id; });
    var usos = (S().abilityUses || []).filter(function (u) { return u.status === 'pending'; });
    var alvos = (S().tokens || []).filter(function (t) { return t.hp; });
    var html = '<section class="hub-section"><h3>✦ Habilidades e magias</h3>' +
      '<p class="muted" style="margin:.2rem 0">Botão teu, bem custom: dado, tabela por faixa de número, custo, alvo e VFX. Afetou outro, o mestre confirma.</p>';
    usos.forEach(function (u) {
      html += '<div class="ini-row macro-pending"><span class="ini-total">' + esc(u.total) + '</span>' +
        '<span class="who"><b>' + esc(u.icon || '✦') + ' ' + esc(u.name) + '</b><span>' +
        esc(u.range ? u.range.label : '') + ' · ' +
        (master ? 'confirma pra aplicar' : 'esperando o mestre confirmar') + '</span></span>' +
        (master ? '<button type="button" class="btn small primary" data-ability-confirm="' + esc(u.id) + '">Confirmar</button>' +
          '<button type="button" class="btn small danger" data-ability-reject="' + esc(u.id) + '">Recusar</button>' : '') +
        '</div>';
    });
    if (minhas.length) {
      html += '<label>Alvo (modo um)<select id="ability-target">' +
        alvos.map(function (t) {
          return '<option value="' + esc(t.id) + '">' + esc(t.name || 'Token') +
            ' · ♥ ' + esc(t.hp.current) + '/' + esc(t.hp.max) + '</option>';
        }).join('') + '</select></label>' +
        '<label>Área (modo área)<select id="ability-area"><option value="">— escolhe a área —</option>' +
        (S().areas || []).map(function (a) {
          return '<option value="' + esc(a.id) + '">' + esc(a.label || a.shape || 'Área') + '</option>';
        }).join('') + '</select></label>';
      html += minhas.map(function (h) {
        return '<div class="ini-row"><span class="who"><b>' + esc(h.icon) + ' ' + esc(h.name) + '</b>' +
          '<span>' + (h.kind === 'magia' ? 'magia' + (h.school ? ' · ' + esc(h.school) : '') : 'habilidade') +
          ' · d' + esc(h.sides) + (h.modifier ? (h.modifier > 0 ? '+' : '') + esc(h.modifier) : '') +
          (h.cost ? ' · custo ' + esc(h.cost) + ' ' + esc(h.resourceName || '') : '') +
          (h.range ? ' · alcance ' + esc(h.range) : '') +
          (h.duration ? ' · duração ' + esc(h.duration) : '') + '<br>' +
          h.ranges.map(function (f) {
            return esc(f.min) + '–' + esc(f.max) + ': ' + esc(f.label) +
              (f.hpDelta ? ' (' + (f.hpDelta > 0 ? '+' : '') + esc(f.hpDelta) + ' vida)' : '');
          }).join(' · ') + '</span></span>' +
          '<button type="button" class="btn small primary" data-ability-use="' + esc(h.id) + '">Usar</button>' +
          '<button type="button" class="icon-btn danger" data-ability-remove="' + esc(h.id) +
          '" aria-label="Apagar ' + esc(h.name) + '" data-label="Apagar">✕</button></div>';
      }).join('');
    }
    html += '<h4 class="journal-sub">Criar habilidade ou magia</h4>' +
      '<label>Nome<input id="ability-name" maxlength="80" placeholder="Ex.: Golpe do destino"></label>' +
      '<div class="ini-form-row">' +
      '<label>Ícone<input id="ability-icon" maxlength="4" placeholder="✦"></label>' +
      '<label>Tipo<select id="ability-kind"><option value="habilidade">Habilidade</option><option value="magia">Magia</option></select></label></div>' +
      '<div class="ini-form-row">' +
      '<label>Dado (lados)<input id="ability-sides" type="number" min="2" max="1000" value="20"></label>' +
      '<label>Modificador<input id="ability-mod" type="number" min="-1000" max="1000" value="0"></label></div>' +
      '<label>Tabela por faixa — uma por linha: faixa: efeito | vida' +
      '<textarea id="ability-ranges" maxlength="2000" placeholder="1-5: Ganha 1 ponto de sorte | 0&#10;6-15: Acerto normal | -4&#10;16-20: Crítico lendário | -10"></textarea></label>' +
      '<div class="ini-form-row">' +
      '<label>Custo<input id="ability-cost" type="number" min="0" value="0"></label>' +
      '<label>Recurso da ficha<input id="ability-resource" maxlength="60" placeholder="Ex.: Mana"></label></div>' +
      '<label>Alvo<select id="ability-target-mode">' +
      '<option value="nenhum">Nenhum (só rola e mostra)</option>' +
      '<option value="eu">Eu mesmo</option><option value="um">Um alvo</option>' +
      '<option value="area">Área marcada</option></select></label>' +
      '<div class="ini-form-row">' +
      '<label>Escola/elemento (magia)<input id="ability-school" maxlength="60" placeholder="Ex.: Fogo"></label>' +
      '<label>Alcance<input id="ability-range" maxlength="60" placeholder="Ex.: 9 m"></label></div>' +
      '<div class="ini-form-row">' +
      '<label>Área (texto)<input id="ability-area-text" maxlength="60" placeholder="Ex.: esfera 3 m"></label>' +
      '<label>Duração<input id="ability-duration" maxlength="60" placeholder="Ex.: 1 minuto"></label></div>' +
      (pluginOn('vfx')
        ? '<label>VFX ao usar<select id="ability-vfx"><option value="">— sem VFX —</option>' +
          VFX_GROUPS.map(function (g) {
            return '<optgroup label="' + esc(g[1]) + '">' +
              VFX_LIBRARY.filter(function (v) { return v.group === g[0]; }).map(function (v) {
                return '<option value="' + v.id + '"' + (v.id === selectedVfxId ? ' selected' : '') +
                  '>' + v.icon + ' ' + esc(v.name) + '</option>';
              }).join('') + '</optgroup>';
          }).join('') + '</select></label>'
        : '<p class="muted">Liga o plugin Biblioteca de VFX pra escolher efeito visual aqui.</p>') +
      '<div class="hub-row"><button type="button" class="btn primary" id="ability-add">Criar botão</button></div>';
    return html + '</section>';
  }
  function parseFaixas(texto) {
    var out = [];
    String(texto || '').split('\n').forEach(function (linha) {
      var m = linha.trim().match(/^(-?\d+)\s*[-–a]\s*(-?\d+)\s*[:\-]\s*(.+)$/);
      if (!m) return;
      var resto = m[3], hp = 0;
      var partes = resto.split('|');
      if (partes.length > 1) { hp = parseInt(partes.pop(), 10) || 0; resto = partes.join('|'); }
      out.push({ min: +m[1], max: +m[2], label: resto.trim(), hpDelta: hp });
    });
    return out;
  }
  /* ================= atalhos para habilidades ================= */
  var hotbarCount = 5, hotbarKey = '', hotbarSlots = [], hotbarButtons = [], hotbarSelects = [];
  var hotbarBusy = new Set(), hotbarOptionsSignature = null;
  function carregarAtalhos(key) {
    try {
      var values = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.from({ length: hotbarCount }, function (_, i) {
        return Array.isArray(values) && typeof values[i] === 'string' ? values[i].slice(0, 80) : '';
      });
    } catch (_) { return Array(hotbarCount).fill(''); }
  }
  function atalhosDisponiveis() {
    var owner = me().id;
    return owner ? (S().abilities || []).filter(function (h) { return h.ownerId === owner; }) : [];
  }
  function fecharEditorAtalhos(returnFocus) {
    var editor = $('#ability-hotbar-editor'), button = $('#ability-hotbar-config');
    if (!editor || editor.hidden) return;
    editor.hidden = true; button.setAttribute('aria-expanded', 'false');
    if (returnFocus && !$('#ability-hotbar').hidden) button.focus();
  }
  function renderAtalhos() {
    var bar = $('#ability-hotbar'); if (!bar || !hotbarButtons.length) return;
    var room = App.roomCode(), member = me().id;
    var active = !!(room && member && pluginOn('abilities') && !isSpectator());
    bar.hidden = !active;
    $('#table').classList.toggle('has-ability-hotbar', active);
    if (!active) { fecharEditorAtalhos(false); return; }
    var key = 'fvtt:ability-bar:v1:' + room + ':' + member;
    if (key !== hotbarKey) {
      fecharEditorAtalhos(false); hotbarKey = key;
      hotbarSlots = carregarAtalhos(key); hotbarOptionsSignature = null;
    }
    var list = atalhosDisponiveis();
    var byId = new Map(list.map(function (h) { return [h.id, h]; }));
    var powerOptions = window.FrontiersPoderes ? window.FrontiersPoderes.hotbarOptions(hotbarSlots) : [];
    powerOptions.forEach(function (p) { byId.set(p.id,p); });
    var sig = JSON.stringify(list.concat(powerOptions).map(function (h) { return [h.id, h.name, h.icon]; }));
    if (sig !== hotbarOptionsSignature) {
      hotbarOptionsSignature = sig;
      hotbarSelects.forEach(function (input) {
        var vazio = new Option('— Vazio —', '');
        input.replaceChildren(vazio);
        list.concat(powerOptions).forEach(function (h) {
          input.append(new Option(h.name + (h.icon ? ' ' + h.icon : ''), h.id));
        });
      });
      $('#ability-hotbar-hint').textContent = list.length
        ? 'Escolha uma habilidade por espaço. Para atacar, selecione o token antes de tocar no atalho.'
        : UI('Crie uma habilidade em Mais › Mais ferramentas › Personagens › Habilidades e magias para preencher os espaços.');
    }
    hotbarButtons.forEach(function (btn, i) {
      var item = byId.get(hotbarSlots[i]), empty = 'Configurar atalho ' + (i + 1);
      var label = item ? 'Atalho ' + (i + 1) + ': ' + item.name : empty;
      if (!item && /^poder:P\d{3}\.\d{2}$/.test(hotbarSlots[i])) label = 'Atalho ' + (i+1) + ': Poder';
      var mode = item && item.targetMode;
      var hint = mode === 'um' ? ' · usa o token selecionado' : mode === 'area' ? ' · usa a área selecionada' : '';
      btn.setAttribute('aria-label', label); btn.title = label + hint;
      btn.firstElementChild.textContent = item ? (item.icon || '✦') : /^poder:/.test(hotbarSlots[i]) ? '✧' : '+';
      btn.lastElementChild.textContent = item ? item.name : /^poder:/.test(hotbarSlots[i]) ? 'Poder' : 'Vazio';
      btn.classList.toggle('empty', !item);
      btn.disabled = !!(item && hotbarBusy.has(hotbarKey + ':' + item.id));
      hotbarSelects[i].value = item ? item.id : '';
    });
  }
  function abrirEditorAtalhos(slot) {
    var editor = $('#ability-hotbar-editor');
    editor.hidden = false;
    $('#ability-hotbar-config').setAttribute('aria-expanded', 'true');
    hotbarSelects[slot || 0].focus();
  }
  function usarHabilidadeDaMesa(id, alvo, area, after) {
    return App.act('ability.use', { abilityId: id, targetTokenId: alvo || undefined, areaId: area || undefined })
      .then(function (r) {
        var u = r && r.abilityUse;
        var habilidade = atalhosDisponiveis().find(function (h) { return h.id === id; });
        var semVfx = habilidade && habilidade.targetMode === 'nenhum' && habilidade.vfxId &&
          pluginOn('vfx') && !r.vfx ? ' · sem token seu para ancorar o VFX' : '';
        App.toast(u ? '🎲 Tirou ' + u.total + (u.range ? ' — ' + u.range.label : '') +
          (u.status === 'pending' ? ' · aguardando o mestre' : '') + semVfx : 'Habilidade usada.');
        if (after) after();
        return r;
      });
  }
  function usarAtalho(i) {
    if (window.FrontiersPoderes && /^poder:/.test(hotbarSlots[i])) {
      window.FrontiersPoderes.useHotbar(hotbarSlots[i]); return;
    }
    var item = atalhosDisponiveis().find(function (h) { return h.id === hotbarSlots[i]; });
    if (!item) { abrirEditorAtalhos(i); return; }
    if (isSpectator() || !pluginOn('abilities')) return;
    var target, area;
    if (item.targetMode === 'um') {
      target = selectedId && currentToken(selectedId);
      if (!target || (!isMaster() && (S().curtain || target.layer === 'secret' || target.layer === 'secreta'))) {
        App.toast('Selecione um token no mapa antes de usar ' + item.name + '.'); return;
      }
    } else if (item.targetMode === 'area') {
      area = (S().areas || []).find(function (a) { return a.id === selectedAreaId; });
      if (!area || (!isMaster() && (S().curtain || area.layer === 'secret' || area.layer === 'secreta'))) {
        App.toast('Selecione uma área marcada no mapa antes de usar ' + item.name + '.'); return;
      }
    }
    var pending = hotbarKey + ':' + item.id;
    if (hotbarBusy.has(pending)) return;
    hotbarBusy.add(pending); renderAtalhos();
    usarHabilidadeDaMesa(item.id, target && target.id, area && area.id, function () {
      if (!$('#drawer-more').hidden) buildHub(true);
    }).catch(function () {}).finally(function () { hotbarBusy.delete(pending); renderAtalhos(); });
  }
  function ligarAtalhos() {
    var bar = $('#ability-hotbar'); if (!bar) return;
    var slots = $('#ability-hotbar-slots'), fields = $('#ability-hotbar-fields');
    for (var i = 0; i < hotbarCount; i++) (function (n) {
      var button = document.createElement('button');
      button.type = 'button'; button.className = 'ability-shortcut'; button.dataset.slot = n + 1;
      var icon = document.createElement('b'), name = document.createElement('span');
      icon.setAttribute('aria-hidden', 'true'); button.append(icon, name); slots.append(button);
      button.addEventListener('click', function () { usarAtalho(n); });
      hotbarButtons.push(button);
      var label = document.createElement('label'), input = document.createElement('select');
      label.textContent = 'Espaço ' + (n + 1); label.append(input); fields.append(label);
      input.addEventListener('change', function () {
        hotbarSlots[n] = input.value;
        try { localStorage.setItem(hotbarKey, JSON.stringify(hotbarSlots)); }
        catch (_) { App.toast('Atalho ativo nesta aba. O navegador não permitiu salvar.'); }
        renderAtalhos();
      });
      hotbarSelects.push(input);
    })(i);
    $('#ability-hotbar-config').addEventListener('click', function () {
      if ($('#ability-hotbar-editor').hidden) abrirEditorAtalhos(0); else fecharEditorAtalhos(false);
    });
    $('#ability-hotbar-close').addEventListener('click', function () { fecharEditorAtalhos(true); });
    document.addEventListener('keydown', function (ev) {
      var editor = $('#ability-hotbar-editor');
      if (ev.key !== 'Escape' || editor.hidden) return;
      ev.preventDefault(); ev.stopImmediatePropagation(); fecharEditorAtalhos(true);
    }, true);
    document.addEventListener('pointerdown', function (ev) {
      if (!bar.contains(ev.target)) fecharEditorAtalhos(false);
    });
    window.addEventListener('storage', function (ev) {
      if (ev.key !== hotbarKey) return;
      hotbarSlots = carregarAtalhos(hotbarKey); renderAtalhos();
    });
  }

  function wireAbilities() {
    on('ability-add', 'click', function () {
      var ranges = parseFaixas((($('#ability-ranges') || {}).value || ''));
      if (!ranges.length) { App.toast('Escreve a tabela, ex.: 1-5: Ganha sorte | 0'); return; }
      App.act('ability.add', {
        name: (($('#ability-name') || {}).value || '').trim(),
        icon: (($('#ability-icon') || {}).value || '').trim() || undefined,
        kind: ($('#ability-kind') || {}).value || 'habilidade',
        sides: +($('#ability-sides') || {}).value || 20,
        modifier: +($('#ability-mod') || {}).value || 0,
        ranges: ranges,
        cost: +($('#ability-cost') || {}).value || 0,
        resourceName: (($('#ability-resource') || {}).value || '').trim() || undefined,
        targetMode: ($('#ability-target-mode') || {}).value || 'nenhum',
        school: (($('#ability-school') || {}).value || '').trim() || undefined,
        range: (($('#ability-range') || {}).value || '').trim() || undefined,
        area: (($('#ability-area-text') || {}).value || '').trim() || undefined,
        duration: (($('#ability-duration') || {}).value || '').trim() || undefined,
        vfxId: (($('#ability-vfx') || {}).value || '') || undefined
      }, 'Não consegui criar: confere nome, dado e tabela.')
        .then(function () { App.toast('✦ Botão criado!'); buildHub(true); }).catch(function () {});
    });
    $$('[data-ability-use]').forEach(function (b) {
      b.addEventListener('click', function () {
        usarHabilidadeDaMesa(b.getAttribute('data-ability-use'), ($('#ability-target') || {}).value,
          ($('#ability-area') || {}).value, function () { buildHub(true); }).catch(function () {});
      });
    });
    $$('[data-ability-remove]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('ability.remove', { id: b.getAttribute('data-ability-remove') },
          'Não consegui apagar.').then(function () { buildHub(true); }).catch(function () {});
      });
    });
    $$('[data-ability-confirm]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('ability.confirm', { useId: b.getAttribute('data-ability-confirm') },
          'Não consegui confirmar.').then(function () { buildHub(true); }).catch(function () {});
      });
    });
    $$('[data-ability-reject]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('ability.reject', { useId: b.getAttribute('data-ability-reject') },
          'Não consegui recusar.').then(function () { buildHub(true); }).catch(function () {});
      });
    });
  }

  /* ================= hub "Mais" ================= */
  function UI(s) { return window.FrontiersIdioma?.t(s) || s; }
  function switchRow(id, label, sub, on) {
    return '<div class="switch-row"><span class="lbl">' + esc(label) +
      (sub ? '<span class="sub">' + esc(sub) + '</span>' : '') + '</span>' +
      '<button type="button" class="switch" id="' + id + '" role="switch" aria-checked="' + !!on +
      '" aria-label="' + esc(label) + '"></button></div>';
  }
  function segRow(id, options, current) {
    return '<div class="seg" id="' + id + '" role="group">' + options.map(function (o) {
      return '<button type="button" data-val="' + esc(o[0]) + '" class="' + (o[0] === current ? 'active' : '') +
        '" aria-pressed="' + (o[0] === current) + '">' + esc(o[1]) + '</button>';
    }).join('') + '</div>';
  }
  function fileBtn(id, label, accept) {
    return '<label class="btn file-btn" style="margin:0">' + esc(label) +
      '<input type="file" id="' + id + '" accept="' + accept + '"></label>';
  }
  var PLUGIN_INFO = [
    ['abilities', '✦ Habilidades e magias custom', 'Botão teu: dado, tabela por faixa, custo e VFX'],
    ['vfxstudio', '✨ Estúdio VFX', 'Crie animações no botão Criar VFX. O modo rápido não precisa de chave.'],
    ['combat', '⚔ Combate semi-automático', 'Mirar, rolar contra a defesa e confirmar o dano'],
    ['effects', '✨ Efeitos e dano flutuante', 'Brilho no token e número subindo'],
    ['ambush', '👁 Emboscada num clique', 'Revelar todos os escondidos de uma vez'],
    ['level', '⬆ Subir de nível', 'Nível, vida e ponto de habilidade na ficha'],
    ['equipment', '🎒 Equipamento na ficha', 'Item equipado soma bônus sozinho'],
    ['bestiary', '🐉 Bestiário', 'Monstros salvos do mestre pra pôr na mesa'],
    ['worldmap', '🌍 Mapa-múndi', 'Regiões clicáveis sobre a imagem do mundo'],
    ['search', '🔎 Busca na mesa', 'Achar token, item, pista e prop pelo nome'],
    ['history', '🕘 Histórico da sessão', 'Linha do tempo do que aconteceu na mesa'],
    ['export', '📦 Exportar e importar campanha', 'Arquivo da campanha pra guardar ou trocar de mesa'],
    ['skilltree', '🌿 Árvore de habilidades', 'Nós custom do mestre; desbloquear gasta ponto'],
    ['quests', '📜 Missões da campanha', 'Objetivos com recompensa pra mesa'],
    ['qrinvite', '🔳 Convite com QR code', 'Aponta a câmera e entra na mesa'],
    ['movelimit', '👣 Movimento por turno', 'Casas por turno durante a iniciativa'],
    ['reaction', '↩ Reação e contra-ataque', 'Jogador propõe, mestre confirma'],
    ['terrain', '🧱 Cobertura e terreno difícil', 'Zonas no mapa com efeito real'],
    ['crit', '🌟 Crítico com efeito', '20/1 natural ganha destaque na mesa'],
    ['backpack', '🎒 Mochila com peso', 'Carga dos equipamentos e sobrecarga'],
    ['survival', '🍖 Fome, sono e sanidade', 'Barrinhas que caem com o tempo'],
    ['factions', '🏳 Facções e reputação', 'Quem gosta e quem odeia a mesa'],
    ['npctalk', '💬 NPC com retrato e balão', 'NPC fala com balão sobre o token'],
    ['generator', '🎰 Gerador de nome e loot', 'Nome de NPC e tesouro na hora'],
    ['poll', '📊 Enquete rápida', 'Voto da mesa em segundos'],
    ['presence', '🟢 Presença e digitando', 'Quem está online e digitando'],
    ['livemode', '📺 Modo transmissão', 'Oculta os controles na sua tela para transmitir a mesa']
  ];
  function pluginOn(id) { return !!((S().plugins || {})[id]); }
  function pluginsSectionHtml() {
    if (!isMaster()) return '';
    var html = '<section class="hub-section"><h3 id="hub-plugins-heading" tabindex="-1">🧩 Plugins</h3>' +
      ("<p class=\"muted\" style=\"margin:.2rem 0\">" + UI("Opcional por mesa. Desligado, não aparece pra ninguém nem polui a tela.") + "</p>");
    var total = PLUGIN_INFO.filter(function (p) { return pluginOn(p[0]); }).length;
    var batchComplete = PLUGIN_INFO.every(function (p) { return p[0] === 'vfxstudio' || pluginOn(p[0]); });
    html += '<div class="hub-row plugin-bulk"><button type="button" class="btn primary" id="hub-plugins-all"' +
      (batchComplete ? ' disabled' : '') + (">" + UI("Ativar todos os plugins") + "</button>") +
      '<span class="muted">' + total + '/' + PLUGIN_INFO.length + (" " + UI("ativos") + "</span></div>") +
      ("<p class=\"muted\">" + UI("Inclui regras opcionais, como limite de movimento, peso e sobrevivência. O Estúdio de VFX é ativado separadamente.") + "</p>");
    PLUGIN_INFO.forEach(function (p) {
      html += switchRow('hub-plugin-' + p[0], UI(p[1]), UI(p[2]), pluginOn(p[0]));
    });
    return html + '</section>';
  }
  function wirePlugins() {
    window.FrontiersPluginPresetsUI?.mount($('#hub-plugins-heading'), PLUGIN_INFO);
    on('hub-plugins-all', 'click', async function (ev) {
      var btn = ev.currentTarget;
      btn.disabled = true;
      try {
        await App.act('plugin.enableAll', {}, UI("Não consegui ativar todos os plugins."));
        App.toast(UI("Plugins liberados em lote. O Estúdio de VFX tem controle separado."));
        buildHub(true);
      } catch (e) { btn.disabled = false; }
    });
    PLUGIN_INFO.forEach(function (p) {
      on('hub-plugin-' + p[0], 'click', function () {
        App.act('plugin.set', { plugin: p[0], on: !pluginOn(p[0]) },
          UI("Não consegui mexer no plugin.")).then(function () { buildHub(true); }).catch(function () {});
      });
    });
  }
  var pendingWorldImage = null, pendingRegionMap = null;
  function worldMapSectionHtml() {
    if (!pluginOn('worldmap')) return '';
    var wm = S().worldMap || { image: null, regions: [] };
    var master = isMaster();
    var html = ("<section class=\"hub-section\"><h3>" + UI("🌍 Mapa-múndi") + "</h3>");
    if (wm.image) {
      html += '<div class="worldmap-box"><img src="' + esc(wm.image) + '" alt="Mapa-múndi">' +
        (wm.regions || []).map(function (r) {
          return '<button type="button" class="worldmap-pin" data-world-region="' + esc(r.id) +
            '" style="left:' + (+r.x) + '%;top:' + (+r.y) + '%" aria-label="Região ' +
            esc(r.name) + '" data-label="' + esc(r.name) + '">📍<span>' + esc(r.name) + '</span></button>';
        }).join('') + '</div>';
    } else html += '<p class="muted">Nenhuma imagem do mundo ainda.' +
      (master ? ' Importa uma abaixo.' : '') + '</p>';
    if ((wm.regions || []).length) {
      html += (wm.regions || []).map(function (r) {
        return '<div class="ini-row"><span class="who"><b>📍 ' + esc(r.name) + '</b><span>' +
          esc(r.note || (r.hasMap || r.mapImage ? 'tem mapa ligado' : 'região do mundo')) + '</span></span>' +
          '<button type="button" class="btn small" data-world-region="' + esc(r.id) + '">Ver</button>' +
          (master ? '<button type="button" class="btn small primary" data-world-open="' + esc(r.id) + '">Abrir</button>' +
            '<button type="button" class="icon-btn danger" data-world-remove="' + esc(r.id) +
            '" aria-label="Apagar região ' + esc(r.name) + '" data-label="Apagar">✕</button>' : '') + '</div>';
      }).join('');
    }
    if (master) {
      html += '<div class="hub-row">' + fileBtn('world-image-file', 'Imagem do mundo', 'image/*') +
        (wm.image ? '<button type="button" class="btn ghost" id="world-image-clear">Tirar imagem</button>' : '') + '</div>' +
        '<label>Nome da região<input id="world-region-name" maxlength="80" placeholder="Ex.: Porto das Brumas"></label>' +
        '<div class="ini-form-row"><label>X %<input id="world-region-x" type="number" min="0" max="100" value="50"></label>' +
        '<label>Y %<input id="world-region-y" type="number" min="0" max="100" value="50"></label></div>' +
        '<label>Nota curta<input id="world-region-note" maxlength="300" placeholder="O que se sabe daqui…"></label>' +
        '<label>Pista ligada<select id="world-region-handout"><option value="">Nenhuma</option>' +
        (S().handouts || []).map(function (h) {
          return '<option value="' + esc(h.id) + '">' + esc(h.title || UI('Pista')) + '</option>';
        }).join('') + '</select></label>' +
        '<div class="hub-row">' + fileBtn('world-region-map-file', 'Mapa da região (opcional)', 'image/*') +
        '<button type="button" class="btn primary" id="world-region-add">Marcar região</button></div>' +
        '<p class="muted" style="margin:.2rem 0">Abrir troca o mapa da cena e revela a pista ligada. O mapa da região é spoiler: jogador só vê depois de abrir.</p>';
    }
    return html + '</section>';
  }
  function wireWorldMap() {
    $$('[data-world-region]').forEach(function (b) {
      b.addEventListener('click', function () {
        var r = ((S().worldMap || {}).regions || []).filter(function (x) {
          return x.id === b.getAttribute('data-world-region'); })[0];
        if (!r) return;
        var pista = (S().handouts || []).filter(function (h) { return h.id === r.handoutId; })[0];
        if (pista) { $('#handout-pop-body').innerHTML = handoutCard(pista); $('#handout-pop').hidden = false; }
        else App.toast('📍 ' + r.name + (r.note ? ' — ' + r.note : ''));
      });
    });
    $$('[data-world-open]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('worldmap.region.open', { id: b.getAttribute('data-world-open') },
          'Não consegui abrir a região.')
          .then(function () { App.toast('🌍 Região aberta!'); openDrawer(null); }).catch(function () {});
      });
    });
    $$('[data-world-remove]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('worldmap.region.remove', { id: b.getAttribute('data-world-remove') },
          'Não consegui apagar a região.').then(function () { buildHub(true); }).catch(function () {});
      });
    });
    on('world-image-file', 'change', async function (ev) {
      var f = ev.target.files[0]; if (!f) return;
      try {
        pendingWorldImage = await readImage(f, 1920, .85);
        await App.act('worldmap.set', { image: pendingWorldImage }, 'Não consegui salvar o mapa-múndi.');
        App.toast('🌍 Mapa-múndi no lugar!'); buildHub(true);
      } catch (e) { App.toast('Não consegui importar essa imagem.'); }
    });
    on('world-image-clear', 'click', function () {
      App.act('worldmap.set', { image: null }, 'Não consegui tirar a imagem.')
        .then(function () { buildHub(true); }).catch(function () {});
    });
    on('world-region-map-file', 'change', async function (ev) {
      var f = ev.target.files[0]; if (!f) return;
      try { pendingRegionMap = await readImage(f, 1920, .85); App.toast('Mapa da região pronto pra marcar.'); }
      catch (e) { App.toast('Não consegui importar esse mapa: ' + (e && e.message ? e.message : 'erro desconhecido')); }
    });
    on('world-region-add', 'click', function () {
      App.act('worldmap.region.add', {
        name: (($('#world-region-name') || {}).value || '').trim(),
        x: +($('#world-region-x') || {}).value, y: +($('#world-region-y') || {}).value,
        note: (($('#world-region-note') || {}).value || '').trim() || undefined,
        handoutId: (($('#world-region-handout') || {}).value || '') || undefined,
        mapImage: pendingRegionMap || undefined
      }, 'Não consegui marcar a região.')
        .then(function () { pendingRegionMap = null; App.toast('📍 Região marcada!'); buildHub(true); })
        .catch(function () {});
    });
  }
  var buscaTexto = '';
  function semAcentoBusca(v) {
    return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }
  function resultadosBusca() {
    var q = semAcentoBusca(buscaTexto).trim();
    if (!q) return [];
    var out = [];
    var bate = function (nome) { return semAcentoBusca(nome).indexOf(q) >= 0; };
    (S().tokens || []).forEach(function (t) {
      if (bate(t.name)) out.push({ tipo: 'token', id: t.id, icone: '♟', nome: t.name || 'Token', sub: 'token no mapa' });
    });
    (S().props || []).forEach(function (pr) {
      if (bate(pr.name)) out.push({ tipo: 'prop', id: pr.id, icone: '📦', nome: pr.name || 'Prop', sub: 'objeto de cena' });
    });
    (S().handouts || []).forEach(function (h) {
      if (bate(h.title)) out.push({ tipo: 'pista', id: h.id, icone: '🃏', nome: h.title || 'Pista', sub: 'carta de pista' });
    });
    ((S().shop || {}).items || []).forEach(function (i) {
      if (bate(i.name)) out.push({ tipo: 'loja', id: i.id, icone: '🛒', nome: i.name, sub: 'loja · ' + i.price });
    });
    (S().equipment || []).forEach(function (e) {
      if (bate(e.name)) out.push({ tipo: 'equip', id: e.id, icone: '🎒', nome: e.name, sub: 'equipamento' });
    });
    (S().drawings || []).forEach(function (d) {
      if (d.kind === 'text' && bate(d.text)) out.push({ tipo: 'texto', id: d.id, icone: '✎', nome: d.text, sub: 'texto no mapa' });
    });
    if (isMaster()) (S().bestiary || []).forEach(function (b) {
      if (bate(b.name)) out.push({ tipo: 'bestiario', id: b.id, icone: '🐉', nome: b.name, sub: 'bestiário (só mestre)' });
    });
    if (isMaster()) (S().preparedScenes?.scenes || []).forEach(function (scene) {
      if (bate(scene.name)) out.unshift({ tipo: 'cena', id: scene.id, icone: '▤', nome: scene.name, sub: UI("Cenas prontas") });
    });
    return out.slice(0, 30);
  }
  function focarNoMapa(x, y) {
    var r = $('#stage').getBoundingClientRect();
    view.x = r.width / 2 - x * view.scale;
    view.y = r.height / 2 - y * view.scale;
    scheduleView();
  }
  // Read-only navigation to the original collection entry; never activates or spawns.
  window.FrontiersPrepNavigate = function (kind, id) {
    if (!isMaster()) return false;
    if (kind === 'token' || kind === 'prop') {
      var it = ((kind === 'token' ? S().tokens : S().props) || []).find(function (x) { return x.id === id; });
      if (!it) return false;
      focarNoMapa(it.x, it.y);
      if (kind === 'token') select(it.id); else selectProp(it.id);
      openDrawer(null);
      return true;
    }
    if (kind === 'clue') {
      var h = (S().handouts || []).find(function (x) { return x.id === id; });
      if (!h) return false;
      $('#handout-pop-body').innerHTML = handoutCard(h);
      $('#handout-pop').hidden = false;
      $('#handout-pop-close')?.focus();
      return true;
    }
    var data = kind === 'asset' ? App.account?.()?.library : kind === 'bestiary' ? S().bestiary : null;
    if (!data?.some(function (x) { return x.id === id; })) return false;
    if (kind === 'bestiary' && !pluginOn('bestiary')) return false;
    var attr = kind === 'asset' ? 'data-library-use' : 'data-bestiary-spawn';
    hubSearch = '';
    hubRole = kind === 'bestiary' ? 'master' : 'player';
    hubGroup = kind === 'asset' ? 'Campanha' : 'Personagens'; // Reveals the actual advanced section.
    openDrawer('more');
    var control = $$('[' + attr + ']').find(function (x) { return x.getAttribute(attr) === id; });
    if (!control || control.closest('[hidden]')) return false;
    var row = control.closest('.library-row,.ini-row') || control.parentElement;
    row.tabIndex = -1;
    row.focus({ preventScroll: true });
    row.scrollIntoView({ behavior: 'instant', block: 'center' });
    return true;
  };
  function buscaResultadosHtml() {
    if (!buscaTexto.trim()) return '<p class="muted">Escreve um nome pra achar na mesa.</p>';
    var res = resultadosBusca();
    if (!res.length) return '<p class="muted">Nada com esse nome no que você pode ver.</p>';
    return res.map(function (r) {
      return '<div class="ini-row"><span class="who"><b>' + r.icone + ' ' + esc(r.nome) +
        '</b><span>' + esc(r.sub) + '</span></span>' +
        '<button type="button" class="btn small primary" data-search-go="' + esc(r.tipo) +
        ':' + esc(r.id) + '">Ir</button></div>';
    }).join('');
  }
  function searchSectionHtml() {
    if (!pluginOn('search')) return '';
    return '<section class="hub-section"><h3>🔎 Busca na mesa</h3>' +
      '<label>Procurar<input id="hub-search" maxlength="80" placeholder="Token, item, pista, prop…" value="' +
      esc(buscaTexto) + '" autocomplete="off"></label>' +
      '<div id="hub-search-results">' + buscaResultadosHtml() + '</div></section>';
  }
  function wireSearch() {
    on('hub-search', 'input', function (ev) {
      buscaTexto = ev.target.value;
      var box = $('#hub-search-results');
      if (box) { box.innerHTML = buscaResultadosHtml(); wireSearchGo(); }
    });
    wireSearchGo();
  }
  function wireSearchGo() {
    $$('[data-search-go]').forEach(function (b) {
      b.addEventListener('click', function () {
        var partes = b.getAttribute('data-search-go').split(':');
        var tipo = partes[0], id = partes.slice(1).join(':');
        if (tipo === 'cena') {
          window.FrontiersPrep?.openScene(id, b);
        } else if (tipo === 'token') {
          var t = (S().tokens || []).filter(function (x) { return x.id === id; })[0];
          if (t) { focarNoMapa(t.x, t.y); select(t.id); openDrawer(null); }
        } else if (tipo === 'prop') {
          var pr = (S().props || []).filter(function (x) { return x.id === id; })[0];
          if (pr) { focarNoMapa(pr.x, pr.y); openDrawer(null); }
        } else if (tipo === 'texto') {
          var d = (S().drawings || []).filter(function (x) { return x.id === id; })[0];
          if (d) { focarNoMapa(d.x, d.y); openDrawer(null); }
        } else if (tipo === 'pista') {
          var h = (S().handouts || []).filter(function (x) { return x.id === id; })[0];
          if (h) { $('#handout-pop-body').innerHTML = handoutCard(h); $('#handout-pop').hidden = false; }
        } else if (tipo === 'loja') {
          var i = ((S().shop || {}).items || []).filter(function (x) { return x.id === id; })[0];
          if (i) App.toast('🛒 ' + i.name + ' — ' + i.price + ' na loja, aqui no Mais.');
        } else if (tipo === 'bestiario') {
          if (!window.FrontiersPrepNavigate('bestiary', id)) App.toast('Ative o Bestiário para abrir esta criatura.');
        } else App.toast('Achado: fica aqui no Mais, na seção dele.');
      });
    });
  }
  function skillTreeSectionHtml() {
    if (!pluginOn('skilltree')) return '';
    var tree = S().skillTree || { nodes: [], unlocked: {} };
    var meus = (tree.unlocked || {})[me().id] || [];
    var porId = {};
    (tree.nodes || []).forEach(function (n) { porId[n.id] = n; });
    var html = '<section class="hub-section"><h3>🌿 Árvore de habilidades</h3>' +
      '<p class="muted" style="margin:.2rem 0">Árvore montada pelo mestre, sem sistema imposto. ' +
      'Desbloquear gasta Pontos de habilidade da tua ficha.</p>';
    if (!(tree.nodes || []).length) html += '<p class="muted">Nenhum nó ainda.' +
      (isMaster() ? ' Cria o primeiro abaixo.' : ' O mestre ainda não montou a árvore.') + '</p>';
    html += '<div class="skilltree-grid">' + (tree.nodes || []).map(function (n) {
      var aberto = meus.indexOf(n.id) !== -1;
      var faltam = (n.requires || []).filter(function (r) { return meus.indexOf(r) === -1; });
      var bloqueado = !aberto && faltam.length > 0;
      return '<div class="skilltree-node' + (aberto ? ' aberto' : bloqueado ? ' bloqueado' : '') + '">' +
        '<div class="skilltree-icone">' + esc(n.icon || '🌿') + '</div>' +
        '<b>' + esc(n.name) + '</b>' +
        '<span class="muted">' + (n.cost ? n.cost + ' ponto(s)' : 'grátis') + '</span>' +
        ((n.requires || []).length ? '<span class="muted">requer: ' +
          n.requires.map(function (r) { return esc((porId[r] || {}).name || r); }).join(', ') + '</span>' : '') +
        (n.effect ? '<span>' + esc(n.effect) + '</span>' : '') +
        (aberto ? '<span class="skilltree-ok">✓ desbloqueado</span>'
          : '<button type="button" class="btn small primary" data-skill-unlock="' + esc(n.id) + '"' +
            (bloqueado ? ' disabled title="Desbloqueia os pré-requisitos antes"' : '') + '>Desbloquear</button>') +
        (isMaster() ? '<button type="button" class="icon-btn danger" data-skill-remove="' + esc(n.id) +
          '" data-label="Apagar nó" aria-label="Apagar nó">✕</button>' : '') +
        '</div>';
    }).join('') + '</div>';
    if (isMaster()) {
      html += '<div class="hub-form"><input id="skill-name" maxlength="80" placeholder="Nome do nó (ex.: Golpe duplo)">' +
        '<input id="skill-icon" maxlength="8" placeholder="Ícone 🌿" style="max-width:90px">' +
        '<input id="skill-cost" type="number" min="0" max="99" value="1" aria-label="Custo em pontos">' +
        '<select id="skill-requires" aria-label="Pré-requisito"><option value="">Sem pré-requisito</option>' +
        (tree.nodes || []).map(function (n) {
          return '<option value="' + esc(n.id) + '">Requer: ' + esc(n.name) + '</option>';
        }).join('') + '</select>' +
        '<input id="skill-effect" maxlength="300" placeholder="Efeito (texto livre teu)">' +
        '<button type="button" class="btn primary" id="skill-add">🌿 Adicionar nó</button></div>';
    }
    return html + '</section>';
  }
  function wireSkillTree() {
    document.querySelectorAll('[data-skill-unlock]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('skilltree.unlock', { nodeId: b.getAttribute('data-skill-unlock') },
          'Não desbloqueou.').then(function (r) {
            App.toast('🌿 ' + (r.node ? r.node.name : 'Habilidade') + ' desbloqueada!');
            buildHub(true);
          }).catch(function () {});
      });
    });
    document.querySelectorAll('[data-skill-remove]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('skilltree.node.remove', { nodeId: b.getAttribute('data-skill-remove') },
          'Não apagou.').then(function () { buildHub(true); }).catch(function () {});
      });
    });
    on('skill-add', 'click', function () {
      var req = (($('#skill-requires') || {}).value || '');
      App.act('skilltree.node.add', {
        name: (($('#skill-name') || {}).value || '').trim(),
        icon: (($('#skill-icon') || {}).value || '').trim() || '🌿',
        cost: Number((($('#skill-cost') || {}).value) || 1),
        requires: req ? [req] : [],
        effect: (($('#skill-effect') || {}).value || '').trim()
      }, 'Não adicionou o nó.').then(function () { buildHub(true); }).catch(function () {});
    });
  }
  function questsSectionHtml() {
    if (!pluginOn('quests')) return '';
    var quests = S().quests || [];
    var icone = { aberta: '📜', concluida: '🏆', falhou: '💀' };
    var html = '<section class="hub-section"><h3>📜 Missões da campanha</h3>';
    if (!quests.length) html += '<p class="muted">Nenhuma missão ainda.</p>';
    html += quests.map(function (q) {
      return '<div class="ini-row"><span class="who"><b>' + icone[q.status] + ' ' + esc(q.title) +
        (q.secret ? ' 🔒' : '') + '</b><span>' + esc(q.desc || '') +
        (q.rewardGold ? ' · 🪙 ' + esc(q.rewardGold) + ' ouro cada' : '') +
        (q.rewardText ? ' · 🎁 ' + esc(q.rewardText) : '') + '</span></span>' +
        (isMaster() && q.status === 'aberta'
          ? '<button type="button" class="btn small primary" data-quest-complete="' + esc(q.id) + '">Concluir</button>' +
            '<button type="button" class="btn small" data-quest-fail="' + esc(q.id) + '">Falhou</button>' +
            (q.secret ? '<button type="button" class="btn small" data-quest-reveal="' + esc(q.id) + '">Revelar</button>' : '')
          : '') +
        (isMaster() ? '<button type="button" class="icon-btn danger" data-quest-remove="' + esc(q.id) +
          '" data-label="Apagar missão" aria-label="Apagar missão">✕</button>' : '') + '</div>';
    }).join('');
    if (isMaster()) {
      html += '<div class="hub-form"><input id="quest-title" maxlength="120" placeholder="Título da missão">' +
        '<input id="quest-desc" maxlength="600" placeholder="Objetivo (texto livre)">' +
        '<input id="quest-gold" type="number" min="0" value="0" aria-label="Ouro pra cada jogador">' +
        '<input id="quest-reward" maxlength="200" placeholder="Outra recompensa (item, favor...)">' +
        '<label class="check"><input type="checkbox" id="quest-secret"> Secreta (só mestre vê)</label>' +
        '<button type="button" class="btn primary" id="quest-add">📜 Nova missão</button></div>';
    }
    return html + '</section>';
  }
  function wireQuests() {
    [['data-quest-complete', 'quest.complete', '🏆 Missão concluída, recompensa paga!'],
     ['data-quest-fail', 'quest.fail', '💀 Missão falhou.'],
     ['data-quest-reveal', 'quest.reveal', '📜 Missão revelada!'],
     ['data-quest-remove', 'quest.remove', 'Missão apagada.']].forEach(function (t) {
      document.querySelectorAll('[' + t[0] + ']').forEach(function (b) {
        b.addEventListener('click', function () {
          App.act(t[1], { questId: b.getAttribute(t[0]) }, 'Não consegui.')
            .then(function () { App.toast(t[2]); buildHub(true); }).catch(function () {});
        });
      });
    });
    on('quest-add', 'click', function () {
      App.act('quest.add', {
        title: (($('#quest-title') || {}).value || '').trim(),
        desc: (($('#quest-desc') || {}).value || '').trim(),
        rewardGold: Number((($('#quest-gold') || {}).value) || 0),
        rewardText: (($('#quest-reward') || {}).value || '').trim(),
        secret: !!(($('#quest-secret') || {}).checked)
      }, 'Não criou a missão.').then(function () { buildHub(true); }).catch(function () {});
    });
  }
  function protectedInviteMessage(master) {
    return window.FrontiersAccess?.protectedNotice(Boolean(master)) || UI('Convite protegido.');
  }
  function shareRoomLink(codeOnly) {
    if (S().entry?.inviteOnly) {
      window.FrontiersAccess?.openOrExplain();
      return;
    }
    App.copyText(codeOnly ? App.roomCode() : location.origin + '/sala/' + App.roomCode(),
      UI(codeOnly ? 'Código copiado!' : 'Link copiado! Manda pra galera.'));
  }
  function qrSectionHtml() {
    if (!pluginOn('qrinvite')) return '';
    if (S().entry?.inviteOnly) return '<section class="hub-section"><h3>🔳 Convite com QR code</h3>' +
      '<p class="muted">' + esc(protectedInviteMessage(isMaster())) + '</p></section>';
    return '<section class="hub-section"><h3>🔳 Convite com QR code</h3>' +
      '<p class="muted" style="margin:.2rem 0">Mostra pra galera apontar a câmera. ' +
      'Gerado no teu aparelho — o link não passa por serviço nenhum.</p>' +
      '<div style="text-align:center"><canvas id="hub-qr" width="240" height="240" ' +
      'style="max-width:78vw;height:auto;border-radius:14px" aria-label="QR code do link da sala"></canvas>' +
      '<p class="muted">' + esc(location.origin + '/sala/' + App.roomCode()) + '</p>' +
      '<button type="button" class="btn primary" id="hub-qr-copy">Copiar link</button></div></section>';
  }
  function wireQr() {
    var canvas = $('#hub-qr');
    if (canvas && window.FrontiersQR) {
      try { FrontiersQR.desenhar(canvas, location.origin + '/sala/' + App.roomCode(), 264); }
      catch (e) {}
    }
    on('hub-qr-copy', 'click', function () { shareRoomLink(false); });
  }
  function moveLimitSectionHtml() {
    if (!pluginOn('movelimit')) return '';
    var ml = S().moveLimit || { cells: 6, used: {} };
    var html = '<section class="hub-section"><h3>👣 Movimento por turno</h3>' +
      '<p class="muted" style="margin:.2rem 0">' + esc(ml.cells) +
      ' casa(s) de limite base. Veja o saldo do turno na ordem de combate. Sem iniciativa, ninguém é travado.</p>';
    if (isMaster()) {
      html += '<div class="hub-form"><input id="movelimit-cells" type="number" min="1" max="60" value="' +
        esc(ml.cells) + '" aria-label="Casas por turno">' +
        '<button type="button" class="btn primary" id="movelimit-set">Definir casas</button>' +
        '<button type="button" class="btn" id="movelimit-reset">Renovar movimento</button></div>';
    }
    return html + '</section>';
  }
  function wireMoveLimit() {
    on('movelimit-set', 'click', function () {
      App.act('movelimit.set', { cells: Number((($('#movelimit-cells') || {}).value) || 6) },
        'Não ajustou.').then(function () { buildHub(true); }).catch(function () {});
    });
    on('movelimit-reset', 'click', function () {
      App.act('movelimit.reset', {}, 'Não renovou.')
        .then(function () { App.toast('👣 Movimento renovado!'); buildHub(true); }).catch(function () {});
    });
  }
  function reactionsSectionHtml() {
    if (!pluginOn('reaction')) return '';
    var lista = S().reactions || [];
    var html = '<section class="hub-section"><h3>↩ Reação e contra-ataque</h3>' +
      '<p class="muted" style="margin:.2rem 0">Propõe a reação; o mestre confirma e o dado oficial decide.</p>';
    html += lista.slice().reverse().map(function (r) {
      var estado = r.status === 'pendente' ? '⏳ aguardando o mestre'
        : r.status === 'recusada' ? '✖ recusada'
        : r.result ? (r.result.hit ? '✅ acertou ' + r.result.attackTotal + ' vs ' + r.result.defense +
            (r.result.damage ? ' · ' + r.result.damage + ' de dano' : '')
          : '💨 errou ' + r.result.attackTotal + ' vs ' + r.result.defense) : '✅ confirmada';
      return '<div class="ini-row"><span class="who"><b>' + esc(r.fromName) + ' · ' + esc(r.kind) +
        ' → ' + esc(r.targetName) + '</b><span>' + esc(estado) +
        (r.text ? ' · ' + esc(r.text) : '') + '</span></span>' +
        (isMaster() && r.status === 'pendente'
          ? '<button type="button" class="btn small primary" data-reaction-confirm="' + esc(r.id) + '">Confirmar</button>' +
            '<button type="button" class="btn small" data-reaction-reject="' + esc(r.id) + '">Recusar</button>'
          : '') + '</div>';
    }).join('');
    var tokens = (S().tokens || []).filter(function (t) { return t.layer !== 'secreta' || isMaster(); });
    html += '<div class="hub-form"><select id="reaction-target" aria-label="Alvo">' +
      tokens.map(function (t) {
        return '<option value="' + esc(t.id) + '">' + esc(t.name || 'Token') + '</option>';
      }).join('') + '</select>' +
      '<select id="reaction-kind" aria-label="Tipo de reação">' +
      '<option value="contra-ataque">Contra-ataque</option><option value="esquiva">Esquiva</option>' +
      '<option value="bloqueio">Bloqueio</option><option value="outra">Outra</option></select>' +
      '<input id="reaction-mod" type="number" value="0" aria-label="Bônus do ataque">' +
      '<input id="reaction-damage" type="number" min="1" max="10" value="1" aria-label="Dados de dano">' +
      '<select id="reaction-sides" aria-label="Dado de dano">' +
      [4, 6, 8, 10, 12, 20].map(function (d) {
        return '<option value="' + d + '"' + (d === 6 ? ' selected' : '') + '>d' + d + '</option>';
      }).join('') + '</select>' +
      '<button type="button" class="btn primary" id="reaction-propose">↩ Propor reação</button></div>';
    return html + '</section>';
  }
  function wireCombatReactions() {
    [['data-reaction-confirm', 'reaction.confirm'], ['data-reaction-reject', 'reaction.reject']]
      .forEach(function (t) {
        document.querySelectorAll('[' + t[0] + ']').forEach(function (b) {
          b.addEventListener('click', function () {
            App.act(t[1], { reactionId: b.getAttribute(t[0]) }, 'Não resolveu.')
              .then(function () { buildHub(true); }).catch(function () {});
          });
        });
      });
    on('reaction-propose', 'click', function () {
      App.act('reaction.propose', {
        targetTokenId: (($('#reaction-target') || {}).value || ''),
        kind: (($('#reaction-kind') || {}).value || 'contra-ataque'),
        attackMod: Number((($('#reaction-mod') || {}).value) || 0),
        damageCount: Number((($('#reaction-damage') || {}).value) || 1),
        damageSides: Number((($('#reaction-sides') || {}).value) || 6)
      }, 'Não propôs.').then(function () {
        App.toast('↩ Reação proposta! Espera o mestre confirmar.');
        buildHub(true);
      }).catch(function () {});
    });
  }
  function terrainSectionHtml() {
    if (!pluginOn('terrain')) return '';
    var zonas = S().terrain || [];
    var html = '<section class="hub-section"><h3>🧱 Cobertura e terreno difícil</h3>' +
      '<p class="muted" style="margin:.2rem 0">Cobertura dá +2 de defesa pra quem está dentro; ' +
      'terreno difícil custa o dobro de movimento. Coordenadas em casas a partir do canto do mapa.</p>';
    html += zonas.map(function (z) {
      return '<div class="ini-row"><span class="who"><b>' + esc(z.name || z.kind) +
        (z.secret ? ' 🔒' : '') + '</b><span>' + esc(z.kind) + '</span></span>' +
        (isMaster() ? '<button type="button" class="icon-btn danger" data-terrain-remove="' + esc(z.id) +
          '" data-label="Apagar zona" aria-label="Apagar zona">✕</button>' : '') + '</div>';
    }).join('');
    if (isMaster()) {
      html += '<div class="hub-form"><select id="terrain-kind" aria-label="Tipo de zona">' +
        '<option value="cobertura">🧱 Cobertura (+2 defesa)</option>' +
        '<option value="dificil">🪨 Terreno difícil (×2 movimento)</option>' +
        '<option value="perigoso">⚠ Perigoso (só marca)</option></select>' +
        '<input id="terrain-name" maxlength="80" placeholder="Nome (ex.: Mureta)">' +
        '<input id="terrain-x" type="number" value="0" aria-label="X em casas">' +
        '<input id="terrain-y" type="number" value="0" aria-label="Y em casas">' +
        '<input id="terrain-w" type="number" value="3" min="1" aria-label="Largura em casas">' +
        '<input id="terrain-h" type="number" value="2" min="1" aria-label="Altura em casas">' +
        '<label class="check"><input type="checkbox" id="terrain-secret"> Secreta</label>' +
        '<button type="button" class="btn primary" id="terrain-add">🧱 Marcar zona</button></div>';
    }
    return html + '</section>';
  }
  function wireTerrain() {
    document.querySelectorAll('[data-terrain-remove]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('terrain.remove', { zoneId: b.getAttribute('data-terrain-remove') }, 'Não apagou.')
          .then(function () { buildHub(true); }).catch(function () {});
      });
    });
    on('terrain-add', 'click', function () {
      var casa = ((S().map || {}).grid || {}).size || 50;
      App.act('terrain.add', {
        kind: (($('#terrain-kind') || {}).value || 'cobertura'),
        name: (($('#terrain-name') || {}).value || '').trim(),
        x: Number((($('#terrain-x') || {}).value) || 0) * casa,
        y: Number((($('#terrain-y') || {}).value) || 0) * casa,
        w: Number((($('#terrain-w') || {}).value) || 1) * casa,
        h: Number((($('#terrain-h') || {}).value) || 1) * casa,
        secret: !!(($('#terrain-secret') || {}).checked)
      }, 'Não marcou a zona.').then(function () { buildHub(true); }).catch(function () {});
    });
  }
  function critSectionHtml() {
    if (!pluginOn('crit')) return '';
    var crits = (S().rolls || []).filter(function (r) { return r.crit; }).slice(-6).reverse();
    return '<section class="hub-section"><h3>🌟 Crítico com efeito</h3>' +
      '<p class="muted" style="margin:.2rem 0">20 natural comemora na tela de todos; 1 natural também aparece. ' +
      'Rolagem secreta continua secreta.</p>' +
      (crits.length ? crits.map(function (r) {
        return '<div class="history-row"><span>' + (r.crit === 'critico' ? '🌟' : '💀') + '</span><span>' +
          esc(r.authorName || '') + (r.label ? ' · ' + esc(r.label) : '') + '</span></div>';
      }).join('') : '<p class="muted">Nenhum crítico ainda. Rola esse d20!</p>') + '</section>';
  }
  function backpackSectionHtml() {
    if (!pluginOn('backpack')) return '';
    var bp = S().backpack || { capacity: 30, loads: {} };
    var html = '<section class="hub-section"><h3>🎒 Mochila com peso</h3>' +
      '<p class="muted" style="margin:.2rem 0">Peso vem dos equipamentos. Passou da capacidade, ' +
      'o movimento por turno cai pela metade.</p>';
    html += (S().members || []).map(function (m) {
      var info = bp.loads[m.id] || { load: 0, capacity: bp.capacity, status: 'leve' };
      var pct = Math.min(100, info.capacity ? info.load / info.capacity * 100 : 0);
      var icone = info.status === 'sobrecarregado' ? '🥵' : info.status === 'pesado' ? '😮‍💨' : '🎒';
      return '<div class="backpack-row"><span>' + icone + ' <b>' + esc(m.name) + '</b> ' +
        esc(info.load) + '/' + esc(info.capacity) + ' kg · ' + esc(info.status) + '</span>' +
        '<div class="backpack-bar"><div class="backpack-fill backpack-' + esc(info.status) +
        '" style="width:' + pct + '%"></div></div></div>';
    }).join('');
    if (isMaster()) {
      html += '<div class="hub-form"><input id="backpack-capacity" type="number" min="1" value="' +
        esc(bp.capacity) + '" aria-label="Capacidade em kg pra todos">' +
        '<button type="button" class="btn primary" id="backpack-set">Capacidade (kg)</button></div>';
    }
    return html + '</section>';
  }
  function wireBackpack() {
    on('backpack-set', 'click', function () {
      App.act('backpack.set', { capacity: Number((($('#backpack-capacity') || {}).value) || 30) },
        'Não ajustou.').then(function () { buildHub(true); }).catch(function () {});
    });
  }
  function survivalSectionHtml() {
    if (!pluginOn('survival')) return '';
    var dados = S().survival || {};
    var tipos = [['fome', '🍖 Fome'], ['sono', '😴 Sono'], ['sanidade', '🧠 Sanidade']];
    var html = '<section class="hub-section"><h3>🍖 Fome, sono e sanidade</h3>' +
      '<p class="muted" style="margin:.2rem 0">Avançar o calendário derruba fome e sono. ' +
      'Comer, dormir e descansar sobe de volta nos botões.</p>';
    html += (S().members || []).filter(function (m) { return m.role !== 'espectador'; })
      .map(function (m) {
        var v = dados[m.id] || { fome: 10, sono: 10, sanidade: 10 };
        var pode = isMaster() || m.id === me().id;
        return '<div class="survival-person"><b>' + esc(m.name) + '</b>' +
          tipos.map(function (t) {
            var valor = v[t[0]];
            return '<div class="survival-row"><span>' + t[1] + ' ' + valor + '/10' +
              (valor <= 3 ? ' ⚠' : '') + '</span>' +
              '<div class="backpack-bar"><div class="backpack-fill' +
              (valor <= 3 ? ' backpack-sobrecarregado' : valor <= 6 ? ' backpack-pesado' : '') +
              '" style="width:' + valor * 10 + '%"></div></div>' +
              (pode ? '<button type="button" class="btn small" data-survival="' + esc(m.id) + '|' +
                t[0] + '|-1" aria-label="Diminuir ' + t[0] + '">−</button>' +
                '<button type="button" class="btn small" data-survival="' + esc(m.id) + '|' +
                t[0] + '|1" aria-label="Aumentar ' + t[0] + '">+</button>' : '') + '</div>';
          }).join('') + '</div>';
      }).join('');
    return html + '</section>';
  }
  function wireSurvival() {
    document.querySelectorAll('[data-survival]').forEach(function (b) {
      b.addEventListener('click', function () {
        var partes = b.getAttribute('data-survival').split('|');
        App.act('survival.set', { memberId: partes[0], kind: partes[1], delta: Number(partes[2]) },
          'Não ajustou.').then(function () { buildHub(true); }).catch(function () {});
      });
    });
  }
  function factionsSectionHtml() {
    if (!pluginOn('factions')) return '';
    var lista = S().factions || [];
    function rotulo(rep) {
      return rep <= -7 ? 'inimigos' : rep <= -3 ? 'hostis' : rep < 3 ? 'neutros'
        : rep < 7 ? 'amigáveis' : 'aliados';
    }
    var html = '<section class="hub-section"><h3>🏳 Facções e reputação</h3>';
    if (!lista.length) html += '<p class="muted">Nenhuma facção ainda.</p>';
    html += lista.map(function (f) {
      var pct = (f.rep + 10) / 20 * 100;
      return '<div class="backpack-row"><span>' + esc(f.icon) + ' <b>' + esc(f.name) + '</b> ' +
        (f.rep > 0 ? '+' : '') + esc(f.rep) + ' · ' + rotulo(f.rep) + (f.secret ? ' 🔒' : '') +
        (f.note ? ' — ' + esc(f.note) : '') + '</span>' +
        '<div class="backpack-bar"><div class="backpack-fill' +
        (f.rep < 0 ? ' backpack-sobrecarregado' : f.rep < 3 ? ' backpack-pesado' : '') +
        '" style="width:' + pct + '%"></div></div>' +
        (isMaster() ? '<div class="hub-row"><button type="button" class="btn small" data-faction-rep="' +
          esc(f.id) + '|-1">− reputação</button>' +
          '<button type="button" class="btn small" data-faction-rep="' + esc(f.id) +
          '|1">+ reputação</button>' +
          '<button type="button" class="icon-btn danger" data-faction-remove="' + esc(f.id) +
          '" data-label="Apagar facção" aria-label="Apagar facção">✕</button></div>' : '') + '</div>';
    }).join('');
    if (isMaster()) {
      html += '<div class="hub-form"><input id="faction-name" maxlength="80" placeholder="Nome da facção">' +
        '<input id="faction-icon" maxlength="8" placeholder="🏳" style="max-width:80px">' +
        '<input id="faction-note" maxlength="300" placeholder="Nota (quem são, o que querem)">' +
        '<label class="check"><input type="checkbox" id="faction-secret"> Secreta</label>' +
        '<button type="button" class="btn primary" id="faction-add">🏳 Nova facção</button></div>';
    }
    return html + '</section>';
  }
  function wireFactions() {
    document.querySelectorAll('[data-faction-rep]').forEach(function (b) {
      b.addEventListener('click', function () {
        var partes = b.getAttribute('data-faction-rep').split('|');
        App.act('faction.rep', { factionId: partes[0], delta: Number(partes[1]) }, 'Não ajustou.')
          .then(function () { buildHub(true); }).catch(function () {});
      });
    });
    document.querySelectorAll('[data-faction-remove]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('faction.remove', { factionId: b.getAttribute('data-faction-remove') }, 'Não apagou.')
          .then(function () { buildHub(true); }).catch(function () {});
      });
    });
    on('faction-add', 'click', function () {
      App.act('faction.add', {
        name: (($('#faction-name') || {}).value || '').trim(),
        icon: (($('#faction-icon') || {}).value || '').trim() || '🏳',
        note: (($('#faction-note') || {}).value || '').trim(),
        secret: !!(($('#faction-secret') || {}).checked)
      }, 'Não criou.').then(function () { buildHub(true); }).catch(function () {});
    });
  }
  function npcTalkSectionHtml() {
    if (!pluginOn('npctalk') || !isMaster()) return '';
    var tokens = S().tokens || [];
    return '<section class="hub-section"><h3>💬 NPC com retrato e balão</h3>' +
      '<p class="muted" style="margin:.2rem 0">A fala aparece em balão sobre o token, com o retrato dele. ' +
      'Token secreto só fala pra ti.</p>' +
      '<div class="hub-form"><select id="npctalk-token" aria-label="NPC">' +
      tokens.map(function (t) {
        return '<option value="' + esc(t.id) + '">' + esc(t.name || 'Token') +
          (t.layer === 'secreta' ? ' 🔒' : '') + '</option>';
      }).join('') + '</select>' +
      '<input id="npctalk-text" maxlength="240" placeholder="O que o NPC diz?">' +
      '<button type="button" class="btn primary" id="npctalk-say">💬 Falar</button></div></section>';
  }
  function wireNpcTalk() {
    on('npctalk-say', 'click', function () {
      App.act('npctalk.say', {
        tokenId: (($('#npctalk-token') || {}).value || ''),
        text: (($('#npctalk-text') || {}).value || '').trim()
      }, 'Não falou.').then(function () {
        var campo = $('#npctalk-text'); if (campo) campo.value = '';
      }).catch(function () {});
    });
  }
  function mostrarFalaNpc(fala) {
    if (!fala) return;
    var tok = fala.tokenId ? currentToken(fala.tokenId) : null;
    var layer = $('#float-layer'); if (!layer) return;
    var el = document.createElement('div');
    el.className = 'npc-bubble';
    if (fala.image) {
      var img = document.createElement('img');
      img.src = fala.image; img.alt = '';
      el.appendChild(img);
    }
    var corpo = document.createElement('div');
    var nome = document.createElement('b'); nome.textContent = fala.name || 'NPC';
    var texto = document.createElement('span'); texto.textContent = fala.text || '';
    corpo.append(nome, texto);
    el.appendChild(corpo);
    var x = tok ? tok.x : 0, y = tok ? tok.y : 0;
    el.style.left = (view.x + x * view.scale) + 'px';
    el.style.top = (view.y + y * view.scale - 90) + 'px';
    layer.appendChild(el);
    setTimeout(function () { el.remove(); }, reducedMotion() ? 5000 : 6500);
  }
  var ultimoGerado = '';
  function generatorSectionHtml() {
    if (!pluginOn('generator')) return '';
    return '<section class="hub-section"><h3>🎰 Gerador de nome e loot</h3>' +
      '<p class="muted" style="margin:.2rem 0">Sorteio oficial do servidor, resultado no chat e no histórico.</p>' +
      (ultimoGerado ? '<p class="generator-result">' + esc(ultimoGerado) + '</p>' : '') +
      '<div class="hub-row"><button type="button" class="btn primary" data-generator="nome">🧑 Nome</button>' +
      '<button type="button" class="btn primary" data-generator="loot">🎁 Loot</button>' +
      '<button type="button" class="btn" data-generator="ambos">🎰 Os dois</button></div>' +
      (isMaster() ? '<label class="check"><input type="checkbox" id="generator-secret"> Só pra mim (secreto)</label>' : '') +
      '</section>';
  }
  function wireGenerator() {
    document.querySelectorAll('[data-generator]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('generator.roll', {
          kind: b.getAttribute('data-generator'),
          secret: !!(($('#generator-secret') || {}).checked)
        }, 'Não gerou.').then(function (r) {
          ultimoGerado = r.text || '';
          App.toast(ultimoGerado);
          buildHub(true);
        }).catch(function () {});
      });
    });
  }
  function pollSectionHtml() {
    if (!pluginOn('poll')) return '';
    var poll = S().poll;
    var html = '<section class="hub-section"><h3>📊 Enquete rápida</h3>';
    if (poll) {
      html += '<p><b>' + esc(poll.question) + '</b>' + (poll.closed ? ' (encerrada)' : '') + '</p>';
      html += poll.options.map(function (opcao, i) {
        var votos = poll.counts[i] || 0;
        var pct = poll.totalVotes ? Math.round(votos / poll.totalVotes * 100) : 0;
        return '<div class="backpack-row"><span>' + (poll.myVote === i ? '✅ ' : '') + esc(opcao) +
          ' · ' + votos + ' voto(s) (' + pct + '%)</span>' +
          '<div class="backpack-bar"><div class="backpack-fill" style="width:' + pct + '%"></div></div>' +
          (!poll.closed ? '<button type="button" class="btn small' +
            (poll.myVote === i ? ' primary' : '') + '" data-poll-vote="' + i + '">Votar</button>' : '') +
          '</div>';
      }).join('');
      if (isMaster()) {
        html += '<div class="hub-row">' +
          (!poll.closed ? '<button type="button" class="btn primary" id="poll-close">Encerrar e anunciar</button>' : '') +
          '<button type="button" class="btn" id="poll-clear">Apagar</button></div>';
      }
    } else if (!isMaster()) {
      html += '<p class="muted">Nenhuma enquete agora.</p>';
    }
    if (isMaster()) {
      html += '<div class="hub-form"><input id="poll-question" maxlength="200" placeholder="Pergunta (ex.: Entrar na caverna?)">' +
        '<input id="poll-options" maxlength="300" placeholder="Opções separadas por vírgula">' +
        '<button type="button" class="btn primary" id="poll-create">📊 Abrir enquete</button></div>';
    }
    return html + '</section>';
  }
  function wirePoll() {
    document.querySelectorAll('[data-poll-vote]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('poll.vote', { option: Number(b.getAttribute('data-poll-vote')) }, 'Não votou.')
          .then(function () { buildHub(true); }).catch(function () {});
      });
    });
    on('poll-create', 'click', function () {
      App.act('poll.create', {
        question: (($('#poll-question') || {}).value || '').trim(),
        options: (($('#poll-options') || {}).value || '').split(',').map(function (o) { return o.trim(); })
      }, 'Não criou.').then(function () { buildHub(true); }).catch(function () {});
    });
    on('poll-close', 'click', function () {
      App.act('poll.close', {}, 'Não encerrou.').then(function () { buildHub(true); }).catch(function () {});
    });
    on('poll-clear', 'click', function () {
      App.act('poll.clear', {}, 'Não apagou.').then(function () { buildHub(true); }).catch(function () {});
    });
  }
  function presenceSectionHtml() {
    if (!pluginOn('presence')) return '';
    return '<section class="hub-section"><h3>🟢 Presença</h3>' +
      (S().members || []).map(function (m) {
        return '<div class="ini-row"><span class="who"><b>' + (m.online ? '🟢' : '⚪') + ' ' +
          esc(m.name) + '</b><span>' + esc(roleLabel(m.role)) + ' · ' +
          (m.online ? 'online agora' : 'offline') + '</span></span></div>';
      }).join('') + '</section>';
  }
  var digitandoAte = {};
  function mostrarDigitando(d) {
    if (!d || d.memberId === me().id) return;
    digitandoAte[d.memberId] = { name: d.name, ate: Date.now() + 3500 };
    atualizarDigitando();
  }
  function atualizarDigitando() {
    var el = $('#typing-indicator'); if (!el) return;
    var agora = Date.now();
    var nomes = Object.keys(digitandoAte)
      .filter(function (id) { return digitandoAte[id].ate > agora; })
      .map(function (id) { return digitandoAte[id].name; });
    el.hidden = !nomes.length;
    el.textContent = nomes.length
      ? '✍ ' + nomes.join(', ') + (nomes.length > 1 ? ' estão digitando…' : ' está digitando…')
      : '';
    if (nomes.length) setTimeout(atualizarDigitando, 3600);
  }
  function historySectionHtml() {
    if (!pluginOn('history')) return '';
    var lista = (S().history || []).slice().reverse();
    return '<section class="hub-section"><h3>🕘 Histórico da sessão</h3>' +
      (lista.length ? lista.map(function (h) {
        var hora = '';
        try { hora = new Date(h.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); } catch (e) {}
        return '<div class="history-row"><span class="history-time">' + esc(hora) + '</span>' +
          '<span>' + esc(h.text) + '</span></div>';
      }).join('') : '<p class="muted">Nada registrado ainda. Rola um dado, compra algo ou revela uma pista.</p>') +
      '<p class="muted" style="margin:.2rem 0">Sussurro e segredo não entram aqui pra quem não pode ver.</p></section>';
  }
  function exportSectionHtml() {
    if (!pluginOn('export') || !isMaster()) return '';
    return '<section class="hub-section" data-hub-group="Campanha"><h3>📦 Campanha</h3>' +
      '<p class="muted" style="margin:.2rem 0">Exporta cenas prontas, o retorno da última troca, fila da trilha, fichas, pistas, loja e plugins. ' +
      'Só para o mestre: o arquivo inclui a névoa e conteúdo secreto da campanha. Não inclui senha, sessão, chat nem nota pessoal.</p>' +
      '<div class="hub-row"><button type="button" class="btn primary" id="campaign-export">Exportar campanha</button>' +
      fileBtn('campaign-import-file', 'Importar campanha', 'application/json,.json') + '</div>' +
      '<p class="muted" style="margin:.2rem 0">Importar substitui o conteúdo desta mesa. Pessoas são ligadas pelo nome e papel.</p></section>';
  }
  function wireExport() {
    on('campaign-export', 'click', async function () {
      try {
        var r = await App.api('campaign.export', {});
        var blob = new Blob([JSON.stringify(r.campaign)], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'frontiers-campanha-' + (App.roomCode() || 'mesa') + '.json';
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        App.toast('📦 Campanha exportada!');
      } catch (e) { App.toast(e.message || 'Não consegui exportar a campanha.'); }
    });
    on('campaign-import-file', 'change', async function (ev) {
      var f = ev.target.files[0]; if (!f) return;
      var importRoom = App.roomCode(), importEpoch = S().boardEpoch;
      try {
        if (f.size > 72 * 1024 * 1024) { App.toast('Arquivo maior que 72 MiB.'); return; }
        var campaign = JSON.parse(await f.text());
        if (!campaign || campaign.format !== 'frontiers-campaign' || [1,2].indexOf(campaign.version) < 0) {
          App.toast('Arquivo de campanha inválido.'); return;
        }
        var conta = function (k) { return Array.isArray(campaign[k]) ? campaign[k].length : 0; };
        var previa = 'Prévia do backup:\n' +
          (campaign.version === 1 ? '• backup antigo: mantém as cenas prontas já salvas nesta mesa\n' :
            '• ' + conta('preparedScenes') + ' cena(s) pronta(s)\n') +
          '• ' + conta('tokens') + ' token(s)\n' +
          '• ' + conta('handouts') + ' pista(s)\n' +
          '• ' + conta('props') + ' prop(s)\n' +
          '• ' + Object.keys(campaign.sheets || {}).length + ' ficha(s)\n' +
          '• mapa: ' + (campaign.map && (campaign.map.image || campaign.map.src) ? 'sim' : 'não') + '\n\n' +
          'Importar substitui o conteúdo desta mesa. Antes, baixo um ponto de restauração do estado atual. Continuar?';
        if (!confirm(previa)) return;
        try { // ponto de restauração antes de substituir
          var atual = await App.act('campaign.export', {}, 'Não consegui baixar o ponto de restauração.');
          var blobR = new Blob([JSON.stringify(atual.campaign)], { type: 'application/json' });
          var aR = document.createElement('a');
          aR.href = URL.createObjectURL(blobR);
          aR.download = 'frontiers-restauracao-' + (App.roomCode() || 'mesa') + '.json';
          aR.click();
          setTimeout(function () { URL.revokeObjectURL(aR.href); }, 4000);
        } catch (e) { App.toast('Sem ponto de restauração, importação cancelada.'); return; }
        if (App.roomCode() !== importRoom || S().boardEpoch !== importEpoch) {
          App.toast('A cena mudou durante o backup. Importação cancelada.'); return;
        }
        await App.api('campaign.import', { campaign: campaign });
        App.toast('📦 Campanha importada!');
        if (App.refresh) await App.refresh();
        buildHub(true);
      } catch (e) { App.toast(e.status ? e.message : 'Não consegui ler ou importar o arquivo.'); }
    });
  }
  var combatKey = null, combatMarkup = null, turnAnnouncement = null, turnRoom = null, rodadaApresentada = null;
  function renderCombatBar() {
    var bar = $('#combat-bar'); if (!bar) return;
    var ini = iniData(), entries = ini.entries || [];
    var i = entries.findIndex(function (e) { return e.id === ini.turnId || e.tokenId === ini.turnId; });
    var room = App.roomCode();
    if (turnRoom !== room) {
      turnRoom = room; combatKey = null; combatMarkup = null; rodadaApresentada=null;
      if (turnAnnouncement) turnAnnouncement.textContent = '';
    }
    if (!turnAnnouncement) {
      turnAnnouncement = document.createElement('span');
      turnAnnouncement.className = 'visually-hidden';
      turnAnnouncement.id = 'turn-announcement';
      turnAnnouncement.setAttribute('role', 'status');
      bar.after(turnAnnouncement);
    }
    if (i < 0 || !ini.turnId) {
      bar.hidden = true; combatKey = ''; rodadaApresentada=null; turnAnnouncement.textContent = '';
      return;
    }
    var cur = entries[i], turns=ini.turns||entries.map(function(e){return {ids:[e.id]};});
    var turnIndex=turns.findIndex(function(t){return t.ids.indexOf(cur.id)>=0;});
    var thisTurn=turns[turnIndex], nextTurn=ini.nextTurn;
    if (nextTurn === undefined) nextTurn = turns.length>1 ? turns[(turnIndex+1)%turns.length] : null;
    var next=nextTurn&&entries.find(function(e){return e.id===nextTurn.ids[0];});
    var mine = !isSpectator() && (ini.myTurn === true || (ini.myTurn === undefined &&
      entries.some(function(e){return (thisTurn?thisTurn.ids:[cur.id]).indexOf(e.id)>=0&&e.ownerId===me().id;})));
    var round = ini.round || 1;
    var currentName = thisTurn&&thisTurn.name || cur.name || UI("Personagem"), nextName = next && (nextTurn.name || next.name || UI("Personagem"));
    var key = JSON.stringify([round, ini.turnId]);
    var changed = combatKey !== null && combatKey !== key;
    var abriuRodada=rodadaApresentada!==round;
    combatKey = key;rodadaApresentada=round;
    var markup = JSON.stringify([round, currentName, nextName, mine]);
    bar.hidden = false;
    if (combatMarkup !== markup) {
      combatMarkup = markup;
      bar.innerHTML = '<span class="mesa-turno-selo" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="m12 2 4 6 6 4-6 4-4 6-4-6-6-4 6-4 4-6Z"/><path d="m12 6 2 4 4 2-4 2-2 4-2-4-4-2 4-2 2-4Z"/></svg></span>' +
        '<span class="mesa-turno-atual"><small>' + (mine ? UI("SEU TURNO") : UI("TURNO ATUAL")) + '</small><span class="combat-current">' + esc(currentName) + '</span></span>' +
        ("<strong class=\"combat-round\">" + UI("Rodada") + " ") + esc(round) + '</strong>' +
        (next ? ("<small class=\"combat-next\"><span>" + UI("Depois") + "</span> <b>") + esc(nextName) + '</b></small>' : '');
      bar.classList.toggle('own-turn', mine);
      bar.setAttribute('aria-label', UI("Abrir iniciativa. Rodada ") + round + '. ' +
        (mine ? UI("Seu turno: ") : UI("Vez de ")) + currentName + (next ? UI(". Depois: ") + nextName : ''));
    }
    // Anúncio e movimento significam mudança real de turno, não cada evento SSE.
    if (!changed || document.hidden || document.body.classList.contains('live-mode')) return;
    turnAnnouncement.textContent = UI("Rodada ") + round + '. ' + (mine ? UI("Seu turno: ") : UI("Vez de ")) + currentName + '.';
    pulsoMesa(bar,'passagem');
    if(mine)cartelaMesa('turno',UI("É a sua vez"),currentName+UI(" · Rodada ")+round);
    else if(abriuRodada&&isMaster())cartelaMesa('rodada',UI("Rodada ")+round,currentName+UI(" abre o turno"));

  }
  function liveSectionHtml() {
    if (!pluginOn('livemode')) return '';
    return '<section class="hub-section"><h3>📺 Live — tela limpa</h3>' +
      '<p class="muted" style="margin:.2rem 0">Esconde toda a interface nesta tela, sem mostrar código nem controles. Esc sai.</p>' +
      '<div class="hub-row"><button type="button" class="btn primary" id="hub-live-on">Entrar na tela limpa</button></div></section>';
  }
  var cenaProntaOcupada = false;
  function cenasProntasHtml(st) {
    var dados = st.preparedScenes;
    if (!dados || !isMaster()) return '';
    return ("<section class=\"hub-section ready-scenes\"><h3>" + UI("Cenas prontas") + "</h3>") +
      ("<p class=\"muted\">" + UI("Guarde mapa, tokens, névoa e visão. Ao abrir, a cena atual fica disponível em Voltar. Fichas e chat continuam.") + "</p>") +
      ("<form id=\"ready-scene-form\"><label for=\"ready-scene-name\">" + UI("Nome da cena") + "</label>") +
      ("<div class=\"hub-row\"><input id=\"ready-scene-name\" maxlength=\"64\" required placeholder=\"" + UI("Ex.: Taverna da Ponte") + "\">") +
      ("<button type=\"submit\" class=\"btn primary\">" + UI("Salvar montagem atual") + "</button></div>") +
      ("<label><input type=\"checkbox\" id=\"ready-scene-with-music\"> " + UI("Vincular a faixa atual da Trilha à cena") + "</label></form>") +
      (dados.canReturn ? ("<button type=\"button\" class=\"btn ghost\" id=\"ready-scene-back\">" + UI("Voltar à montagem anterior") + "</button>") : '') +
      (dados.scenes?.length ? '<ul class="ready-scene-list">' + dados.scenes.map(function (c) {
        return '<li><div><strong>' + esc(c.name) + '</strong><small>' +
          (c.id === dados.activeId ? UI("Nesta mesa · ") : '') + (c.hasMap ? UI("Mapa") : UI("Sem imagem")) + (c.hasTrilha ? UI(" · Trilha") : '') + ' · ' +
          c.tokens + (c.tokens === 1 ? ' token' : ' tokens') + '</small></div>' +
          '<button type="button" class="btn small ghost" data-ready-scene-music="' + esc(c.id) +
          '" aria-label="' + esc(UI("Vincular faixa atual a ") + c.name) + '">' + UI("Vincular faixa") + '</button>' +
          (c.hasTrilha ? '<button type="button" class="btn small ghost" data-ready-scene-unmusic="' + esc(c.id) +
            '" aria-label="' + esc(UI("Desvincular faixa de ") + c.name) + '">' + UI("Desvincular faixa") + '</button>' : '') +
          (window.FrontiersPrep ? '<button type="button" class="btn small ghost" data-ready-scene-preview="' + esc(c.id) +
            '" aria-label="' + esc(window.FrontiersPrep.previewLabel(c.name)) + '">' + esc(window.FrontiersPrep.previewLabel()) + '</button>' : '') +
          '<button type="button" class="btn small" data-ready-scene-open="' + esc(c.id) +
          '" aria-label="' + esc(UI("Abrir ") + c.name) + ("\">" + UI("Abrir") + "</button>") +
          '<button type="button" class="btn small ghost" data-ready-scene-remove="' + esc(c.id) +
          '" aria-label="' + esc(UI("Remover cópia de ") + c.name) + ("\">" + UI("Remover") + "</button></li>");
      }).join('') + '</ul>' : ("<p class=\"muted\">" + UI("Nenhuma cena salva nesta mesa ainda.") + "</p>")) + '</section>';
  }
  function wireCenasProntas() {
    var st = S(), dados = st.preparedScenes, sec = $('.ready-scenes');
    if (!sec || !dados || !isMaster()) return;
    function run(type, payload, feedback) {
      if (cenaProntaOcupada) return;
      if (fogDraft || fogPrepareName || fogSaving || fogRegionBusy || fogQueue.length || fogAck.length) {
        App.toast(UI("Aguarde a névoa ser salva antes de usar as cenas prontas.")); return;
      }
      cenaProntaOcupada = true;
      $$('button', sec).forEach(function (b) { b.disabled = true; });
      App.api(type, payload).then(function () {
        return App.refresh().catch(function () {});
      }).then(function () {
        buildHub(true); App.toast(feedback);
      }).catch(function (e) { App.toast(e.message || UI("Não consegui atualizar as cenas.")); })
        .finally(function () {
          cenaProntaOcupada = false;
          $$('button', sec).forEach(function (b) { b.disabled = false; });
        });
    }
    on('ready-scene-form', 'submit', function (event) {
      event.preventDefault();
      var nome = $('#ready-scene-name').value.trim();
      if (!nome) { App.toast(UI("Dê um nome para a cena.")); return; }
      run('scene.save', { name: nome, withMusic: $('#ready-scene-with-music').checked }, UI("Cena salva nesta mesa."));
    });
    $$('[data-ready-scene-open]', sec).forEach(function (b) {
      b.addEventListener('click', function () {
        var c = dados.scenes.find(function (z) { return z.id === b.dataset.readySceneOpen; });
        if (c && confirm('Abrir "' + c.name + '" para a mesa inteira? A montagem atual ficará em Voltar.'))
          run('scene.open', { id: c.id }, 'Cena aberta para a mesa.');
      });
    });
    $$('[data-ready-scene-music]', sec).forEach(function (b) {
      b.addEventListener('click', function () {
        run('scene.music', { id: b.dataset.readySceneMusic }, UI("Faixa atual vinculada. A fila da mesa não mudou."));
      });
    });
    $$('[data-ready-scene-unmusic]', sec).forEach(function (b) {
      b.addEventListener('click', function () {
        run('scene.music', { id: b.dataset.readySceneUnmusic, remove: true }, UI("Faixa desvinculada. A fila da mesa não mudou."));
      });
    });
    on('ready-scene-back', 'click', function () {
      if (confirm('Voltar à montagem anterior para todos? A atual fica guardada no lugar dela.'))
        run('scene.return', {}, 'Montagem anterior recuperada.');
    });
    $$('[data-ready-scene-remove]', sec).forEach(function (b) {
      b.addEventListener('click', function () {
        var c = dados.scenes.find(function (z) { return z.id === b.dataset.readySceneRemove; });
        if (c && confirm('Remover a cópia salva de "' + c.name + '"? O que está no mapa não muda.'))
          run('scene.remove', { id: c.id }, 'Cópia salva removida.');
      });
    });
  }
  function buildHub(force) {
    var st = S(), master = isMaster();
    var sig = JSON.stringify([master, st.preparedScenes || null, isSpectator(), members().map(function (m) { return m.id + m.role + m.online; }),
      (st.handouts || []).map(function (h) { return h.id + clueKind(h) + JSON.stringify(h.revealedTo || []); }),
      (st.secrets || []).map(function (s) { return s.id + (s.revealed ? '1' : '0'); }),
      st.curtain, !!st.entry?.inviteOnly, normWeather(st.weather), weatherOn, JSON.stringify(st.calendar || null), JSON.stringify(st.journal || null), st.public, grid(), activeLayer, tool, visionOn(), st.visionShared,
      !!(st.music && (st.music.url || st.music.src || typeof st.music === 'string')), JSON.stringify(st.shop || {}), meuDinheiro(), !!(st.ambience && st.ambience.url), st.ambience && st.ambience.name, propStyle, selectedId, selectedPropId,
      JSON.stringify(st.plugins || {}), JSON.stringify(st.bestiary || []), JSON.stringify(st.worldMap || null), JSON.stringify(st.history || []), JSON.stringify(st.abilities || []), JSON.stringify(st.abilityUses || []), JSON.stringify(st.equipment || []), JSON.stringify(st.bestiary || []), JSON.stringify(st.sheets || {}),
      App.account ? (App.account() ? App.account().id + ':' + (App.account().library || []).map(function (i) { return i.id + i.name; }).join(',') : 'sem-conta') : 'sem-conta']);
    if (!force && sig === hubSig) return;
    var focused = document.activeElement;
    var drawer = $('#drawer-more'), protectedMode = String(Boolean(st.entry?.inviteOnly));
    var inviteChanged = drawer.dataset.protectedInvite !== protectedMode;
    var restoreSearch = inviteChanged && focused?.matches('#more-scroll .hub-search');
    if (!force && !inviteChanged && focused && drawer.contains(focused) &&
        /INPUT|TEXTAREA|SELECT/.test(focused.tagName) && focused.type !== 'checkbox') return;
    hubSig = sig;
    drawer.dataset.protectedInvite = protectedMode;

    var g = grid(), pub = st.public || {};
    var html = '';

    if (master) html += cenasProntasHtml(st);
    html += pluginsSectionHtml();
    if (master && pluginOn('ambush')) {
      var escondidos = (S().tokens || []).filter(function (t) { return t.layer === 'secreta'; }).length;
      html += '<section class="hub-section"><h3>👁 Emboscada</h3>' +
        '<p class="muted" style="margin:.2rem 0">' + escondidos +
        ' token(s) na camada secreta. Um clique revela todos de uma vez.</p>' +
        '<div class="hub-row"><button type="button" class="btn primary" id="hub-ambush">' +
        'Revelar emboscada</button></div></section>';
    }
    html += liveSectionHtml();
    html += presenceSectionHtml();
    html += pollSectionHtml();
    html += generatorSectionHtml();
    html += npcTalkSectionHtml();
    html += factionsSectionHtml();
    html += survivalSectionHtml();
    html += backpackSectionHtml();
    html += critSectionHtml();
    html += terrainSectionHtml();
    html += reactionsSectionHtml();
    html += moveLimitSectionHtml();
    html += qrSectionHtml();
    html += questsSectionHtml();
    html += skillTreeSectionHtml();
    html += exportSectionHtml();
    html += historySectionHtml();
    html += searchSectionHtml();
    html += worldMapSectionHtml();
    if (pluginOn('vfx') && (S().vfxPins || []).length) html += '<section class="hub-section"><h3>Efeitos fixados no mapa</h3>' + vfxPinsHtml() + '</section>';
    html += abilitiesSectionHtml();
    if (master && pluginOn('bestiary')) {
      html += ("<section class=\"hub-section\"><h3>" + UI("🐉 Bestiário") + "</h3>") +
        ("<p class=\"muted\" style=\"margin:.2rem 0\">" + UI("Monstros teus, privados. Um toque põe na mesa com vida e defesa.") + "</p>") +
        ((S().bestiary || []).length ? (S().bestiary || []).map(function (b) {
          return '<div class="ini-row"><span class="who"><b>' + esc(b.name) + '</b><span>♥ ' +
            esc(b.hpMax) + (b.defense != null ? ' · 🛡 ' + esc(b.defense) : '') +
            (b.phrase ? ' · ' + esc(b.phrase) : '') + '</span></span>' +
            '<button type="button" class="btn small primary" data-bestiary-spawn="' + esc(b.id) + ("\">" + UI("Pôr na mesa") + "</button>") +
            '<button type="button" class="btn small" data-bestiary-spawn-secret="' + esc(b.id) + ("\">" + UI("Escondido") + "</button>") +
            '<button type="button" class="icon-btn danger" data-bestiary-remove="' + esc(b.id) +
            '" aria-label="Apagar ' + esc(b.name) + ("\" data-label=\"" + UI("Apagar") + "\">✕</button></div>");
        }).join('') : ("<p class=\"muted\">" + UI("Nenhum monstro guardado ainda.") + "</p>")) +
        ("<label>" + UI("Nome") + "<input id=\"best-name\" maxlength=\"80\" placeholder=\"" + UI("Ex.: Dragão jovem") + "\"></label>") +
        '<div class="ini-form-row">' +
        ("<label>" + UI("Vida") + "<input id=\"best-hp\" type=\"number\" min=\"1\" max=\"9999\" value=\"30\"></label>") +
        ("<label>" + UI("Defesa") + "<input id=\"best-defense\" type=\"number\" placeholder=\"" + UI("Ex.: 15") + "\"></label></div>") +
        ("<label>" + UI("Uma frase") + "<input id=\"best-phrase\" maxlength=\"140\" placeholder=\"" + UI("Ex.: cospe fogo em área") + "\"></label>") +
        ("<div class=\"hub-row\"><button type=\"button\" class=\"btn primary\" id=\"best-add\">" + UI("Guardar no bestiário") + "</button></div></section>");
    }
    if (pluginOn('equipment') && !isSpectator()) {
      var meusEquip = (S().equipment || []).filter(function (e) { return e.ownerId === me().id; });
      html += '<section class="hub-section"><h3>🎒 Equipamento</h3>' +
        '<p class="muted" style="margin:.2rem 0">Equipado soma sozinho no alvo (ataque, defesa ou nome do atributo). Desequipar desconta, sem duplicar.</p>' +
        (meusEquip.length ? meusEquip.map(function (e) {
          return '<div class="ini-row"><span class="who"><b>' + esc(e.name) + '</b><span>' +
            esc(e.slot) + ' · ' + (e.bonus > 0 ? '+' : '') + esc(e.bonus) + ' em ' + esc(e.target) +
            (e.weight ? ' · ' + esc(e.weight) + ' kg' : '') + '</span></span>' +
            '<button type="button" class="btn small ' + (e.equipped ? 'primary' : '') +
            '" data-equip-toggle="' + esc(e.id) + '">' + (e.equipped ? 'Equipado' : 'Equipar') + '</button>' +
            '<button type="button" class="icon-btn danger" data-equip-remove="' + esc(e.id) +
            '" aria-label="Apagar ' + esc(e.name) + '" data-label="Apagar">✕</button></div>';
        }).join('') : '<p class="muted">Nenhum equipamento teu ainda.</p>') +
        '<label>Nome<input id="equip-name" maxlength="80" placeholder="Ex.: Espada longa +1"></label>' +
        '<div class="ini-form-row">' +
        '<label>Slot<input id="equip-slot" maxlength="40" placeholder="mão, armadura…"></label>' +
        '<label>Bônus em<input id="equip-target" maxlength="60" placeholder="ataque, defesa, Força…"></label></div>' +
        '<div class="ini-form-row">' +
        '<label>Bônus<input id="equip-bonus" type="number" value="1"></label>' +
        '<label>Peso (kg)<input id="equip-weight" type="number" min="0" step="0.1" value="0"></label></div>' +
        '<div class="hub-row"><button type="button" class="btn primary" id="equip-add">Adicionar</button></div></section>';
    }
    if (pluginOn('level') && !isSpectator()) {
      var minhaFicha = (S().sheets || {})[me().id] || {};
      var blocosNivel = (minhaFicha.blocos || []).concat(minhaFicha.blocks || []);
      var blocoNivel = blocosNivel.filter(function (b) {
        return /n[ií]vel|level/i.test(b.nome || b.name || '');
      })[0];
      var nivelAtual = blocoNivel ? (blocoNivel.valor != null ? blocoNivel.valor : blocoNivel.value) : 1;
      html += '<section class="hub-section"><h3>⬆ Subir de nível</h3>' +
        '<p class="muted" style="margin:.2rem 0">Nível atual na ficha: <b>' + esc(nivelAtual) +
        '</b>. Subir aumenta vida e pontos de habilidade.</p>' +
        '<div class="ini-form-row">' +
        '<label>Vida a mais<input id="level-hp" type="number" min="0" max="9999" value="5"></label>' +
        '<label>Pontos de habilidade<input id="level-points" type="number" min="0" max="100" value="1"></label></div>' +
        '<div class="ini-form-row">' +
        '<label>Recurso (opcional)<input id="level-resource" maxlength="60" placeholder="Ex.: Mana"></label>' +
        '<label>Recurso a mais<input id="level-resource-gain" type="number" min="0" value="0"></label></div>' +
        '<div class="hub-row"><button type="button" class="btn primary" id="level-up">Subir de nível</button></div></section>';
    }
    if (pluginOn('effects') && !isSpectator()) {
      html += '<section class="hub-section"><h3>✨ Efeitos no token</h3>' +
        '<p class="muted" style="margin:.2rem 0">Seleciona um token e solta o brilho. Dano e cura também sobem sozinhos como número flutuante.</p>' +
        '<div class="hub-row">' +
        [['buff','✨ Buff'],['debuff','💀 Debuff'],['escudo','🛡 Escudo'],['cura','💚 Cura']]
          .map(function (e) {
            return '<button type="button" class="btn small" data-effect-play="' + e[0] + '">' + e[1] + '</button>';
          }).join('') + '</div></section>';
    }
    if (master) {
      html += ("<section class=\"hub-section\"><h3>" + UI("Mestre") + "</h3>") +
        '<div class="hub-row"><button type="button" class="btn" id="hub-share-camera">'+UI('◎ Compartilhar visão')+'</button></div>' +
        switchRow('hub-curtain', UI("Cortina"), UI("Esconde a cena dos jogadores enquanto você prepara"), !!st.curtain) +
        switchRow('hub-vision', UI("Visão dinâmica"), UI("Paredes e portas fechadas bloqueiam a visão dos jogadores"), visionOn()) +
        switchRow('hub-vision-shared', UI("Visão do grupo"), UI("Com a visão dinâmica ligada, jogadores compartilham a visão dos tokens do grupo. A névoa manual tem prioridade."), st.visionShared === true) +
        '</section>';

      html += ("<section class=\"hub-section\"><h3>" + UI("Mapa") + "</h3><div class=\"hub-row\">") +
        ("<button type=\"button\" class=\"btn\" id=\"hub-map-file\" data-importar-mapas>" + UI("Importar mapa") + "</button>") +
        (st.map && st.map.image ? ("<button type=\"button\" class=\"btn ghost\" id=\"hub-map-clear\">" + UI("Tirar mapa") + "</button>") : '') +
        '</div>' +
        switchRow('hub-grid-visible', UI("Grade visível"), '', g.visible) +
        ("<label>" + UI("Tamanho da grade:") + " <b id=\"hub-grid-val\">") + g.size + '</b>' +
        '<input type="range" id="hub-grid-size" min="24" max="180" step="2" value="' + g.size + '"></label>' +
        ("<label>" + UI("Metros por casa") + "<input id=\"hub-grid-meters\" type=\"number\" min=\"0.1\" max=\"100\" step=\"0.5\" value=\"") + g.metersPerCell + '"></label>' +
        ("<label>" + UI("Diagonais da régua e do movimento") + "<select id=\"hub-grid-diagonal\">") +
        '<option value="euclidean"' + (g.diagonal === 'euclidean' ? ' selected' : '') + (">" + UI("Distância geométrica (padrão)") + "</option>") +
        '<option value="one-cell"' + (g.diagonal === 'one-cell' ? ' selected' : '') + (">" + UI("Uma casa na diagonal") + "</option></select></label>") +
        ("<div class=\"hub-row\"><button type=\"button\" class=\"btn ghost\" id=\"hub-grid-reset\">" + UI("Zerar deslocamento da grade") + "</button></div>") +
        '</section>';

      html += ("<section class=\"hub-section\"><h3>" + UI("Camada de trabalho") + "</h3>") +
        segRow('hub-layer', [['map', UI("Mapa")], ['tokens', 'Tokens'], ['secret', UI("Secreta")]], activeLayer) +
        ("<p class=\"muted\" style=\"margin:.2rem 0\">" + UI("Token novo entra na camada escolhida. A secreta só você vê.") + "</p></section>");

      html += ("<section class=\"hub-section\"><h3>" + UI("Paredes e portas") + "</h3>") +
        segRow('hub-tool', [['move', UI("Mover")], ['wall', UI("Parede")], ['door', UI("Porta")], ['erase', UI("Apagar")]], tool) +
        ("<p class=\"muted\" style=\"margin:.2rem 0\">" + UI("Parede e porta: marque dois pontos. Se a porta ficar junto da parede, ela encaixa e abre um vão. Jogador abre e fecha tocando nela.") + "</p>") +
        ("<div class=\"hub-row\"><button type=\"button\" class=\"btn danger\" id=\"hub-walls-clear\">" + UI("Apagar todas as paredes") + "</button></div></section>");

      html += ("<section class=\"hub-section\"><h3>" + UI("Clima") + "</h3>") +
        segRow('hub-weather', [['none', UI("Limpo")], ['rain', UI("Chuva")], ['snow', UI("Neve")], ['fog', UI("Névoa")], ['night', UI("Noite")]],
          normWeather(st.weather)) + '</section>';

      html += calendarSectionHtml();
    }

    if (!isSpectator()) {
      html += '<section class="hub-section"><h3>' + (master ? 'Novo token' : 'Meu token') + '</h3>' +
        '<label>Nome<input id="hub-token-name" maxlength="40" placeholder="' +
          (master ? 'Ex.: Goblin, Baú, NPC…' : 'Nome do seu personagem') + '"></label>' +
        (master ? '<label>Dono<select id="hub-token-owner"><option value="">Sem dono (você controla)</option>' +
          members().filter(function (m) { return ['mestre', 'master', 'host', 'gm'].indexOf(m.role) < 0; })
            .map(function (m) { return '<option value="' + esc(m.id) + '">' + esc(m.name) + '</option>'; }).join('') +
          '</select></label>' : '') +
        '<details><summary>Vida e defesa (opcional)</summary><div class="ini-form-row">' +
        '<label>Vida máxima<input id="hub-token-hp" type="number" min="1" max="9999" placeholder="Ex.: 40"></label>' +
        '<label>Defesa<input id="hub-token-defense" type="number" min="-99" max="999" placeholder="Ex.: 10"></label></div></details>' +
        '<div class="hub-row">' + fileBtn('hub-token-file', 'Foto do token', 'image/*') +
        '<button type="button" class="btn primary" id="hub-token-add">Pôr no mapa</button></div>' +
        '<p class="muted" id="hub-token-photo-note">Sem foto, o token usa a inicial do nome.</p></section>';
    }

    if (master) {
      html += '<section class="hub-section"><h3>Ficha rápida de NPC</h3>' +
        '<label>Nome<input id="hub-npc-name" maxlength="40" placeholder="Ex.: Goblin batedor"></label>' +
        '<label>Vida<input id="hub-npc-hp" type="number" min="1" max="9999" value="10"></label>' +
        '<label>Uma frase<input id="hub-npc-phrase" maxlength="140" placeholder="Ex.: foge se perder metade da vida"></label>' +
        '<label class="check"><input type="checkbox" id="hub-npc-phrase-visible"> Mostrar a frase aos jogadores</label>' +
        '<div class="hub-row"><button type="button" class="btn primary" id="hub-npc-add">Pôr NPC no mapa</button></div>' +
        '<p class="muted" style="margin:.2rem 0">Nome, vida e frase. Sem ficha completa. A frase é sua anotação: jogador só vê se você mostrar.</p></section>';
    }
    if (!isSpectator() && window.FrontiersAssets) {
      var A = window.FrontiersAssets;
      var grade = function (lista, tipo) {
        return '<div class="asset-grid">' + lista.map(function (a) {
          var svg = A.svgIcone(a.id);
          return '<button type="button" class="asset-btn" data-asset-' + tipo + '="' + esc(a.id) +
            '" aria-label="Pôr ' + esc(a.nome) + ' na mesa" data-label="' + esc(a.nome) +
            '" title="' + esc(a.nome) + '">' + svg + '</button>';
        }).join('') + '</div>';
      };
      html += '<section class="hub-section"><h3>Marcadores</h3>' +
        '<p class="muted" style="margin:.2rem 0">Ícones de condição e magia: um toque põe no centro da sua tela. Depois arrasta.</p>' +
        grade(A.ICONES, 'icone') + '</section>';
    }

    if (!isSpectator() && window.FrontiersAssets) {
      var PA = window.FrontiersAssets;
      html += '<section class="hub-section"><h3>Props de mapa</h3>' +
        segRow('hub-prop-style', [['medieval', 'Medieval'], ['cartoon', 'Cartoon']], propStyle) +
        '<p class="muted" style="margin:.2rem 0">Baú, fogueira, mesa e companhia: um toque põe no centro da sua tela. Depois arrasta, aumenta, diminui ou apaga tocando nele.</p>' +
        '<div class="prop-grid">' + PA.PROPS.map(function (prop) {
          return '<button type="button" class="prop-btn" data-prop-add="' + esc(prop.id) +
            '" aria-label="Pôr ' + esc(prop.nome) + ' no mapa" data-label="' + esc(prop.nome) +
            '" title="' + esc(prop.nome) + '">' + PA.svgProp(prop.id, propStyle) + '</button>';
        }).join('') + '</div>' +
        '<div class="hub-row">' + fileBtn('hub-prop-file', 'Imagem minha como prop', 'image/*') + '</div>' +
        '<p class="muted" style="margin:.2rem 0">PNG com fundo transparente fica melhor. A imagem entra como objeto da cena, igual aos outros props.</p></section>';
    }

    // cartas de pista
    var handouts = st.handouts || [];
    var jogadores = members().filter(function (m) { return ['mestre', 'master', 'host', 'gm'].indexOf(m.role) < 0; });
    html += '<section class="hub-section"><h3>' + UI("Cartas de pista") + '</h3>';
    if (handouts.length) {
      html += handouts.map(function (h) {
        var todos = h.revealedTo === 'todos';
        var quem = Array.isArray(h.revealedTo) ? h.revealedTo : [];
        var status = !master ? UI("toque para ver")
          : todos ? UI("revelada para todos")
          : quem.length ? UI("só ") + quem.map(function (id) { return memberName(id) || UI("alguém"); }).join(', ')
          : UI("escondida");
        return '<div class="handout-row">' + (h.image ? '<img src="' + esc(h.image) + '" alt="">' : '') +
          '<span class="who"><b>' + esc(h.title || UI("Pista")) + '</b><span>' +
          esc(UI(CLUE_KINDS[clueKind(h)])) + ' · ' + esc(status) + '</span></span>' +
          '<button type="button" class="btn small" data-handout-view="' + esc(h.id) + '">' + UI("Ver") + '</button>' +
          (master ? '<button type="button" class="btn small danger" data-handout-remove="' + esc(h.id) + '">' + UI("Apagar") + '</button>' : '') +
          (master && !todos
            ? '<span class="handout-reveal"><select data-handout-to="' + esc(h.id) + '" aria-label="' + UI("Revelar para") + '">' +
              '<option value="todos">' + UI("Todos") + '</option>' +
              jogadores.map(function (m) { return '<option value="' + esc(m.id) + '">' + UI("Só ") + esc(m.name) + '</option>'; }).join('') +
              '</select><button type="button" class="btn small primary" data-handout-reveal="' + esc(h.id) + '">' + UI("Revelar") + '</button></span>'
            : '') +
          '</div>';
      }).join('');
    } else html += '<p class="muted">' + UI("Nenhuma carta de pista ainda.") + '</p>';
    if (master) {
      html += '<label>' + UI("Tipo da carta") + '<select id="hub-handout-kind">' +
        Object.keys(CLUE_KINDS).map(function (k) {
          return '<option value="' + k + '">' + UI(CLUE_KINDS[k]) + '</option>';
        }).join('') + '</select></label>' +
        '<label>' + UI("Título") + '<input id="hub-handout-title" maxlength="80" placeholder="' + UI("Ex.: Carta rasgada") + '"></label>' +
        '<label>' + UI("Texto") + '<textarea id="hub-handout-text" maxlength="2000" placeholder="' + UI("O que os jogadores vão ler… No celular, uma fala por linha.") + '"></textarea></label>' +
        '<label>' + UI("Revelar para") + '<select id="hub-handout-to"><option value="todos">' + UI("Todos") + '</option>' +
        jogadores.map(function (m) { return '<option value="' + esc(m.id) + '">' + UI("Só ") + esc(m.name) + '</option>'; }).join('') +
        '</select></label>' +
        '<div class="hub-row">' + fileBtn('hub-handout-file', UI("Imagem da pista"), 'image/*') +
        '<button type="button" class="btn" id="hub-handout-add">' + UI("Guardar escondida") + '</button>' +
        '<button type="button" class="btn primary" id="hub-handout-add-reveal">' + UI("Criar e revelar") + '</button></div>';
    }
    html += '</section>';

    // segredo revelado: mestre guarda escondido, revela p/ tela de todos
    var secrets = st.secrets || [];
    html += '<section class="hub-section"><h3>🔒 Segredo revelado</h3>';
    if (secrets.length) {
      html += secrets.map(function (s) {
        var status = s.revealed ? 'revelado para todos' : 'escondido — só você vê';
        return '<div class="handout-row">' +
          '<span class="who"><b>' + esc(s.title || 'Segredo') + '</b><span>' +
          esc(status) + '</span></span>' +
          (s.revealed
            ? '<button type="button" class="btn small" data-secret-view="' + esc(s.id) + '">Ver</button>'
            : '') +
          (master && !s.revealed
            ? '<button type="button" class="btn small primary" data-secret-reveal="' + esc(s.id) + '">Revelar</button>'
            : '') +
          (master ? '<button type="button" class="btn small danger" data-secret-remove="' + esc(s.id) + '">Apagar</button>' : '') +
          '</div>';
      }).join('');
    } else {
      html += '<p class="muted">' + (master
        ? 'Nenhum segredo guardado ainda.'
        : 'Nenhum segredo revelado ainda.') + '</p>';
    }
    if (master) {
      html += '<label>Título do segredo<input id="hub-secret-title" maxlength="80" placeholder="Ex.: O traidor é…"></label>' +
        '<label>Texto<textarea id="hub-secret-text" maxlength="2000" placeholder="O que aparece na tela de todos quando revelar…"></textarea></label>' +
        '<div class="hub-row"><button type="button" class="btn" id="hub-secret-add">Guardar escondido</button></div>' +
        '<p class="muted" style="margin:.2rem 0">Escondido, ninguém sabe que existe. Revelar mostra na tela de todos.</p>';
    }
    html += '</section>';

    html += shopSectionHtml();

    if (master) {
      var musicUrl = st.music && typeof st.music === 'object' ? (st.music.url || '') : '';
      html += '<section class="hub-section"><h3>Música</h3>' +
        '<label>URL do áudio (loop pra todo mundo)<input id="hub-music-url" placeholder="https://…/musica.mp3" value="' +
          esc(/^data:/.test(musicUrl) ? '' : musicUrl) + '"></label>' +
        '<div class="hub-row"><button type="button" class="btn primary" id="hub-music-play">Tocar</button>' +
        fileBtn('hub-music-file', 'Arquivo', 'audio/*') +
        '<button type="button" class="btn ghost" id="hub-music-stop">Parar</button></div>' +
        '<p class="muted" style="margin:.2rem 0">Cada um pode silenciar no botão de som, no topo.</p></section>';

      var amb = st.ambience || {};
      var ambUrl = amb.url || '';
      html += '<section class="hub-section"><h3>Sons de ambiente</h3>' +
        (ambUrl ? '<p class="muted" style="margin:.2rem 0">Tocando em loop: <b>' +
          esc(amb.name || 'Ambiente') + '</b>, junto da música.</p>' : '') +
        '<div class="hub-row">' +
        ['Chuva', 'Taverna', 'Floresta'].map(function (nome) {
          return '<button type="button" class="btn small" data-ambience-preset="' + nome + '">' + nome + '</button>';
        }).join('') + '</div>' +
        '<label>Nome do ambiente<input id="hub-ambience-name" maxlength="60" placeholder="Ex.: Chuva na floresta" value="' +
          esc(amb.name || '') + '"></label>' +
        '<label>URL do áudio (loop pra todo mundo)<input id="hub-ambience-url" placeholder="https://…/chuva.mp3" value="' +
          esc(/^data:/.test(ambUrl) ? '' : ambUrl) + '"></label>' +
        '<div class="hub-row"><button type="button" class="btn primary" id="hub-ambience-play">Tocar ambiente</button>' +
        fileBtn('hub-ambience-file', 'Importar arquivo', 'audio/*') +
        '<button type="button" class="btn ghost" id="hub-ambience-stop">Parar</button></div>' +
        '<p class="muted" style="margin:.2rem 0">O som é o arquivo/URL que você trouxer. Cada um ajusta o volume em Mais, Mesa.</p></section>';

      html += '<section class="hub-section"><h3>Mesa pública</h3>' +
        switchRow('hub-public-on', 'Aberta na lista pública', 'Qualquer pessoa pode entrar pelo início', !!pub.on) +
        '<label>Descrição<input id="hub-public-desc" maxlength="140" placeholder="Ex.: aventura leve, iniciantes bem-vindos" value="' +
          esc(pub.description || '') + '"></label>' +
        '<label>Vagas<input id="hub-public-slots" type="number" min="1" max="30" value="' + (pub.slots || 6) + '"></label>' +
        '<div class="hub-row"><button type="button" class="btn primary" id="hub-public-save">Salvar mesa pública</button></div></section>';
    }

    html += librarySectionHtml();

    html += journalSectionHtml();

    html += '<section class="hub-section"><h3>Quem está na mesa</h3>' +
      members().map(function (m) {
        return '<div class="member-row"><span class="who"><b>' + esc(m.name) +
          (m.id === me().id ? ' (você)' : '') + '</b><span>' + esc(roleLabel(m.role)) + '</span></span>' +
          (master && m.id !== me().id
            ? '<button type="button" class="btn small danger" data-kick="' + esc(m.id) + '">Expulsar</button>' : '') +
          '</div>';
      }).join('') + '</section>';

    html += '<section class="hub-section"><h3>Mesa</h3>' +
      switchRow('hub-snap', UI('Encaixar token na grade'), UI('Centraliza na casa mesmo com as linhas escondidas. Segure Alt para mover livre.'), snap) +
      switchRow('hub-breathing', 'Tokens respirando', 'Animação leve de personagem vivo; só na sua tela', breathing) +
      switchRow('hub-weather-screen', 'Clima na minha tela', 'Chuva, neve, névoa e noite que o mestre ligar; só na sua tela', weatherOn) +
      '<label>Volume da música<input id="hub-music-volume" type="range" min="0" max="100" value="' +
        Math.round(musicVolume * 100) + '"></label>' +
      '<label>Volume do ambiente<input id="hub-ambience-volume" type="range" min="0" max="100" value="' +
        Math.round(ambienceVolume * 100) + '"></label>' +
      '<div class="hub-row"><button type="button" class="btn" id="hub-fit">⛶ Enquadrar mapa</button>' +
      '<button type="button" class="btn" id="hub-center-me">◎ Centralizar meu personagem</button></div>' +
      '<div class="hub-row">' + (master
        ? ''
        : '<button type="button" class="btn" id="hub-follow" aria-pressed="' + followMaster + '">' +
          (followMaster ? '👁 Seguindo o mestre (tocar p/ parar)' : '👁 Seguir mestre') + '</button>') +
      '<button type="button" class="btn ghost" id="hub-resync">↻ Ressincronizar</button></div>' +
      (st.entry?.inviteOnly
        ? (master
          ? '<div class="hub-row"><button type="button" class="btn" id="hub-protected-invite">' +
            esc(window.FrontiersIdioma.lang() === 'en' ? 'Share protected invite' : 'Compartilhar convite protegido') + '</button></div>'
          : '<p class="muted">' + esc(protectedInviteMessage()) + '</p>')
        : '<div class="hub-row"><button type="button" class="btn" id="hub-copy-link">Copiar link da sala</button>' +
          '<button type="button" class="btn ghost" id="hub-copy-code">Copiar código</button></div>') +
      '<div class="hub-row"><a class="btn ghost" href="/" style="text-decoration:none">Sair para o início</a></div></section>';

    var anterior = $('#hub-journal-summary');
    var rascunho = anterior && anterior.value !== anterior.defaultValue ?
      { texto:anterior.value, base:anterior.defaultValue } : null;
    $('#more-scroll').innerHTML = html;
    var campo = $('#hub-journal-summary');
    if (campo && rascunho && campo.defaultValue !== rascunho.texto.trim()) {
      campo.defaultValue = rascunho.base;
      campo.value = rascunho.texto;
    }
    decorateHub();
    wireHub();
    if (restoreSearch) $('#more-scroll .hub-search')?.focus({preventScroll:true});
  }

  function on(id, ev, fn) { var el = document.getElementById(id); if (el) el.addEventListener(ev, fn); }
  function segWire(id, fn) {
    var box = document.getElementById(id); if (!box) return;
    $$('button', box).forEach(function (b) {
      b.addEventListener('click', function () { fn(b.getAttribute('data-val')); });
    });
  }
  function readImage(file, maxSide, quality, transparent) {
    return new Promise(function (resolve, reject) {
      if (!file) { reject(new Error('nenhum arquivo')); return; }
      if (/heic|heif/i.test(file.type || file.name || '')) {
        reject(new Error('foto HEIC do iPhone não abre aqui — exporta como JPG/PNG e tenta de novo'));
        return;
      }
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        URL.revokeObjectURL(url);
        try {
          var lado = maxSide || 1920, q = quality || .85, saida = '';
          var mime = transparent ? 'image/webp' : 'image/jpeg';
          var limit = transparent ? 900000 : 5 * 1024 * 1024;
          for (var tentativa = 0; tentativa < 6; tentativa++) {
            var scale = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
            var c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(img.naturalWidth * scale));
            c.height = Math.max(1, Math.round(img.naturalHeight * scale));
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            // WebP keeps transparent pixels; browsers without WebP encoding
            // fall back to the canvas default PNG without losing the alpha.
            saida = c.toDataURL(mime, q);
            if (saida.length < limit) break; // cabe no save sem pesar
            lado = Math.round(lado * 0.75); q = Math.max(0.55, q - 0.1);
          }
          if (!saida || saida.length < 100) throw new Error('imagem vazia');
          if (transparent && saida.length >= limit) throw new Error('imagem do token muito grande');
          resolve(saida);
        } catch (e) { reject(e); }
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('não consegui ler essa imagem — tenta PNG ou JPG'));
      };
      img.src = url;
    });
  }
  function sendMap(patch) {
    var cur = S().map || {};
    var next = { image: cur.image || null, blank: cur.blank === true, grid: grid() };
    if (patch.image !== undefined) { next.image = patch.image; next.blank = false; }
    if (patch.blank !== undefined) next.blank = patch.blank;
    if (patch.grid) next.grid = Object.assign({}, next.grid, patch.grid);
    return App.act('map.set', next, 'Não consegui atualizar o mapa.');
  }
  function sendWalls(nextWalls, nextDoors) {
    return App.act('walls.set', {
      walls: nextWalls, doors: nextDoors != null ? nextDoors : (S().doors || [])
    }, 'Não consegui salvar as paredes.');
  }

  var pendingTokenPhoto = null, pendingHandoutImage = null;
  var HUB_GROUPS = [
    ['Cena', /cenas prontas|mapa|mestre|cortina|névoa|terreno|clima|calendário|pista|segredo|emboscada|live|grade|parede/i],
    ['Personagens', /ficha|equipamento|mochila|fome|nível|habilidade|árvore|npc|bestiário|token|condi/i],
    ['Combate', /iniciativa|combate|reação|movimento|crítico|dado|macro/i],
    ['Efeitos', /vfx|efeito|gerador|enquete/i],
    ['Áudio', /música|ambiente|som|áudio/i],
    ['Campanha', /miss|facç|loja|diário|histórico|busca|exportar|biblioteca|convite|qr|presença|quem está/i],
    ['Configurações', /plugin|mesa pública|^mesa$|configura/i]
  ];
  function hubRolePaint() {
    if (!isMaster()) hubRole = 'player';
    var drawer = $('#drawer-more'), master = isMaster(), manage = hubRole === 'master';
    drawer.dataset.hubView = hubRole;
    $('#hub-role-switch').hidden = !master;
    $('#hub-role-switch').setAttribute('aria-label', window.FrontiersIdioma.lang() === 'en' ? 'Tool groups' : 'Grupos de ferramentas');
    $('#hub-role-player').textContent = UI('Jogar');
    $('#hub-role-master').textContent = UI('Preparar mesa');
    $('#hub-role-player').setAttribute('aria-pressed', String(!manage));
    $('#hub-role-master').setAttribute('aria-pressed', String(manage));
    $('#nav-plugins').hidden = !master || !manage;
    $('#table-preferences').hidden = manage;
  }
  // Role scope is separate from the category filter; changes no action permissions.
  function hubForMaster(sec) {
    return !!sec.querySelector('#hub-plugins-heading,#hub-map-file,#hub-curtain,#hub-layer,#hub-weather,#hub-music-url,#hub-ambience-url,#hub-public-on,#best-name,#hub-ambush,#npctalk-token,#campaign-export,#hub-token-team,#hub-npc-name') ||
      /^(Cenas prontas|Preparar cenas|Mestre|Mapa|Camada de trabalho|Paredes e portas|Clima|Novo token|Ficha rápida de NPC|Música|Sons de ambiente|Mesa pública|(?:👁 )?Emboscada)$/u.test(
        window.FrontiersIdioma.source(sec.querySelector('h3')?.textContent || ''));
  }
  function hubSwitch(role) {
    if (role === 'master' && !isMaster()) return;
    hubRole = role;
    hubSearch = ''; hubGroup = '';
    window.FrontiersMais?.reset();
    buildHub(true);
    $('#drawer-more').scrollTop = $('#more-scroll').scrollTop = 0;
  }
  function decorateHub() {
    var box = $('#more-scroll'); if (!box) return;
    hubRolePaint();
    var busca = document.createElement('input');
    busca.className = 'hub-search'; busca.type = 'search';
    var T = window.FrontiersIdioma.t;
    busca.placeholder = hubRole === 'master' ? (window.FrontiersIdioma.lang() === 'en' ? '🔎 Search GM tools…' : '🔎 Buscar ferramentas do mestre…') : T('🔎 Buscar no Mais…'); busca.value = hubSearch;
    busca.setAttribute('aria-label', hubRole === 'master' ? busca.placeholder.slice(3) : T('Buscar no menu Mais'));
    var intro = document.createElement('p'); intro.className = 'hub-view-intro';
    intro.textContent = T(hubRole === 'master' ? 'Organize cenas, mapa, tokens e plugins.' : 'Consulte a mesa sem abrir os controles do mestre.');
    box.prepend(intro,busca);
    // Scope mixed sections without rebuilding their forms or duplicating IDs.
    if (isMaster()) {
      var sharedEdits = [
        '[data-handout-remove]','[data-handout-reveal]','[data-secret-remove]','[data-secret-reveal]','[data-kick]',
        '#hub-share-camera','#hub-handout-kind','#hub-handout-title','#hub-handout-text','#hub-handout-to',
        '#hub-secret-title','#hub-secret-text','[data-shop-remove]','#hub-shop-name','#hub-shop-price','#hub-shop-stock','#hub-shop-desc',
        '#hub-journal-summary','#world-image-file','[data-world-open]','[data-world-remove]','#world-region-name','#world-region-x','#world-region-y',
        '#world-region-note','#world-region-handout','[data-skill-remove]','[data-quest-complete]','[data-quest-fail]',
        '[data-quest-reveal]','[data-quest-remove]','[data-terrain-remove]','[data-faction-rep]','[data-faction-remove]',
        '#generator-secret','[data-survival]','[data-cal-advance]','#hub-cal-day','#hub-cal-time'
      ];
      $$(sharedEdits.join(','), box).forEach(function (node) {
        if (node.dataset.survival?.split('|')[0] === me().id) return;
        (node.closest('.handout-reveal,label') || node).dataset.hubMaster = 'true';
      });
      $$('#hub-handout-add,#hub-secret-add,#hub-shop-add,#hub-journal-save,#world-region-add,#world-image-clear,#skill-add,#quest-add,#movelimit-set,#terrain-add,#backpack-set,#faction-add,#poll-create,#poll-clear,#hub-cal-start,#hub-cal-dawn,#hub-cal-save', box).forEach(function (node) {
        (node.closest('.hub-form,.hub-row,.ini-form-row') || node).dataset.hubMaster = 'true';
      });
    }
    var all = $$('.hub-section', box);
    var sections = all.filter(function (sec) {
      var gm = hubForMaster(sec);
      var mixed = sec.querySelector('[data-hub-master]');
      var visible = hubRole === 'master' ? gm || mixed : !gm;
      sec.hidden = !visible;
      return Boolean(visible);
    });
    function grupoDe(sec) {
      var fixed = HUB_GROUPS.findIndex(function (g) { return g[0] === sec.dataset.hubGroup; });
      if (fixed !== -1) return fixed;
      var h = sec.querySelector('h3'); var t = h ? (window.FrontiersIdioma?.source(h.textContent)||h.textContent) : '';
      for (var i = 0; i < HUB_GROUPS.length; i++) if (HUB_GROUPS[i][1].test(t)) return i;
      return HUB_GROUPS.length;
    }
    sections.sort(function (a, b) { return grupoDe(a) - grupoDe(b); })
      .forEach(function (sec) { box.appendChild(sec); });
    var groups = [];
    var ultimo = -1;
    sections.forEach(function (sec) {
      var g = grupoDe(sec);
      if (g !== ultimo) {
        ultimo = g;
        var head = document.createElement('div');
        head.className = 'hub-group';
        var name = g < HUB_GROUPS.length ? HUB_GROUPS[g][0] : 'Outros';
        groups.push(name); head.textContent = T(name);
        box.insertBefore(head, sec);
      }
    });
    var tabs = document.createElement('div');
    tabs.className = 'hub-tabs';
    busca.after(tabs);
    var grupos = [''].concat(groups);
    if (grupos.indexOf(hubGroup) < 0) hubGroup = '';
    grupos.forEach(function (nome) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = T(nome || 'Todas');
      b.dataset.grupo = nome;
      b.addEventListener('click', function () {
        hubGroup = nome;
        busca.value = hubSearch = '';
        filtrar();
      });
      tabs.appendChild(b);
    });
    var mais = window.FrontiersMais?.prepare(tabs);
    function simples(s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
    function filtrar() {
      var q = simples(hubSearch.trim());
      $$('.hub-tabs button', box).forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.grupo === hubGroup));
      });
      sections.forEach(function (sec) {
        var grupo = HUB_GROUPS[grupoDe(sec)];
        sec.hidden = (!!hubGroup && hubGroup !== (grupo ? grupo[0] : 'Outros')) ||
          (!!q && simples(sec.textContent).indexOf(q) < 0) || Boolean(mais?.hides(sec, hubGroup, q, hubRole));
      });
      var empty = box.querySelector('.hub-empty-results');
      if (empty) empty.hidden = sections.some(function (sec) { return !sec.hidden; });
      $$('.hub-group', box).forEach(function (head) {
        var n = head.nextElementSibling, algum = false;
        while (n && !n.classList.contains('hub-group')) {
          if (n.classList.contains('hub-section') && !n.hidden) algum = true;
          n = n.nextElementSibling;
        }
        head.hidden = !algum;
      });
    }
    var empty = document.createElement('p'); empty.className = 'muted hub-empty-results';
    empty.setAttribute('role','status'); empty.textContent = T('Nenhuma ferramenta encontrada.');
    box.append(empty);
    busca.addEventListener('input', function () { hubSearch = busca.value; hubGroup = ''; filtrar(); });
    filtrar();
  }
  function wireHub() {
    on('hub-live-on', 'click', function () {
      document.body.classList.add('live-mode');
      $('#live-exit').hidden = false;
    });
    on('hub-fit', 'click', function () { fitView(); });
    on('hub-center-me', 'click', function () {
      var meu = (S().tokens || []).filter(function (t) { return t.ownerId === me().id; })[0] ||
        (S().tokens || []).filter(function (t) { return t.id === selectedId; })[0];
      if (!meu) { App.toast('Nenhum token teu na mesa ainda.'); return; }
      var r = $('#stage').getBoundingClientRect();
      view.x = r.width / 2 - meu.x * view.scale;
      view.y = r.height / 2 - meu.y * view.scale;
      applyView();
    });
    on('hub-share-camera', 'click', function () {
      shareCamera().then(function () { App.toast('Visão enviada a quem segue a câmera do mestre.'); })
        .catch(function () { App.toast('Não consegui compartilhar a visão agora.'); });
    });
    on('hub-follow', 'click', function () {
      followMaster = !followMaster;
      if (followMaster) applyMasterCamera(lastMasterCamera);
      App.toast(followMaster ? 'Seguindo a câmera do mestre.' : 'Parou de seguir.');
      buildHub(true);
    });
    on('hub-resync', 'click', function () {
      App.refresh().then(function () { App.toast('Mesa ressincronizada.'); })
        .catch(function () { App.toast('Não consegui ressincronizar. Tenta de novo.'); });
    });
    wirePlugins();
    wireWorldMap();
    wireCenasProntas();
    wireSearch();
    wireExport();
    wireSkillTree();
    wireQuests();
    wireQr();
    wireMoveLimit();
    wireCombatReactions();
    wireTerrain();
    wireBackpack();
    wireSurvival();
    wireFactions();
    wireNpcTalk();
    wireGenerator();
    wirePoll();
    on('hub-ambush', 'click', function () {
      App.act('ambush.reveal', {}, 'Não consegui revelar a emboscada.')
        .then(function (r) { App.toast('👁 ' + (r.revealed || 0) + ' token(s) revelados!'); buildHub(true); })
        .catch(function () {});
    });
    wireVfx();
    wireAbilities();
    on('best-add', 'click', function () {
      var defesa = (($('#best-defense') || {}).value || '').trim();
      App.act('bestiary.add', {
        name: (($('#best-name') || {}).value || '').trim(),
        hpMax: +($('#best-hp') || {}).value || 10,
        defense: defesa === '' ? undefined : +defesa,
        phrase: (($('#best-phrase') || {}).value || '').trim() || undefined
      }, 'Não consegui guardar o monstro.')
        .then(function () { App.toast('🐉 Guardado no bestiário!'); buildHub(true); }).catch(function () {});
    });
    $$('[data-bestiary-spawn],[data-bestiary-spawn-secret]').forEach(function (b) {
      b.addEventListener('click', function () {
        var secreto = b.hasAttribute('data-bestiary-spawn-secret');
        var c = centerWorld();
        App.act('bestiary.spawn', {
          id: b.getAttribute(secreto ? 'data-bestiary-spawn-secret' : 'data-bestiary-spawn'),
          x: Math.round(c.x), y: Math.round(c.y), secret: secreto
        }, 'Não consegui pôr o monstro na mesa.')
          .then(function () { App.toast(secreto ? '👁 Monstro escondido na mesa.' : '🐉 Monstro na mesa!'); openDrawer(null); })
          .catch(function () {});
      });
    });
    $$('[data-bestiary-remove]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('bestiary.remove', { id: b.getAttribute('data-bestiary-remove') },
          'Não consegui apagar.').then(function () { buildHub(true); }).catch(function () {});
      });
    });
    on('equip-add', 'click', function () {
      App.act('equipment.add', {
        name: (($('#equip-name') || {}).value || '').trim(),
        slot: (($('#equip-slot') || {}).value || '').trim() || undefined,
        target: (($('#equip-target') || {}).value || '').trim() || 'ataque',
        bonus: +($('#equip-bonus') || {}).value || 0,
        weight: +($('#equip-weight') || {}).value || 0
      }, 'Não consegui adicionar o equipamento.')
        .then(function () { buildHub(true); }).catch(function () {});
    });
    $$('[data-equip-toggle]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('equipment.toggle', { id: b.getAttribute('data-equip-toggle') },
          'Não consegui equipar.').then(function () { buildHub(true); }).catch(function () {});
      });
    });
    $$('[data-equip-remove]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('equipment.remove', { id: b.getAttribute('data-equip-remove') },
          'Não consegui apagar.').then(function () { buildHub(true); }).catch(function () {});
      });
    });
    on('level-up', 'click', function () {
      if (!confirm('Subir de nível agora?')) return;
      App.act('level.up', {
        hpGain: +($('#level-hp') || {}).value || 0,
        points: +($('#level-points') || {}).value || 0,
        resourceName: (($('#level-resource') || {}).value || '').trim() || undefined,
        resourceGain: +($('#level-resource-gain') || {}).value || 0
      }, 'Não consegui subir de nível.')
        .then(function (r) { App.toast('⬆ Nível ' + r.level + '!'); buildHub(true); })
        .catch(function () {});
    });
    $$('[data-effect-play]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!selectedId) { App.toast('Seleciona um token no mapa primeiro.'); return; }
        App.api('effect.play', { kind: b.getAttribute('data-effect-play'), tokenId: selectedId })
          .catch(function (e) { App.toast(e.message || 'Não consegui soltar o efeito.'); });
      });
    });
    wireLibrary();
    on('hub-curtain', 'click', function () {
      App.act('curtain', { on: !S().curtain, curtain: !S().curtain }, 'Não consegui mexer na cortina.')
        .catch(function () {});
    });
    on('hub-vision', 'click', function () {
      App.act('vision.set', {on:!visionOn()}, 'Não consegui atualizar a visão.').catch(function () {});
    });
    on('hub-vision-shared', 'click', function () {
      App.act('vision.set', {shared:S().visionShared !== true}, 'Não consegui atualizar a visão do grupo.').catch(function () {});
    });
    on('hub-map-clear', 'click', function () { sendMap({ image: null }).catch(function () {}); });
    on('hub-grid-visible', 'click', function () {
      sendMap({ grid: { visible: !grid().visible } }).catch(function () {});
    });
    var gridTimer = null;
    on('hub-grid-size', 'input', function (ev) {
      $('#hub-grid-val').textContent = ev.target.value;
      clearTimeout(gridTimer);
      var size = +ev.target.value;
      gridTimer = setTimeout(function () { sendMap({ grid: { size: size } }).catch(function () {}); }, 350);
    });
    on('hub-grid-meters', 'change', function (ev) {
      var metros = Math.max(0.1, Math.min(100, +ev.target.value || 1.5));
      ev.target.value = metros;
      sendMap({ grid: { metersPerCell: metros } })
        .then(function () { App.toast('Grade: ' + fmtNum(metros) + ' m por casa.'); })
        .catch(function () {});
    });
    on('hub-grid-diagonal', 'change', function (ev) {
      sendMap({ grid: { diagonal: ev.target.value } }).catch(function () {});
    });
    on('hub-grid-reset', 'click', function () {
      sendMap({ grid: { offsetX: 0, offsetY: 0 } }).catch(function () {});
    });
    segWire('hub-layer', function (v) { activeLayer = v; renderTokens(); buildHub(true); });
    segWire('hub-tool', function (v) {
      tool = v; draft = null;
      $('#stage').classList.toggle('drawing', v !== 'move');
      if (v !== 'move') { openDrawer(null); App.toast(
        v === 'erase' ? 'Toca numa parede ou porta pra apagar.' : 'Toca em dois pontos do mapa.'); }
      drawMap(); buildHub(true);
    });
    on('hub-walls-clear', 'click', function () {
      if (!confirm('Apagar todas as paredes e portas?')) return;
      sendWalls([], []).catch(function () {});
    });
    on('hub-cal-start', 'click', function () {
      App.act('calendar', { day: 1, minutes: 480 }, 'Não consegui começar o calendário.')
        .catch(function () {});
    });
    $$('[data-cal-advance]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('calendar', { advanceMinutes: +b.getAttribute('data-cal-advance') },
          'Não consegui avançar o tempo.').catch(function () {});
      });
    });
    on('hub-cal-dawn', 'click', function () { // 06:00, virando o dia se já passou
      var cal = S().calendar || { minutes: 0 };
      App.act('calendar', { minutes: 360, advanceDays: cal.minutes >= 360 ? 1 : 0 },
        'Não consegui amanhecer.').catch(function () {});
    });
    on('hub-cal-dusk', 'click', function () { // 19:00, virando o dia se já passou
      var cal = S().calendar || { minutes: 0 };
      App.act('calendar', { minutes: 1140, advanceDays: cal.minutes >= 1140 ? 1 : 0 },
        'Não consegui anoitecer.').catch(function () {});
    });
    on('hub-cal-save', 'click', function () {
      var dia = Math.max(1, Math.min(99999, +($('#hub-cal-day') || {}).value || 1));
      var hora = String(($('#hub-cal-time') || {}).value || '08:00').split(':');
      var minutos = Math.max(0, Math.min(1439, (+hora[0] || 0) * 60 + (+hora[1] || 0)));
      App.act('calendar', { day: dia, minutes: minutos }, 'Não consegui salvar o calendário.')
        .then(function () { App.toast('Dia ' + dia + ', ' + clockLabel(minutos) + '.'); })
        .catch(function () {});
    });
    on('hub-cal-off', 'click', function () {
      if (!confirm('Desligar o calendário da campanha?')) return;
      App.act('calendar', { off: true }, 'Não consegui desligar o calendário.')
        .catch(function () {});
    });
    on('hub-journal-save', 'click', function () {
      var campo = $('#hub-journal-summary'), texto = campo.value.trim();
      App.api('journal.summary', { text: texto, baseText: campo.defaultValue })
        .then(function () {
          campo.defaultValue = texto;
          if (campo.value.trim() === texto) campo.value = texto;
          App.toast(texto ? 'Resumo da mesa salvo!' : 'Resumo apagado.');
        }).catch(function (erro) {
          if (erro.status !== 409) { App.toast(erro.message || 'Não consegui salvar o resumo.'); return; }
          buildHub(true);
          var novo = $('#hub-journal-summary');
          if (!novo) return;
          var vigente = (S().journal || {}).summary;
          if (confirm('O resumo mudou em outra tela. Versão atual na mesa:\n\n' +
            (vigente ? vigente.text : '(vazio)') + '\n\nManter seu rascunho para revisar e salvar de novo? Cancelar conserva as duas versões.')) {
            novo.defaultValue = vigente ? vigente.text : '';
            novo.value = texto;
          }
          novo.focus();
        });
    });
    on('hub-journal-add', 'click', function () {
      var texto = (($('#hub-journal-note') || {}).value || '').trim();
      if (!texto) { App.toast('Escreve a nota primeiro.'); return; }
      App.act('journal.add', { text: texto }, 'Não consegui guardar a nota.')
        .then(function () { App.toast('Nota guardada no seu diário 🔒'); buildHub(true); })
        .catch(function () {});
    });
    $$('[data-journal-remove]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!confirm('Apagar essa nota do seu diário?')) return;
        App.act('journal.remove', { id: b.getAttribute('data-journal-remove') },
          'Não consegui apagar a nota.').catch(function () {});
      });
    });
    segWire('hub-weather', function (v) {
      App.act('weather', { kind: v, weather: v }, 'Não consegui mudar o clima.').catch(function () {});
    });

    on('hub-npc-add', 'click', async function () {
      var name = (($('#hub-npc-name') || {}).value || '').trim() || 'NPC';
      var hpMax = Math.max(1, Math.min(9999, +($('#hub-npc-hp') || {}).value || 10));
      var phrase = (($('#hub-npc-phrase') || {}).value || '').trim();
      var c = centerWorld(), xy = tokenDestination(c.x,c.y);
      try {
        var criado = await App.api('token.add', {
          name: name, x: xy.x, y: xy.y, size: 1,
          layer: activeLayer, ownerId: null, npcPhrase: phrase || null,
          npcPhraseVisible: !!($('#hub-npc-phrase-visible') || {}).checked,
          hp: { current: hpMax, max: hpMax, visible: true }
        });
        var criadoId = criado.tokenId || (criado.token && criado.token.id);
        if (criadoId) registrarDesfazer('colocar NPC ' + name, function () {
          return App.api('token.remove', { id: criadoId, tokenId: criadoId });
        });
        App.toast(name + ' entrou no mapa com ' + hpMax + ' de vida.');
        openDrawer(null);
      } catch (e) { App.toast('Não consegui pôr o NPC.'); }
    });
    on('hub-token-file', 'change', async function (ev) {
      var f = ev.target.files[0]; if (!f) return;
      try {
        pendingTokenPhoto = await readImage(f, 320, .88, true);
        $('#hub-token-photo-note').textContent = 'Foto pronta ✓ — agora põe no mapa.';
      } catch (e) { App.toast('Não consegui ler essa foto.'); }
    });
    on('hub-token-add', 'click', async function () {
      var name = ($('#hub-token-name').value || '').trim() || (isMaster() ? 'Token' : (me().name || 'Personagem'));
      var c = centerWorld(), xy = tokenDestination(c.x,c.y);
      var payload = {
        name: name, x: xy.x, y: xy.y,
        size: 1, image: pendingTokenPhoto || null,
        layer: isMaster() ? activeLayer : 'tokens',
        ownerId: isMaster() ? (($('#hub-token-owner') || {}).value || null) : me().id
      };
      var hp = $('#hub-token-hp'), defesa = $('#hub-token-defense');
      if (hp && hp.value) {
        if (!hp.reportValidity()) return;
        payload.hp = { current: +hp.value, max: +hp.value, visible: true };
      }
      if (defesa && defesa.value) {
        if (!defesa.reportValidity()) return;
        payload.defense = +defesa.value;
      }
      var btn = $('#hub-token-add');
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        var criado = await App.api('token.add', payload);
        var criadoId = criado.tokenId || (criado.token && criado.token.id);
        if (criadoId) registrarDesfazer('colocar ' + name, function () {
          return App.api('token.remove', { id: criadoId, tokenId: criadoId });
        });
        pendingTokenPhoto = null;
        App.toast(name + ' entrou no mapa' + (payload.layer === 'secret' ? ' (camada secreta)' : '') + '.');
        openDrawer(null);
      } catch (e) { App.toast(e.message || 'Não consegui pôr o token.'); }
      finally { btn.disabled = false; }
    });

    $$('[data-asset-icone]').forEach(function (b) {
      b.addEventListener('click', async function () {
        var A = window.FrontiersAssets; if (!A) return;
        var iconeId = b.getAttribute('data-asset-icone');
        var item = A.ICONES.filter(function (x) { return x.id === iconeId; })[0];
        if (!item) return;
        var c = centerWorld();
        var svg = A.svgIcone(iconeId);
        try {
          var marcador = await App.api('token.add', {
            name: item.nome, x: Math.round(c.x), y: Math.round(c.y),
            size: Math.round(grid().size * 0.7),
            image: A.dataUrl(svg),
            layer: isMaster() ? activeLayer : 'tokens',
            ownerId: isMaster() ? null : me().id
          });
          var marcadorId = marcador.tokenId || (marcador.token && marcador.token.id);
          if (marcadorId) registrarDesfazer('colocar marcador ' + item.nome, function () {
            return App.api('token.remove', { id: marcadorId, tokenId: marcadorId });
          });
          App.toast(item.nome + ' entrou na mesa.');
          openDrawer(null);
        } catch (e) { App.toast(e.message || 'Não consegui pôr na mesa.'); }
      });
    });

    segWire('hub-prop-style', function (v) {
      propStyle = v === 'cartoon' ? 'cartoon' : 'medieval';
      try { localStorage.setItem('fvtt:prop-style', propStyle); } catch (e) {}
      buildHub(true);
    });
    $$('[data-prop-add]').forEach(function (b) {
      b.addEventListener('click', async function () {
        var A = window.FrontiersAssets; if (!A) return;
        var kind = b.getAttribute('data-prop-add');
        var item = A.PROPS.filter(function (x) { return x.id === kind; })[0];
        if (!item) return;
        var c = centerWorld();
        try {
          var criado = await App.api('prop.add', {
            kind: kind, style: propStyle, name: item.nome,
            x: Math.round(c.x), y: Math.round(c.y),
            size: Math.round(grid().size * 1.5),
            layer: isMaster() && activeLayer === 'secret' ? 'secreta' : 'publica'
          });
          var criadoId = criado.propId || (criado.prop && criado.prop.id);
          if (criadoId) registrarDesfazer('colocar ' + item.nome, function () {
            return App.api('prop.remove', { id: criadoId });
          });
          App.toast(item.nome + ' entrou no mapa' +
            (isMaster() && activeLayer === 'secret' ? ' (camada secreta)' : '') + '.');
          openDrawer(null);
        } catch (e) { App.toast(e.message || 'Não consegui pôr o prop.'); }
      });
    });
    on('hub-prop-file', 'change', async function (ev) {
      var f = ev.target.files[0]; if (!f) return;
      var nome = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 60) || 'Prop';
      try {
        var imagem;
        if (/image\/(png|webp|svg\+xml)/.test(f.type) && f.size <= 650000) {
          imagem = await new Promise(function (resolve, reject) {
            var reader = new FileReader();
            reader.onload = function () { resolve(reader.result); };
            reader.onerror = reject;
            reader.readAsDataURL(f);
          });
        } else {
          imagem = await readImage(f, 512, .88);
        }
        var c = centerWorld();
        var criado = await App.api('prop.add', {
          kind: 'imagem', style: 'propria', name: nome, image: imagem,
          x: Math.round(c.x), y: Math.round(c.y),
          size: Math.round(grid().size * 1.5),
          layer: isMaster() && activeLayer === 'secret' ? 'secreta' : 'publica'
        });
        var criadoId = criado.propId || (criado.prop && criado.prop.id);
        if (criadoId) registrarDesfazer('colocar ' + nome, function () {
          return App.api('prop.remove', { id: criadoId });
        });
        App.toast(nome + ' entrou no mapa como prop.');
        openDrawer(null);
      } catch (e) { App.toast(e.message || 'Não consegui importar essa imagem como prop.'); }
    });

    $$('[data-handout-view]').forEach(function (b) {
      b.addEventListener('click', function () {
        var h = (S().handouts || []).filter(function (x) { return x.id === b.getAttribute('data-handout-view'); })[0];
        if (h) { $('#handout-pop-body').innerHTML = handoutCard(h); $('#handout-pop').hidden = false; }
      });
    });
    $$('[data-handout-reveal]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-handout-reveal');
        var sel = document.querySelector('[data-handout-to="' + id + '"]');
        var to=sel?sel.value:'';
        if(!to)return;
        if(to==='todos' && !confirm(document.documentElement.lang==='en' ?
          'Reveal this clue to the entire table?' : 'Revelar esta pista para a mesa toda?'))return;
        App.act('handout.reveal', { id: id, handoutId: id, to: to },
          'Não consegui revelar a pista.')
          .catch(function () {});
      });
    });
    $$('[data-handout-remove]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-handout-remove');
        App.act('handout.remove', { id: id, handoutId: id }, UI("Não consegui apagar a pista."))
          .catch(function () {});
      });
    });
    on('hub-handout-file', 'change', async function (ev) {
      var f = ev.target.files[0]; if (!f) return;
      try { pendingHandoutImage = await readImage(f, 1200, .85); App.toast(UI("Imagem da pista pronta ✓")); }
      catch (e) { App.toast('Não consegui ler essa imagem.'); }
    });
    function addHandout(revealNow) {
      var title = ($('#hub-handout-title').value || '').trim();
      var text = ($('#hub-handout-text').value || '').trim();
      if (!title && !text && !pendingHandoutImage) { App.toast(UI("Escreve um título ou texto pra pista.")); return; }
      var to = ($('#hub-handout-to') || {}).value || 'todos';
      App.api('handout.add', {
        kind: ($('#hub-handout-kind') || {}).value || 'documento',
        title: title || 'Pista', body: text, image: pendingHandoutImage || null,
        to: revealNow ? to : null
      }).then(function () {
        pendingHandoutImage = null;
        App.toast(revealNow ? 'Pista revelada!' : 'Pista guardada (escondida).');
      }).catch(function (e) { App.toast(e.message || 'Não consegui criar a pista.'); });
    }
    on('hub-handout-add', 'click', function () { addHandout(false); });
    on('hub-handout-add-reveal', 'click', function () { addHandout(true); });

    $$('[data-secret-view]').forEach(function (b) {
      b.addEventListener('click', function () {
        var s = (S().secrets || []).filter(function (x) {
          return x.id === b.getAttribute('data-secret-view');
        })[0];
        if (s) showSecret(s);
      });
    });
    $$('[data-secret-reveal]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-secret-reveal');
        App.act('secret.reveal', { id: id, secretId: id }, 'Não consegui revelar o segredo.')
          .catch(function () {});
      });
    });
    $$('[data-secret-remove]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-secret-remove');
        App.act('secret.remove', { id: id, secretId: id }, 'Não consegui apagar o segredo.')
          .catch(function () {});
      });
    });
    on('hub-secret-add', 'click', function () {
      var title = ($('#hub-secret-title').value || '').trim();
      var text = ($('#hub-secret-text').value || '').trim();
      if (!title) { App.toast('Escreve um título pro segredo.'); return; }
      App.api('secret.add', { title: title, body: text }).then(function () {
        App.toast('Segredo guardado (escondido).');
        buildHub(true);
      }).catch(function (e) { App.toast(e.message || 'Não consegui guardar o segredo.'); });
    });

    $$('[data-shop-buy]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('shop.buy', { itemId: b.getAttribute('data-shop-buy') },
          'Não consegui comprar.').then(function (r) {
            App.toast('Comprado! Caiu no teu Inventário' +
              (r && r.balanceAfter != null ? ' · sobrou ' + r.balanceAfter : '') + '.');
          }).catch(function () {});
      });
    });
    $$('[data-shop-remove]').forEach(function (b) {
      b.addEventListener('click', function () {
        App.act('shop.remove', { itemId: b.getAttribute('data-shop-remove') },
          'Não consegui tirar o item.').catch(function () {});
      });
    });
    on('hub-shop-add', 'click', function () {
      var name = ($('#hub-shop-name').value || '').trim();
      if (!name) { App.toast('Escreve o nome do item.'); return; }
      var stock = ($('#hub-shop-stock').value || '').trim();
      App.act('shop.add', { name: name, price: Number($('#hub-shop-price').value || 0),
        stock: stock === '' ? null : Number(stock),
        description: ($('#hub-shop-desc').value || '').trim() },
        'Não consegui pôr na loja.').then(function () { App.toast(name + ' entrou na loja.'); })
        .catch(function () {});
    });

    on('hub-music-play', 'click', function () {
      var url = ($('#hub-music-url').value || '').trim();
      if (!url) { App.toast('Cola a URL do áudio primeiro.'); return; }
      App.act('music', { url: url, src: url }, 'Não consegui tocar a música.').catch(function () {});
    });
    on('hub-music-file', 'change', function (ev) {
      var f = ev.target.files[0]; if (!f) return;
      if (f.size > 8 * 1024 * 1024) { App.toast('Arquivo grande demais (máx. ~8 MB). Usa uma URL.'); return; }
      var reader = new FileReader();
      reader.onload = function () {
        App.act('music', { url: reader.result, src: reader.result }, 'Não consegui enviar a música.')
          .catch(function () {});
      };
      reader.readAsDataURL(f);
    });
    on('hub-music-stop', 'click', function () {
      App.act('music', { url: null, src: null }, 'Não consegui parar a música.').catch(function () {});
    });
    $$('[data-ambience-preset]').forEach(function (b) {
      b.addEventListener('click', function () {
        var nome = b.getAttribute('data-ambience-preset');
        var campo = $('#hub-ambience-name'); if (campo) campo.value = nome;
        App.toast(nome + ': importa o arquivo ou cola a URL e toca.');
      });
    });
    function tocarAmbiente(url) {
      var nome = (($('#hub-ambience-name') || {}).value || '').trim() || 'Ambiente';
      App.act('ambience', { url: url, name: nome },
        'Não consegui tocar o ambiente.').then(function () {
          App.toast('Ambiente tocando: ' + nome + '.');
        }).catch(function () {});
    }
    on('hub-ambience-play', 'click', function () {
      var url = ($('#hub-ambience-url').value || '').trim();
      if (!url) { App.toast('Cola a URL do áudio ou importa um arquivo.'); return; }
      tocarAmbiente(url);
    });
    on('hub-ambience-file', 'change', function (ev) {
      var f = ev.target.files[0]; if (!f) return;
      if (f.size > 8 * 1024 * 1024) { App.toast('Arquivo grande demais (máx. ~8 MB). Usa uma URL.'); return; }
      var nome = $('#hub-ambience-name');
      if (nome && !nome.value.trim()) nome.value = f.name.replace(/\.[^.]+$/, '').slice(0, 60);
      var reader = new FileReader();
      reader.onload = function () { tocarAmbiente(reader.result); };
      reader.readAsDataURL(f);
    });
    on('hub-ambience-stop', 'click', function () {
      App.act('ambience', { url: null }, 'Não consegui parar o ambiente.').catch(function () {});
    });
    on('hub-music-volume', 'input', function () {
      musicVolume = Math.min(1, Math.max(0, Number(this.value) / 100));
      try { localStorage.setItem('fvtt:music-volume', String(musicVolume)); } catch (e) {}
      syncMute();
    });
    on('hub-ambience-volume', 'input', function () {
      ambienceVolume = Math.min(1, Math.max(0, Number(this.value) / 100));
      try { localStorage.setItem('fvtt:ambience-volume', String(ambienceVolume)); } catch (e) {}
      syncMute();
    });

    var pubOn = !!(S().public && S().public.on);
    on('hub-public-on', 'click', function () { pubOn = !pubOn; this.setAttribute('aria-checked', pubOn); });
    on('hub-public-save', 'click', function () {
      App.act('public', {
        on: pubOn,
        description: ($('#hub-public-desc').value || '').trim(),
        slots: Math.max(1, Math.min(30, +$('#hub-public-slots').value || 6))
      }, 'Não consegui salvar a mesa pública.').then(function () {
        App.toast(pubOn ? 'Mesa aberta na lista pública!' : 'Mesa fechada ao público.');
      }).catch(function () {});
    });

    $$('[data-kick]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-kick');
        if (!confirm('Expulsar ' + (memberName(id) || 'essa pessoa') + ' da mesa?')) return;
        App.act('kick', { memberId: id, id: id }, 'Não consegui expulsar.').catch(function () {});
      });
    });
    on('hub-snap', 'click', function () {
      snap = !snap;
      try { localStorage.setItem('fvtt:snap', snap ? '1' : '0'); } catch (e) {}
      this.setAttribute('aria-checked', snap);
    });
    on('hub-breathing', 'click', function () {
      breathing = !breathing;
      try { localStorage.setItem('fvtt:breathing', breathing ? '1' : '0'); } catch (e) {}
      this.setAttribute('aria-checked', breathing);
      renderTokens();
    });
    on('hub-weather-screen', 'click', function () {
      weatherOn = !weatherOn;
      try { localStorage.setItem('fvtt:weather', weatherOn ? '1' : '0'); } catch (e) {}
      this.setAttribute('aria-checked', weatherOn);
      setWeather(normWeather(S().weather), true);
    });
    on('hub-copy-link', 'click', function () { shareRoomLink(false); });
    on('hub-copy-code', 'click', function () { shareRoomLink(true); });
    on('hub-protected-invite', 'click', function () { shareRoomLink(false); });
  }

  /* ================= palco: pan / zoom / desenho ================= */
  function distToSeg(p, s) {
    var dx = s.x2 - s.x1, dy = s.y2 - s.y1, len2 = dx * dx + dy * dy || 1;
    var t = Math.max(0, Math.min(1, ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2));
    var qx = s.x1 + t * dx, qy = s.y1 + t * dy;
    return Math.hypot(p.x - qx, p.y - qy);
  }
  function alinharPorta(segment) {
    var best = Math.min(28, 12 / view.scale), out = segment;
    walls().forEach(function (w) {
      var dx = w.x2 - w.x1, dy = w.y2 - w.y1, len2 = dx * dx + dy * dy;
      if (len2 < 144) return;
      function closest(x, y) {
        var t = Math.max(0, Math.min(1, ((x - w.x1) * dx + (y - w.y1) * dy) / len2));
        return {x:w.x1+t*dx,y:w.y1+t*dy};
      }
      var a = closest(segment.x1, segment.y1), b = closest(segment.x2, segment.y2);
      var dist = Math.max(Math.hypot(a.x-segment.x1, a.y-segment.y1), Math.hypot(b.x-segment.x2, b.y-segment.y2));
      if (dist < best && Math.hypot(b.x-a.x, b.y-a.y) >= 12) {
        best = dist; out = {x1:a.x,y1:a.y,x2:b.x,y2:b.y};
      }
    });
    return out;
  }
  function stageTap(p) { // ferramentas do mestre
    if (!isMaster() || tool === 'move') return false;
    if (tool === 'erase') {
      var tol = 26 / view.scale;
      var ws = S().walls || [], ds = S().doors || [];
      var wi = -1, wd = 1e9;
      ws.forEach(function (w, i) { var s = seg(w); if (s) { var d = distToSeg(p, s); if (d < wd) { wd = d; wi = i; } } });
      var di = -1, dd = 1e9;
      doors().forEach(function (d, i) { var dist = distToSeg(p, d); if (dist < dd) { dd = dist; di = i; } });
      if (wd < tol && wd + 0.1 < dd) sendWalls(ws.filter(function (_, i) { return i !== wi; })).catch(function () {});
      else if (dd < tol) sendWalls(ws, ds.filter(function (_, i) { return i !== di; })).catch(function () {});
      else App.toast('Nada pra apagar aí.');
      return true;
    }
    if (!draft) { draft = { x: Math.round(p.x), y: Math.round(p.y) }; drawMap(); return true; }
    var a = draft; draft = null;
    var segment = { x1: a.x, y1: a.y, x2: Math.round(p.x), y2: Math.round(p.y) };
    if (Math.hypot(segment.x2 - segment.x1, segment.y2 - segment.y1) < 12) { drawMap(); return true; }
    if (tool === 'wall') {
      sendWalls((S().walls || []).concat([segment])).catch(function () {});
      draft = { x: segment.x2, y: segment.y2 }; // continua a parede em cadeia; Esc/toque em Mover encerra
    } else {
      var door = Object.assign({ id: 'door-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), open: false }, alinharPorta(segment));
      sendWalls(S().walls || [], (S().doors || []).concat([door])).catch(function () {});
    }
    drawMap();
    return true;
  }
  var handledTouchClick=null;
  function wireTouchControl(button,action){
    var down=null,lastTouch=-Infinity;
    button.addEventListener('pointerdown',function(ev){
      if(ev.pointerType==='touch'&&ev.isPrimary)down={id:ev.pointerId,x:ev.clientX,y:ev.clientY,at:performance.now()};
    });
    button.addEventListener('pointercancel',function(){down=null;});
    button.addEventListener('pointerup',function(ev){
      if(!down||down.id!==ev.pointerId)return;
      var before=down;down=null;
      var r=button.getBoundingClientRect();
      if(button.disabled||Math.hypot(ev.clientX-before.x,ev.clientY-before.y)>10||performance.now()-before.at>550||
         ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)return;
      lastTouch=performance.now();handledTouchClick={x:ev.clientX,y:ev.clientY,at:lastTouch};action(ev);
    });
    button.addEventListener('click',function(ev){
      if(ev.detail&&performance.now()-lastTouch<550)return;
      action(ev);
    });
  }
  var boardGroup = null;
  function closeBoardTools(restoreFocus) {
    if (!boardGroup) return false;
    var trigger = boardGroup.querySelector('.board-group-toggle');
    boardGroup.classList.remove('board-tools-open');
    trigger.setAttribute('aria-expanded','false');
    boardGroup = null;
    if (restoreFocus) trigger.focus({preventScroll:true});
    return true;
  }
  function wireBoardTools() {
    document.body.classList.add('board-tools-ready');
    $$('[data-board-tools]').forEach(function (group) {
      var trigger = group.querySelector('.board-group-toggle');
      trigger.addEventListener('click',function () {
        if (boardGroup===group) { closeBoardTools(); return; }
        closeBoardTools();
        if (openedDrawer) openDrawer(null);
        boardGroup=group;group.classList.add('board-tools-open');
        trigger.setAttribute('aria-expanded','true');
      });
      group.addEventListener('click',function (ev) {
        var btn=ev.target.closest('.icon-btn');
        if (!btn || btn.matches('#zoom-in,#zoom-out')) return;
        closeBoardTools(group.contains(document.activeElement));
      });
    });
    document.addEventListener('pointerdown',function (ev) {
      if (boardGroup && !ev.target.closest('[data-board-tools]')) closeBoardTools();
    },true);
  }
  function wireStage() {
    var stage = $('#stage'), pointers = {}, pinch = null, panStart = null, tapStart = null;
    // Ao fechar/abrir uma gaveta no pointerup, o clique de compatibilidade
    // pode cair no botão que acabou de aparecer debaixo do dedo.
    document.addEventListener('pointerdown',function(ev){if(ev.isPrimary)handledTouchClick=null;},true);
    document.addEventListener('click',function(ev){
      var handled=handledTouchClick;
      if(!handled||!ev.detail||ev.pointerType==='mouse'||performance.now()-handled.at>550||
         Math.hypot(ev.clientX-handled.x,ev.clientY-handled.y)>9)return;
      handledTouchClick=null;ev.preventDefault();ev.stopImmediatePropagation();
    },true);
    var touchPoints = {}, cameraGesture = false, touchAnchor = null;
    var table=$('#table'), mobile=window.matchMedia('(max-width:680px), (pointer:coarse) and (max-height:520px)');
    var cameraOnly=false, spaceCamera=false, mousePan=null;
    var cameraButton=$('#touch-camera');
    function panAllowedTarget(target){
      return !target.closest('#empty-map-actions, button, input, textarea, select, [contenteditable=true]');
    }
    document.addEventListener('keydown',function(ev){
      if(ev.code!=='Space'||ev.altKey||ev.metaKey||ev.ctrlKey||$('#table').hidden||
        !panAllowedTarget(ev.target) || ev.target.closest('[role=dialog], .drawer:not([hidden]), [role=button]'))return;
      if(document.querySelector('dialog[open]'))return;
      spaceCamera=true;ev.preventDefault();
    },true);
    document.addEventListener('keyup',function(ev){if(ev.code==='Space')spaceCamera=false;},true);
    window.addEventListener('blur',function(){spaceCamera=false;mousePan=null;stage.classList.remove('panning');});
    stage.addEventListener('pointerdown',function(ev){
      if(ev.pointerType==='touch' || mousePan || !(ev.button===1 || ev.button===2 || (ev.button===0 && (spaceCamera||cameraOnly))) ||
        !panAllowedTarget(ev.target))return;
      ev.preventDefault();ev.stopImmediatePropagation();cancelStageEdit();
      mousePan={id:ev.pointerId,x:ev.clientX,y:ev.clientY,vx:view.x,vy:view.y};
      stage.classList.add('panning');
      try{stage.setPointerCapture(ev.pointerId);}catch(_){}
    },true);
    stage.addEventListener('pointermove',function(ev){
      if(!mousePan||mousePan.id!==ev.pointerId)return;
      ev.stopImmediatePropagation();
      view.x=mousePan.vx+ev.clientX-mousePan.x;view.y=mousePan.vy+ev.clientY-mousePan.y;scheduleView();
    },true);
    function finishMousePan(ev){
      if(!mousePan||mousePan.id!==ev.pointerId)return;
      mousePan=null;stage.classList.remove('panning');scheduleView();ev.stopImmediatePropagation();
    }
    stage.addEventListener('pointerup',finishMousePan,true);
    stage.addEventListener('pointercancel',finishMousePan,true);
    stage.addEventListener('contextmenu',function(ev){if(panAllowedTarget(ev.target))ev.preventDefault();});
    // Chromium may start a native image/selection drag even with pointer
    // capture. That dispatches pointercancel and strands the map mid-gesture.
    // This only prevents drags originating in the stage, not file drops.
    stage.addEventListener('dragstart',function(ev){
      if(panAllowedTarget(ev.target))ev.preventDefault();
    });
    stage.addEventListener('lostpointercapture',finishMousePan,true); 
    function cameraMode(on){
      cameraOnly=on;
      cameraButton.setAttribute('aria-pressed',String(on));
      if(on){setTapMove(null);cancelTokenDrag();}
    }
    wireTouchControl(cameraButton,function(){
      cameraMode(!cameraOnly);
      App.toast(cameraOnly?'Só navegar: o toque move a câmera, sem editar o mapa.':'Toque no mapa para voltar a interagir.');
    });
    $('#measure-box').addEventListener('click',function(ev){if(ev.target.closest('.icon-btn'))cameraMode(false);});
    $('#nav-map').addEventListener('click',function(){cameraMode(false);});
    wireTouchControl($('#touch-clean'),function(){
      openDrawer(null);setTapMove(null);cancelTokenDrag();cancelarMiraVfx();
      if(drawOn)setDraw(false);if(fogOn)setFog(false);if(measureOn)setMeasure(false);if(pingOn)setPing(false);
      tool='move';draft=null;stage.classList.remove('drawing');drawMap();
      cameraMode(false);document.body.classList.add('live-mode');$('#live-exit').hidden=false;
      $('#live-exit').focus({preventScroll:true});
    });
    $('#tt-sheet-mobile').addEventListener('click',function(){if(selectedId)openSheet(selectedId);});
    $('#tt-more-mobile').addEventListener('click',function(ev){
      ev.currentTarget.setAttribute('aria-expanded',String($('#token-tools').classList.toggle('touch-expanded')));
    });

    var tapBtn = document.createElement('button');
    tapBtn.id = 'tt-tap-move'; tapBtn.className = 'btn small'; tapBtn.type = 'button';
    tapBtn.textContent = 'Mover'; tapBtn.hidden = true; tapBtn.setAttribute('aria-label','Mover por toque');
    tapBtn.setAttribute('aria-pressed', 'false');
    $('#token-tools-name').after(tapBtn);
    tapBtn.addEventListener('click', function () {
      var t = currentToken(selectedId);
      if (!t || !canMove(t)) return;
      if (tapMoveId) { setTapMove(null); return; }
      if (fogOn || drawOn || measureOn || pingOn || tool !== 'move') {
        App.toast('Desative a ferramenta do mapa para mover o token.'); return;
      }
      cameraMode(false);setTapMove(t.id);
      App.toast('Toque no destino do token.');
    });
    var panVel = null, inertiaRAF = null; // deslize do pan ao soltar (sem reduced-motion)
    function pararInercia() {
      if (inertiaRAF) { cancelAnimationFrame(inertiaRAF); inertiaRAF = null; }
      panVel = null;
    }
    function deslizarPan() {
      if (!panVel || reducedMotion()) { panVel = null; return; }
      var ultimo = performance.now();
      var passo = function (agora) {
        inertiaRAF = null;
        if (!panVel) return;
        var dt = Math.min(50, agora - ultimo); ultimo = agora;
        view.x += panVel.x * dt; view.y += panVel.y * dt;
        var atrito = Math.pow(0.0028, dt / 1000); // para em ~meio segundo
        panVel.x *= atrito; panVel.y *= atrito;
        applyView();
        if (Math.hypot(panVel.x, panVel.y) > 0.02)
          inertiaRAF = requestAnimationFrame(passo);
        else panVel = null;
      };
      inertiaRAF = requestAnimationFrame(passo);
    }
    var longTimer = null, longPing = false;
    // A câmera toma o gesto antes de ferramentas ou do token receberem o segundo dedo.
    function touchFrame(){
      var pts=Object.values(touchPoints),a=pts[0],b=pts[1];
      if(!a)return null;
      return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}:{x:a.x,y:a.y,d:0};
    }
    function cancelStageEdit(){
      cancelTokenDrag();clearTimeout(longTimer);pararInercia();
      tapStart=panStart=pinch=null;pingDrag=longPing=false;cancelarEnviosPing();
      if(fogDraft&&fogDraft.kind!=='polygon')cancelarRascunhoNevoa();
      cancelarMiraVfx();
      if(drawDraft||textDrag){drawDraft=textDrag=null;renderDrawings();}
      if(measureDraft||areaDrag){measureDraft=areaDrag=null;renderAreas();}
      if(propDragging){
        var d=propDragging,entry=currentProp(d.id),el=propEls[d.id];propDragging=null;
        if(el){el.classList.remove('dragging');placeEl(el,entry?entry.x:d.prevX,entry?entry.y:d.prevY);}
      }
      erasing=false;pointers={};stage.classList.remove('panning');
    }
    function captureTouch(id){try{stage.setPointerCapture(Number(id));}catch(_){}}
    stage.addEventListener('pointerdown', function (ev) {
      if(ev.pointerType!=='touch'||ev.target.closest('#empty-map-actions'))return;
      touchPoints[ev.pointerId]={x:ev.clientX,y:ev.clientY};
      var ids=Object.keys(touchPoints);
      if(!cameraGesture&&!cameraOnly&&ids.length<2)return;
      ev.stopImmediatePropagation();
      if(!cameraGesture){cameraGesture=true;cancelStageEdit();stage.classList.add('panning');ids.forEach(captureTouch);}
      else captureTouch(ev.pointerId);
      touchAnchor=touchFrame();
    },true);
    stage.addEventListener('pointermove', function (ev){
      if(touchPoints[ev.pointerId]){
        touchPoints[ev.pointerId]={x:ev.clientX,y:ev.clientY};
        if(cameraGesture){
          ev.stopImmediatePropagation();
          var next=touchFrame(),prev=touchAnchor,r=stage.getBoundingClientRect();
          if(prev&&next){
            if(prev.d&&next.d)zoomAt(prev.x-r.left,prev.y-r.top,next.d/prev.d);
            view.x+=next.x-prev.x;view.y+=next.y-prev.y;scheduleView();
          }
          touchAnchor=next;return;
        }
      }
      if(vfxAim&&vfxAim.pointer===ev.pointerId){vfxAim.end=screenToWorld(ev.clientX,ev.clientY);renderAreas();}
    },true);
    function finishTouch(ev){
      if(!touchPoints[ev.pointerId])return;
      delete touchPoints[ev.pointerId];
      if(!cameraGesture)return;
      touchAnchor=touchFrame();
      cameraGesture=!!touchAnchor;
      if (!cameraGesture) { stage.classList.remove('panning'); scheduleView(); }
      ev.stopPropagation(); // o dedo que sobra nunca vira toque de edição
    }
    window.addEventListener('pointerup',finishTouch,true);
    window.addEventListener('pointercancel',finishTouch,true);
    stage.addEventListener('lostpointercapture',function(ev){
      if(vfxAim&&vfxAim.pointer===ev.pointerId)cancelarMiraVfx();
      if(ev.target!==stage)return;
      if(touchPoints[ev.pointerId])finishTouch(ev);
      if(pointers[ev.pointerId])endPointer(ev);
    });
    stage.addEventListener('pointerdown', function (ev) {
      // Controles no palco precisam receber pointerup/click, sem captura do mapa.
      if (!panAllowedTarget(ev.target) || ev.button !== 0) return;
      if (ev.pointerType !== 'touch') ev.preventDefault();
      if (vfxAim) {
        if(vfxAim.pointer!==null)return;
        ev.preventDefault();
        vfxAim.start=screenToWorld(ev.clientX,ev.clientY);
        vfxAim.end=vfxAim.start;vfxAim.pointer=ev.pointerId;
        stage.setPointerCapture(ev.pointerId);renderAreas();return;
      }
      pararInercia();
      pointers[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      var targetTokenEl=ev.target.closest('[data-token-gesture-id]'), tokenTap=null;
      if (targetTokenEl && !tapMoveId && tool==='move' && !drawOn && !measureOn && !fogOn && !pingOn) {
        var targetToken=currentToken(targetTokenEl.dataset.tokenGestureId);
        if (targetToken&&!canMove(targetToken)) tokenTap=targetToken.id;
      }
      if (!tokenTap) stage.setPointerCapture(ev.pointerId);
      var pts = Object.values(pointers);
      if (fogOn && !fogPreview && pts.length === 1) {
        ev.preventDefault(); // não deixe o navegador iniciar seleção/arraste nativo
        panStart = null; tapStart = null;
        pintarNevoa(screenToWorld(ev.clientX, ev.clientY), true, ev.altKey);
      } else if (pingOn && pts.length === 1) {
        pingDrag = true; panStart = null; tapStart = null;
        enviarPing(screenToWorld(ev.clientX, ev.clientY));
      } else if (drawOn && pts.length === 1 && !textDrag) {
        var ponto = screenToWorld(ev.clientX, ev.clientY);
        if (drawMode === 'pencil') {
          drawDraft = { points: [[Math.round(ponto.x), Math.round(ponto.y)]],
            color: drawColor || corDaPessoa(),
            width: Math.max(3, Math.min(10, Math.round(grid().size / 10))) };
          renderDrawings();
        } else if (drawMode === 'text') {
          tapStart = { x: ev.clientX, y: ev.clientY, t: Date.now(), texto: ponto };
        }
        panStart = null;
        if (drawMode !== 'text') tapStart = null;
      } else if (measureOn && pts.length === 1 && !areaDrag) {
        var inicio = screenToWorld(ev.clientX, ev.clientY);
        measureDraft = { shape: measureShape, x: inicio.x, y: inicio.y, x2: inicio.x, y2: inicio.y };
        ruler = null; selectedAreaId = null;
        panStart = null; tapStart = null;
        renderAreas();
      } else if (pts.length === 2) {
        measureDraft = null;
        drawDraft = null; renderDrawings();
        pinch = { d: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
                  cx: (pts[0].x + pts[1].x) / 2, cy: (pts[0].y + pts[1].y) / 2 };
        panStart = null; tapStart = null;
      } else {
        panStart = { x: ev.clientX, y: ev.clientY, vx: view.x, vy: view.y,
          px: ev.clientX, py: ev.clientY, pt: performance.now(), velX: 0, velY: 0 };
        tapStart = { x: ev.clientX, y: ev.clientY, t: Date.now(), token: tokenTap };
        stage.classList.add('panning');
        // segurar no mapa (sem o modo apontar) também pinga, estilo Pointer
        if (ev.pointerType === 'touch' && tool === 'move' && !measureOn && !drawOn && !fogOn && !tapMoveId && !tokenTap) {
          longPing = false;
          clearTimeout(longTimer);
          longTimer = setTimeout(function () {
            if (!tapStart) return;
            longPing = true; pingDrag = true; panStart = null;
            stage.classList.remove('panning');
            if (navigator.vibrate) navigator.vibrate(15);
            enviarPing(screenToWorld(tapStart.x, tapStart.y));
          }, 550);
        }
      }
      if (!musicMuted) {
        if (musicSrc && $('#music-audio').paused) $('#music-audio').play().catch(function () {});
        if (ambienceSrc && $('#ambience-audio').paused) $('#ambience-audio').play().catch(function () {});
      }
    });
    stage.addEventListener('pointerleave', function () {
      if (fogCursor) { fogCursor = null; agendarNevoa(true); }
    });
    stage.addEventListener('pointermove', function (ev) {
      if (fogOn && !fogPreview && (fogShape === 'brush' || fogShape === 'polygon')) {
        fogCursor = { point: screenToWorld(ev.clientX, ev.clientY), invert: ev.altKey };
        agendarNevoa(true);
      }
      if (fogDraft && fogDraft.kind !== 'polygon' && pointers[ev.pointerId]) {
        var coalesced = fogDraft.kind === 'brush' && ev.getCoalescedEvents ? ev.getCoalescedEvents() : [];
        coalesced.forEach(function (e) { pintarNevoa(screenToWorld(e.clientX, e.clientY), false); });
        pintarNevoa(screenToWorld(ev.clientX, ev.clientY), false);
      }
      if (pingDrag && pointers[ev.pointerId]) {
        enviarPing(screenToWorld(ev.clientX, ev.clientY));
      }
      var slop = ev.pointerType === 'touch' ? 9 : 4;
      if (tapStart && (panStart || tapStart.token) && pointers[ev.pointerId] &&
          Math.hypot(ev.clientX - tapStart.x, ev.clientY - tapStart.y) >= slop) {
        clearTimeout(longTimer);
        if(tapStart.token){try{stage.setPointerCapture(ev.pointerId);}catch(_){}}
        tapStart=null;
      }
      if (drawDraft && pointers[ev.pointerId]) {
        var dp = screenToWorld(ev.clientX, ev.clientY);
        var ultimoPonto = drawDraft.points[drawDraft.points.length - 1];
        if (Math.hypot(dp.x - ultimoPonto[0], dp.y - ultimoPonto[1]) >=
            Math.max(2, 3 / view.scale)) {
          drawDraft.points.push([Math.round(dp.x), Math.round(dp.y)]);
          renderDrawings();
        }
      }
      if (measureDraft && pointers[ev.pointerId]) {
        var fim = pontoComPreset(measureDraft, screenToWorld(ev.clientX, ev.clientY));
        measureDraft.x2 = fim.x; measureDraft.y2 = fim.y;
        renderAreas();
      }
      if (draft && tool !== 'move') { draft.hover = screenToWorld(ev.clientX, ev.clientY); drawMap(); }
      if (!pointers[ev.pointerId]) return;
      pointers[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      var pts = Object.values(pointers);
      if (pinch && pts.length === 2) {
        var d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        var r = stage.getBoundingClientRect();
        if (d > 0) zoomAt(pinch.cx - r.left, pinch.cy - r.top, d / pinch.d);
        view.x += (pts[0].x + pts[1].x) / 2 - pinch.cx;
        view.y += (pts[0].y + pts[1].y) / 2 - pinch.cy;
        pinch = { d: Math.max(1, d), cx: (pts[0].x + pts[1].x) / 2, cy: (pts[0].y + pts[1].y) / 2 };
        scheduleView();
      } else if (panStart && tool === 'move' && !measureOn && !pingOn && !drawOn && (!fogOn || fogPreview)) {
        if (!panStart.moved && Math.hypot(ev.clientX - panStart.x, ev.clientY - panStart.y) < slop) return;
        panStart.moved = true;
        view.x = panStart.vx + (ev.clientX - panStart.x);
        view.y = panStart.vy + (ev.clientY - panStart.y);
        var agoraPan = performance.now(), dtPan = agoraPan - panStart.pt;
        if (dtPan > 0) { // velocidade suavizada p/ inercia ao soltar
          panStart.velX = panStart.velX * .7 +
            ((ev.clientX - panStart.px) / dtPan) * .3;
          panStart.velY = panStart.velY * .7 +
            ((ev.clientY - panStart.py) / dtPan) * .3;
          panStart.px = ev.clientX; panStart.py = ev.clientY; panStart.pt = agoraPan;
        }
        scheduleView();
      }
    });
    function endPointer(ev) {
      if (vfxAim && vfxAim.pointer===ev.pointerId) {finalizarMiraVfx(ev);return;}
      clearTimeout(longTimer);
      if (pingDrag) {
        // Keep the final release coordinate as the trailing network sample.
        // Do not read a cancelled or lost pointer capture as a new location.
        if (pointers[ev.pointerId] && ev.type === 'pointerup') enviarPing(screenToWorld(ev.clientX,ev.clientY));
        else if (ev.type !== 'pointerup') cancelarEnviosPing();
        pingDrag = false;
        delete pointers[ev.pointerId];
        if (longPing) { longPing = false; tapStart = null; return; }
        if (!pingOn) return;
        tapStart = null;
        return;
      }
      if (fogOn && !fogPreview && pointers[ev.pointerId]) {
        delete pointers[ev.pointerId];
        if (ev.pointerType === 'touch') fogCursor = null;
        if (fogDraft && fogDraft.kind !== 'polygon') {
          if (ev.type === 'pointerup') { pintarNevoa(screenToWorld(ev.clientX, ev.clientY), false); concluirNevoa(); }
          else cancelarRascunhoNevoa();
        }
        return;
      }
      if (drawDraft && ev.type === 'pointerup') {
        delete pointers[ev.pointerId];
        concluirTraco();
        return;
      }
      if (drawDraft && ev.type === 'pointercancel') { drawDraft = null; renderDrawings(); }
      if (drawOn && drawMode === 'text' && tapStart && tapStart.texto &&
          ev.type === 'pointerup' &&
          Math.hypot(ev.clientX - tapStart.x, ev.clientY - tapStart.y) < 12) {
        var pontoTexto = tapStart.texto;
        delete pointers[ev.pointerId];
        tapStart = null;
        abrirTexto(pontoTexto);
        return;
      }
      if (measureDraft && ev.type === 'pointerup') {
        var desenho = measureDraft; measureDraft = null;
        delete pointers[ev.pointerId];
        concluirDesenho(desenho);
        return;
      }
      if (measureDraft && ev.type === 'pointercancel') measureDraft = null;
      var wasTap = tapStart && Date.now() - tapStart.t < 400 &&
        Math.hypot(ev.clientX - tapStart.x, ev.clientY - tapStart.y) < 9;
      var velocidadePan = panStart && panStart.moved && ev.pointerType === 'touch' && ev.type === 'pointerup' &&
        performance.now() - panStart.pt < 90 &&
        Math.hypot(panStart.velX, panStart.velY) > 0.25
        ? { x: panStart.velX, y: panStart.velY } : null;
      var wasMoving = !!panStart;
      delete pointers[ev.pointerId];
      if (Object.keys(pointers).length < 2) pinch = null;
      if (!Object.keys(pointers).length) {
        panStart = null; stage.classList.remove('panning');
        if (velocidadePan) { panVel = velocidadePan; deslizarPan(); }
        if (wasMoving) scheduleView();
      }
      if (wasTap && ev.type === 'pointerup' && !drawOn) {
        if (tapMoveId && tool === 'move' && !measureOn && !fogOn && !pingOn) {
          var t = currentToken(tapMoveId), p = screenToWorld(ev.clientX, ev.clientY);
          setTapMove(null);
          if (t && canMove(t)) commitTokenMove(t.id, tokenDestination(p.x,p.y,t,ev.altKey),
            {x:t.x,y:t.y}, t.name || 'token');
          return;
        }
        if (tapStart.token && currentToken(tapStart.token)) select(tapStart.token);
        else if (!stageTap(screenToWorld(ev.clientX, ev.clientY))) { select(null); selectProp(null); }
      }
      tapStart = null;
    }
    stage.addEventListener('pointerup', endPointer);
    stage.addEventListener('pointercancel', endPointer);
    stage.addEventListener('wheel', function (ev) {
      ev.preventDefault();
      pararInercia();
      var r = stage.getBoundingClientRect();
      var delta = ev.deltaMode === 1 ? ev.deltaY * 33
        : ev.deltaMode === 2 ? ev.deltaY * r.height : ev.deltaY;
      var fator = Math.exp(-Math.max(-240, Math.min(240, delta)) * 0.0016);
      zoomAt(ev.clientX - r.left, ev.clientY - r.top, fator);
    }, { passive: false });
    document.addEventListener('keydown', function (ev) {
      if (document.body.classList.contains('dados-aberto')) return;
      var alvo = ev.target;
      var digitando = alvo && (/INPUT|TEXTAREA|SELECT/.test(alvo.tagName) || alvo.isContentEditable);
      if (!digitando && (ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey &&
          String(ev.key).toLowerCase() === 'z') { // Ctrl+Z / Cmd+Z
        ev.preventDefault(); if(fogOn&&fogPreview){App.toast(fogText('Saia da prévia local para desfazer.','Exit local preview to undo.'));return;} voltar(); return;
      }
      if (!digitando && fogOn && !fogPreview && fogShape === 'brush' && (ev.key === '[' || ev.key === ']')) {
        ev.preventDefault(); ajustarPincelNevoa(fogBrush + (ev.key === '[' ? -1 : 1) * Math.max(2,Math.round(grid().size/16))); return;
      }
      if (!digitando && fogOn && !fogPreview && fogDraft && fogDraft.kind==='polygon' && ev.key==='Backspace') {
        ev.preventDefault(); fogDraft.points.pop(); if(!fogDraft.points.length)fogDraft=null;refreshFogTools();drawFog();return;
      }
      if (!digitando && fogOn && !fogPreview && !ev.ctrlKey && !ev.metaKey && !ev.altKey &&
          !ev.repeat && (ev.key.toLowerCase()==='r' || ev.key.toLowerCase()==='c')) {
        ev.preventDefault();setFog(true,ev.key.toLowerCase()==='r'?'reveal':'hide');return;
      }
      if (!digitando && ev.key === 'Enter' && fogDraft && fogDraft.kind === 'polygon' &&
          fogDraft.points.length >= 3 && !(alvo && alvo.closest && alvo.closest('button'))) {
        ev.preventDefault(); concluirNevoa(); return;
      }
      if (ev.key === 'Escape') {
        if (ev.defaultPrevented || document.querySelector('dialog[open], .fch-gaveta.aberta')) return;
        if (closeBoardTools(true)) {ev.preventDefault();return;}
        if (vfxAim) {cancelarMiraVfx();ev.preventDefault();return;}
        if (fogDraft) { cancelarRascunhoNevoa(); ev.preventDefault(); return; }
        if (cancelTokenDrag()) { ev.preventDefault(); return; }
        if (tapMoveId) { setTapMove(null); ev.preventDefault(); return; }
        if (hpOpen) { hpOpen = false; renderHpPanel(); }
        else if (conditionOpen) { conditionOpen = false; renderConditionPanel(); }
        else if (fogOn) setFog(false);
        else if (pingOn) setPing(false);
        else if (drawOn) setDraw(false);
        else if (measureOn) setMeasure(false);
        else if (draft) { draft = null; drawMap(); }
        else if (tool !== 'move') { tool = 'move'; stage.classList.remove('drawing'); }
        else openDrawer(null);
      }
    });
    window.addEventListener('blur', function () {
      cancelarMiraVfx();
      cancelTokenDrag(); clearTimeout(longTimer); pararInercia();
      cancelStageEdit();
      touchPoints={};cameraGesture=false;touchAnchor=null;
    });
    var oldStage=null;
    function resizeStage(){
      var r=stage.getBoundingClientRect();
      if(!r.width||!r.height){oldStage=null;return;}
      if(lastMasterCamera&&followMaster&&!isMaster())applyMasterCamera(lastMasterCamera);
      else if(oldStage&&mobile.matches&&Math.abs(r.width-oldStage.width)>4){
        var target={x:(oldStage.width/2-view.x)/view.scale,y:(oldStage.height/2-view.y)/view.scale};
        var scale=Math.max(.06,Math.min(3.5,view.scale*fitScale(r)/fitScale(oldStage)));
        view.scale=scale;view.x=r.width/2-target.x*scale;view.y=r.height/2-target.y*scale;applyView();
      }else{drawFog();drawLight();}
      oldStage={width:r.width,height:r.height};
    }
    if(window.ResizeObserver)new ResizeObserver(resizeStage).observe(stage);
    else window.addEventListener('resize',resizeStage);
    var keyboardFocus=null, keyboardHeight=0;
    function keyboardLayout(){
      var v=window.visualViewport,r=table.getBoundingClientRect();
      var active=document.activeElement;
      var portrait=window.matchMedia('(max-width:680px) and (orientation:portrait)').matches;
      var pane=mobile.matches&&active?.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]),textarea,[contenteditable=true]')&&active.closest('#drawer-more,#trilha-panel');
      var writing=(active&&active.closest('#chat-form'))||pane;
      var shrink=v&&writing&&Math.abs(v.scale-1)<.03&&mobile.matches?Math.max(0,r.bottom-v.offsetTop-v.height):0;
      table.classList.toggle('touch-keyboard',shrink>65);
      if(portrait&&r.width&&r.height){
        var topBar=$('#table-top').getBoundingClientRect(), nav=$('#main-nav').getBoundingClientRect();
        var visTop=v&&shrink>65?v.offsetTop:r.top;
        var visBottom=v&&shrink>65?v.offsetTop+v.height:r.bottom;
        var topLimit=Math.max(r.top,visTop,shrink>65?visTop:topBar.bottom)+4;
        var bottomLimit=Math.min(r.bottom,visBottom,shrink>65||!nav.height?visBottom:nav.top)-4;
        table.style.setProperty('--more-bottom',Math.max(0,r.bottom-bottomLimit)+'px');
        table.style.setProperty('--more-height',Math.max(0,bottomLimit-topLimit)+'px');
      }

      if(v){table.style.setProperty('--mobile-keyboard',shrink+'px');table.style.setProperty('--mobile-visual-height',v.height+'px');}
      if(!pane||shrink<=65){keyboardFocus=null;keyboardHeight=0;return;}
      if(keyboardFocus===active&&keyboardHeight===v.height)return;
      keyboardFocus=active;keyboardHeight=v.height;
      requestAnimationFrame(function(){
        if(document.activeElement!==active||keyboardFocus!==active||pane.hidden)return;
        var box=pane.getBoundingClientRect(),field=active.getBoundingClientRect();
        var head=getComputedStyle(pane.querySelector('.drawer-head') || pane).position==='sticky'?pane.querySelector('.drawer-head'):null, top=head?Math.max(box.top,head.getBoundingClientRect().bottom):box.top;
        var bottom=Math.min(box.bottom,v.height+v.offsetTop);
        if(field.bottom>bottom-10)pane.scrollTop+=Math.ceil(field.bottom-bottom+10);
        else if(field.top<top+10)pane.scrollTop-=Math.ceil(top+10-field.top);
      });
    }
    if(window.ResizeObserver){
      var hudObserver=new ResizeObserver(keyboardLayout);
      [table,$('#table-top'),$('#main-nav')].forEach(function(el){hudObserver.observe(el);});
    }else window.addEventListener('resize',keyboardLayout);
    keyboardLayout();
    if(window.visualViewport){
      ['resize','scroll'].forEach(function(name){window.visualViewport.addEventListener(name,keyboardLayout);});
      table.addEventListener('focusin',keyboardLayout);
      table.addEventListener('focusout',function(){requestAnimationFrame(keyboardLayout);});
    }
  }

  /* ================= montagem ================= */
  var renderRAF = null, ultimaMascara = null, boardKeyLocal = null;
  function render(state, reason) {
    if (!state || $('#table').hidden) limparPings();
    // Reocultar é urgente tanto em uma atualização isolada de névoa como
    // em um snapshot de reconexão. O mapa inteiro ainda pode esperar o RAF.
    if (state && !$('#table').hidden) {
      var boardKey = state.code + ':' + (state.boardEpoch || '');
      if (boardKeyLocal !== null && boardKeyLocal !== boardKey) {
        var mesmaMesa=boardKeyLocal.split(':')[0]===state.code;
        if (!mesmaMesa) closeBoardTools();
        if(mesmaMesa&&(!state.curtain||isMaster())){
          pulsoMesa(document.querySelector('.mesa-moldura'),'cena');
          cartelaMesa('cena','Cena atualizada','Montagem da mesa');
        }
        hpVisto={};
        limparPings();
        cancelTokenDrag();cancelarMiraVfx();
        propDragging = textDrag = areaDrag = null;
        selectedId = selectedPropId = selectedAreaId = tapMoveId = null;
        draft = fogDraft = drawDraft = measureDraft = ruler = presetArea = null;
        conditionOpen = hpOpen = lightOpen = npcOpen = false;
        undoStack = []; atualizarUndo();
        Object.keys(tokenEls).forEach(function (k) { tokenEls[k]._anim = tokenEls[k]._pos = null; });
        if (fogOn) setFog(false);
      }
      boardKeyLocal = boardKey;
      if (state.curtain && !isMaster()) limparPings();
      if (isMaster()) { restaurarFilaNevoa(); nevoaConfirmada(); }
      var mascara = [state.code, state.fog, state.map, state.curtain, state.walls, state.doors, state.vision, state.visionShared, state.tokens, state.members];
      if (reason === 'fog' || !ultimaMascara || mascara.some(function (value, i) { return value !== ultimaMascara[i]; })) {
        if (fogOn) refreshFogTools();
        drawFog();
        ultimaMascara = mascara;
      }
    }
    if (window.FrontiersPoderes) window.FrontiersPoderes.stateChanged(state, reason);
    if (reason === 'fog' || renderRAF) return;
    renderRAF = requestAnimationFrame(function () {
      renderRAF = null; renderNow();
    });
  }
  var critVistos = new Set(), critMesa = null, critAtivo = false, critPendente=new Map();
  function checarCriticos() {
    var rolls=S().rolls||[],room=App.roomCode(),active=pluginOn('crit');
    if(critMesa!==room||!critAtivo||!active){
      critMesa=room;critAtivo=active;critPendente.clear();critVistos=new Set(rolls.map(function(r){return r.id;}));
      return;
    }
    var last=null;
    rolls.forEach(function(r){
      if(critVistos.has(r.id))return;
      critVistos.add(r.id);
      if(r.crit==='critico'||r.crit==='falha')last=r;
    });
    while(critVistos.size>2048)critVistos.delete(critVistos.values().next().value);
    if(!last)return;
    if(window.Dados?.isAnimating?.(last.id)){
      critPendente.set(last.id,last);
      if(critPendente.size>12)critPendente.delete(critPendente.keys().next().value);
    }else medalhaCritica(last);
  }
  function medalhaCritica(last){
    if(!last||document.hidden||document.body.classList.contains('live-mode')||$('#table').hidden||!pluginOn('crit'))return;
    var layer=$('#float-layer');if(!layer)return;
    var anterior=layer.querySelector('.mesa-medalha');if(anterior)anterior.remove();
    var el=document.createElement('div'),bom=last.crit==='critico';
    el.className='crit-banner mesa-medalha crit-'+last.crit;
    var sigilo=document.createElement('span');sigilo.className='mesa-medalha-dado';sigilo.textContent=bom?'20':'1';
    var copy=document.createElement('span');copy.className='mesa-medalha-copy';
    var label=document.createElement('small');label.textContent='D20 NATURAL';
    var title=document.createElement('b');title.textContent=bom?'Crítico!':'Falha crítica';
    var actor=document.createElement('span');actor.textContent=last.authorName||'Rolagem confirmada';
    copy.append(label,title,actor);el.append(sigilo,copy);
    if(mesaTemAnimacao())mesaFaiscas(el,bom?'ouro':'dano',8);
    layer.appendChild(el);
    setTimeout(function(){el.remove();},mesaTemAnimacao()?2700:1750);
  }
  function renderNow() {
    if ($('#table').hidden) return;
    checarCriticos();
    renderCompass();
    ensureMapImage();
    renderTop();
    drawMap();
    renderEmptyMap();
    renderTokens();
    renderVfxPins();
    syncVfxPinOptions();
    renderProps();
    renderAreas();
    renderDrawings();
    renderDoors();
    renderChat();
    renderCombatBar();
    renderAtalhos();
    $('#quick-token').hidden = isSpectator();
    $('#quick-fx').hidden = true;
    renderIniCall();
    renderGroupCall();
    renderTurnTimer();
    renderClocks();
    renderCalendar();
    var fogBtn = $('#fog-btn'); if (fogBtn) fogBtn.hidden = !isMaster();
    if (!isMaster() && fogOn) setFog(false);
    else if (fogOn) refreshFogTools();
    renderHandouts();
    renderSecrets();
    renderMusic();
    setWeather(normWeather(S().weather));
    drawFog();
    drawLight();
    if (!fitted && (!mapImgSrc || mapImg) && (S().map || S().tokens)) { fitted = true; fitView(true); }
    if (!$('#drawer-more').hidden) {buildHub(false);syncVfxPinList();}
    if (!$('#drawer-initiative').hidden) renderInitiative(false);
    else { var ini = iniData();
      $('#ini-round').textContent = ini.entries.length ? '· Rodada ' + ini.round : ''; }
    if (selectedId) select(selectedId);
  }

  function mount() {
    if (mounted) { render(); return; }
    mounted = true;
    sizeWorld(world.w, world.h);
    ligarAtalhos();
    if (window.FrontiersPoderes) window.FrontiersPoderes.bind({
      state: S, me: me, master: isMaster, spectator: isSpectator, enabled: function () { return pluginOn('vfx'); },
      active: function () { return !$('#table').hidden; },
      selected: function () { return currentToken(selectedId); }, token: currentToken, position: posExibida,
      grid: function () { return grid().size; }, camera: function () { return view; },
      world: function () { return world; }, screenToWorld: screenToWorld, center: centerWorld,
      vision: visionOn, presetFog: function () { return fogPreview; },
      cancelLegacy: cancelarMiraVfx, closeDrawers: function () { openDrawer(null); },
      openLegacy: function () { $('#quick-fx').click(); },
      canHotbar: function () { return pluginOn('abilities') && !!hotbarKey; },
      pin: function (slot, id) {
        if (!hotbarKey || !pluginOn('abilities') || slot < 0 || slot >= hotbarCount) return false;
        hotbarSlots[slot] = 'poder:' + id;
        try { localStorage.setItem(hotbarKey, JSON.stringify(hotbarSlots)); } catch (_) {}
        renderAtalhos(); return true;
      }, refreshHotbar: renderAtalhos
    });

    ['chat', 'more', 'initiative'].forEach(function (name) { drawerControl('#nav-' + name, name, null); });
    drawerControl('#combat-bar', 'initiative', null);

    wireNavButton($('#nav-map'), function () {
      openDrawer(null);
      if (drawOn || fogOn || pingOn || measureOn || tool !== 'move') {
        if (drawOn) setDraw(false);
        if (fogOn) setFog(false);
        if (pingOn) setPing(false);
        if (measureOn) setMeasure(false);
        tool = 'move'; draft = null;
        $('#stage').classList.remove('drawing'); drawMap();
        App.toast('Mover tokens: arraste um token no mapa.');
      } else if (!window.matchMedia('(max-width:680px), (pointer:coarse) and (max-height:520px)').matches) fitView();
    });
    wireNavButton($('#nav-sheet'), function () { openSheet(selectedId || undefined); });
    wireNavButton($('#nav-dice'), openDice);
    wireNavButton($('#nav-initiative'), function (ev) { toggleDrawer('initiative', ev); });
    on('ini-call-roll', 'click', function () {
      var room=App.roomCode(), member=App.memberId();
      var mod = Math.max(-99, Math.min(99, +($('#ini-call-mod') || {}).value || 0));
      App.act('initiative.rollMine', { modifier: mod }, 'Não consegui rolar a iniciativa.')
        .then(function (r) {
          if (room !== App.roomCode() || member !== App.memberId()) return;
          App.toast('⚔ Iniciativa rolada!');
          if (openedDrawer !== 'initiative') openDrawer('initiative');
          mostrarOrdemIniciativa(r,room,member);
        })
        .catch(function () {});
    });
    on('grp-call-roll', 'click', function () {
      var mod = Math.max(-99, Math.min(99, +($('#grp-call-mod') || {}).value || 0));
      var gr = groupData();
      App.act('groupRoll.rollMine', { modifier: mod }, 'Não consegui rolar o teste.')
        .then(function () {
          App.toast('🎲 ' + (gr && gr.call ? gr.call.label : 'Teste') + ' rolado!');
          toggleDrawer('initiative');
        }).catch(function () {});
    });
    fogPanelBuild();
    wireNavButton($('#fog-btn'), function () {
      cancelarMiraVfx();
      if (!fogOn && openedDrawer) openDrawer(null);
      setFog(!fogOn);
    });
    wireNavButton($('#vfx-aim-cancel'),cancelarMiraVfx);
    $$('[data-fog-mode]').forEach(function (b) {
      wireNavButton(b, function () { setFog(true, b.getAttribute('data-fog-mode')); });
    });
    $('#fog-size').addEventListener('input', function (ev) { ajustarPincelNevoa(+ev.target.value); });
    $('#fog-opacity').value = fogOpacity;
    $('#fog-opacity').addEventListener('input', function (ev) {
      fogOpacity = +ev.target.value;
      try { localStorage.setItem('fvtt:fog-opacity', fogOpacity); } catch (_) {}
      drawFog();
    });
    window.addEventListener('online', function () {
      clearTimeout(fogRetry); fogRetry = null; enviarFilaNevoa();
    });
    $('#fog-shape').addEventListener('change', function (ev) {
      if (ev.target.value === 'brush' && fogPrepareName) {
        cancelarPreparoNevoa(); App.toast('Preparação cancelada. Pincel livre ativo.');
      }
      mudarFormaNevoa(ev.target.value);
    });
    wireNavButton($('#fog-regions-btn'), function () {
      if (!isMaster() || fogPreview) return;
      var panel = $('#fog-regions'); panel.hidden = !panel.hidden;
      $('#fog-regions-btn').setAttribute('aria-expanded', String(!panel.hidden));
      refreshFogTools();
    });
    $('#fog-region-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (!isMaster() || fogPreview || fogRegionBusy || fogSaving || fogTogglePending || undoing || fogQueue.length) return;
      var name = $('#fog-region-name').value.trim();
      if (!name) { $('#fog-region-name').focus(); return; }
      fogReshape = null; fogPrepareName = name;
      mudarFormaNevoa(fogShape === 'brush' ? 'rect' : fogShape);
    });
    $('#fog-region-cancel').addEventListener('click', function () { cancelarPreparoNevoa(); cancelarRascunhoNevoa(); });
    $('#fog-region-list').addEventListener('click', function (ev) {
      var button = ev.target.closest('[data-region-action]'); if (!button) return;
      var id = button.dataset.regionId, action = button.dataset.regionAction;
      if (action === 'reveal' || action === 'hide') atuarRegiaoNevoa('toggle', { id: id, reveal: action === 'reveal' });
      else if (action === 'reshape') {
        if (!isMaster() || fogPreview || fogRegionBusy || fogSaving || fogTogglePending || undoing || fogQueue.length) return;
        var area = (nevoaManual().regions || []).find(function (r) { return r.id === id; });
        if (!area) return;
        fogReshape = Object.assign({mode:modoRegiaoNevoa(id)}, area);
        fogPrepareName = area.name; mudarFormaNevoa(area.kind);
      } else if (action === 'rename') {
        var region = (nevoaManual().regions || []).find(function (r) { return r.id === id; });
        var name = region && prompt('Novo nome da região', region.name);
        if (name && name.trim() && name.trim() !== region.name) atuarRegiaoNevoa('rename', { id: id, name: name.trim() });
      } else if (action === 'remove' && confirm('Excluir esta região e retirar seu recorte atual?')) atuarRegiaoNevoa('remove', { id: id });
    });
    wireNavButton($('#fog-finish'), concluirNevoa);
    wireNavButton($('#fog-preview'), function () {
      if (!isMaster()) return;
      fogPreview = !fogPreview; fogDraft = null; cancelarPreparoNevoa(); setFog(true);
    });
    on('fog-sight-viewer', 'change', function (ev) {
      if (!isMaster() || !fogPreview) return;
      sightPreviewOwner = ev.target.value || null; drawFog();
    });
    wireNavButton($('#fog-toggle'), function () {
      if (!isMaster() || fogPreview || fogSaving || fogTogglePending || undoing || fogRegionBusy || fogQueue.length) return;
      var desired = !nevoaManual().on;
      if (!desired && !confirm(fogText('Pausar a névoa manual para todos? As áreas cobertas poderão ficar visíveis. Os recortes serão guardados.',
        'Pause manual fog for everyone? Covered areas may become visible. Revealed areas will be kept.'))) return;
      fogTogglePending = true;
      cancelarRascunhoNevoa();
      App.act('fog.set', { on: desired, sceneKey: S().fogScene }, 'Não consegui mexer na névoa.')
        .then(function () { App.toast(UI(desired ? 'Névoa ligada.' : 'Névoa desligada.')); })
        .catch(function () {})
        .finally(function () { fogTogglePending = false; refreshFogTools(); });
    });
    wireNavButton($('#fog-clear'), function () {
      if (!isMaster() || fogPreview || fogSaving || fogTogglePending || undoing || fogRegionBusy || fogQueue.length) return;
      if (!confirm(fogText('Limpar os recortes e desligar a névoa para todos? Isso revela áreas antes cobertas. As regiões preparadas serão mantidas.',
        'Clear the revealed areas and turn fog off for everyone? Previously covered areas will be exposed. Prepared regions will be kept.'))) return;
      fogTogglePending=true; cancelarRascunhoNevoa();
      App.act('fog.clear', { sceneKey: S().fogScene }, 'Não consegui apagar a névoa.').then(function(){
        // Cleared strokes no longer exist. Do not leave an apparent undo
        // that the server considers a successful no-op.
        undoStack=undoStack.filter(function(item){return item.grupo!=='fog';});atualizarUndo();
      }).catch(function () {}).finally(function(){fogTogglePending=false;refreshFogTools();});
    });
    wireNavButton($('#fog-close'), function () { setFog(false); });
    wireNavButton($('#nav-chat'), function (ev) { toggleDrawer('chat', ev); });
    wireNavButton($('#nav-more'), function (ev) {
      window.FrontiersMais?.reset();
      hubRole = 'player';
      hubSearch = ''; hubGroup = window.FrontiersMais ? '' : (isMaster() ? 'Cena' : 'Personagens'); toggleDrawer('more', ev);
    });
    document.addEventListener('keydown', function (ev) {
      if (!ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.repeat ||
          $('#table').hidden || document.querySelector('dialog[open]') ||
          document.body.classList.contains('dados-aberto') ||
          ev.target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable=false])')) return;
      var localKeys=window.FrontiersDesk?.shortcut;
      var id = localKeys ? localKeys(ev.code) : {Digit1:'map',Digit2:'sheet',Digit3:'dice',Digit4:'initiative',Digit5:'chat',Digit6:'more'}[ev.code];
      var b = id && $('#nav-' + id);
      if (!b || !b.getClientRects().length || b.disabled) return;
      ev.preventDefault(); b.click();
    });
    window.addEventListener('frontiers:language', function () {
      if (!App.state()) return;
      renderTop(); renderConditionPanel(); refreshFogTools(); renderEmptyMap();
      chatSig = ""; renderChat();
      var clueBadge = $('#handout-pop-body .clue-kind');
      var article = clueBadge && clueBadge.closest('.clue-card');
      var key = article && Object.keys(CLUE_KINDS).find(function (k) { return article.classList.contains('clue-' + k); });
      if (key) clueBadge.textContent = UI(CLUE_KINDS[key]);
      combatMarkup = null; renderCombatBar();
      hotbarOptionsSignature = null; renderAtalhos();
      if (!$('#drawer-more').hidden) buildHub(true);
      if (!$('#drawer-initiative').hidden) renderInitiative(true);
    });
    on('hub-role-player', 'click', function () { hubSwitch('player'); });
    on('hub-role-master', 'click', function () { hubSwitch('master'); });
    on('nav-plugins', 'click', function () {
      if (!isMaster()) { App.toast('Só o mestre pode configurar os plugins desta mesa.'); return; }
      hubSearch = '';
      hubRole = 'master';
      hubGroup = 'Configurações';
      buildHub(true);
      var heading = $('#hub-plugins-heading');
      if (heading) {
        pulsoMesa($('#drawer-more'),'plugins');
        $('#more-scroll').scrollTop = 0;
        if (window.matchMedia('(max-width:680px) and (orientation:portrait)').matches) heading.scrollIntoView({ block: 'start' });
        heading.focus({ preventScroll: true });
      }
    });
    $$('[data-close-drawer]').forEach(function (b) {
      b.addEventListener('click', function () { openDrawer(null); });
    });
    $('#fit-world').addEventListener('click', fitView);
    $('#quick-fx').addEventListener('click', function () {
      hubSearch = '';
      hubRole = 'player';
      hubGroup = 'Efeitos';
      openDrawer('more');
      $('#more-scroll').scrollTop = 0;
    });
    $('#zoom-in').addEventListener('click', function () {
      var r = $('#stage').getBoundingClientRect(); zoomAt(r.width / 2, r.height / 2, 1.3);
    });
    $('#zoom-out').addEventListener('click', function () {
      var r = $('#stage').getBoundingClientRect(); zoomAt(r.width / 2, r.height / 2, 0.77);
    });
    $('#room-chip').addEventListener('click', function () { shareRoomLink(false); });
    $('#table-audio-enable').addEventListener('click', function () {
      // A trusted click is local to each browser. Don't modify room playback or volume.
      musicMuted = false; syncMute();
      if (musicSrc) $('#music-audio').play().catch(function () {});
      if (ambienceSrc) $('#ambience-audio').play().catch(function () {});
      document.dispatchEvent(new Event('frontiers:audio-enable'));
      if (window.FrontiersPoderesSom) window.FrontiersPoderesSom.unlock();
      // The YouTube iframe can still require its own gesture; the visible player provides it.
      App.toast(UI('Áudio local solicitado. Se o YouTube bloquear, aperte Tocar no player.'));
    });
    $('#music-mute').addEventListener('click', function () {
      musicMuted = !musicMuted; syncMute();
      if (!musicMuted) {
        if (musicSrc && $('#music-audio').paused) $('#music-audio').play().catch(function () {});
        if (ambienceSrc && $('#ambience-audio').paused) $('#ambience-audio').play().catch(function () {});
      }
    });
    $('#handout-pop-close').addEventListener('click', function () { $('#handout-pop').hidden = true; });
    $('#secret-pop-close').addEventListener('click', function () { $('#secret-pop').hidden = true; });

    $('#chat-to').addEventListener('change', function (ev) {
      chatTo = ev.target.value || '';
      syncChatTo();
      $('#chat-input').focus();
    });
    // Tocar num sussurro já deixa o outro lado selecionado p/ responder.
    function responderSussurro(el) {
      var id = el && el.getAttribute('data-whisper-to');
      if (!id || id === me().id) return;
      chatTo = id; syncChatTo();
      $('#chat-input').focus();
    }
    $('#chat-log').addEventListener('click', function (ev) {
      responderSussurro(ev.target.closest ? ev.target.closest('[data-whisper-to]') : null);
    });
    $('#chat-log').addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      var el = ev.target.closest ? ev.target.closest('[data-whisper-to]') : null;
      if (el) { ev.preventDefault(); responderSussurro(el); }
    });
    var ultimoDigitando = 0;
    $('#chat-input').addEventListener('input', function () {
      if (!pluginOn('presence')) return;
      var agora = Date.now();
      if (agora - ultimoDigitando < 2000) return;
      ultimoDigitando = agora;
      App.api('presence.typing', chatTo ? { toId: chatTo } : {}).catch(function () {});
    });
    var failedChatBox = document.createElement('div');
    failedChatBox.id = 'chat-retry'; failedChatBox.hidden = true;
    failedChatBox.setAttribute('role','region');
    failedChatBox.setAttribute('aria-label',chatLabel('Envios pendentes','Pending messages'));
    $('#chat-form').before(failedChatBox);
    $('#chat-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var input = $('#chat-input'), text = input.value.trim();
      if (!text) return;
      var seat = accountForChatSeat();
      if (!chatDestinationAvailable(chatTo)) {
        App.toast(chatLabel('Esse destinatário não está disponível. A mensagem não foi enviada.',
          'That recipient is unavailable. The message was not sent.'));
        return;
      }
      var payload = chatTo ? { text: text, toId: chatTo } : { text: text };
      var entry = { id: crypto.randomUUID?.() || ('chat-'+Date.now()+'-'+Math.random().toString(36).slice(2)),
        seat:seat, payload:payload, toName:chatTo ? memberName(chatTo) : '' };
      input.value = '';
      void sendChatEntry(entry);
    });

    // ferramentas do token selecionado
    function resizeToken(factor) {
      var t = currentToken(selectedId); if (!t) return;
      var antes = snapshotToken(t);
      var size = Math.max(20, Math.min(600, Math.round(tokenSize(t) * factor)));
      App.act('token.move', { id: t.id, tokenId: t.id, x: t.x, y: t.y, size: size },
        'Não consegui redimensionar.').then(function () {
          registrarDesfazer('redimensionar ' + (antes.name || 'token'), function () {
            return App.api('token.move', { id: antes.id, tokenId: antes.id,
              x: antes.x, y: antes.y, size: antes.size });
          });
        }).catch(function () {});
    }
    $('#tt-bigger').addEventListener('click', function () { resizeToken(1.25); });
    $('#tt-smaller').addEventListener('click', function () { resizeToken(0.8); });
    $('#tt-layer').addEventListener('click', function () {
      var t = currentToken(selectedId); if (!t) return;
      var antes = snapshotToken(t);
      var next = t.layer === 'secret' || t.layer === 'secreta' ? 'tokens' : 'secret';
      App.act('token.move', { id: t.id, tokenId: t.id, x: t.x, y: t.y, layer: next },
        'Não consegui trocar a camada.').then(function () {
        registrarDesfazer('trocar camada de ' + (antes.name || 'token'), function () {
          return App.api('token.move', { id: antes.id, tokenId: antes.id,
            x: antes.x, y: antes.y, layer: antes.layer });
        });
        App.toast(next === 'secret' ? 'Token escondido na camada secreta.' : 'Token visível pra mesa.');
      }).catch(function () {});
    });
    $('#tt-remove').addEventListener('click', function () {
      var t = currentToken(selectedId); if (!t) return;
      if (!confirm('Remover o token ' + (t.name || '') + ' do mapa?')) return;
      var copia = snapshotToken(t);
      App.act('token.remove', { id: t.id, tokenId: t.id }, 'Não consegui remover.')
        .then(function () {
          registrarDesfazer('remover ' + (copia.name || 'token'), function () {
            return App.api('token.add', copia);
          });
          select(null);
        }).catch(function () {});
    });
    $('#tt-hp-direct').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var token = currentToken(selectedId), input = $('#tt-hp-direct-input');
      if (!token || !canHp(token) || !hpOf(token) || input.disabled) return;
      var raw = input.value.trim().replace(/^−/, '-');
      if (!/^[+-][1-9]\d{0,3}$/.test(raw)) {
        App.toast(UI('Digite +10 para curar ou -5 para causar dano.')); input.focus(); return;
      }
      var delta = Number(raw), id = token.id, submit = this.querySelector('button');
      input.disabled = submit.disabled = true;
      ajustarVida({ delta: delta }, delta > 0 ? 'curar' : 'aplicar dano').then(function (r) {
        input.disabled = submit.disabled = false;
        if (selectedId !== id) return;
        if (r && r.hp) {
          input.value = '';
          $('#tt-hp-direct-current').textContent = r.hp.current + '/' + r.hp.max;
          App.toast('PV: ' + r.hp.current + '/' + r.hp.max);
        }
      });
    });
    $('#tt-aura').addEventListener('click', function () {
      var t = currentToken(selectedId), button = this;
      if (!t || !isMaster() || !pluginOn('vfx')) return;
      button.disabled = true;
      fixarVfx('luz-3', {tokenId:t.id}, {layout:'aura',tint:'violeta',scale:1}, {seconds:60,private:false,lifetime:null})
        .finally(function(){ button.disabled = false; });
    });
    $('#tt-conditions').addEventListener('click', function () {
      conditionOpen = !conditionOpen;
      if (conditionOpen) {
        hpOpen = false; renderHpPanel();
        lightOpen = false; renderLightPanel();
        npcOpen = false; renderNpcPanel();
      }
      renderConditionPanel();
    });
    $('#tt-hp').addEventListener('click', function () {
      hpOpen = !hpOpen;
      if (hpOpen) {
        conditionOpen = false; renderConditionPanel();
        lightOpen = false; renderLightPanel();
      }
      renderHpPanel();
    });
    $('#tt-npc').addEventListener('click', function () {
      npcOpen = !npcOpen;
      if (npcOpen) {
        conditionOpen = false; renderConditionPanel();
        hpOpen = false; renderHpPanel();
        lightOpen = false; renderLightPanel();
      }
      renderNpcPanel();
    });
    $('#tt-light').addEventListener('click', function () {
      lightOpen = !lightOpen;
      if (lightOpen) {
        conditionOpen = false; renderConditionPanel();
        hpOpen = false; renderHpPanel();
      }
      renderLightPanel();
    });
    $('#tt-close').addEventListener('click', function () { select(null); });

    setInterval(renderTurnTimer, 500); // contagem discreta, sem redesenhar a gaveta
    wireStage();
    wireBoardTools();
    paintLiteTable();
    on('table-lite','click',function(){
      try {localStorage.setItem('fvtt:table-lite',liteTable?'0':'1');}catch(e){}
      setLiteTable(!liteTable);
    });
    window.addEventListener('storage',function(e){
      if(e.key==='fvtt:table-lite'||e.key===null)setLiteTable(e.newValue==='1');
    });
    wireMeasure();
    wirePing();
    wireDraw();
    wireQuickReactions();
    wireVfxEvents();
    window.addEventListener('frontiers:effect', function (ev) { mostrarEfeito(ev.detail || {}); });
    window.addEventListener('frontiers:npctalk', function (ev) { mostrarFalaNpc(ev.detail || {}); });
    window.addEventListener('frontiers:typing', function (ev) { mostrarDigitando(ev.detail || {}); });
    wireProps();
    atualizarUndo();
    window.addEventListener('fvtt:roll-revealed',function(ev){
      chatSig='';renderChat();
      var id=ev.detail?.id,pendente=critPendente.get(id);
      if(!pendente)return;
      critPendente.delete(id);
      if(critMesa===App.roomCode()&&(S().rolls||[]).some(function(r){return r.id===id&&r.crit===pendente.crit;}))
        medalhaCritica(pendente);
    });
    App.onState(render);
    var sairLive = function () {
      document.body.classList.remove('live-mode');
      $('#live-exit').hidden = true;
    };
    wireTouchControl($('#live-exit'),function(){sairLive();var b=$('#touch-clean');if(b.getClientRects().length)b.focus({preventScroll:true});});
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !ev.defaultPrevented && !document.querySelector('dialog:modal') &&
          document.body.classList.contains('live-mode')) sairLive();
    });
    $('#combat-bar').addEventListener('click', function (ev) { toggleDrawer('initiative', ev); });
    $('#empty-grid').addEventListener('click', async function (ev) {
      var btn = ev.currentTarget;
      if (!isMaster() || btn.disabled) return;
      btn.disabled = true;
      try {
        await sendMap({ blank: true, grid: { visible: true } });
        renderEmptyMap();
        App.toast('Grade vazia pronta para todos na mesa.');
      } catch (e) {} finally { btn.disabled = false; }
    });
    function abrirNovoToken() {
      if (isSpectator()) return;
      hubRole = isMaster() ? 'master' : 'player';
      hubGroup = 'Personagens'; hubSearch = '';
      openDrawer('more');
      var input = $('#hub-token-name');
      if (input) input.focus();
    }
    on('empty-token', 'click', abrirNovoToken);
    on('quick-token', 'click', abrirNovoToken);
    window.addEventListener('fvtt:camera', function (ev) {
      if (isMaster()) return;
      var cam = ev.detail && ev.detail.camera; if (!cam) return;
      lastMasterCamera = cam;
      applyMasterCamera(cam);
    });
    if (App.onAccount) App.onAccount(function () {
      if (!$('#drawer-more').hidden) buildHub(true);
    });
    render();
  }

  window.Mesa = { mount: mount, fit: fitView, atlasCloseDrawers:function(){openDrawer(null);}, placement:function(){
    var point = centerWorld();
    return {x:point.x,y:point.y,maxX:world.w,maxY:world.h};
  } };
})();
