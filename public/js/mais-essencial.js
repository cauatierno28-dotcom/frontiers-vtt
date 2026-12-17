/* Keep the session and preparation entry points short. Search still sees
   every section available to the current role. */
(function () {
  'use strict';
  var play = new Set(['Mesa','Meu token','Cartas de pista','📖 Diário da campanha','📺 Live — tela limpa']);
  var prep = new Set(['Mapa','Mestre','Cenas prontas','Novo token']);
  window.FrontiersMais = {
    prepare: function (tabs) {
      var t=window.FrontiersIdioma.t;
      tabs.setAttribute('role','group');
      tabs.setAttribute('aria-label',t('Categorias da mesa'));
      var first=tabs.querySelector('button[data-grupo=""]');
      if(first)first.textContent=t('Essenciais');
      return {hides:function (section, group, query, role) {
        if(group||query)return false;
        var heading=section.querySelector('h3');
        return !heading||!(role==='master'?prep:play).has(window.FrontiersIdioma.source(heading.textContent));
      }};
    },
    reset: function () {}
  };
})();
