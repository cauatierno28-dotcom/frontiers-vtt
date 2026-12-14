/* Testes de contrato da mesa (sem DOM): token respirando. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import assert from 'node:assert/strict';

const aqui = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(aqui, '..', 'public', 'css', 'app.css'), 'utf8');
const js = readFileSync(join(aqui, '..', 'public', 'js', 'mesa.js'), 'utf8');
let passaram = 0;
const teste = (nome, fn) => { fn(); passaram++; console.log('ok -', nome); };

teste('respiração anima só o corpo do token, com ritmo próprio', () => {
  assert.ok(css.includes('@keyframes token-breathe'));
  assert.ok(css.includes('.token.breathing .token-body'));
  assert.ok(css.includes('var(--breath-dur') && css.includes('var(--breath-delay'));
  assert.ok(js.includes("setProperty('--breath-dur'") && js.includes("setProperty('--breath-delay'"));
});

teste('arrastando, caído e reduced-motion param a respiração', () => {
  assert.ok(css.includes('.token.dragging .token-body'));
  assert.ok(css.includes('.token.down .token-body'));
  assert.ok(/prefers-reduced-motion:reduce\)\{\.token\.breathing \.token-body\{animation:none\}/.test(css));
  assert.ok(js.includes("c.id === 'caido'"), 'condição Caído para de respirar');
  assert.ok(js.includes('!(dragging && dragging.id === t.id)'));
});

teste('ligar/desligar por pessoa, padrão ligado e guardado no aparelho', () => {
  assert.ok(js.includes("localStorage.getItem('fvtt:breathing') !== '0'"));
  assert.ok(js.includes("'hub-breathing'") && js.includes('Tokens respirando'));
  assert.ok(js.includes("localStorage.setItem('fvtt:breathing'"));
});


const html = readFileSync(join(aqui, '..', 'public', 'index.html'), 'utf8');
teste('ping: um símbolo só, marcador pulsante que some sozinho', () => {
  assert.ok(html.includes('id="ping-btn"') && html.includes('id="ping-layer"'));
  assert.ok(css.includes('@keyframes ping-pulse') && css.includes('.ping-marker .ping-name'));
  assert.ok(js.includes('frontiers:ping') && js.includes('2600'), 'some em poucos segundos');
  assert.ok(js.includes('longTimer') && js.includes('550'), 'segurar no mapa também aponta');
});

teste('tocha: um símbolo só, alcance em metros, tipo, direção e abertura configuráveis', () => {
  assert.ok(html.includes('id="tt-light"') && html.includes('id="light-panel"'));
  assert.ok(html.includes('id="light-canvas"'));
  assert.ok(js.includes('id="light-range"') && js.includes('token.light'));
  assert.ok(js.includes('data-light-group="kind"') && js.includes('data-light-group="angle"') &&
    js.includes('light-direction') && js.includes('data-light-group="edge"') && js.includes('rangeM: +ev.target.value'));
});

teste('tocha: círculo quente corta em parede, tremula e respeita reduced-motion', () => {
  assert.ok(js.includes('function drawLight') && js.includes('visibilityPolygon(luz, segs, raio)'));
  assert.ok(js.includes('destination-out') && js.includes('255,190,90'));
  assert.ok(js.includes("matchMedia('(prefers-reduced-motion: reduce)')"));
  assert.ok(css.includes('.token.lit') && css.includes('#light-canvas{z-index:4}'));
  assert.ok(js.includes('S().curtain && !isMaster()'), 'cortina não vaza luz');
});

teste('desenho/texto: um símbolo só, barra com lápis, texto, borracha e cores', () => {
  assert.ok(html.includes('id="draw-btn"') && html.includes('id="draw-layer"'));
  assert.ok(html.includes('data-draw-mode="pencil"') && html.includes('data-draw-mode="text"') &&
    html.includes('data-draw-mode="eraser"') && html.includes('data-draw-color'));
  assert.ok(html.includes('id="draw-text-form"') && html.includes('maxlength="80"'));
  assert.ok(css.includes('#draw-layer') && css.includes('.draw-stroke') && css.includes('.draw-text'));
});

teste('desenho/texto: traço suave, Alt+Z e espectador só vê', () => {
  assert.ok(js.includes('function caminhoTraco') && js.includes('draw.add') &&
    js.includes('draw.remove') && js.includes('draw.move') && js.includes('draw.clear'));
  assert.ok(js.includes("registrarDesfazer('desenhar no mapa'"));
  assert.ok(js.includes('btn.hidden = isSpectator()'), 'espectador não vê o lápis');
  assert.ok(js.includes('if (drawOn && measureOn) setMeasure(false)') &&
    js.includes('if (measureOn && drawOn) setDraw(false)'), 'ferramentas se excluem');
});

teste('reações rápidas: um símbolo, fileira e flutuar sem gravar', () => {
  assert.ok(html.includes('id="react-btn"') && html.includes('id="react-bar"') &&
    html.includes('id="react-layer"'));
  assert.ok(js.includes('function wireReactions') && js.includes('function mostrarReacao') &&
    js.includes("App.api('reaction'") && js.includes('frontiers:reaction'));
  assert.ok(css.includes('.react-float') && css.includes('@keyframes react-rise'));
  const assets = readFileSync(join(aqui, '..', 'public', 'js', 'assets.js'), 'utf8');
  assert.ok(assets.includes('REACOES') &&
    (assets.match(/data:image\/png;base64,/g) || []).length === 10,
    '10 reações pixel art do BaKz embutidas');
});

teste('macros: criar, usar no alvo e mestre confirma ou recusa', () => {
  assert.ok(js.includes('function macrosSectionHtml') && js.includes('macro.add') &&
    js.includes('macro.use') && js.includes('macro.confirm') && js.includes('macro.reject'));
  assert.ok(js.includes('data-macro-confirm') && js.includes('data-macro-reject') &&
    js.includes('esperando o mestre confirmar'));
  assert.ok(css.includes('.macro-pending'));
});

teste('timer de turno: opcional, contagem discreta e aviso sem forçar', () => {
  assert.ok(js.includes('initiative.timer') && js.includes('ini-timer-on') &&
    js.includes('ini-timer-seconds') && js.includes('function renderTurnTimer'));
  assert.ok(js.includes('sem passar o turno sozinho') &&
    js.includes('o mestre decide') && js.includes('setInterval(renderTurnTimer, 500)'));
  assert.ok(css.includes('.turn-timer') && css.includes('.turn-timer.ended'));
});

teste('cartas de pista: cinco tipos com visual próprio roxo', () => {
  ['jornal', 'carta', 'documento', 'cartaz', 'celular'].forEach((k) => {
    assert.ok(js.includes(k + ':') || js.includes("'" + k + "'"), 'tipo ' + k);
    assert.ok(css.includes('.clue-' + k), 'visual ' + k);
  });
  assert.ok(js.includes('hub-handout-kind') && js.includes('data-handout-to'));
  assert.ok(css.includes('.clue-bubble.other'));
});

teste('loja: comprar debita e cai no inventário, mestre vê vendas', () => {
  assert.ok(js.includes('function shopSectionHtml') && js.includes('shop.add') &&
    js.includes('shop.buy') && js.includes('shop.remove'));
  assert.ok(js.includes('data-shop-buy') && js.includes('Vendas') &&
    js.includes('Seu dinheiro na ficha'));
  assert.ok(css.includes('.shop-row'));
});

teste('sons de ambiente: loop junto da música, volume por pessoa', () => {
  assert.ok(html.includes('id="ambience-audio"') && html.includes('id="music-audio"'));
  assert.ok(js.includes('hub-ambience-file') && js.includes('data-ambience-preset') &&
    js.includes("'ambience'") && js.includes('Chuva') && js.includes('Taverna') &&
    js.includes('Floresta'));
  assert.ok(js.includes('fvtt:ambience-volume') && js.includes('fvtt:music-volume') &&
    js.includes('hub-ambience-volume'));
});

teste('clima bonito: gota com respingo, floco cristal, névoa em camadas, noite com lua', () => {
  assert.ok(js.includes('function drawRain') && js.includes('ripples') &&
    js.includes('respingo onde a gota cai'));
  assert.ok(js.includes('function flakeSprite') && js.includes('6 braços') &&
    js.includes('drawImage(flakeSprites'));
  assert.ok(js.includes('function drawFogWeather') && js.includes('manto baixo de névoa'));
  assert.ok(js.includes('function drawNight') && js.includes('lua crescente') &&
    js.includes("['night', 'Noite']"));
});

teste('clima: desligável por pessoa, leve e reduced-motion parado', () => {
  assert.ok(js.includes("localStorage.getItem('fvtt:weather') !== '0'"));
  assert.ok(js.includes("'hub-weather-screen'") && js.includes('Clima na minha tela'));
  assert.ok(js.includes("localStorage.setItem('fvtt:weather'"));
  assert.ok(js.includes('function reducedMotion') && js.includes('quadro parado'));
  assert.ok(js.includes('Math.min(window.devicePixelRatio || 1, 1.5)'), 'DPR limitado');
});

teste('calendário: chip discreto no topo, lua pelo dia, mestre avança', () => {
  assert.ok(html.includes('id="calendar-chip"'));
  assert.ok(css.includes('.calendar-chip'));
  assert.ok(js.includes('function moonPhase') && js.includes('MOON_CYCLE = 28') &&
    js.includes('Lua cheia') && js.includes('function renderCalendar'));
  assert.ok(js.includes('hub-cal-start') && js.includes('data-cal-advance') &&
    js.includes('hub-cal-dawn') && js.includes('hub-cal-dusk') &&
    js.includes("'calendar'"));
});

teste('diário duplo: resumo da mesa + pessoal privado', () => {
  assert.ok(js.includes('function journalSectionHtml') &&
    js.includes('Resumo da mesa') && js.includes('Meu diário pessoal'));
  assert.ok(js.includes('hub-journal-save') && js.includes('hub-journal-add') &&
    js.includes('data-journal-remove'));
  assert.ok(js.includes("'journal.summary'") && js.includes("'journal.add'") &&
    js.includes("'journal.remove'"));
  assert.ok(css.includes('.journal-summary') && css.includes('.journal-entry'));
});

teste('props: grade medieval/cartoon, imagem própria e Alt+Z', () => {
  assert.ok(html.includes('id="prop-layer"') && html.includes('id="prop-tools"'));
  assert.ok(js.includes('function renderProps') && js.includes('function selectProp') &&
    js.includes('function wireProps'));
  assert.ok(js.includes('hub-prop-style') && js.includes('data-prop-add') &&
    js.includes('hub-prop-file') && js.includes('Imagem minha como prop'));
  assert.ok(js.includes("'prop.add'") && js.includes("'prop.move'") &&
    js.includes("'prop.remove'") && js.includes('registrarDesfazer'));
  assert.ok(css.includes('.prop{') && css.includes('.prop-grid') &&
    css.includes('#prop-tools'));
});

teste('biblioteca da conta: opcional, salvar e reusar entre mesas', () => {
  const app = readFileSync(join(aqui, '..', 'public', 'js', 'app.js'), 'utf8');
  assert.ok(app.includes('/api/account/register') && app.includes('/api/account/login') &&
    app.includes('/api/account/library') && app.includes('fvtt:account-token'));
  assert.ok(js.includes('function librarySectionHtml') &&
    js.includes('Biblioteca da conta') && js.includes('Entrar na mesa continua sem login'));
  assert.ok(js.includes('hub-library-save-map') && js.includes('hub-library-save-token') &&
    js.includes('hub-library-save-prop') && js.includes('data-library-save-handout'));
  assert.ok(js.includes('function usarItemBiblioteca') && js.includes('data-library-use') &&
    js.includes('data-library-remove'));
  assert.ok(css.includes('.library-row') && css.includes('.library-kind'));
});

teste('segredo revelado: mestre guarda escondido e revela p/ tela de todos', () => {
  const app = readFileSync(join(aqui, '..', 'public', 'js', 'app.js'), 'utf8');
  assert.ok(html.includes('id="secret-pop"') && html.includes('id="secret-pop-close"'));
  assert.ok(js.includes('Segredo revelado') && js.includes('hub-secret-title') &&
    js.includes('hub-secret-add') && js.includes('data-secret-reveal') &&
    js.includes('data-secret-remove') && js.includes('data-secret-view'));
  assert.ok(js.includes("'secret.add'") && js.includes("'secret.reveal'") &&
    js.includes("'secret.remove'") && js.includes('function renderSecrets') &&
    js.includes('function showSecret'));
  assert.ok(app.includes("addEventListener('secrets'") &&
    app.includes('revealedSecretId'));
  assert.ok(css.includes('#secret-pop') && css.includes('@keyframes secret-in') &&
    /prefers-reduced-motion:reduce\)\{#secret-pop\.secret-in\{animation:none\}/.test(css));
});

teste('movimento suave: transform, interpolação remota, rAF e inércia', () => {
  assert.ok(js.includes('function placeEl') &&
    js.includes("translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%)"));
  assert.ok(!js.includes("el.style.left = t.x") && !js.includes("el.style.left = prop.x"),
    'token/prop não se movem mais por left/top');
  assert.ok(js.includes('function animateElTo') && js.includes('dur: 190') &&
    js.includes('Math.pow(1 - k, 3)'), 'easeOutCubic entre ecos do servidor');
  assert.ok(js.includes('function scheduleView') && js.includes('function scheduleFogLight'),
    'pan/pinça/zoom coalescem em 1 applyView por frame');
  assert.ok(js.includes('function deslizarPan') && js.includes('panVel') &&
    js.includes('reducedMotion()'), 'inércia do pan respeita reduced-motion');
  assert.ok(js.includes('Math.exp(-Math.max(-240, Math.min(240, delta)) * 0.0016)'),
    'zoom proporcional ao gesto, sem salto fixo');
  assert.ok(js.includes('function renderNow') && js.includes('renderRAF'),
    'render coalescido por frame');
  assert.ok(js.includes('sigMapa === mapSig') && js.includes('sigChat === chatSig'),
    'mapa/chat não redesenham quando nada mudou');
  assert.ok(css.includes('@keyframes drawer-in') && css.includes('@keyframes pop-in') &&
    css.includes('.token.dragging{cursor:grabbing;z-index:30!important;will-change:transform}'));
});

teste('plugins: gaveta do mestre, opcional e sem poluir desligado', () => {
  assert.ok(js.includes('function pluginsSectionHtml') && js.includes('🧩 Plugins'));
  assert.ok(js.includes('plugin.set') && js.includes('function pluginOn'));
  assert.ok(js.includes('Desligado, não aparece pra ninguém'));
});

teste('combate semi-automático: alvos, área, defesa e cura atrás do plugin', () => {
  assert.ok(js.includes("pluginOn('combat')") && js.includes('Combate semi-automático'));
  assert.ok(js.includes('data-macro-target-check') && js.includes('macro-area'));
  assert.ok(js.includes('macro-kind') && js.includes('vs defesa'));
});

teste('biblioteca de VFX: catálogo ampliado com sentidos, seletor e prévia', () => {
  assert.ok(js.includes('VFX_FAMILIES') && js.includes('VFX_VARIANTS'));
  assert.ok((js.match(/\['(fogo|gelo|raio|cura|escudo|veneno|explosao|portal|flechas|sombra|luz|terra)'/g) || []).length >= 12);
  assert.ok(js.includes('data-vfx-pick') && js.includes('visao') && js.includes('sonar'));
  assert.ok(js.includes('function tocarVfx') && js.includes('frontiers:vfx'));
  assert.ok(html.includes('id="vfx-canvas"') && css.includes('.vfx-grid'));
});

teste('habilidade/magia custom: tabela por faixa, custo, alvo e VFX', () => {
  assert.ok(js.includes('function abilitiesSectionHtml') && js.includes('Tabela por faixa'));
  assert.ok(js.includes('ability.add') && js.includes('ability.use'));
  assert.ok(js.includes('ability.confirm') && js.includes('ability.reject'));
  assert.ok(js.includes('ability-vfx') && js.includes('Escola/elemento'));
  assert.ok(js.includes('1-5: Ganha 1 ponto de sorte'));
});

teste('efeito visual e dano flutuante atrás do plugin', () => {
  assert.ok(js.includes('function mostrarEfeito') && js.includes('float-layer'));
  assert.ok(js.includes('data-effect-play') && js.includes('frontiers:effect'));
  assert.ok(css.includes('.float-num') && css.includes('@keyframes float-rise'));
  assert.ok(css.includes('.token.fx-glow-escudo'));
});

teste('emboscada num clique atrás do plugin', () => {
  assert.ok(js.includes('hub-ambush') && js.includes('ambush.reveal'));
  assert.ok(js.includes('Revelar emboscada'));
});

teste('subir de nível atrás do plugin', () => {
  assert.ok(js.includes("pluginOn('level')") && js.includes('level.up'));
  assert.ok(js.includes('Pontos de habilidade'));
});

teste('equipamento soma bônus e desequipar desconta', () => {
  assert.ok(js.includes("pluginOn('equipment')") && js.includes('equipment.toggle'));
  assert.ok(js.includes('Equipado soma sozinho'));
});

teste('bestiário privado do mestre atrás do plugin', () => {
  assert.ok(js.includes("pluginOn('bestiary')") && js.includes('bestiary.spawn'));
  assert.ok(js.includes('Monstros teus, privados'));
});

teste('mapa-múndi clicável atrás do plugin', () => {
  assert.ok(js.includes("pluginOn('worldmap')") && js.includes('worldmap.region.open'));
  assert.ok(js.includes('data-world-region') && css.includes('.worldmap-pin'));
  assert.ok(js.includes('spoiler'));
});

teste('busca na mesa atrás do plugin, só no que a pessoa vê', () => {
  assert.ok(js.includes("pluginOn('search')") && js.includes('resultadosBusca'));
  assert.ok(js.includes('data-search-go') && js.includes('focarNoMapa'));
  assert.ok(js.includes('no que você pode ver'));
});

teste('histórico da sessão atrás do plugin', () => {
  assert.ok(js.includes("pluginOn('history')") && js.includes('historySectionHtml'));
  assert.ok(css.includes('.history-row'));
});

teste('exportar/importar campanha atrás do plugin, só mestre', () => {
  assert.ok(js.includes("pluginOn('export')") && js.includes('campaign.export'));
  assert.ok(js.includes('campaign.import') && js.includes('Sem senha, sem sessão'));
});

teste('árvore de habilidades custom atrás do plugin', () => {
  assert.ok(js.includes("pluginOn('skilltree')") && js.includes('skillTreeSectionHtml'));
  assert.ok(js.includes('sem sistema imposto') && css.includes('.skilltree-node'));
});

teste('missões da campanha atrás do plugin', () => {
  assert.ok(js.includes("pluginOn('quests')") && js.includes('questsSectionHtml'));
});

teste('convite QR atrás do plugin, gerado no aparelho', () => {
  assert.ok(js.includes("pluginOn('qrinvite')") && js.includes('FrontiersQR.desenhar'));
  assert.ok(js.includes('link não passa por serviço nenhum'));
});

teste('movimento por turno atrás do plugin', () => {
  assert.ok(js.includes("pluginOn('movelimit')") && js.includes('moveLimitSectionHtml'));
});

teste('reação atrás do plugin com confirmação', () => {
  assert.ok(js.includes("pluginOn('reaction')") && js.includes('reactionsSectionHtml'));
});

teste('terreno atrás do plugin com camada no mapa', () => {
  assert.ok(js.includes("pluginOn('terrain')") && js.includes('renderTerrain'));
  assert.ok(css.includes('.terrain-cobertura'));
});

teste('crítico atrás do plugin com banner', () => {
  assert.ok(js.includes("pluginOn('crit')") && js.includes('checarCriticos'));
  assert.ok(css.includes('.crit-banner'));
});

teste('mochila atrás do plugin com barra de carga', () => {
  assert.ok(js.includes("pluginOn('backpack')") && js.includes('backpackSectionHtml'));
  assert.ok(css.includes('.backpack-bar'));
});

teste('sobrevivência atrás do plugin', () => {
  assert.ok(js.includes("pluginOn('survival')") && js.includes('survivalSectionHtml'));
});

teste('facções atrás do plugin', () => {
  assert.ok(js.includes("pluginOn('factions')") && js.includes('factionsSectionHtml'));
});

teste('NPC balão atrás do plugin', () => {
  assert.ok(js.includes("pluginOn('npctalk')") && js.includes('mostrarFalaNpc'));
  assert.ok(css.includes('.npc-bubble'));
});

teste('gerador atrás do plugin', () => {
  assert.ok(js.includes("pluginOn('generator')") && js.includes('generatorSectionHtml'));
});

teste('desfazer é Ctrl+Z/Cmd+Z, não Alt+Z; botão Voltar segue', () => {
  assert.ok(js.includes('(ev.ctrlKey || ev.metaKey)'));
  assert.ok(js.includes('Ctrl+Z'));
  assert.ok(!js.includes('Alt+Z'));
  const html = readFileSync(join(aqui, '..', 'public', 'index.html'), 'utf8');
  assert.ok(html.includes('id="undo-btn"') && html.includes('Voltar (Ctrl+Z)'));
  assert.ok(!html.includes('Alt+Z'));
});

teste('enquete atrás do plugin', () => {
  assert.ok(js.includes("pluginOn('poll')") && js.includes('pollSectionHtml'));
});

teste('presença atrás do plugin com digitando', () => {
  assert.ok(js.includes("pluginOn('presence')") && js.includes('mostrarDigitando'));
});

console.log('\n' + passaram + ' testes de mesa passaram.');
