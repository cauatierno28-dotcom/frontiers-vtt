/* Interface only: no canvas, sockets, physics or game state. */
(() => {
  'use strict';
  const root = document.documentElement, home = document.getElementById('home');
  if (!home) return;
  const setting = 'fvtt:horizonte-animacoes';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const controls = [...document.querySelectorAll('.h-motion-button')];
  let off = false, frame = 0, old = null, next = null;
  try { off = localStorage.getItem(setting) === '0'; } catch (_) {}
  const reduced = () => off || motion.matches;
  function clearBeam() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0; next = null;
    if (old) old.removeAttribute('data-iluminado');
    old = null;
  }
  const tr = text => window.FrontiersIdioma?.t(text) || text;
  function update() {
    root.dataset.hMotion = reduced() ? 'reduce' : 'on';
    for (const button of controls) {
      button.setAttribute('aria-pressed',String(!reduced()));
      button.disabled = motion.matches;
      button.querySelector('span').textContent = tr(motion.matches ? 'Movimento reduzido pelo sistema' :
        off ? 'Animações desligadas' : 'Animações ligadas');
    }
    if (reduced()) clearBeam();
  }
  controls.forEach(b => b.addEventListener('click', () => {
    if (motion.matches) return;
    off = !off;
    try { localStorage.setItem(setting,off?'0':'1'); } catch (_) {}
    update();
  }));
  motion.addEventListener('change',update);
  window.addEventListener('frontiers:language',update);
  window.addEventListener('storage',e => {if(e.key===setting||e.key===null){off=e.newValue==='0';update();}});
  function visibility() {
    root.toggleAttribute('data-h-inativo',document.hidden);
    if(document.hidden)clearBeam();
  }
  document.addEventListener('visibilitychange',visibility);
  home.addEventListener('pointerleave',clearBeam);
  home.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||reduced()||document.hidden||home.hidden)return;
    const card=e.target.closest('[data-feixe]');
    if(!card){if(old||next)clearBeam();return;}
    next={card,x:e.clientX,y:e.clientY};
    if(frame)return;
    frame=requestAnimationFrame(()=>{
      frame=0;if(!next||reduced()||home.hidden)return;
      const {card,x,y}=next,r=card.getBoundingClientRect();
      if(old&&old!==card)old.removeAttribute('data-iluminado');
      old=card;
      card.style.setProperty('--feixe-x',Math.round(x-r.left)+'px');
      card.style.setProperty('--feixe-y',Math.round(y-r.top)+'px');
      card.setAttribute('data-iluminado','');
    });
  },{passive:true});
  if(typeof ResizeObserver==='function'){
    new ResizeObserver(()=>{if(home.hidden)clearBeam();}).observe(home);
  }
  visibility();update();
})();
