/* Frontiers VTT — núcleo: rotas, sessão, API, SSE, home.
   window.App = {api(action,payload), state(), me(), onState(fn), toast(msg)} p/ ficha/dados/mesa. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var state = null;            // último estado filtrado vindo do servidor
  var gateInvite=null;
  var session = null;          // {code, memberId, hostKey, name}
  var listeners = [];
  var connClass = 'pending';
  var es = null, esRetry = 0, esTimer = null;
  var toastTimer = null, loadingTimer, presenceTimer;
  var T = window.FrontiersIdioma.t;
  var account = null;          // conta opcional da biblioteca (null = sem login)
  var accountLoaded = false;
  var accountListeners = [];
  var accountToken = null;
  try { accountToken = localStorage.getItem('fvtt:account-token'); } catch (e) {}

  /* ---------- util ---------- */
  function toast(msg) {
    var el = $('#toast'); if (!el) return;
    el.textContent = T(msg); el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 3400);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid() {
    return (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
      : 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  async function fetchJSON(url, opts) {
    var res = await fetch(url, Object.assign({ headers: { 'Content-Type': 'application/json' } }, opts || {}));
    var data = null;
    try { data = await res.json(); } catch (e) { /* sem corpo */ }
    if (!res.ok) {
      var err = new Error((data && (data.error || data.message)) || ('Erro ' + res.status));
      err.status = res.status; err.data = data; throw err;
    }
    return data;
  }
  function copyText(text, okMsg) {
    function done() { toast(okMsg || 'Copiado!'); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast(text); }
      ta.remove();
    }
  }

  /* ---------- sessão (só neste aparelho; papel quem confirma é o servidor) ---------- */
  function saveSession() {
    if (!session) return;
    try {
      localStorage.setItem('fvtt:' + session.code, JSON.stringify(session));
      if (session.name) localStorage.setItem('fvtt:name', session.name);
    } catch (e) {}
  }
  function loadSession(code) {
    try { return JSON.parse(localStorage.getItem('fvtt:' + code) || 'null'); } catch (e) { return null; }
  }
  function savedName() { try { return localStorage.getItem('fvtt:name') || ''; } catch (e) { return ''; } }

  /* ---------- estado ---------- */
  function setState(next, source) {
    if (!next || typeof next !== 'object') return;
    if (next.state && typeof next.state === 'object' && next.state.code) next = next.state;
    if (!session || next.code !== session.code || !next.you || next.you.memberId !== session.memberId) return;
    var loading = document.getElementById('table-loading');
    clearTimeout(loadingTimer); if (loading) loading.hidden = true;
    if (state && next.revision != null && state.revision != null && next.revision < state.revision) return;
    if(session.role!==next.you.role){
      session.role=next.you.role;
      if(next.you.role!=='mestre')session.hostKey=null;
      saveSession();
    }
    state = next;
    if (source === 'resume' || source === 'fetch' || source === 'sse') {
      try { localStorage.setItem('fvtt:last-table', next.code); } catch (e) {}
    }
    listeners.slice().forEach(function (fn) { try { fn(state, source); } catch (e) { console.error(e); } });
  }
  function me() {
    if (state && state.you) return { id: state.you.memberId, role: state.you.role, name: state.you.name };
    if (state && state.me) return state.me;
    if (session) return { id: session.memberId, role: session.role || 'player', name: session.name };
    return null;
  }
  function isMaster() { var m = me(); return !!m && ['mestre', 'master', 'host', 'gm'].indexOf(m.role) >= 0; }

  /* ---------- API de ações ---------- */
  async function api(type, payload, opts) {
    if (!session || !session.code || !session.memberId) throw new Error('Você ainda não entrou numa sala.');
    var importando = type === 'campaign.import';
    // Only confirm writes with the server's persisted revision. Never replay
    // an unconfirmed action automatically: it might already have succeeded.
    var receiptSession = session;
    var trackSave = /^(?:map|walls|door|vision|fog|scene|atlas|sheet|token|initiative|journal|calendar|handout|secret|clock|combat|bestiary|macro|ability|trilha)\.|^(?:chat|roll|campaign\.import|master\.(?:recap\.save|session\.plan|clue\.share))$/.test(type);
    function receipt(phase) {
      if (trackSave && receiptSession === session)
        window.dispatchEvent(new CustomEvent('frontiers:save-status',{
          detail:{phase:phase,code:receiptSession.code,member:receiptSession.memberId,at:Date.now()}
        }));
    }
    receipt('start');
    try {
      var result = await fetchJSON('/api/rooms/' + encodeURIComponent(session.code) + '/action' + (importando ? '?backup=1' : ''), {
      method: 'POST',
      headers: Object.assign({'Content-Type':'application/json'},accountToken?{Authorization:'Bearer '+accountToken}:{},
        importando ? {'X-Frontiers-Member':session.memberId} : {}),
      signal: opts && opts.signal,
      body: JSON.stringify({ memberId: session.memberId, type: type, payload: payload || {}, clientId: type === 'chat' && opts?.clientId ? opts.clientId : uid(),
        boardEpoch: state && state.code === session.code ? state.boardEpoch || null : null })
      });
      receipt(result?.ok && Number.isInteger(result.revision) ? 'saved' : 'end');
      return result;
    } catch (e) {
      receipt(!e.status || e.status >= 500 ? 'unconfirmed' : 'end');
      throw e;
    }
  }
  function act(type, payload, errMsg) { // api com toast de erro, p/ UI
    return api(type, payload).catch(function (e) {
      toast(errMsg || e.message || 'Não deu certo. Tenta de novo.');
      throw e;
    });
  }

  /* ---------- conta opcional (biblioteca) ----------
     Nunca é barreira: entrar na mesa continua só com nome. A conta só guarda
     tokens/mapas/músicas/pistas/props para reusar entre mesas. */
  function avisarConta() {
    accountListeners.slice().forEach(function (fn) {
      try { fn(account); } catch (e) {}
    });
  }
  async function accountFetch(path, opts) {
    var headers = { 'Content-Type': 'application/json' };
    if (accountToken) headers.Authorization = 'Bearer ' + accountToken;
    return fetchJSON(path, Object.assign({ headers: headers }, opts || {}));
  }
  async function getProfile(suffix, method, data) {
    return accountFetch('/api/account/profile'+(suffix||''),{method:method||'GET',...(data?{body:JSON.stringify(data)}:{})});
  }
  function socialLogin(suffix, data) {
    return accountFetch('/api/account/oauth'+(suffix||''),{method:data?'POST':'GET',...(data?{body:JSON.stringify(data)}:{})});
  }
  async function resumeProfileRoom(code) {
    const result=await getProfile('/rooms/'+encodeURIComponent(code)+'/resume','POST',{});
    disconnectEvents();state=null;
    session={code:result.code,memberId:result.memberId,name:result.name,role:result.role};
    saveSession();
    if(location.pathname!=='/sala/'+result.code)history.pushState(null,'','/sala/'+result.code);
    await enterTable();
  }
  function guardarSessaoConta(data) {
    accountToken = null; // current sessions use the HttpOnly cookie
    account = data.account || null;
    accountLoaded = true;
    try {
      if (accountToken) localStorage.setItem('fvtt:account-token', accountToken);
      else localStorage.removeItem('fvtt:account-token');
    } catch (e) {}
    avisarConta();
    return account;
  }
  async function loadAccount() {

    try {
      var data = await accountFetch('/api/account/me');
      account = data.account || null;
    } catch (e) {
      account = null; accountToken = null;
      try { localStorage.removeItem('fvtt:account-token'); } catch (err) {}
    }
    accountLoaded = true;
    avisarConta();
    return account;
  }
  async function registerAccount(username, password, displayName) {
    var data = await accountFetch('/api/account/register', {
      method: 'POST', body: JSON.stringify({ username: username, password: password, displayName: displayName })
    });
    return guardarSessaoConta(data);
  }
  async function loginAccount(username, password) {
    var data = await accountFetch('/api/account/login', {
      method: 'POST', body: JSON.stringify({ username: username, password: password })
    });
    return guardarSessaoConta(data);
  }
  async function logoutAccount() {
    await accountFetch('/api/account/logout', { method: 'POST', body: '{}' });
    account = null; accountToken = null; accountLoaded = true;
    try { localStorage.removeItem('fvtt:account-token'); } catch (e) {}
    avisarConta();
  }
  async function saveToLibrary(kind, name, data) {
    var res = await accountFetch('/api/account/library', {
      method: 'POST', body: JSON.stringify({ kind: kind, name: name, data: data })
    });
    if (account && res.item) {
      account = Object.assign({}, account, {
        library: (account.library || []).concat([res.item]) });
      avisarConta();
    }
    return res.item;
  }
  async function removeFromLibrary(id) {
    await accountFetch('/api/account/library/' + encodeURIComponent(id),
      { method: 'DELETE' });
    if (account) {
      account = Object.assign({}, account, {
        library: (account.library || []).filter(function (i) { return i.id !== id; }) });
      avisarConta();
    }
  }

  /* ---------- SSE ---------- */
  function setConn(cls) {
    connClass = cls;
    var d = $('#conn-dot'), btn = $('#sync-room');
    if (d) d.className = cls;
    var label = cls === 'on' ? 'Online' : cls === 'off' ? 'Reconectando' : 'Sincronizando';
    var count = $('#table-online-count');
    if (count) count.toggleAttribute('data-uncertain', cls !== 'on');
    if (btn) {
      btn.title = T(label) + ' · ' + T('Sincronizar agora');
      btn.setAttribute('aria-label', btn.title);
      $('#sync-label').textContent = T(label);
    }
  }

  // Campos explicitamente permitidos. O diário já vem filtrado por pessoa.
  function updateFields(name, data) {
    if (!state || !data || data.revision < state.revision) return;
    var patch = {};
    switch (name) {
      case 'master.session':
        patch.nextSession = data.nextSession || null;
        break;
      case 'members': case 'kick':
        if (!Array.isArray(data.members)) return;
        patch.members = data.members;
        break;
      case 'journal.summary': case 'journal.add': case 'journal.remove':
        if (!data.journal) return;
        patch.journal = data.journal;
        break;
      case 'walls.set':
        if (!Array.isArray(data.walls) || !Array.isArray(data.doors)) return;
        patch.walls = data.walls;
        patch.doors = data.doors;
        break;
      case 'vision.set':
        if (typeof data.visionShared !== 'boolean') return;
        patch.vision = data.vision; patch.visionShared = data.visionShared;
        break;
      case 'door.toggle':
        if (!data.door) return;
        patch.doors = (state.doors || []).map(function (door) {
          return door.id === data.door.id ? data.door : door;
        });
        break;
      case 'public':
        patch.public = data.public;
        patch.description = data.description;
        patch.slots = data.slots;
        break;
      case 'curtain':
        if (data.state) return setState(data.state, 'curtain');
        if (!data.curtain) return;
        patch = { curtain: true, map: null, tokens: [], walls: [], doors: [], areas: [], props: [], drawings: [], vfxPins: [] };
        break;
      default: return;
    }
    if (data.revision != null) patch.revision = data.revision;
    setState(Object.assign({}, state, patch), name);
  }
  function connectEvents() {
    if (!session) return;
    disconnectEvents();
    var url = '/api/rooms/' + encodeURIComponent(session.code) + '/events?member=' + encodeURIComponent(session.memberId);
    setConn('pending');
    es = new EventSource(url);
    es.addEventListener('studio-library', function () {
      window.dispatchEvent(new CustomEvent('frontiers:studio-library'));
    });
    var stream = es;
    ['master.session', 'members', 'kick', 'journal.summary', 'journal.add', 'journal.remove', 'walls.set',
      'door.toggle', 'vision.set', 'public', 'curtain'].forEach(function (name) {
      stream.addEventListener(name, function (ev) {
        if (stream === es) updateFields(name, JSON.parse(ev.data));
      });
    });
    stream.addEventListener('kicked', function () {
      if (stream !== es) return;
      disconnectEvents();
      location.replace('/');
    });
    es.addEventListener('open', function () {
      if (es !== stream) return;
      esRetry = 0; setConn('pending');
    });
    es.addEventListener('state', function (ev) {
      if (es !== stream) return;
      try {
        setState(JSON.parse(ev.data), 'sse');
        if (state && session && state.code === session.code && state.you.memberId === session.memberId) setConn('on');
      } catch (e) {}
    });
    es.addEventListener('chat', function (ev) {
      try {
        var msg = JSON.parse(ev.data);
        var chatRev = msg.revision;
        if (msg && msg.message) msg = msg.message;
        if (state && msg && msg.id && !(state.chat || []).some(function (m) { return m.id === msg.id; })) {
          state = Object.assign({}, state, { chat: (state.chat || []).concat([msg]), revision: Math.max(state.revision, chatRev || 0) });
          listeners.slice().forEach(function (fn) { try { fn(state, 'chat'); } catch (e) {} });
        } else if (!state) refreshState();
      } catch (e) {}
    });
    es.addEventListener('initiative', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !d.initiative) return;
        var chat = state.chat || [];
        var novas = (d.messages || []).concat(d.message ? [d.message] : []);
        novas.forEach(function (msg) {
          if (msg && msg.id && !chat.some(function (m) { return m.id === msg.id; }))
            chat = chat.concat([msg]);
        });
        state = Object.assign({}, state, { initiative: d.initiative, chat: chat,
          moveLimit: 'moveLimit' in d ? d.moveLimit : state.moveLimit,
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'initiative'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('groupRoll', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !('groupRoll' in d)) return;
        var chat = state.chat || [];
        var novas = (d.messages || []).concat(d.message ? [d.message] : []);
        novas.forEach(function (msg) {
          if (msg && msg.id && !chat.some(function (m) { return m.id === msg.id; }))
            chat = chat.concat([msg]);
        });
        state = Object.assign({}, state, { groupRoll: d.groupRoll, chat: chat,
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'groupRoll'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('fog', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d) return;
        if (d.revision != null && state.revision != null && d.revision < state.revision) return;
        if (d.curtain && !d.fog) { refreshState().catch(function () {}); return; }
        var fog = d.fog;
        if (!fog && d.fogPatch) {
          var atual = state.fog || { on: false, cells: [] };
          var remove = new Set(d.fogPatch.remove || []);
          var ops = new Map((atual.ops || []).filter(function (op) { return !remove.has(op.id); })
            .map(function (op) { return [op.id, op]; }));
          (d.fogPatch.add || []).forEach(function (op) { if (!ops.has(op.id)) ops.set(op.id, op); });
          fog = Object.assign({}, atual, { ops: Array.from(ops.values()),
            on: typeof d.fogPatch.on === 'boolean' ? d.fogPatch.on : atual.on });
          if (Array.isArray(d.fogPatch.regions)) fog.regions = d.fogPatch.regions;
        }
        if (!fog) return;
        state = Object.assign({}, state, { fog: fog,
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'fog'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('plugins', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !d.plugins) return;
        state = Object.assign({}, state, { plugins: d.plugins,
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'plugins'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('clocks', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !Array.isArray(d.clocks)) return;
        state = Object.assign({}, state, { clocks: d.clocks,
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'clocks'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('ambush', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d) return;
        var tokens = state.tokens || [];
        (d.tokens || []).forEach(function (tok) {
          if (!tok || !tok.id) return;
          var achou = false;
          tokens = tokens.map(function (t) { if (t.id === tok.id) { achou = true; return tok; } return t; });
          if (!achou) tokens = tokens.concat([tok]);
        });
        var chat = state.chat || [];
        if (d.message && d.message.id && !chat.some(function (m) { return m.id === d.message.id; }))
          chat = chat.concat([d.message]);
        state = Object.assign({}, state, { tokens: tokens, chat: chat,
          vfxPins: Array.isArray(d.vfxPins) ? d.vfxPins : state.vfxPins,
          history: d.history || state.history || [],
          revision: d.revision != null ? d.revision : state.revision });
        (d.revealedIds || []).forEach(function (id) {
          window.dispatchEvent(new CustomEvent('frontiers:effect',
            { detail: { kind: 'debuff', tokenId: id, amount: null } }));
        });
        listeners.slice().forEach(function (fn) { try { fn(state, 'ambush'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('dice-skin', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !d.memberId) return;
        var members = (state.members || []).map(function (m) {
          return m.id === d.memberId ? Object.assign({}, m, { diceSkin: d.skinId, diceMode: d.mode || m.diceMode }) : m;
        });
        var patch = { members: members, revision: d.revision != null ? d.revision : state.revision };
        if (state.you && state.you.memberId === d.memberId)
          patch.you = Object.assign({}, state.you, { diceSkin: d.skinId, diceMode: d.mode || state.you.diceMode });
        state = Object.assign({}, state, patch);
        listeners.slice().forEach(function (fn) { try { fn(state, 'dice-skin'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('roll', function (ev) {
      if(es!==stream)return;
      try {
        var d = JSON.parse(ev.data);
        if (!d || !d.roll) return;
        /* Dado sobre o mapa: evento já filtrado por sigilo no servidor;
         * quem não pode ver a rolagem nem recebe este evento. */
        if (window.Dados && Dados.receber) {
          try { Dados.receber(d.roll, d.requestId); } catch (e) { console.warn('Prévia indisponível', e); }
        }
        if (state) {
          var rolls = (state.rolls || []).filter(function (r) { return r.id !== d.roll.id; });
          var chat = state.chat || [];
          if (d.message && d.message.id && !chat.some(function (m) { return m.id === d.message.id; }))
            chat = chat.concat([d.message]);
          state = Object.assign({}, state, { rolls: rolls.concat([d.roll]), chat: chat,
            revision: d.revision != null ? d.revision : state.revision });
          listeners.slice().forEach(function (fn) { try { fn(state, 'roll'); } catch (e) {} });
        }
      } catch (e) {}
    });
    es.addEventListener('skilltree', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !('skillTree' in d)) return;
        state = Object.assign({}, state, { skillTree: d.skillTree,
          history: d.history || state.history || [],
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'skilltree'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('quests', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !('quests' in d)) return;
        state = Object.assign({}, state, { quests: d.quests,
          history: d.history || state.history || [],
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'quests'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('movelimit', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !('moveLimit' in d)) return;
        state = Object.assign({}, state, { moveLimit: d.moveLimit,
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'movelimit'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('reactions', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !('reactions' in d)) return;
        state = Object.assign({}, state, { reactions: d.reactions,
          tokens: d.tokens || state.tokens, history: d.history || state.history || [],
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'reactions'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('terrain', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !('terrain' in d)) return;
        state = Object.assign({}, state, { terrain: d.terrain,
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'terrain'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('backpack', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !('backpack' in d)) return;
        state = Object.assign({}, state, { backpack: d.backpack,
          moveLimit: 'moveLimit' in d ? d.moveLimit : state.moveLimit,
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'backpack'); } catch (e) {} });
      } catch (e) {}
    });
    ['survival', 'calendar'].forEach(function (nome) {
      es.addEventListener(nome, function (ev) {
        try {
          var d = JSON.parse(ev.data);
          if (!state || !d) return;
          var patch = { revision: d.revision != null ? d.revision : state.revision };
          if ('survival' in d) patch.survival = d.survival;
          if ('calendar' in d) patch.calendar = d.calendar;
          state = Object.assign({}, state, patch);
          listeners.slice().forEach(function (fn) { try { fn(state, nome); } catch (e) {} });
        } catch (e) {}
      });
    });
    es.addEventListener('factions', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !('factions' in d)) return;
        state = Object.assign({}, state, { factions: d.factions,
          history: d.history || state.history || [],
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'factions'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('npctalk', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (d && d.talk) window.dispatchEvent(new CustomEvent('frontiers:npctalk', { detail: d.talk }));
      } catch (e) {}
    });
    es.addEventListener('poll', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !('poll' in d)) return;
        state = Object.assign({}, state, { poll: d.poll,
          history: d.history || state.history || [],
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'poll'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('typing', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (d && d.memberId) window.dispatchEvent(new CustomEvent('frontiers:typing', { detail: d }));
      } catch (e) {}
    });
    es.addEventListener('campaign', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (d && d.state) setState(d.state, 'campaign');
        else refreshState().catch(function () {});
      } catch (e) {}
    });
    es.addEventListener('worldmap', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !('worldMap' in d)) return;
        var patch = { worldMap: d.worldMap,
          revision: d.revision != null ? d.revision : state.revision };
        if ('map' in d) patch.map = d.map;
        if ('fog' in d) patch.fog = d.fog;
        if ('fogScene' in d) patch.fogScene = d.fogScene;
        if ('atlas' in d) patch.atlas = d.atlas;
        if ('powersScene' in d && d.powersScene !== state.powersScene) { patch.powersScene = d.powersScene; patch.powersActive = []; }
        if (Array.isArray(d.vfxPins)) patch.vfxPins = d.vfxPins;
        if (Array.isArray(d.handouts)) patch.handouts = d.handouts;
        state = Object.assign({}, state, patch);
        listeners.slice().forEach(function (fn) { try { fn(state, 'worldmap'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('bestiary', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !Array.isArray(d.bestiary)) return;
        state = Object.assign({}, state, { bestiary: d.bestiary,
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'bestiary'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('equipment', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !Array.isArray(d.equipment)) return;
        state = Object.assign({}, state, { equipment: d.equipment,
          moveLimit: 'moveLimit' in d ? d.moveLimit : state.moveLimit,
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'equipment'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('abilities', function (ev) {
      if (es !== stream) return;
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d) return;
        var chat = state.chat || [], rolls = state.rolls || [], animate = [];
        (d.messages || []).concat(d.message ? [d.message] : []).forEach(function (msg) {
          if (!msg || !msg.id || chat.some(function (m) { return m.id === msg.id; })) return;
          chat = chat.concat([msg]);
          // O servidor já filtra msg.roll por destinatário. Anima o dado oficial
          // da habilidade no mapa, sem pedir outra rolagem ou abrir a bandeja.
          var roll = msg.roll;
          if (roll && roll.id && !roll.receipt && !rolls.some(function (r) { return r.id === roll.id; })) {
            rolls = rolls.concat([roll]); animate.push(roll);
          }
        });
        var tokens = state.tokens || [];
        (d.tokens || []).forEach(function (tok) {
          if (tok && tok.id) tokens = tokens.map(function (t) { return t.id === tok.id ? tok : t; });
        });
        var sheets = state.sheets || {};
        if (d.sheet && d.ownerId) { sheets = Object.assign({}, sheets); sheets[d.ownerId] = d.sheet; }
        state = Object.assign({}, state, { abilities: d.abilities || state.abilities || [],
          abilityUses: d.abilityUses || state.abilityUses || [], chat: chat, rolls: rolls,
          tokens: tokens, sheets: sheets, history: d.history || state.history || [],
          revision: d.revision != null ? d.revision : state.revision });
        if (window.Dados && Dados.receber) animate.forEach(function (roll) {
          try { Dados.receber(Object.assign({}, roll, { displayMode: 'mapa' })); } catch (e) {}
        });
        if (d.vfx) window.dispatchEvent(new CustomEvent('frontiers:vfx', { detail: d.vfx }));
        listeners.slice().forEach(function (fn) { try { fn(state, 'abilities'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('macros', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d) return;
        var chat = state.chat || [];
        var novas = (d.messages || []).concat(d.message ? [d.message] : []);
        novas.forEach(function (msg) {
          if (msg && msg.id && !chat.some(function (m) { return m.id === msg.id; }))
            chat = chat.concat([msg]);
        });
        var tokens = state.tokens || [];
        (d.tokens || (d.token ? [d.token] : [])).forEach(function (tok) {
          if (tok && tok.id) tokens = tokens.map(function (t) { return t.id === tok.id ? tok : t; });
        });
        var sheets = state.sheets || {};
        if (d.sheet && d.ownerId) {
          sheets = Object.assign({}, sheets); sheets[d.ownerId] = d.sheet;
        }
        state = Object.assign({}, state, { macros: d.macros || state.macros || [],
          macroUses: d.macroUses || state.macroUses || [], chat: chat, history: d.history || state.history || [],
          tokens: tokens, sheets: sheets,
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'macros'); } catch (e) {} });
      } catch (e) {}
    });
    ['handout.add', 'handout.reveal', 'handout.remove'].forEach(function (nome) {
      es.addEventListener(nome, function (ev) {
        try {
          var d = JSON.parse(ev.data);
          if (!state || !d) return;
          var handouts = state.handouts || [];
          if (nome === 'handout.remove' && d.handoutId) {
            handouts = handouts.filter(function (h) { return h.id !== d.handoutId; });
          } else if (d.handout && d.handout.id) {
            var achou = false;
            handouts = handouts.map(function (h) {
              if (h.id === d.handout.id) { achou = true; return d.handout; }
              return h;
            });
            if (!achou) handouts = handouts.concat([d.handout]);
          } else return;
          state = Object.assign({}, state, { handouts: handouts,
            revision: d.revision != null ? d.revision : state.revision });
          listeners.slice().forEach(function (fn) { try { fn(state, 'handout'); } catch (e) {} });
        } catch (e) {}
      });
    });
    es.addEventListener('secrets', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !Array.isArray(d.secrets)) return;
        var chat = state.chat || [];
        if (d.message && d.message.id && !chat.some(function (m) { return m.id === d.message.id; }))
          chat = chat.concat([d.message]);
        state = Object.assign({}, state, { secrets: d.secrets, chat: chat,
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) {
          try { fn(state, 'secrets', d.revealedSecretId || null); } catch (e) {}
        });
      } catch (e) {}
    });
    es.addEventListener('shop', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !d.shop) return;
        var chat = state.chat || [];
        if (d.message && d.message.id && !chat.some(function (m) { return m.id === d.message.id; }))
          chat = chat.concat([d.message]);
        var sheets = state.sheets || {};
        if (d.sheet && d.ownerId) {
          sheets = Object.assign({}, sheets); sheets[d.ownerId] = d.sheet;
        }
        state = Object.assign({}, state, { shop: d.shop, chat: chat, sheets: sheets, history: d.history || state.history || [],
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'shop'); } catch (e) {} });
      } catch (e) {}
    });
    ['music', 'ambience', 'weather', 'trilha'].forEach(function (nome) {
      es.addEventListener(nome, function (ev) {
        try {
          var d = JSON.parse(ev.data);
          if (!state || !d || !(nome in d)) return;
          var patch = { revision: d.revision != null ? d.revision : state.revision };
          patch[nome] = d[nome];
          state = Object.assign({}, state, patch);
          listeners.slice().forEach(function (fn) { try { fn(state, nome); } catch (e) {} });
        } catch (e) {}
      });
    });
    es.addEventListener('ping', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (d && d.ping) window.dispatchEvent(new CustomEvent('frontiers:ping', { detail: d.ping }));
      } catch (e) {}
    });
    es.addEventListener('areas', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !Array.isArray(d.areas)) return;
        state = Object.assign({}, state, { areas: d.areas,
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'areas'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('effect', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (d && d.effect) window.dispatchEvent(new CustomEvent('frontiers:effect', { detail: d.effect }));
      } catch (e) {}
    });
    es.addEventListener('powers', function (ev) {
      if (es !== stream) return;
      try { window.dispatchEvent(new CustomEvent('frontiers:powers', {detail: JSON.parse(ev.data)})); } catch (e) {}
    });
    es.addEventListener('vfx.pins', function (ev) {
      if (es !== stream) return;
      try {
        var d=JSON.parse(ev.data);
        if (!state || !d || !Array.isArray(d.vfxPins) || d.revision < state.revision) return;
        setState(Object.assign({}, state,{vfxPins:d.vfxPins,revision:d.revision}), 'vfx.pins');
      } catch (e) {}
    });
    es.addEventListener('vfx', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (d && d.vfx) window.dispatchEvent(new CustomEvent('frontiers:vfx', { detail: d.vfx }));
      } catch (e) {}
    });
    es.addEventListener('reaction', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (d && d.reaction) window.dispatchEvent(new CustomEvent('frontiers:reaction', { detail: d.reaction }));
      } catch (e) {}
    });
    es.addEventListener('props', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !Array.isArray(d.props)) return;
        state = Object.assign({}, state, { props: d.props,
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'props'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('drawings', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !Array.isArray(d.drawings)) return;
        state = Object.assign({}, state, { drawings: d.drawings,
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'drawings'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('atlas.notes', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d?.atlas || d.revision < state.revision) return;
        setState(Object.assign({},state,{atlas:d.atlas,revision:d.revision}),'atlas');
      } catch (_) {}
    });
    es.addEventListener('map.set', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !('map' in d)) return;
        state = Object.assign({}, state, { map: d.map,
          ...(d.fog ? { fog: d.fog } : {}),
          ...('fogScene' in d ? { fogScene: d.fogScene } : {}),
          ...('atlas' in d ? { atlas: d.atlas } : {}),
          ...('powersScene' in d && d.powersScene !== state.powersScene ? { powersScene: d.powersScene, powersActive: [] } : {}),
          vfxPins: Array.isArray(d.vfxPins) ? d.vfxPins : state.vfxPins,
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'map'); } catch (e) {} });
      } catch (e) {}
    });
    // Tokens (inclui condições): aplica o token filtrado que o servidor mandou.
    ['token.add', 'token.move', 'token.remove', 'token.condition', 'token.hp', 'token.light'].forEach(function (nome) {
      es.addEventListener(nome, function (ev) {
        try {
          var d = JSON.parse(ev.data);
          if (!state || !d) return;
          if (d.curtain && !d.token && !d.tokenId) { refreshState().catch(function () {}); return; }
          var tokens = state.tokens || [];
          var idRemovido = nome === 'token.remove' ? d.tokenId : d.hiddenTokenId;
          if (idRemovido) {
            tokens = tokens.filter(function (t) { return t.id !== idRemovido; });
          } else if (d.token && d.token.id) {
            var achou = false;
            tokens = tokens.map(function (t) {
              if (t.id === d.token.id) { achou = true; return d.token; }
              return t;
            });
            if (!achou) tokens = tokens.concat([d.token]);
          } else return;
          var sheets = state.sheets || {};
          if (d.sheet && d.ownerId) {
            sheets = Object.assign({}, sheets); sheets[d.ownerId] = d.sheet;
          }
          state = Object.assign({}, state, { tokens: tokens, sheets: sheets,
            vfxPins: Array.isArray(d.vfxPins) ? d.vfxPins : state.vfxPins,
            initiative: d.initiative || state.initiative,
            moveLimit: 'moveLimit' in d ? d.moveLimit : state.moveLimit,
            revision: d.revision != null ? d.revision : state.revision });
          listeners.slice().forEach(function (fn) { try { fn(state, 'token'); } catch (e) {} });
        } catch (e) {}
      });
    });
    // Ficha salva (inclui barra Vida refletindo no token ligado).
    es.addEventListener('sheet.save', function (ev) {
      try {
        var d = JSON.parse(ev.data);
        if (!state || !d || !('sheet' in d) || !d.ownerId || d.revision < state.revision) return;
        var sheets = Object.assign({}, state.sheets || {});
        if (d.sheet) sheets[d.ownerId] = d.sheet;
        else delete sheets[d.ownerId];
        var tokens = state.tokens || [];
        (d.tokens || []).forEach(function (tk) {
          if (!tk || !tk.id) return;
          var achou = false;
          tokens = tokens.map(function (t) {
            if (t.id === tk.id) { achou = true; return tk; }
            return t;
          });
          if (!achou) tokens = tokens.concat([tk]);
        });
        state = Object.assign({}, state, { sheets: sheets, tokens: tokens,
          revision: d.revision != null ? d.revision : state.revision });
        listeners.slice().forEach(function (fn) { try { fn(state, 'sheet'); } catch (e) {} });
      } catch (e) {}
    });
    es.addEventListener('camera', function (ev) {
      try { window.dispatchEvent(new CustomEvent('fvtt:camera', { detail: JSON.parse(ev.data) })); } catch (e) {}
    });
    es.addEventListener('message', function (ev) { // tolerância: estado sem nome de evento
      try { var d = JSON.parse(ev.data); if (d && (d.tokens || d.members || d.code)) setState(d, 'sse'); } catch (e) {}
    });
    es.addEventListener('error', function () {
      if (es !== stream) return;
      setConn('off');
      if (!state) loadingMessage('Sem conexão com a mesa. Confira a internet ou tente novamente.');
      if (es && es.readyState === EventSource.CLOSED) {
        esRetry = Math.min(esRetry + 1, 6);
        clearTimeout(esTimer);
        esTimer = setTimeout(function () { refreshState().catch(function () {}); connectEvents(); },
          Math.min(1000 * Math.pow(2, esRetry), 20000));
      }
    });
  }
  function disconnectEvents() {
    clearTimeout(esTimer);
    if (es) { try { es.close(); } catch (e) {} es = null; }
  }
  function loadingMessage(message) {
    if (!$('#table-loading').hidden) $('#table-loading-status').textContent = T(message);
  }
  function showLoading() {
    $('#table-loading').hidden = false;
    $('#retry-room').hidden = $('#table').hidden;
    $('#table-loading-status').textContent = T('Carregando mesa…');
    clearTimeout(loadingTimer);
    loadingTimer = setTimeout(function () {
      loadingMessage('O servidor está demorando para responder. Você pode tentar novamente.');
    }, 4500);
  }
  async function refreshState() {
    if (!session) return null;
    var current = session;
    var s = await fetchJSON('/api/rooms/' + encodeURIComponent(current.code) +
      '/state?format=compact&member=' + encodeURIComponent(current.memberId), { cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (current !== session) return null;
    setState(s, 'fetch');
    return s;
  }

  /* ---------- entrar na mesa ---------- */
  function showTable() {
    clearInterval(presenceTimer);
    var current = session;
    if (state && (state.code !== current.code || state.you.memberId !== current.memberId)) state = null;
    $('#home').hidden = true; $('#gate').hidden = true; $('#table').hidden = false;
    if (!state) showLoading();
    document.title = T('Sala') + ' ' + session.code + ' · Frontiers VTT';
    if (window.Mesa && window.Mesa.mount) window.Mesa.mount();
  }
  async function enterTable(initial) {
    var current = session;
    showTable();
    if (initial) setState(initial, 'resume');
    // A conexão ao vivo também traz um estado completo. Não espere o GET
    // de retomada estourar o timeout para tentar a outra rota.
    if (session === current && (!es || es.readyState===EventSource.CLOSED)) connectEvents();
    if (!initial) {
      try { await refreshState(); } catch (e) {
        if (session === current && !state) loadingMessage('Sem conexão com a mesa. Confira a internet ou tente novamente.');
      }
    }
  }

  async function resync() {
    if (!session || $('#table').hidden) return;
    var btn = $('#sync-room');
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      if (!es || es.readyState !== EventSource.OPEN) connectEvents();
      if (await refreshState()) toast('Mesa sincronizada.');
    } catch (err) {
      loadingMessage('Sem conexão com a mesa. Confira a internet ou tente novamente.');
      toast('Sem resposta da mesa. Tente sincronizar novamente.');
    } finally { btn.disabled = false; }
  }
  $('#sync-room').addEventListener('click', resync);
  $('#retry-room').addEventListener('click', resync);

  async function createRoom(body, createKey) {
    var data = await fetchJSON('/api/rooms', {
      method: 'POST',
      headers:Object.assign({'Content-Type':'application/json'},accountToken?{Authorization:'Bearer '+accountToken}:{}),
      body: JSON.stringify(Object.assign({}, body, {createKey:createKey})),
      signal: AbortSignal.timeout(15000)
    });
    session = { code: String(data.code).toUpperCase(), memberId: data.memberId,
                hostKey: data.hostKey || null, name: body.memberName, role: data.role || 'master', listed:data.public===true };
    saveSession();
    return session;
  }

  async function joinRoom(code, playerName, spectator, opts) {
    opts=opts||{};
    var raw=String(code||'').trim(),invite=opts.invite;
    var link=raw.match(/\/sala\/([A-Z0-9]{6})(?:[/?#]|$)/i);
    if(link){
      if(!invite)invite=raw.match(/#i=([A-Za-z0-9_-]{32})$/)?.[1];
      raw=link[1];
    }
    code=raw.toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) throw new Error('Use o código de 6 caracteres ou o link da mesa.');
    var prev = loadSession(code);
    var body = { name: playerName, spectator: !!spectator };
    if(invite)body.invite=invite;
    if(opts.waitToken)body.waitToken=opts.waitToken;
    if (prev && prev.hostKey) body.hostKey = prev.hostKey; // mestre volta como mestre
    var data = await fetchJSON('/api/rooms/' + encodeURIComponent(code) + '/join', {
      method: 'POST', headers:Object.assign({'Content-Type':'application/json'},accountToken?{Authorization:'Bearer '+accountToken}:{}), body: JSON.stringify(body)
    });
    if(data.waiting){
      if(invite)gateInvite=invite;
      window.FrontiersAccess?.startWait({code,token:data.waitToken,name:playerName,spectator:!!spectator});
      return null;
    }
    session = { code: code, memberId: data.memberId, name: data.name || playerName,
                hostKey: (prev && prev.hostKey) || data.hostKey || null, role: data.role || 'player' };
    saveSession();
    return session;
  }

  /* Reconecta com memberId guardado; se o servidor não reconhecer, pede nome de novo. */
  async function resumeOrGate(code) {
    var prev = loadSession(code);
    if (prev && prev.memberId) {
      session = prev;
      // Lugares normais aceitam o mesmo controle de acesso em /state e /events.
      // Inicie ambos no retorno à mesa; mantenha a recuperação antiga do mestre
      // intacta, porque pode precisar restaurar seu cookie de autoridade.
      if (!prev.hostKey) { showTable(); connectEvents(); } else showLoading();
      try {
        var stateUrl='/api/rooms/'+encodeURIComponent(code)+'/state?format=compact&member='+encodeURIComponent(prev.memberId);
        var initial;
        try{initial=await fetchJSON(stateUrl,{cache:'no-store',signal:AbortSignal.timeout(12000)});}
        catch(err){
          if(err?.data?.code!=='access_seat'||session!==prev)throw err;
          if(!prev.hostKey){
            // A conta autenticada pode recuperar seu lugar; memberId público nunca serve como chave.
            if(await loadAccount()){
              try { await resumeProfileRoom(code); return; } catch (_) { /* convidado sem vínculo pode voltar pela entrada normal */ }
            }
            throw err;
          }
          await fetchJSON('/api/rooms/'+encodeURIComponent(code)+'/restore-seat',{
            method:'POST',signal:AbortSignal.timeout(6500),body:JSON.stringify({memberId:prev.memberId,hostKey:prev.hostKey})
          });
          initial=await fetchJSON(stateUrl,{cache:'no-store',signal:AbortSignal.timeout(6500)});
        }
        if (session !== prev) return;
        if (!initial?.state?.powersTransport && prev.hostKey && initial?.state?.you?.role === 'mestre') {
          try {
            await fetchJSON('/api/rooms/' + encodeURIComponent(code) + '/restore-seat', {
              method:'POST', signal:AbortSignal.timeout(6500), body:JSON.stringify({memberId:prev.memberId,hostKey:prev.hostKey})
            });
            initial=await fetchJSON('/api/rooms/'+encodeURIComponent(code)+'/state?format=compact&member='+encodeURIComponent(prev.memberId),{cache:'no-store',signal:AbortSignal.timeout(6500)});
          } catch (e) { /* mantém acesso à sala antiga mesmo sem recuperar sessão de VFX */ }
        }
        if(session!==prev)return;
        history.replaceState(null, '', '/sala/' + code);
        toast(T('Você voltou como') + ' ' + (prev.name || T('jogador')) +
          (prev.role === 'mestre' ? ' (' + T('mestre') + ')' : '') + '.');
        return enterTable(initial);
      } catch (e) {
        if (session !== prev) return;
        if (![403,404].includes(e.status) && state && state.code === code && state.you?.memberId === prev.memberId) return;
        disconnectEvents(); state = null;
        session = null; clearTimeout(loadingTimer); $('#table-loading').hidden = true;
        if (![403,404].includes(e.status)) {
          showGate(code);
          $('#gate-error').textContent = T('Não consegui recuperar seu lugar. Tente novamente antes de entrar com outro nome.');
          var retry = $('#gate-retry');
          retry.hidden = false;
          $('#form-gate').hidden = true;
          retry.onclick = function () { retry.hidden = true; resumeOrGate(code); };
          return;
        }
      }
    }
    showGate(code);
    if(prev?.memberId) $('#gate-error').textContent = T('Não consegui confirmar seu lugar anterior. Entre pela sua conta vinculada ou peça um novo lugar ao mestre.');
    window.FrontiersAccess?.resumeWait(code);
  }

  /* ---------- HOME ---------- */
  var activePlayers = null, presenceRequest = 0;
  function renderSitePresence() {
    var chip = $('#site-presence');
    chip.hidden = activePlayers === null;
    if (!chip.hidden) chip.querySelector('span').textContent = window.FrontiersIdioma.players(activePlayers);
  }
  async function refreshSitePresence() {
    if ($('#home').hidden || document.hidden) return;
    var request = ++presenceRequest;
    try {
      var data = await fetchJSON('/api/presence', {cache:'no-store', signal:AbortSignal.timeout(6500)});
      if (request !== presenceRequest) return;
      activePlayers = Number.isSafeInteger(data?.activePlayers) && data.activePlayers >= 0 ? data.activePlayers : null;
    } catch (_) { if (request !== presenceRequest) return; activePlayers = null; }
    renderSitePresence();
  }
  document.addEventListener('visibilitychange', refreshSitePresence);
  window.addEventListener('frontiers:language', function () {
    renderSitePresence(); setConn(connClass);
    if (session && !$('#table').hidden) document.title=T('Sala')+' '+session.code+' · Frontiers VTT';
    var create=$('#form-create button[type="submit"]');
    if(!create.hidden)create.textContent=T(create.disabled?'Criando…':'Criar e entrar como mestre');
    if (!$('#public-body').hidden) loadPublicRooms();
  });
  function showHome() {
    document.documentElement.classList.remove('invite-route');
    clearTimeout(loadingTimer); $('#table-loading').hidden = true;
    clearInterval(presenceTimer);
    presenceTimer = setInterval(refreshSitePresence, 20000);
    $('#home').hidden = false; $('#gate').hidden = true; $('#table').hidden = true;
    try {
      var recent = localStorage.getItem('fvtt:last-table');
      if (recent && /^[A-Z0-9]{6}$/.test(recent) && loadSession(recent)) {
        $('#resume-code').textContent = recent;
        $('#resume-table').href = '/sala/' + recent;
        $('#last-table').hidden = false;
        $('#forget-table').onclick = function () {
          $('#last-table').hidden = true;
          localStorage.removeItem('fvtt:last-table');
        };
      }
    } catch (e) {}
    refreshSitePresence();
    var name = savedName();
    $$('#home input[name="player"], #public-name').forEach(function (i) { if (!i.value) i.value = name; });
  }
  function openCard(which) {
    ['create', 'join', 'public'].forEach(function (k) {
      var card = $('#card-' + k), body = k === 'public' ? $('#public-body') : $('#form-' + k);
      var head = card.querySelector('.path-head');
      var open = k === which && body.hidden;
      body.hidden = !open;
      card.classList.toggle('open', open);
      head.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) {
        var first = body.querySelector('input');
        if (first && window.innerWidth > 700) first.focus();
        if (k === 'public') loadPublicRooms();
      }
    });
  }
  async function loadPublicRooms() {
    var list = $('#public-list');
    list.innerHTML = '<p class="muted">' + esc(T('Carregando mesas…')) + '</p>';
    try {
      var data = await fetchJSON('/api/public-rooms', {signal:AbortSignal.timeout(12000)});
      var rooms = Array.isArray(data) ? data : (data.rooms || []);
      if (!rooms.length) {
        list.innerHTML = '<p class="muted">' + esc(T('Nenhuma mesa pública aberta agora.')) + '</p>';
        return;
      }
      list.innerHTML = rooms.map(function (r) {
        var code = String(r.code || '').toUpperCase();
        var title = r.name || r.title || (T('Sala') + ' ' + code);
        var desc = r.description || (r.public && r.public.description) || '';
        var slots = r.slots != null ? r.slots : (r.public && r.public.slots);
        var vagas = slots != null && r.vagas != null ? r.vagas + '/' + slots + ' ' + T('vagas livres') : '';
        var ativos = Number.isSafeInteger(r.activePlayers) ? window.FrontiersIdioma.players(r.activePlayers) : '';
        var validCode=/^[A-Z0-9]{6}$/.test(code);
        var cover=r.setup?.hasCover&&validCode?'<img class="room-listing-cover" src="/api/public-rooms/'+code+'/cover" alt="" width="640" height="360" loading="lazy" decoding="async">':'';
        var tags=window.FrontiersWizard?.cardMeta(r.setup)||[];
        return '<div class="public-room">'+cover+'<h3>' + esc(title) + '</h3>' +
          (tags.length?'<ul class="room-card-meta">'+tags.map(function(tag){return '<li>'+esc(tag)+'</li>';}).join('')+'</ul>':'') +
          (desc ? '<p>' + esc(desc) + '</p>' : '') +
          '<div class="row"><span class="slots">' + esc([ativos, vagas].filter(Boolean).join(' · ') || code) + '</span>' +
          '<button type="button" class="btn small primary" data-join-public="' + esc(code) + '">' + esc(T('Entrar')) + '</button></div></div>';
      }).join('');
      $$('[data-join-public]', list).forEach(function (btn) {
        btn.addEventListener('click', async function () {
          var name = $('#public-name').value.trim();
          if (!name) { toast('Coloca seu nome primeiro :)'); $('#public-name').focus(); return; }
          btn.disabled = true;
          try {
            if(!await joinRoom(btn.getAttribute('data-join-public'), name, false)){btn.disabled=false;return;}
            history.pushState(null, '', '/sala/' + session.code);
            enterTable();
          } catch (e) { toast(e.message || 'Não deu pra entrar nessa mesa.'); btn.disabled = false; }
        });
      });
    } catch (e) {
      list.innerHTML = '<p class="muted">' + esc(T('Não consegui carregar as mesas públicas agora.')) + '</p>';
    }
  }

  function wireHome() {
    $$('#home .path-head').forEach(function (head) {
      head.addEventListener('click', function () { openCard(head.getAttribute('data-toggle')); });
    });
    $('#public-refresh').addEventListener('click', loadPublicRooms);

    var wizard=window.FrontiersWizard, createdSession=null, submitting=false, creationKey=null;
    var pendingBook=null, bookBusy=false, bookMessage='';
    function paintBook(key, details) {
      bookMessage=key;
      var info=$('#created-book-status');info.hidden=!key;
      info.textContent=key?wizard.msg(key)+(details?' '+details:''):'';
      $('#created-book-retry').hidden=key!=='bookFailed';
    }
    window.addEventListener('frontiers:language',function(){
      if(bookMessage)paintBook(bookMessage);
      if(submitting)$('#form-create button[type="submit"]').textContent=wizard.msg('working');
    });
    async function attachBook() {
      if(!pendingBook||bookBusy||!createdSession)return;
      bookBusy=true;$('#created-new').disabled=true;paintBook('bookUploading');
      try {
        if(!window.FrontiersPDF?.uploadBook)throw new Error('');
        await window.FrontiersPDF.uploadBook(pendingBook,{code:createdSession.code,memberId:createdSession.memberId});
        pendingBook=null;paintBook('bookReady');
      }catch(err){paintBook('bookFailed',err?.message);}
      finally{bookBusy=false;$('#created-new').disabled=false;}
    }
    $('#created-book-retry').addEventListener('click',attachBook);
    $('#created-new').addEventListener('click',function(){
      if(bookBusy||submitting||!createdSession)return;
      createdSession=null;pendingBook=null;creationKey=null;paintBook('');
      wizard.reset();$('#created-box').hidden=true;$('#room-wizard-main').hidden=false;
      $('#form-create input[name=room]').focus({preventScroll:true});
    });
    $('#form-create').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      if(!wizard||submitting||createdSession)return;
      var setup=wizard.current();if(!setup)return;
      var btn=ev.target.querySelector('button[type="submit"]');
      if(!creationKey)creationKey=Array.from(crypto.getRandomValues(new Uint8Array(20)),function(n){return n.toString(16).padStart(2,'0');}).join('');
      submitting=true;btn.disabled=true;btn.textContent=wizard.msg('working');wizard.status('');
      try {
        createdSession=await createRoom(setup.body,creationKey);
        var link=location.origin+'/sala/'+createdSession.code;
        $('#created-link').textContent=link;
        $('#created-code').textContent=createdSession.code;
        $('#room-wizard-main').hidden=true;
        $('#created-box').hidden=false;
        wizard.visibility(createdSession.listed);
        $('#created-enter').focus({preventScroll:true});
        toast(T('Sala criada:')+' '+createdSession.code);
        pendingBook=setup.book;
        if(pendingBook)void attachBook();
      }catch(e){
        wizard.status('createFailed');
        if(e?.status&&e.status<500)toast(e.message);
      }finally{
        submitting=false;btn.disabled=false;btn.textContent=wizard.msg('create');
      }
    });
    $$('#created-box [data-copy]').forEach(function(btn){
      btn.addEventListener('click',function(){
        if(!createdSession)return;
        if(btn.getAttribute('data-copy')==='link')
          copyText(location.origin+'/sala/'+createdSession.code,'Link copiado! Manda pra galera.');
        else copyText(createdSession.code,'Código copiado!');
      });
    });
    $('#created-enter').addEventListener('click',function(){
      if(!createdSession)return;
      session=createdSession;
      history.pushState(null,'','/sala/'+createdSession.code);
      enterTable();
    });

    $('#form-join').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var f = ev.target, btn = f.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        if(!await joinRoom(f.code.value, f.player.value.trim(), f.spectator.checked)){btn.disabled=false;return;}
        history.pushState(null, '', '/sala/' + session.code);
        enterTable();
      } catch (e) {
        toast(e.status===404?'Sala não encontrada. Confere o código.':(window.FrontiersAccess?.joinError(e)||e.message||'Não deu pra entrar.'));
        btn.disabled = false;
      }
    });
  }

  /* ---------- GATE /sala/CODE ---------- */
  function showGate(code) {
    $('#gate-retry').hidden = true; $('#form-gate').hidden = false;
    $('#home').hidden = true; $('#table').hidden = true; $('#gate').hidden = false;
    $('#gate-code').textContent = code;
    $('#gate-error').textContent = '';
    var input = $('#form-gate input[name="player"]');
    if (!input.value) input.value = savedName();
    if (window.innerWidth > 700) input.focus();
    $('#form-gate').onsubmit = async function (ev) {
      ev.preventDefault();
      var f = ev.target, btn = f.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        if(!await joinRoom(code, f.player.value.trim(), f.spectator.checked,{invite:gateInvite})){btn.disabled=false;return;}
        history.replaceState(null,'','/sala/'+code);gateInvite=null;
        enterTable();
      } catch (e) {
        $('#gate-error').textContent=e.status===404?T('Sala não encontrada. Confira o convite com o mestre.'):(window.FrontiersAccess?.joinError(e)||T(e.message||'Não deu pra entrar.'));
        btn.disabled = false;
      }
    };
  }

  /* ---------- rotas ---------- */
  function route() {
    var m = location.pathname.match(/^\/sala\/([A-Za-z0-9-]+)\/?$/);
    gateInvite=location.hash.match(/^#i=([A-Za-z0-9_-]{32})$/)?.[1]||null;
    if (m) { resumeOrGate(m[1].toUpperCase()); return; }
    showHome();
  }
  window.addEventListener('popstate', function () { window.FrontiersAccess?.leaveWait(); disconnectEvents(); state = null; session = null; route(); });

  /* ---------- PWA: atualização forçada ---------- */
  if ('serviceWorker' in navigator) {
    var reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (reloading) return;
      // Não interrompa uma partida nem descarte um formulário com a atualização do SW.
      if (session || document.querySelector('input:focus, textarea:focus')) return;
      reloading = true; location.reload();
    });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js').then(function (reg) { reg.update(); }).catch(function () {});
    });
  }

  /* ---------- contrato público ---------- */
  window.App = {
    api: api,
    gmTransfer: function(cmd,payload){
      if(!session)throw Error('Sem mesa aberta.');
      return accountFetch('/api/rooms/'+encodeURIComponent(session.code)+'/gm-transfer',{
        method:'POST',signal:AbortSignal.timeout(9000),body:JSON.stringify(Object.assign({},payload,{cmd,memberId:session.memberId}))
      });
    },
    access: function(cmd,payload){
      if(!session)throw Error('Sem mesa aberta.');
      return accountFetch('/api/rooms/'+encodeURIComponent(session.code)+'/access',{
        method:'POST',signal:AbortSignal.timeout(8000),body:JSON.stringify(Object.assign({},payload,{cmd,memberId:session.memberId}))
      });
    },
    waitAccess: function(code,token,cancel){
      return accountFetch('/api/rooms/'+encodeURIComponent(code)+'/access-wait',{
        method:'POST',signal:AbortSignal.timeout(6500),body:JSON.stringify({waitToken:token,cancel:!!cancel})
      });
    },
    gateWaiting: function(code){
      disconnectEvents();state=null;session=null;history.replaceState(null,'','/sala/'+code+(gateInvite?'#i='+gateInvite:''));
      showGate(code);$('#form-gate').hidden=true;
    },
    resetWaiting: function(code){ showGate(code); },
    finishWaiting: async function(data,isCurrent){
      const joined=await joinRoom(data.code,data.name,data.spectator,{waitToken:data.token,isCurrent});
      if(!joined)return;
      history.replaceState(null,'','/sala/'+data.code);gateInvite=null;
      await enterTable();
    },
    act: act,
    state: function () { return state; },
    me: me,
    isMaster: isMaster,
    onState: function (fn) {
      listeners.push(fn);
      if (state) { try { fn(state, 'immediate'); } catch (e) {} }
      return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
    },
    toast: toast,
    esc: esc,
    copyText: copyText,
    roomCode: function () { return session ? session.code : null; },
    memberId: function () { return session ? session.memberId : null; },
    refresh: refreshState,
    account: function () { return account; },
    accountLoaded: function () { return accountLoaded; },
    onAccount: function (fn) {
      accountListeners.push(fn);
      return function () {
        accountListeners = accountListeners.filter(function (f) { return f !== fn; });
      };
    },
    getProfile:getProfile,
    socialLogin:socialLogin,
    resumeProfileRoom:resumeProfileRoom,
    refreshAccount:loadAccount,
    registerAccount: registerAccount,
    loginAccount: loginAccount,
    logoutAccount: logoutAccount,
    saveToLibrary: saveToLibrary,
    removeFromLibrary: removeFromLibrary
  };

  wireHome();
  // A warm /state response can beat the deferred table scripts on
  // reconnect. Wait for the board controls before opening a saved room.
  if (document.readyState !== 'complete') {
    document.addEventListener('DOMContentLoaded',route,{once:true});
  } else route();
  loadAccount();
})();
