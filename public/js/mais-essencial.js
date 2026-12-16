/* Progressive disclosure for More. Existing sections still own controls and permissions. */
(function () {
  'use strict';
  var expanded = false;
  var essential = new Set(['Mesa', 'Mapa', 'Mestre', 'Cenas prontas', 'Novo token', 'Meu token', 'Cartas de pista', '📖 Diário da campanha']);
  var copy = {
    pt: ['Essenciais', 'Mais ferramentas', 'Veja as ferramentas por categoria ou busque em todo o menu.'],
    en: ['Essentials', 'More tools', 'Browse tools by category or search the entire menu.']
  };
  window.FrontiersMais = {
    prepare: function (tabs, change, reset) {
      var idioma = window.FrontiersIdioma;
      var text = copy[idioma.lang() === 'en' ? 'en' : 'pt'];
      var first = tabs.querySelector('button[data-grupo=""]');
      var details = document.createElement('details');
      var summary = document.createElement('summary');
      var description = document.createElement('p');
      var row = document.createElement('div');
      details.className = 'hub-more-tools';
      row.className = 'hub-more-categories';
      summary.textContent = text[1];
      description.className = 'muted';
      description.textContent = text[2];
      first.textContent = text[0];
      details.open = expanded;
      Array.from(tabs.querySelectorAll('button[data-grupo]')).slice(1).forEach(function (button) { row.append(button); });
      details.append(summary, description, row);
      tabs.append(details);
      first.addEventListener('click', function () { expanded = false; details.open = false; change(); });
      details.addEventListener('toggle', function () {
        if (expanded === details.open) return;
        expanded = details.open;
        if (!expanded) reset();
        else change();
      });
      return {
        sync: function (group) {
          if (group && !details.open) { expanded = true; details.open = true; }
        },
        hides: function (section, group, query) {
          if (group || query || details.open) return false;
          var heading = section.querySelector('h3');
          return !heading || !essential.has(idioma.source(heading.textContent));
        }
      };
    },
    reset: function () { expanded = false; }
  };
})();
