/* Ambiente da mesa: clima, luz, sons, reações e temporizadores.
   Frente 14: gerador de cenário pronto e carimbos do editor removidos. */
var WEATHER={canvas:null,particles:[],raf:0,last:0};
function ensureWeatherCanvas(){
  if(WEATHER.canvas)return WEATHER.canvas;
  var cv=document.createElement('canvas');cv.id='fx-weather';cv.setAttribute('aria-hidden','true');
  document.body.appendChild(cv);
  var tint=document.createElement('div');tint.id='fx-light-tint';tint.setAttribute('aria-hidden','true');
  document.body.appendChild(tint);
  WEATHER.canvas=cv;return cv;
}
function applyAmbience(broadcast){
  if(!S.ambience)S.ambience={weather:'nenhum',light:'dia'};
  ensureWeatherCanvas();
  /* Frente 13: plugin Clima e luz desligado = tela limpa aqui,
     mesmo que o mestre publique chuva p/ a mesa. */
  var shown=(typeof pluginOn==='function'&&!pluginOn('clima-luz'))
    ?{weather:'nenhum',light:'dia'}:S.ambience;
  var tint=$('#fx-light-tint');
  if(tint)tint.className=shown.light==='noite'?'fx-tint-noite':shown.light==='entardecer'?'fx-tint-entardecer':'';
  seedWeatherParticles(window.innerWidth,window.innerHeight,shown.weather,WEATHER);
  startWeatherLoop();
  if(broadcast&&isHost()&&!curtainActive()){
    broadcastFiltered(function(){return{kind:'fx-ambience',ambience:S.ambience}});
  }
}
function seedWeatherParticles(w,h,kind,store){
  var count=kind==='chuva'?130:kind==='neve'?90:kind==='brasas'?46:kind==='vagalumes'?34:kind==='neblina'?16:0;
  if(window.innerWidth<760)count=Math.floor(count*0.6);
  store.particles=[];
  for(var i=0;i<count;i++)store.particles.push({
    x:Math.random()*w,y:Math.random()*h,
    s:0.5+Math.random(),ph:Math.random()*6.2832,
    vx:(Math.random()-0.5),vy:0.4+Math.random()});
}
function drawWeather(ctx,w,h,kind,particles,t){
  ctx.clearRect(0,0,w,h);
  if(kind==='nenhum'||!kind)return;
  particles.forEach(function(p){
    if(kind==='chuva'){
      p.y+=11*p.s;p.x+=2.2*p.s;
      ctx.strokeStyle='rgba(174,214,240,0.5)';ctx.lineWidth=1.2;
      ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-3,p.y+13*p.s);ctx.stroke();
    }else if(kind==='neve'){
      p.y+=0.9*p.s;p.x+=Math.sin(t/900+p.ph)*0.7;
      ctx.fillStyle='rgba(248,252,255,0.88)';
      circ(ctx,p.x,p.y,1.4+p.s*1.8);ctx.fill();
    }else if(kind==='brasas'){
      p.y-=0.7*p.s;p.x+=Math.sin(t/500+p.ph)*0.9;
      ctx.fillStyle='rgba(255,'+(140+Math.floor(70*Math.sin(t/300+p.ph)))+',50,0.9)';
      ctx.shadowColor='#ff8a2a';ctx.shadowBlur=8;
      circ(ctx,p.x,p.y,1.3+p.s*1.4);ctx.fill();ctx.shadowBlur=0;
    }else if(kind==='vagalumes'){
      p.x+=Math.sin(t/1400+p.ph)*0.6;p.y+=Math.cos(t/1700+p.ph)*0.45;
      var glow=0.35+0.65*Math.abs(Math.sin(t/1100+p.ph));
      ctx.fillStyle='rgba(220,255,150,'+glow+')';
      ctx.shadowColor='#c8ff7a';ctx.shadowBlur=12;
      circ(ctx,p.x,p.y,1.8);ctx.fill();ctx.shadowBlur=0;
    }else if(kind==='neblina'){
      p.x+=0.35*p.s;
      var g=ctx.createRadialGradient(p.x,p.y,4,p.x,p.y,90*p.s+60);
      g.addColorStop(0,'rgba(210,226,222,0.13)');g.addColorStop(1,'rgba(210,226,222,0)');
      ctx.fillStyle=g;circ(ctx,p.x,p.y,90*p.s+60);ctx.fill();
    }
    if(p.y>h+24){p.y=-24;p.x=Math.random()*w}
    if(p.y<-30){p.y=h+24;p.x=Math.random()*w}
    if(p.x>w+160)p.x=-160;
    if(p.x<-170)p.x=w+160;
  });
}
function startWeatherLoop(){
  if(WEATHER.raf)return;
  var reduced=S.settings&&S.settings.reducedMotion;
  function frame(t){
    WEATHER.raf=requestAnimationFrame(frame);
    var cv=WEATHER.canvas;if(!cv)return;
    var kind=(S.ambience&&!(typeof pluginOn==='function'&&!pluginOn('clima-luz')))?S.ambience.weather:'nenhum';
    var landing=document.body.classList.contains('fx-landing');
    if(kind==='nenhum'||landing){cv.style.display='none';cancelAnimationFrame(WEATHER.raf);WEATHER.raf=0;return}
    cv.style.display='block';
    var dpr=Math.min(window.devicePixelRatio||1,1.6);
    var w=window.innerWidth,h=window.innerHeight;
    if(cv.width!==Math.round(w*dpr)||cv.height!==Math.round(h*dpr)){
      cv.width=w*dpr;cv.height=h*dpr;seedWeatherParticles(w,h,kind,WEATHER);
    }
    var ctx=cv.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);
    drawWeather(ctx,w,h,kind,WEATHER.particles,reduced?0:t);
    if(reduced){cancelAnimationFrame(WEATHER.raf);WEATHER.raf=0}
  }
  WEATHER.raf=requestAnimationFrame(frame);
}

/* ---------- SoundPad: ambientes gerados, misturáveis ---------- */
var SOUNDPAD={ctx:null,layers:{}};
var SOUND_LAYERS=[['chuva','Chuva'],['vento','Vento'],['fogueira','Fogueira'],['rio','Rio / mar'],
  ['floresta','Floresta'],['masmorra','Masmorra'],['taverna','Taverna']];
function soundCtx(){
  if(!SOUNDPAD.ctx)SOUNDPAD.ctx=new (window.AudioContext||window.webkitAudioContext)();
  if(SOUNDPAD.ctx.state==='suspended')SOUNDPAD.ctx.resume();
  return SOUNDPAD.ctx;
}
function noiseSource(ctx){
  var len=ctx.sampleRate*2,buf=ctx.createBuffer(1,len,ctx.sampleRate),data=buf.getChannelData(0);
  for(var i=0;i<len;i++)data[i]=Math.random()*2-1;
  var src=ctx.createBufferSource();src.buffer=buf;src.loop=true;return src;
}
function startSoundLayer(id,volume){
  var ctx=soundCtx();
  stopSoundLayer(id);
  var gain=ctx.createGain();gain.gain.value=0;gain.connect(ctx.destination);
  gain.gain.linearRampToValueAtTime(volume*0.16,ctx.currentTime+0.8);
  var nodes=[gain],timers=[];
  function noiseChain(type,freq,q){
    var src=noiseSource(ctx),filter=ctx.createBiquadFilter();
    filter.type=type;filter.frequency.value=freq;filter.Q.value=q||0.6;
    src.connect(filter);filter.connect(gain);src.start();
    nodes.push(src,filter);return filter;
  }
  function lfo(param,rate,depth,base){
    var osc=ctx.createOscillator(),og=ctx.createGain();
    osc.frequency.value=rate;og.gain.value=depth;
    osc.connect(og);og.connect(param);osc.start();nodes.push(osc,og);
  }
  function blip(freq0,freq1,dur,vol,type){
    var osc=ctx.createOscillator(),og=ctx.createGain();
    osc.type=type||'sine';osc.frequency.setValueAtTime(freq0,ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30,freq1),ctx.currentTime+dur);
    og.gain.setValueAtTime(vol,ctx.currentTime);
    og.gain.exponentialRampToValueAtTime(0.0001,ctx.currentTime+dur);
    osc.connect(og);og.connect(gain);osc.start();osc.stop(ctx.currentTime+dur+0.05);
  }
  if(id==='chuva'){noiseChain('lowpass',1400);noiseChain('highpass',500)}
  else if(id==='vento'){var f=noiseChain('bandpass',480,1.4);lfo(f.frequency,0.07,260)}
  else if(id==='rio'){var f2=noiseChain('lowpass',700);lfo(f2.frequency,0.16,220)}
  else if(id==='fogueira'){
    noiseChain('lowpass',420);
    timers.push(setInterval(function(){
      if(Math.random()>0.45)blip(900+Math.random()*1600,300,0.05,0.12,'triangle');
    },260));
  }
  else if(id==='floresta'){
    noiseChain('highpass',2400);
    timers.push(setInterval(function(){
      if(Math.random()>0.5){var base=2200+Math.random()*1400;
        blip(base,base*1.35,0.16,0.05);setTimeout(function(){blip(base*1.2,base*0.9,0.13,0.04)},190)}
    },1700));
  }
  else if(id==='masmorra'){
    noiseChain('lowpass',160);
    timers.push(setInterval(function(){
      if(Math.random()>0.4)blip(1150+Math.random()*500,420,0.22,0.09);
    },2300));
  }
  else if(id==='taverna'){
    var f3=noiseChain('bandpass',620,0.8);lfo(f3.frequency,0.11,180);
    timers.push(setInterval(function(){
      if(Math.random()>0.55)blip(2600+Math.random()*1200,2400,0.07,0.035,'triangle');
    },3100));
  }
  SOUNDPAD.layers[id]={gain:gain,nodes:nodes,timers:timers,volume:volume};
}
function stopSoundLayer(id){
  var layer=SOUNDPAD.layers[id];if(!layer)return;
  layer.timers.forEach(clearInterval);
  try{
    var ctx=SOUNDPAD.ctx;
    layer.gain.gain.linearRampToValueAtTime(0,ctx.currentTime+0.4);
    setTimeout(function(){layer.nodes.forEach(function(n){try{n.stop&&n.stop()}catch(e){}try{n.disconnect()}catch(e){}})},500);
  }catch(e){}
  delete SOUNDPAD.layers[id];
}
function stopAllSounds(){Object.keys(SOUNDPAD.layers).forEach(stopSoundLayer)}

/* ---------- reações da mesa ---------- */
var EMOTES=[['✦','Bravo!'],['♥','Amei'],['⚔','Ataque!'],['☠','Perigo!'],['?','E agora?'],['!','Isso!'],['♪','Música'],['☾','Descanso']];
function showEmote(symbol,name){
  var el=document.createElement('div');el.className='fx-emote';
  el.style.left=(38+Math.random()*24)+'%';
  el.innerHTML='<span class="fx-emote-sym">'+esc(symbol)+'</span><span class="fx-emote-name">'+esc(name)+'</span>';
  document.body.appendChild(el);
  setTimeout(function(){el.remove()},2600);
}
function sendEmote(symbol,label){
  if(typeof isSpectator==='function'&&isSpectator()){toast('Espectador assiste: reações são de quem está jogando.');return}
  if(!pluginOn('reacoes')){toast('Reações estão desligadas nos Plugins.');return}
  showEmote(symbol,ME.name);
  /* Frente 13: na nuvem a reação viaja pelo servidor (antes só
     andava no aparelho do mestre e ninguém mais via). */
  if(typeof CLOUD!=='undefined'&&CLOUD.on){
    cloudRelay('emote',{symbol:symbol,label:label})
      .catch(function(e){toast('Reação não chegou à mesa: '+e.message)});
    return;
  }
  var msg={kind:'fx-emote',symbol:symbol,label:label,fromName:ME.name,fromId:ME.playerId};
  if(isHost())broadcastFiltered(function(){return msg});
  else if(NET.hostConn)sendTo(NET.hostConn,msg);
  else toast('Reação só na sua tela: sem conexão com a mesa agora.');
}
function ambienteCardHtml(){
  if(!S.ambience)S.ambience={weather:'nenhum',light:'dia'};
  if(!pluginOn('clima-luz')&&!pluginOn('soundpad')&&!pluginOn('reacoes')){
    return '<div class="fx-card"><p class="fx-muted" style="margin:0">Clima, SoundPad e reações estão desligados. Ligue em <button class="fx-btn small" data-act="open-sheet" data-tab="plugins">Plugins</button> quando quiser.</p></div>';
  }
  var weathers=[['nenhum','Limpo'],['chuva','Chuva'],['neve','Neve'],['neblina','Neblina'],['brasas','Brasas'],['vagalumes','Vaga-lumes']];
  var lights=[['dia','Dia'],['entardecer','Entardecer'],['noite','Noite']];
  /* Frente 13: cada seção atrás do seu plugin — desligado some,
     em vez de mostrar as três porque uma estava ligada. */
  var html='<div class="fx-card"><h3>Ambiente da mesa</h3>';
  if(pluginOn('clima-luz')){
    html+='<p class="fx-muted">Clima e luz sobre o mapa'+(isHost()?' — como mestre, você publica para todo mundo':' — na sua tela; o mestre pode publicar para a mesa')+'.</p>'+
    '<div class="fx-row" role="group" aria-label="Clima">'+weathers.map(function(w){
      return '<button class="fx-chip" data-act="weather-set" data-weather="'+w[0]+'" aria-pressed="'+(S.ambience.weather===w[0])+'">'+w[1]+'</button>'}).join('')+'</div>'+
    '<div class="fx-row" style="margin-top:6px" role="group" aria-label="Luz">'+lights.map(function(l){
      return '<button class="fx-chip" data-act="light-set" data-light="'+l[0]+'" aria-pressed="'+(S.ambience.light===l[0])+'">'+l[1]+'</button>'}).join('')+'</div>';
  }
  if(pluginOn('soundpad')){
    html+='<h3 style="margin-top:14px">SoundPad — misture os ambientes</h3>'+
    '<p class="fx-muted">Ambientes gerados na hora, sem arquivo nenhum. O som é só na sua tela.</p><div class="fx-list">'+
    SOUND_LAYERS.map(function(layer){
      var on=!!SOUNDPAD.layers[layer[0]];
      var vol=SOUNDPAD.layers[layer[0]]?SOUNDPAD.layers[layer[0]].volume:0.6;
      return '<div class="fx-item fx-sound-row"><button class="fx-btn small'+(on?' primary':'')+'" data-act="sound-toggle" data-sound="'+layer[0]+'" aria-pressed="'+on+'">'+(on?'■ ':'▶ ')+layer[1]+'</button>'+
        '<input type="range" min="0.05" max="1" step="0.05" value="'+vol+'" data-sound-vol="'+layer[0]+'" aria-label="Volume de '+layer[1]+'"></div>';
    }).join('')+'</div>'+
    '<div class="fx-row" style="margin-top:8px"><button class="fx-btn small" data-act="sound-stop">Silenciar tudo</button></div>';
  }
  if(pluginOn('reacoes')){
    html+='<h3 style="margin-top:14px">Reações</h3>'+
    '<p class="fx-muted">Aparecem flutuando para a galera.</p><div class="fx-row">'+
    EMOTES.map(function(e){return '<button class="fx-chip fx-emote-btn" data-act="emote" data-symbol="'+e[0]+'" data-label="'+e[1]+'" title="'+e[1]+'">'+e[0]+' '+e[1]+'</button>'}).join('')+
    '</div>';
  }
  return html+'</div>';
}


/* ---------- ações (delegação) ---------- */
function panelById(id){return S.panels.filter(function(p){return p.id===id})[0]}
function tickTimers(){
  var changed=false;
  S.panels.forEach(function(p){
    if(p.type!=='temporizador'||!p.data.endsAt)return;
    var left=Math.max(0,Math.round((p.data.endsAt-Date.now())/1000));
    var el=document.querySelector('[data-timer-left="'+p.id+'"]');
    if(el){var txt=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');if(el.textContent!==txt)el.textContent=txt}
    if(left<=0){p.data.endsAt=null;changed=true;diceSound(1);toast('Tempo esgotado!');autoLog('Temporizador esgotado')}
  });
  if(changed){save();renderWidgets()}
}
