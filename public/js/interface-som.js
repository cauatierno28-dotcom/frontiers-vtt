/* Optional per-device UI feedback. No network calls, map sounds or game events. */
(() => {
  'use strict';
  const AC=window.AudioContext||window.webkitAudioContext, key='fvtt:ui-sound:v1';
  let enabled=false,ctx=null,last=-Infinity;
  try { enabled=localStorage.getItem(key)==='1'; } catch (_) {}
  const controls=()=>document.querySelectorAll('[data-ui-sound]');
  const tr=s=>window.FrontiersIdioma?.t(s)||s;
  function render(){
    const supported=!!AC;
    for(const el of controls()){
      el.disabled=!supported;
      el.setAttribute('aria-pressed',String(supported&&enabled));
      el.setAttribute('aria-label',tr('Sons da interface'));
      const label=el.querySelector('span');
      if(label)label.textContent=tr(!supported?'Sons indisponíveis neste aparelho':enabled?'Sons da interface: ligados':'Sons da interface: desligados');
    }
  }
  function tone(toggle=false){
    if(!AC||!enabled||document.hidden||performance.now()-last<100)return;
    last=performance.now();
    try{
      if(!ctx)ctx=new AC();
      if(ctx.state==='suspended')ctx.resume().catch(()=>{});
      if(ctx.state!=='running'&&ctx.state!=='suspended')return;
      const t=ctx.currentTime+.004,o=ctx.createOscillator(),g=ctx.createGain(),length=toggle?.09:.038;
      o.type='triangle';
      o.frequency.setValueAtTime(toggle?540:340,t);
      o.frequency.exponentialRampToValueAtTime(toggle?760:220,t+length);
      g.gain.setValueAtTime(.0001,t);
      g.gain.exponentialRampToValueAtTime(toggle?.036:.018,t+.006);
      g.gain.exponentialRampToValueAtTime(.0001,t+length);
      o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+length+.006);
      o.onended=()=>{o.disconnect();g.disconnect();};
    }catch(_){}
  }
  document.addEventListener('click',ev=>{
    if(!ev.isTrusted||!(ev.target instanceof Element))return;
    const control=ev.target.closest('[data-ui-sound]');
    if(control&&!control.disabled){
      enabled=!enabled;try{localStorage.setItem(key,enabled?'1':'0');}catch(_){}
      render();if(enabled)tone(true);return;
    }
    if(!enabled||ev.target.closest('#stage,[data-ui-sound],input,textarea,select,[contenteditable=true]'))return;
    const button=ev.target.closest('button,a[href],summary,[role=button]');
    if(!button||button.disabled||button.getAttribute('aria-disabled')==='true'||button.closest('[inert]'))return;
    tone();
  },{passive:true});
  window.addEventListener('frontiers:language',render);
  window.addEventListener('storage',ev=>{if(ev.key===key||ev.key===null){enabled=ev.newValue==='1';render();}});
  render();
})();
