(function () {
  'use strict';
  var app=window.App, $=function (id) { return document.getElementById(id); };
  var button=$('scrawl-toggle'), panel=$('scrawl-painel'), close=$('scrawl-fechar'), exp=$('scrawl-expandir');
  var frame=$('scrawl-editor'), wait=$('scrawl-espera');
  if (!app || !button || !panel || !frame) return;
  var T=window.FrontiersIdioma.t;
  var editor='https://app.dungeonscrawl.com/', activated=false, delay=null, previousRoom=null;
  function resetWait() {
    clearTimeout(delay);delay=null;
    wait.hidden=true;frame.removeAttribute('aria-busy');
  }
  function setOpen(open,restore) {
    panel.hidden=!open;
    button.setAttribute('aria-expanded',String(open));
    button.setAttribute('aria-label',T(open?'Fechar Dungeon Scrawl':'Abrir Dungeon Scrawl'));
    if (!open) { if (restore && !button.hidden) button.focus({preventScroll:true});return; }
    if (!activated) {
      activated=true;
      wait.hidden=false;frame.setAttribute('aria-busy','true');frame.src=editor;
      delay=setTimeout(resetWait,11000);  // Não presume sucesso se um navegador bloquear o iframe.
    }
    close.focus({preventScroll:true});
  }
  frame.addEventListener('load',function(){ if(activated && frame.getAttribute('src'))resetWait(); });
  function syncRole() {
    var room=app.roomCode(), master=app.isMaster();
    if (previousRoom!==null && previousRoom!==room) setOpen(false,false);
    previousRoom=room||null;
    button.hidden=!master;
    if (!master && !panel.hidden) setOpen(false,false);
  }
  button.addEventListener('click',function () { if (app.isMaster())setOpen(panel.hidden,!panel.hidden); });
  close.addEventListener('click',function () { setOpen(false,true); });
  exp.addEventListener('click',function(){
    var expanded=panel.classList.toggle('scrawl-expandido');
    exp.setAttribute('aria-pressed',String(expanded));
    exp.textContent=T(expanded?'Reduzir':'Expandir');
  });
  panel.addEventListener('keydown',function(e){ if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setOpen(false,true);} });
  window.addEventListener('frontiers:language',function(){
    exp.textContent=T(exp.getAttribute('aria-pressed')==='true'?'Reduzir':'Expandir');
    button.setAttribute('aria-label',T(panel.hidden?'Abrir Dungeon Scrawl':'Fechar Dungeon Scrawl'));
  });
  app.onState(syncRole); syncRole();
})();
