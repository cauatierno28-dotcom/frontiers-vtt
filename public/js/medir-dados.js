/* Optional local frame pacing test. No network, device identifiers, roll values or storage. */
(function () {
  'use strict';
  var wrap=document.getElementById('dice-diag');
  if(!wrap)return;
  var summary=wrap.querySelector('summary'), help=wrap.querySelector('p'), status=wrap.querySelector('output'), button=wrap.querySelector('button');
  var armed=false, run=null, samples=[], raf=0, timeout=0, interruption=false;
  var table=document.getElementById('table');
  function en(){return document.documentElement.lang==='en';}
  function paint(){
    var english=en();
    summary.textContent=english?'Dice frame-rate test':'Medir FPS dos dados';
    help.textContent=english?'Run three rolls in the same view. This test stays on this device.':'Faça três rolagens na mesma visualização. O teste fica só neste aparelho.';
    button.textContent=armed?(english?'Cancel test':'Cancelar teste'):(english?'Start test':'Iniciar teste');
    if(interruption){status.textContent=english?'Test interrupted. Keep this tab open and start again.':'Teste interrompido. Mantenha esta aba aberta e inicie de novo.';return;}
    if(samples.length===3){
      var frames=samples.flat();
      if(!frames.length){status.textContent=english?'No animation was measured. Enable dice animations and retry.':'Não deu para medir animação. Ative a animação dos dados e repita.';return;}
      var ordered=frames.slice().sort(function(a,b){return a-b;});
      var fps=Math.round(1000*frames.length/frames.reduce(function(a,b){return a+b;},0));
      var p95=Math.round(ordered[Math.ceil(ordered.length*.95)-1]);
      var slow=Math.round(100*frames.filter(function(n){return n>33.33;}).length/frames.length);
      status.textContent=english?fps+' FPS avg · 95% of frames ≤ '+p95+' ms · '+slow+'% above 33 ms':
        fps+' FPS em média · 95% dos quadros em até '+p95+' ms · '+slow+'% acima de 33 ms';
    }else if(armed){
      status.textContent=samples.length+'/3 '+(english?'rolls measured. Return to the table to roll.':'rolagens medidas. Volte para a mesa e role os dados.');
    }else status.textContent='';
  }
  function stopRun(){cancelAnimationFrame(raf);clearTimeout(timeout);var prev=run;run=null;return prev;}
  function cancel(interrupted){stopRun();armed=false;samples=[];interruption=interrupted;paint();}
  button.addEventListener('click',function(){
    if(armed){cancel(false);return;}
    armed=true;samples=[];interruption=false;paint();
    var drawer=wrap.closest('.drawer');
    if(drawer){
      var tableButton=document.getElementById('nav-map');if(tableButton)tableButton.click();
    }
  });
  window.addEventListener('frontiers:language',paint);
  window.addEventListener('fvtt:roll-animation-start',function(e){
    if(!armed||run||document.hidden||table.hidden||!e.detail?.id)return;
    var measuring=run={id:e.detail.id,t:0,frames:[]};
    function frame(ts){
      if(run!==measuring)return;
      if(measuring.t && ts>measuring.t && measuring.frames.length<1200)measuring.frames.push(ts-measuring.t);
      measuring.t=ts;raf=requestAnimationFrame(frame);
    }
    raf=requestAnimationFrame(frame);
    timeout=setTimeout(function(){if(run===measuring)cancel(true);},22000);
  });
  window.addEventListener('fvtt:roll-revealed',function(e){
    if(!armed||!run||e.detail?.id!==run.id)return;
    var prev=stopRun();
    samples.push(prev.frames.length>=5?prev.frames:[]);
    if(samples.length===3)armed=false;
    paint();
  });
  document.addEventListener('visibilitychange',function(){if(armed&&document.hidden)cancel(true);});
  new MutationObserver(function(){if(armed&&table.hidden)cancel(false);}).observe(table,{attributes:true,attributeFilter:['hidden']});
  paint();
})();
