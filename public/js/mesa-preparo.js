(function () {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const App = window.App;
  const utility = $('#drawer-more .table-utility');
  if (!App || !utility) return;
  const tx = (pt, en) => window.FrontiersIdioma?.lang?.() === 'en' ? en : pt;
  const node = (type, label, cls) => {
    const e = document.createElement(type);
    if (label) e.textContent = label;
    if (cls) e.className = cls;
    return e;
  };
  const btn = (label, listener) => {
    const e = node('button', label, 'btn');
    e.type = 'button';
    e.addEventListener('click', listener);
    return e;
  };
  const templates = {
    oneshot: [
      ['One-shot', 'One-shot'],
      ['Chegada — mostre o problema e deixe a primeira escolha clara.', 'Arrival — show the problem and make the first choice clear.'],
      ['Complicação — planeje dois caminhos e uma forma de voltar ao foco.', 'Complication — prepare two paths and a way back to the main thread.'],
      ['Clímax — guarde a cena decisiva e um desfecho breve.', 'Climax — prepare the decisive scene and a brief ending.'],
    ],
    campaign: [
      ['Campanha', 'Campaign'],
      ['Retomada — liste a última cena, pendências e personagens ausentes.', 'Resume — note the last scene, open threads and absent characters.'],
      ['Entre sessões — separe pistas, NPCs e mapas que o grupo pode reencontrar.', 'Between sessions — gather clues, NPCs and maps the group might revisit.'],
      ['Fechamento — anote consequências e a próxima decisão em aberto.', 'Wrap-up — note consequences and the next open decision.'],
    ],
    investigation: [
      ['Investigação', 'Investigation'],
      ['Mistério — escreva o que realmente aconteceu e quem sabe disso.', 'Mystery — write what really happened and who knows.'],
      ['Pistas — prepare caminhos independentes para chegar à mesma revelação.', 'Clues — offer independent paths to the same revelation.'],
      ['Revelação — confira quem pode ver cada pista e planeje um desfecho.', 'Reveal — check who can see each clue and prepare an ending.'],
    ],
    arena: [
      ['Arena', 'Arena'],
      ['Chegada — prepare as entradas, o objetivo e como sair da arena.', 'Arrival — prepare entrances, the objective and ways out.'],
      ['Confronto — salve a posição dos tokens e valide a visão de um jogador.', 'Encounter — save token starting positions and check a player’s view.'],
      ['Encerramento — planeje o que muda se o grupo vencer, recuar ou negociar.', 'Wrap-up — decide what changes if the group wins, withdraws or negotiates.'],
    ],
  };
  const button = btn('', () => openTemplates(button));
  button.id = 'prep-room-open';
  button.hidden = true;
  utility.append(button);
  const organize = btn('', () => openOrganizer(organize));
  organize.id = 'prep-organizer-open';
  organize.hidden = true;
  utility.append(organize);
  const dialog = node('dialog', '', 'mesa-preparo-dialog');
  dialog.id = 'mesa-preparo';
  const title = node('h2');
  title.id = 'mesa-preparo-title';
  dialog.setAttribute('aria-labelledby', title.id);
  const close = btn('×', () => dialog.close());
  const header = node('header');
  header.append(title, close);
  const body = node('div', '', 'mesa-preparo-body');
  const status = node('p', '', 'mesa-preparo-status');
  status.setAttribute('role', 'status');
  dialog.append(header, body, status);
  document.body.append(dialog);
  let room, seat, serial = 0, trigger, showing, selected = 'oneshot';
  const sameSeat = () => room === App.roomCode?.() && seat === App.memberId?.() && App.isMaster?.();
  function show(kind, from) {
    if (!App.isMaster?.() || !App.roomCode?.() || !App.memberId?.()) return false;
    room = App.roomCode(); seat = App.memberId();
    trigger = from || document.activeElement;
    showing = kind;
    serial++;
    status.textContent = '';
    body.replaceChildren();
    close.setAttribute('aria-label', tx('Fechar prévia de preparo', 'Close preparation preview'));
    if (!dialog.open) dialog.showModal();
    return true;
  }
  dialog.addEventListener('close', () => {
    serial++;
    showing = null;
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    trigger = null;
  });
  dialog.addEventListener('keydown', e => { if (e.key === 'Escape') e.stopPropagation(); });
  window.addEventListener('popstate', () => { if (dialog.open) dialog.close(); });
  App.onState(() => {
    button.hidden = organize.hidden = !App.isMaster?.();
    if (dialog.open && !sameSeat()) dialog.close();
  });
  function previewLabel(name) {
    return name ? tx('Prévia de ' + name, 'Preview ' + name) : tx('Prévia / duplicar', 'Preview / duplicate');
  }
  const sceneNameKey = name => String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const duplicateNameNote = () => tx('Já existe uma cena com esse nome.', 'A scene already has that name.');
  function duplicateError(error) {
    if (error?.data?.code === 'cena_nome_repetido') return duplicateNameNote();
    const errors = [
      ['Já existe uma cena com esse nome.', 'A scene already has that name.'],
      ['Cena não encontrada.', 'Scene not found.'],
      ['Dê um nome para a cópia da cena (até 64 caracteres).', 'Give the duplicate a name (up to 64 characters).'],
      ['A mesa chegou ao limite de cenas prontas.', 'This table has reached its prepared scene limit.'],
      ['Essa cópia ultrapassaria o espaço da biblioteca de cenas.', 'This duplicate would exceed the scene library storage limit.'],
      ['Abra a mesa no lugar original de mestre para preparar cenas.', 'Open the table in the original GM seat to prepare scenes.'],
    ];
    const match = errors.find(([pt]) => pt === error?.message);
    return match ? tx(...match) : tx('Não consegui duplicar a cena.', 'Could not duplicate the scene.');
  }
  async function openScene(id, from) {
    if (!show('scene', from)) return;
    title.textContent = tx('Prévia da cena', 'Scene preview');
    status.textContent = tx('Carregando prévia…', 'Loading preview…');
    const started = serial;
    const unchanged = () => dialog.open && serial === started && sameSeat();
    try {
      const { scene } = await App.api('scene.preview', { id });
      if (!unchanged()) return;
      title.textContent = scene.name;
      if (scene.preview) {
        const image = node('img', '', 'mesa-preparo-preview');
        image.alt = tx('Imagem do mapa da cena salva', 'Map image for the saved scene');
        image.src = scene.preview;
        body.append(image);
      } else if (scene.hasMap) body.append(node('p',tx('Imagem grande, externa ou em formato não exibido na prévia. Ela será mantida na cópia.', 'This map image cannot be shown here. It will remain in the duplicate.')));
      const info = node('p', tx(
        scene.tokens + ' token(s) · Trilha: ' + (scene.hasTrilha ? 'guardada' : 'não guardada'),
        scene.tokens + ' token(s) · Soundtrack: ' + (scene.hasTrilha ? 'saved' : 'not saved')
      ));
      body.append(info, node('p', tx('A prévia mostra só o mapa de base. A cópia mantém tokens, névoa, visão e trilha guardada sem abrir a cena.', 'Preview shows the base map only. A duplicate keeps the tokens, fog, vision and saved soundtrack without opening the scene.')));
      const form = node('form');
      const label = node('label', tx('Nome da cópia', 'Duplicate name'));
      const input = node('input');
      input.maxLength = 64;
      input.required = true;
      const suffix = tx(' (cópia)', ' (copy)');
      input.value = scene.name.slice(0, 64 - suffix.length) + suffix;
      label.append(input);
      const submit = node('button', tx('Duplicar sem abrir', 'Duplicate without opening'), 'btn primary');
      submit.type = 'submit';
      form.append(label, submit);
      body.append(form);
      status.textContent = '';
      form.addEventListener('submit', async e => {
        e.preventDefault();
        const name = input.value.trim();
        if (!unchanged() || submit.disabled) return;
        if (!name) {
          status.textContent = tx('Dê um nome para a cópia da cena (até 64 caracteres).', 'Give the duplicate a name (up to 64 characters).');
          input.focus(); return;
        }
        if (App.state()?.preparedScenes?.scenes?.some(s => sceneNameKey(s.name) === sceneNameKey(name))) {
          status.textContent = duplicateNameNote(); input.focus(); return;
        }
        submit.disabled = true;
        status.textContent = tx('Salvando…','Saving…');
        try {
          await App.api('scene.duplicate', { id, name });
          if (!unchanged()) return;
          form.remove();
          status.textContent = tx('Cópia salva. A cena original e a cena ativa continuam iguais.', 'Duplicate saved. The original and the active scene are unchanged.');
          App.refresh?.().catch(() => {});
        } catch (e) {
          if (unchanged()) { status.textContent = duplicateError(e); input.focus(); }
        } finally { submit.disabled = false; }
      });
    } catch (e) {
      if (unchanged()) status.textContent = e.message || tx('Não consegui abrir a prévia.', 'Could not load the preview.');
    }
  }
  function key(kind) { return 'fvtt:prep:' + room + ':' + seat + ':' + kind; }
  function load(kind) {
    try {
      const stored = JSON.parse(localStorage.getItem(key(kind)));
      return Array.isArray(stored) ? stored.slice(0, 3).map(x => x === true) : [];
    } catch (_) { return []; }
  }
  function openTemplates(from) {
    if (!show('templates', from)) return;
    title.textContent = tx('Preparar sessão', 'Prepare session');
    body.append(node('p', tx('Escolha um roteiro de preparo. É só uma lista privada neste navegador: não muda regras, mapa nem conteúdo da mesa.', 'Choose a prep outline. This private browser checklist does not change table rules, maps or content.')));
    const label = node('label', tx('Tipo de sessão','Session type'));
    const picker = node('select');
    picker.id = 'mesa-preparo-template';
    Object.entries(templates).forEach(([id, [name]]) => {
      const option = node('option', tx(...name));
      option.value = id;
      picker.append(option);
    });
    picker.value = selected;
    label.append(picker);
    const list = node('ul', '', 'mesa-preparo-checklist');
    body.append(label, list, btn(tx('Copiar roteiro', 'Copy outline'), () => {
      if (!sameSeat()) return;
      const [name, ...steps] = templates[selected];
      App.copyText(tx(...name) + '\n' + steps.map(step => '- ' + tx(...step)).join('\n'), tx('Roteiro copiado.', 'Outline copied.'));
    }));
    function showList() {
      list.replaceChildren();
      const kind = selected = picker.value;
      const [, ...steps] = templates[kind];
      const saved = load(kind);
      steps.forEach((step, i) => {
        const li = node('li');
        const item = node('label');
        const check = node('input');
        check.type = 'checkbox';
        check.checked = saved[i] === true;
        check.addEventListener('change', () => {
          if (!sameSeat()) return;
          saved[i] = check.checked;
          try { localStorage.setItem(key(kind), JSON.stringify(saved)); }
          catch (_) { status.textContent = tx('Sem armazenamento neste navegador.', 'Browser storage is unavailable.'); }
        });
        item.append(check, node('span', tx(...step)));
        li.append(item); list.append(li);
      });
    }
    picker.addEventListener('change', showList);
    showList();
  }
  const categories = {
    scene: ['Cenas', 'Scenes'], token: ['Tokens', 'Tokens'], bestiary: ['Bestiário', 'Bestiary'],
    clue: ['Pistas', 'Clues'], prop: ['Objetos no mapa', 'Map objects'],
    asset: ['Biblioteca da conta', 'Account library']
  };
  const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  function dataList() {
    if (!sameSeat()) return [];
    const st = App.state() || {};
    const pick = (kind, items, field, extra = () => ({})) => (Array.isArray(items) ? items : [])
      .filter(item => typeof item?.id === 'string').map(item => ({
        kind, id: item.id, key: kind + ':' + item.id, name: String(item[field] || item.id).slice(0, 100), ...extra(item)
      }));
    return [
      ...pick('scene', st.preparedScenes?.scenes, 'name'),
      ...pick('token', st.tokens, 'name'),
      ...pick('bestiary', st.bestiary, 'name'),
      ...pick('clue', st.handouts, 'title', h => ({ public: h.revealedTo === 'todos' && !st.curtain })),
      ...pick('prop', st.props, 'name'),
      ...pick('asset', App.account?.()?.library, 'name')
    ];
  }
  function localRead(scope, fallback) {
    try { return JSON.parse(localStorage.getItem(key(scope))) || fallback; }
    catch (_) { return fallback; }
  }
  function localWrite(scope, value) {
    if (!dialog.open || !sameSeat()) return false;
    try { localStorage.setItem(key(scope), JSON.stringify(value)); return true; }
    catch (_) { status.textContent = tx('Sem espaço para guardar neste navegador.', 'Could not save in this browser.'); return false; }
  }
  function picker(label, options) {
    const field = node('label', label), select = node('select');
    options.forEach(([id, title]) => { const op = node('option', title); op.value = id; select.append(op); });
    field.append(select); return [field, select];
  }
  function goTo(entry, from) {
    const current = dataList().find(item => item.key === entry.key);
    if (!current || (entry.kind === 'clue' && entry.public && !current.public)) {
      status.textContent = tx('O vínculo não está mais disponível.', 'This link is no longer available.');
      return;
    }
    if (current.kind === 'scene') return openScene(current.id, trigger || from);
    const nav = window.FrontiersPrepNavigate;
    trigger = null;
    dialog.close();
    if (!nav?.(current.kind, current.id)) App.toast(tx('Item indisponível nesta mesa.', 'Item unavailable on this table.'));
  }
  function openOrganizer(from, mode = 'library') {
    if (!show(mode, from)) return;
    title.textContent = tx('Organizador do mestre', 'GM organizer');
    const home = trigger;
    const tabs = node('div', '', 'mesa-preparo-tiles');
    for (const [id, label] of [
      ['library', tx('Acervo', 'Collection')], ['links', tx('Investigação', 'Investigation')], ['practice', tx('Guia de treino', 'Practice guide')]
    ]) {
      const tab = btn(label, () => openOrganizer(home, id));
      tab.setAttribute('aria-pressed', String(mode === id));
      tabs.append(tab);
    }
    body.append(tabs);
    if (mode === 'links') return showLinks();
    if (mode === 'practice') return showPractice();
    body.append(node('p', tx('Favoritos e etiquetas ficam só neste navegador e nesta cadeira. Os itens vêm da sua mesa ou da biblioteca da conta; só abrir um item não muda a mesa.', 'Favorites and tags are local to this browser and seat. Items come from this table or your account library; opening them does not change the table.')));
    const label = node('label', tx('Nome ou etiqueta', 'Name or tag'));
    const query = node('input'); query.type = 'search'; query.id = 'prep-asset-query'; query.maxLength = 80;
    label.append(query);
    const [catField, cat] = picker(tx('Categoria', 'Category'), [
      ['', tx('Todas', 'All')], ...Object.entries(categories).map(([id, labels]) => [id, tx(...labels)])
    ]);
    cat.id = 'prep-asset-category';
    const favLabel = node('label', '', 'mesa-preparo-tick');
    const fav = node('input'); fav.type = 'checkbox'; fav.id = 'prep-asset-favorites';
    favLabel.append(fav, node('span', tx('Só favoritos', 'Favorites only')));
    const filters = node('div', '', 'mesa-preparo-filters');
    filters.append(label, catField, favLabel);
    const rows = node('div', '', 'mesa-preparo-rows');
    rows.id = 'prep-asset-rows';
    body.append(filters, rows);
    function render() {
      rows.replaceChildren();
      const fallback = Object.create(null);
      const stored = localRead('organizer-assets', fallback);
      const entries = dataList().filter(e => {
        const m = stored[e.key];
        return (!cat.value || cat.value === e.kind) && (!fav.checked || !!m?.favorite) &&
          normalize(e.name + ' ' + (m?.tags || '')).includes(normalize(query.value));
      }).sort((a,b) => (Number(!!stored[b.key]?.favorite) - Number(!!stored[a.key]?.favorite)) || a.name.localeCompare(b.name));
      if (!entries.length) rows.append(node('p', tx('Nenhum item encontrado.', 'No entries found.')));
      if (entries.length > 60) rows.append(node('p', tx('Mostrando 60 itens. Refine pelo nome, etiqueta ou categoria.', 'Showing 60 entries. Narrow by name, tag or category.')));
      for (const entry of entries.slice(0,60)) {
        const saved = stored[entry.key] || {};
        const row = node('article', '', 'mesa-preparo-entry');
        row.dataset.entryKind = entry.kind;
        const name = node('strong', entry.name);
        const kind = node('small', tx(...categories[entry.kind]) + (entry.kind === 'clue' && !entry.public ?
          tx(' · restrita', ' · restricted') : ''));
        const actions = node('div', '', 'mesa-preparo-tiles');
        const star = btn(saved.favorite ? '★' : '☆', () => {
          const favorite = star.getAttribute('aria-pressed') !== 'true';
          if (!update({ favorite })) return;
          star.textContent = favorite ? '★' : '☆';
          star.setAttribute('aria-pressed', String(favorite));
          if (fav.checked && !favorite) { render(); fav.focus(); }
        });
        star.setAttribute('aria-label', tx('Favorito: ', 'Favorite: ') + entry.name);
        star.setAttribute('aria-pressed', String(!!saved.favorite));
        actions.append(btn(tx('Abrir', 'Open'), e => goTo(entry, e.currentTarget)), star);
        const tagsForm = node('form', '', 'mesa-preparo-tags');
        const tagsLabel = node('label', tx('Etiquetas', 'Tags'));
        const tags = node('input'); tags.value = typeof saved.tags === 'string' ? saved.tags : ''; tags.maxLength = 120;
        tags.setAttribute('aria-label', tx('Etiquetas de ', 'Tags for ') + entry.name);
        tags.placeholder = tx('Ex.: floresta, NPC, sessão 2', 'E.g. forest, NPC, session 2');
        tagsLabel.append(tags);
        const save = node('button', tx('Salvar', 'Save'), 'btn'); save.type = 'submit';
        tagsForm.append(tagsLabel, save);
        tagsForm.addEventListener('submit', e => {
          e.preventDefault();
          const clean = [...new Set(tags.value.split(',').map(x => x.trim()).filter(Boolean))].slice(0,8).join(', ');
          if (update({ tags: clean })) {
            tags.value = clean; status.textContent = tx('Etiquetas salvas.', 'Tags saved.');
            if (query.value) { render(); query.focus(); }
          }
        });
        function update(change) {
          const latest = Object.assign(Object.create(null), localRead('organizer-assets', {}));
          if (!latest[entry.key] && Object.keys(latest).length >= 500) {
            status.textContent = tx('Limite de 500 itens organizados nesta cadeira.', 'This seat can organize up to 500 items.');
            return false;
          }
          const next = { ...latest[entry.key], ...change };
          if (!next.favorite && !next.tags) delete latest[entry.key];
          else latest[entry.key] = next;
          return localWrite('organizer-assets', latest);
        }
        row.append(name, kind, actions, tagsForm); rows.append(row);
      }
    }
    query.addEventListener('input', render);
    cat.addEventListener('change', render);
    fav.addEventListener('change', render);
    render();
  }
  function showLinks(editId) {
    body.querySelector('.mesa-preparo-links')?.remove();
    const area = node('div', '', 'mesa-preparo-links');
    body.append(area);
    area.append(node('p', tx('Anote como uma pista revelada à mesa se conecta a uma cena pronta. A nota fica privada neste navegador e não copia nem revela o conteúdo da carta.', 'Note how a clue revealed to the table connects to a saved scene. Notes stay in this browser and never copy or reveal the card contents.')));
    const entries = dataList(), byKey = new Map(entries.map(e => [e.key,e]));
    const saved = localRead('investigation-links', []);
    const rows = Array.isArray(saved) ? saved : [];
    const editing = rows.find(x => x.id === editId);
    const list = node('div', '', 'mesa-preparo-rows');
    list.id = 'prep-investigation-rows';
    const form = node('form');
    const [sceneLabel, scene] = picker(tx('Cena pronta', 'Saved scene'), [
      ['', tx('Sem cena', 'No scene')], ...entries.filter(e => e.kind === 'scene').map(e => [e.key, e.name])
    ]);
    scene.id = 'prep-note-scene';
    const [clueLabel, clue] = picker(tx('Pista revelada para todos', 'Clue revealed to everyone'), [
      ['', tx('Sem pista', 'No clue')], ...entries.filter(e => e.kind === 'clue' && e.public).map(e => [e.key, e.name])
    ]);
    clue.id = 'prep-note-clue';
    if (App.state()?.curtain) clueLabel.append(node('small', tx('Abra a cortina para criar vínculos com pistas.', 'Open the curtain to link clues.')));
    const noteLabel = node('label', tx('Nota privada', 'Private note'));
    const note = node('textarea'); note.rows = 3; note.maxLength = 600; note.required = true; note.id = 'prep-note-text'; noteLabel.append(note);
    if (editing) {
      scene.value = byKey.has(editing.scene) ? editing.scene : '';
      clue.value = byKey.get(editing.clue)?.public ? editing.clue : '';
      note.value = editing.note;
    }
    const submit = node('button', editing ? tx('Salvar edição', 'Save changes') : tx('Guardar nota', 'Save note'), 'btn primary');
    submit.type = 'submit';
    form.append(noteLabel, sceneLabel, clueLabel, submit);
    if (editing) form.append(btn(tx('Cancelar edição', 'Cancel edit'), () => showLinks()));
    form.addEventListener('submit', e => {
      e.preventDefault();
      const text = note.value.trim();
      if (!text) return;
      const now = dataList();
      if ((scene.value && !now.some(x => x.kind === 'scene' && x.key === scene.value)) ||
          (clue.value && !now.some(x => x.kind === 'clue' && x.public && x.key === clue.value))) {
        status.textContent = tx('Um dos vínculos mudou. Reabra a investigação para atualizar.', 'A link changed. Reopen Investigation to refresh.');
        return;
      }
      if (!editing && rows.length >= 100) {
        status.textContent = tx('Limite de 100 notas nesta cadeira.', 'This seat can store up to 100 notes.');
        return;
      }
      const row = { id: editing?.id || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2), note: text, scene: scene.value, clue: clue.value };
      const next = editing ? rows.map(x => x.id === row.id ? row : x) : [row, ...rows];
      if (localWrite('investigation-links', next)) {
        showLinks();
        status.textContent = tx('Nota guardada só neste navegador.', 'Saved in this browser only.');
        document.getElementById('prep-note-text')?.focus();
      }
    });
    area.append(form, list);
    if (!rows.length) list.append(node('p', tx('Nenhuma nota de investigação.', 'No investigation notes yet.')));
    for (const row of rows) {
      const card = node('article', '', 'mesa-preparo-entry');
      card.append(node('p', row.note, 'mesa-preparo-note'));
      const actions = node('div', '', 'mesa-preparo-tiles');
      for (const [kind, id] of [['scene', row.scene], ['clue', row.clue]]) {
        if (!id) continue;
        const entry = byKey.get(id);
        if (entry && (kind === 'scene' || entry.public)) actions.append(btn(entry.name, e => goTo(entry, e.currentTarget)));
        else actions.append(node('small', tx('Vínculo indisponível', 'Link unavailable')));
      }
      actions.append(btn(tx('Editar', 'Edit'), () => { showLinks(row.id); document.getElementById('prep-note-text')?.focus(); }), btn(tx('Apagar', 'Remove'), () => {
        if (!confirm(tx('Apagar esta nota privada? As pistas e as cenas não mudam.', 'Delete this private note? Clues and scenes stay unchanged.'))) return;
        if (localWrite('investigation-links', rows.filter(x => x.id !== row.id))) {
          showLinks(); document.getElementById('prep-note-text')?.focus();
        }
      }));
      card.append(actions); list.append(card);
    }
  }
  function showPractice() {
    body.append(node('p', tx('Passe pelo preparo de uma investigação fictícia. Este guia não cria mapa, tokens ou cartas na sua mesa.', 'Walk through a fictional investigation. This guide does not create maps, tokens or cards on your table.')));
    const steps = [
      ['Sala: Farol Apagado', 'Scene: The Dark Lighthouse', 'Salve uma cena de reserva antes de narrar a chegada. Na sua mesa de teste, use Prévia / duplicar para manter o original.', 'Save a spare scene before narrating the arrival. In a test room, use Preview / duplicate to keep the original.'],
      ['Pista: A lanterna quebrada', 'Clue: The broken lantern', 'Guarde a pista até os jogadores encontrarem a lanterna. Só uma pista revelada a todos pode virar um vínculo neste organizador.', 'Keep the clue hidden until the players find the lantern. Only clues revealed to everyone can be linked here.'],
      ['Nota: Pegadas voltam ao farol', 'Note: Footprints lead back to the lighthouse', 'Vincule a pista e a cena com uma nota de investigação. Ela é só sua e não substitui o resumo público da mesa.', 'Link the clue and scene with an investigation note. It is private and does not replace the table’s public recap.']
    ];
    const demo = node('article', '', 'mesa-preparo-entry');
    body.append(demo);
    let at = 0;
    function step() {
      const actions = node('div', '', 'mesa-preparo-tiles');
      if (at) actions.append(btn(tx('Voltar', 'Back'), () => { at--; step(); }));
      if (at < steps.length - 1) actions.append(btn(tx('Próximo', 'Next'), () => { at++; step(); }));
      else actions.append(btn(tx('Abrir investigação', 'Open investigation'), () => openOrganizer(trigger, 'links')));
      demo.replaceChildren(node('small', (at + 1) + ' / ' + steps.length),
        node('strong', tx(steps[at][0], steps[at][1])), node('p', tx(steps[at][2], steps[at][3])), actions);
    }
    step();
  }
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-ready-scene-preview]');
    if (b) openScene(b.dataset.readyScenePreview, b);
  });
  function localize() {
    button.textContent = tx('Preparar sessão', 'Prepare session');
    organize.textContent = tx('Organizador do mestre', 'GM organizer');
    if (dialog.open && showing === 'templates') openTemplates(trigger);
    else if (dialog.open && ['library', 'links', 'practice'].includes(showing)) openOrganizer(trigger, showing);
  }
  window.addEventListener('frontiers:language', localize);
  localize();
  window.FrontiersPrep = { openScene, previewLabel };
})();
