/* Hold a table tool to read its label, without firing its usual tap. */
(function(){
  'use strict';
  const table = document.getElementById('table');
  if (!table || document.getElementById('table-touch-label')) return;
  const types = '.icon-btn,.nav-btn,[data-label],#touch-camera,#touch-clean,#sync-room,#trilha-toggle,#scrawl-toggle,#music-mute,#ability-hotbar-config';
  const tip = document.createElement('span');
  tip.id = 'table-touch-label';tip.className='table-touch-label';tip.hidden=true;
  // The controls themselves already have accessible names; the visual
  // duplicate must not interrupt screen readers or move keyboard focus.
  tip.setAttribute('aria-hidden','true');document.body.append(tip);
  const HOLD=500, MOVE=10;
  let active=null, shownTimer=null, suppressed=null;
  function hide(){
    clearTimeout(shownTimer);shownTimer=null;tip.hidden=true;tip.textContent='';
  }
  function cancel(){
    if(active){clearTimeout(active.timer);active.cancelled=true;}
    hide();
  }
  function tool(target){
    const button=target instanceof Element ? target.closest('button') : null;
    if(!button || !table.contains(button) || table.hidden || button.disabled ||
       button.getAttribute('aria-disabled')==='true' || !button.matches(types) ||
       button.closest('#stage') && !button.matches('.icon-btn,[data-label]')) return null;
    return button;
  }
  function name(button){
    const label=(button.getAttribute('data-label')||button.getAttribute('aria-label')||button.getAttribute('title')||'').trim();
    return window.FrontiersIdioma?.t?.(label)||label;
  }
  function reveal(gesture){
    if(active!==gesture || gesture.cancelled || !tool(gesture.target))return;
    const button=gesture.target,text=name(button),rect=button.getBoundingClientRect();
    if(!text||rect.width===0||rect.height===0)return;
    gesture.held=true;
    tip.textContent=text;tip.hidden=false;
    const {width,height}=tip.getBoundingClientRect();
    const viewport=window.visualViewport;
    const vx=viewport?.offsetLeft||0,vy=viewport?.offsetTop||0;
    const vw=viewport?.width||document.documentElement.clientWidth;
    const vh=viewport?.height||document.documentElement.clientHeight;
    const edge=8,gap=8;
    const left=Math.max(vx+edge,Math.min(rect.left+(rect.width-width)/2,vx+vw-width-edge));
    const up=rect.top-height-gap,down=rect.bottom+gap;
    const top=up>=vy+edge?up:Math.min(down,vy+vh-height-edge);
    tip.style.left=left+'px';tip.style.top=Math.max(vy+edge,top)+'px';
  }
  function down(ev){
    // A second touch dismisses the coach mark and must never turn its first
    // pointer into a click if the player starts to pan/pinch instead.
    if(ev.pointerType==='touch'&&!ev.isPrimary){cancel();return;}
    if(active){clearTimeout(active.timer);active=null;}hide();
    suppressed=null;
    if(ev.pointerType!=='touch'||!ev.isPrimary)return;
    const target=tool(ev.target);if(!target||!name(target))return;
    const gesture={target,id:ev.pointerId,x:ev.clientX,y:ev.clientY,cancelled:false,held:false};
    active=gesture;gesture.timer=setTimeout(()=>reveal(gesture),HOLD);
  }
  function move(ev){
    if(!active||active.id!==ev.pointerId)return;
    if(Math.hypot(ev.clientX-active.x,ev.clientY-active.y)>MOVE)cancel();
  }
  function finish(ev){
    const gesture=active;if(!gesture||gesture.id!==ev.pointerId)return;
    clearTimeout(gesture.timer);active=null;
    const travelled=Math.hypot(ev.clientX-gesture.x,ev.clientY-gesture.y)>MOVE;
    if(gesture.held||gesture.cancelled||travelled||ev.type==='pointercancel'){
      suppressed={target:gesture.target,x:ev.clientX,y:ev.clientY,at:performance.now()};
      // Some existing touch controls execute on pointerup before the browser
      // emits its compatibility click. Guard both events for a consumed hold.
      if(ev.type!=='pointercancel'){ev.preventDefault();ev.stopImmediatePropagation();}
      if(gesture.held&&!gesture.cancelled&&!travelled&&ev.type==='pointerup')shownTimer=setTimeout(hide,900);
      else hide();
    }else hide();
  }
  function click(ev){
    if(!suppressed||!ev.detail||ev.pointerType==='mouse'&&!ev.sourceCapabilities?.firesTouchEvents)return;
    const recent=performance.now()-suppressed.at<850;
    if(recent&&(suppressed.target.contains(ev.target)||
       Math.hypot(ev.clientX-suppressed.x,ev.clientY-suppressed.y)<=12)){
      ev.preventDefault();ev.stopImmediatePropagation();
    }
    suppressed=null;
  }
  window.addEventListener('pointerdown',down,true);
  window.addEventListener('pointermove',move,true);
  window.addEventListener('pointerup',finish,true);
  window.addEventListener('pointercancel',finish,true);
  window.addEventListener('click',click,true);
  window.addEventListener('contextmenu',ev=>{
    if(active&&active.target.contains(ev.target)){ev.preventDefault();}
  },true);
  window.addEventListener('wheel',cancel,{passive:true,capture:true});
  window.addEventListener('scroll',cancel,{passive:true,capture:true});
  window.addEventListener('resize',cancel);
  window.addEventListener('blur',cancel);
  document.addEventListener('visibilitychange',cancel);
  window.addEventListener('frontiers:language',cancel);
})();
