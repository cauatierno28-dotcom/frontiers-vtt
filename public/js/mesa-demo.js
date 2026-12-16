(function () {
  'use strict';
  const App = window.App;
  const actions = document.getElementById('empty-map-actions');
  if (!App || !actions || document.getElementById('empty-demo')) return;
  const tx = (pt, en) => window.FrontiersIdioma?.lang?.() === 'en' ? en : pt;
  const button = document.createElement('button');
  button.id = 'empty-demo';
  button.type = 'button';
  button.className = 'btn';
  button.hidden = true;
  actions.append(button);
  let busy = false;
  const update = () => {
    button.hidden = !App.isMaster() || App.state()?.demoReady !== true;
    button.disabled = busy;
    button.textContent = busy ? tx('Carregando Observatório…', 'Loading Observatory…')
      : tx('✦ Jogar no Observatório (demo)', '✦ Play the Observatory (demo)');
    button.title = tx('Carrega um mapa com grade, paredes, porta e quatro tokens prontos.',
      'Load a map with a grid, walls, a door and four ready-to-play tokens.');
  };
  button.addEventListener('click', async () => {
    if (busy || button.hidden || !App.isMaster() || App.state()?.demoReady !== true) return;
    const code = App.roomCode(), seat = App.memberId();
    const same = () => App.roomCode() === code && App.memberId() === seat;
    busy = true; update();
    window.FrontiersTour?.defer(8000);
    try {
      await App.api('scene.demo');
      if (!same()) return;
      await App.refresh();
      if (same()) App.toast(tx('Observatório pronto: mapa e quatro tokens.', 'Observatory ready: map and four tokens.'));
    } catch (error) {
      if (!same()) return;
      App.toast(error?.status === 409 ? tx('A demonstração só entra numa mesa vazia.', 'The demo can only load on a blank board.')
        : tx('Não confirmei a demonstração. Confira o mapa ou recarregue a mesa.', 'The demo was not confirmed. Check the map or reload the table.'));
      try { await App.refresh(); } catch (_) {}
    } finally { busy = false; update(); window.FrontiersTour?.resume(); }
  });
  App.onState(update);
  window.addEventListener('frontiers:language', update);
  window.addEventListener('popstate', () => queueMicrotask(update));
  update();
})();
