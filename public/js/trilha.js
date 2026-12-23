/* Trilha do Frontiers: links individuais, sem downloads; player oficial do YouTube. */
(function () {
  'use strict';
  var table=document.getElementById('table'), get=function (s) { return document.getElementById('trilha-'+s); };
  if(!table||!get('panel'))return;
  var panel=get('panel'), mount=get('player'), info=get('status'), toggle=get('toggle'), field=get('url');
  var list=[], index=-1, loop=false, room='', player=null, pending=null, ready=false, generation=0, apiPromise=null, failure=false, fallbackTimer;
  var btn={prev:get('prev'),back:get('back'),play:get('play'),forward:get('forward'),next:get('next'),loop:get('loop')};
  var shared=null, gotAt=0, roomTime=0, busy=false, queuedEnd=null, listening=false, loadedId=null, sinceLoad=0, endedSeq=-1;
  var titles=Object.create(null);
  var listen=get('listen'), form=get('form');
  var T=window.FrontiersIdioma.t, lastStatus='';
  var volumeKey='fvtt:youtube-volume', trackVolume=70;
  try{var saved=localStorage.getItem(volumeKey);if(saved!==null&&/^\d{1,3}$/.test(saved))trackVolume=Math.min(100,Number(saved));}catch(_){}
  var volumeLabel=document.createElement('label'), volumeText=document.createElement('span'), volume=document.createElement('input');
  volumeLabel.className='trilha-volume'; volumeLabel.htmlFor='trilha-volume'; volumeText.textContent=T('Volume da trilha (só neste aparelho)');
  volume.id='trilha-volume';volume.type='range';volume.min='0';volume.max='100';volume.step='1';volume.value=String(trackVolume);
  volumeLabel.append(volumeText,volume);listen.after(volumeLabel);
  var fadeKey='fvtt:youtube-fade', fadeEnabled=false, fadeScale=1, fadeRaf=0, transitionId=null;
  var motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  try{fadeEnabled=localStorage.getItem(fadeKey)==='1';}catch(_){}
  var fadeLabel=document.createElement('label'), fadeText=document.createElement('span'), fade=document.createElement('input');
  fade.type='checkbox';fade.checked=fadeEnabled;fade.id='trilha-fade';
  fadeLabel.className='trilha-fade';fadeText.textContent=T('Suavizar troca de faixa neste aparelho');
  fadeLabel.append(fade,fadeText);volumeLabel.after(fadeLabel);
  function setLocalVolume(){volume.setAttribute('aria-valuetext',trackVolume+'%');invoke('setVolume',Math.round(trackVolume*fadeScale));}
  function fadeTo(scale,done){
    cancelAnimationFrame(fadeRaf);
    var initial=fadeScale, at=performance.now();
    function step(now){
      var t=Math.min(1,(now-at)/200);
      fadeScale=initial+(scale-initial)*t;setLocalVolume();
      if(t<1)fadeRaf=requestAnimationFrame(step);
      else{fadeRaf=0;if(done)done();}
    }
    fadeRaf=requestAnimationFrame(step);
  }
  function cancelFade(){
    cancelAnimationFrame(fadeRaf); fadeRaf=0;transitionId=null;
    fadeScale=1;setLocalVolume();
  }
  fade.addEventListener('change',function(){
    fadeEnabled=fade.checked;try{localStorage.setItem(fadeKey,fadeEnabled?'1':'0');}catch(_){}
    if(!fadeEnabled){cancelFade();aplicar();}
  });
  motion.addEventListener('change',function(){if(motion.matches){cancelFade();aplicar();}});
  volume.addEventListener('input',function(){trackVolume=Number(volume.value);try{localStorage.setItem(volumeKey,String(trackVolume));}catch(_){}setLocalVolume();});
  setLocalVolume();
  var allowed=/^[a-zA-Z0-9_-]{11}$/;

  function trackId(raw){
    try{
      var u=new URL(raw.trim());
      if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
      var h=u.hostname, path=u.pathname.split('/').filter(Boolean), id=null;
      if(h==='youtu.be'&&path.length===1)id=path[0];
      else if(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','www.youtube-nocookie.com','youtube-nocookie.com'].includes(h)){
        if(path.length===1&&path[0]==='watch')id=u.searchParams.get('v');
        else if(path.length===2&&['embed','shorts','live'].includes(path[0]))id=path[1];
      }
      return allowed.test(id||'')?id:null;
    }catch(_){return null;}
  }
  function status(msg){lastStatus=msg;info.textContent=T(msg);}
  window.addEventListener('frontiers:language',function(){status(lastStatus);volumeText.textContent=T('Volume da trilha (só neste aparelho)');fadeText.textContent=T('Suavizar troca de faixa neste aparelho');update();});
  function invoke(method){
    if(!ready||!player||typeof player[method]!=='function')return;
    try{return player[method].apply(player,Array.prototype.slice.call(arguments,1));}catch(_){}
  }
  function clock(seconds){
    var n=Math.max(0,Math.floor(Number(seconds)||0)), s=String(n%60).padStart(2,'0');
    return n>=3600?Math.floor(n/3600)+':'+String(Math.floor(n/60)%60).padStart(2,'0')+':'+s:Math.floor(n/60)+':'+s;
  }
  function update(){
    var duration=Number(invoke('getDuration'))||0;
    var master=isMaster(), tocando=Boolean(shared&&shared.startedAt);
    form.hidden=!master;
    form.querySelector('button').disabled=busy;
    document.querySelector('.trilha-linha').hidden=!master;
    listen.disabled=index<0;
    listen.setAttribute('aria-pressed',String(listening));
    listen.textContent=T(listening?'Parar de ouvir nesta aba':'Ouvir trilha da mesa');
    btn.prev.disabled=busy||index<=0; btn.next.disabled=busy||index<0||index+1>=list.length;
    btn.play.disabled=btn.loop.disabled=busy||index<0;
    btn.back.disabled=btn.forward.disabled=busy||index<0;
    btn.play.textContent=tocando?'⏸︎':'▶︎';
    btn.play.setAttribute('aria-label',T(tocando?'Pausar para a mesa':'Tocar para a mesa'));
    btn.play.title=T(tocando?'Pausar para a mesa':'Tocar para a mesa');
    btn.loop.setAttribute('aria-pressed',String(loop));
    get('tempo').textContent=clock(invoke('getCurrentTime'))+' / '+clock(duration);
    get('count').textContent=T('Fila')+' · '+list.length;
  }
  function isMaster(){return !!(window.App&&App.isMaster&&App.isMaster());}
  function posicao(){
    if(!shared)return 0;
    var dur=loadedId===list[index]?.id?Number(invoke('getDuration'))||0:0;
    var at=Math.max(0,shared.position+(shared.startedAt?Math.max(0,roomTime+(performance.now()-gotAt)-shared.startedAt)/1000:0));
    if(dur&&shared.loop&&shared.startedAt&&at>=dur)return at%dur;
    return dur?Math.min(dur,at):at;
  }
  function acao(cmd,extra){
    if(!shared||!isMaster()||busy)return;
    var code=room;
    busy=true;update();
    App.api('trilha.control',Object.assign({cmd:cmd,seq:shared.seq},extra||{}))
      .then(function(r){if(code===room&&r&&r.trilha)receber(r.trilha);})
      .catch(function(e){if(code===room){status(e.message||'Não consegui atualizar a trilha.');if(App.refresh)App.refresh();}})
      .finally(function(){
        if(code!==room)return;
        busy=false;update();
        var queued=queuedEnd;queuedEnd=null;
        if(queued&&queued.room===room&&queued.id===loadedId&&invoke('getPlayerState')===0)reportEnd();
      });
  }
  function reportEnd(){
    if(transitionId||!shared?.startedAt||index<0||!listening||panel.hidden||document.hidden)return;
    if(isMaster()&&endedSeq!==shared.seq){
      if(busy){queuedEnd={room:room,id:loadedId};return;}
      endedSeq=shared.seq;acao('ended');
    }else if(loop){invoke('seekTo',0,true);invoke('playVideo');}
    else status('Aguardando a próxima faixa da mesa.');
  }
  function posicaoLocal(){
    return ready&&loadedId===list[index]?.id&&listening&&!failure
      ? Number(invoke('getCurrentTime'))||0:null;
  }
  function selection(){
    var anchor=get('youtube');
    anchor.hidden=index<0;
    if(index>=0)anchor.href='https://www.youtube.com/watch?v='+list[index].id;
    else anchor.removeAttribute('href');
    get('fila').replaceChildren();
    list.forEach(function(track,i){
      var li=document.createElement('li'), go=document.createElement('button'), remove=document.createElement('button');
      go.type=remove.type='button';go.textContent=(i+1)+'. '+(titles[track.id]||'Vídeo do YouTube · '+track.id);go.title=go.textContent;
      if(i===index)go.setAttribute('aria-current','true');
      go.disabled=!isMaster();go.addEventListener('click',function(){listening=true;acao('select',{index:i});});
      remove.textContent='×';remove.setAttribute('aria-label','Remover faixa '+(i+1));remove.addEventListener('click',function(){acao('remove',{index:i});});
      li.append(go);if(isMaster())li.append(remove);get('fila').append(li);
    });
    update();
  }
  function stop(){
    clearTimeout(fallbackTimer); generation++;var old=player; player=null;pending=null;ready=false;failure=false;
    if(old&&typeof old.destroy==='function')try{old.destroy();}catch(_){}
    mount.replaceChildren();mount.hidden=true;loadedId=null;cancelFade();
  }
  function dismiss(focus){
    listening=false;stop();panel.hidden=true;toggle.setAttribute('aria-expanded','false');
    if(focus)toggle.focus();
    update();
  }
  function syncRoom(){
    var s=window.App&&App.state&&App.state(), code=s&&s.code||'';
    if(code!==room){
      dismiss(false);room=code;shared=null;busy=false;list=[];index=-1;loop=false;field.value='';endedSeq=-1;
    }
    if(code)receber(s.trilha||{queue:[],index:-1,loop:false,seq:0,position:0,startedAt:null,serverNow:Date.now()});
    else selection();
  }
  function receber(s){
    if(!s||!Array.isArray(s.queue)||!Number.isInteger(s.seq)||shared&&s.seq<=shared.seq)return;
    var old=shared;shared=s;roomTime=s.serverNow||Date.now();gotAt=performance.now();
    list=s.queue.map(function(id){return {id:id};});index=s.index;loop=s.loop;
    selection();
    if(index<0){stop();status('A fila está vazia. O mestre pode adicionar uma faixa.');return;}
    if(!listening||panel.hidden){status(s.startedAt?'A sala está tocando. Clique em Ouvir para acompanhar.':'Trilha pausada na mesa.');return;}
    aplicar(old);
  }
  function aplicar(old){
    if(!listening||!list[index]||panel.hidden||document.hidden)return;
    if(!shared?.startedAt&&fadeScale!==1)cancelFade();
    if(!ready){start();return;}
    var id=list[index].id, pos=posicao(), playing=Boolean(shared.startedAt);
    if(transitionId){
      if(transitionId===id&&playing)return;
      cancelFade();
    }
    if(loadedId&&loadedId!==id&&playing&&!failure&&fadeEnabled&&!motion.matches&&invoke('getPlayerState')===1){
      transitionId=id;
      fadeTo(0,function(){
        transitionId=null;
        if(!listening||panel.hidden||document.hidden||list[index]?.id!==id||!shared?.startedAt){cancelFade();aplicar();return;}
        var seek=posicao();loadedId=id; sinceLoad=performance.now();
        status('Carregando faixa…');
        invoke('loadVideoById',{videoId:id,startSeconds:seek});
      });
      return;
    }
    if(loadedId!==id||failure){
      loadedId=id;sinceLoad=performance.now();failure=false;
      status(playing?'Carregando faixa…':'Trilha pausada na mesa.');
      invoke(playing?'loadVideoById':'cueVideoById',{videoId:id,startSeconds:pos});
      return;
    }
    var current=Number(invoke('getCurrentTime'))||0, state=invoke('getPlayerState');
    if(Math.abs(current-pos)>.9)invoke('seekTo',pos,true);
    if(playing&&state!==1)invoke('playVideo');
    if(!playing&&state===1)invoke('pauseVideo');
    status(playing?'Acompanhando a trilha da mesa.':'Trilha pausada na mesa.');
    update();
  }
  function loadApi(){
    if(window.YT&&typeof window.YT.Player==='function')return Promise.resolve(window.YT);
    if(apiPromise)return apiPromise;
    apiPromise=new Promise(function(resolve,reject){
      var prior=window.onYouTubeIframeAPIReady, script=document.createElement('script');
      var timeout=setTimeout(fail,12000);
      function cleanup(){clearTimeout(timeout); if(window.onYouTubeIframeAPIReady===signal)window.onYouTubeIframeAPIReady=prior;}
      function fail(){cleanup();script.remove();reject(new Error('YouTube indisponível'));}
      function signal(){
        if(window.YT&&typeof window.YT.Player==='function'){cleanup();resolve(window.YT);}
        if(typeof prior==='function')try{prior();}catch(_){}
      }
      window.onYouTubeIframeAPIReady=signal;
      script.src='https://www.youtube.com/iframe_api';script.async=true;script.onerror=fail;
      document.head.append(script);
    });
    apiPromise.catch(function(){apiPromise=null;});
    return apiPromise;
  }
  function fail(msg){cancelFade();failure=true; status(msg); update();}
  function start(){
    if(!listening||!list[index]||panel.hidden||document.hidden)return;
    if(ready&&player){aplicar();return;}
    if(pending)return;
    stop();
    var epoch=generation;
    status('Conectando ao YouTube…');
    pending=loadApi().then(function(YT){
      if(epoch!==generation)return;
      if(panel.hidden||document.hidden){pending=null;status('Aperte Tocar para retomar.');return;}
      var slot=document.createElement('div');mount.append(slot);mount.hidden=false;
      player=new YT.Player(slot,{
        width:'100%',height:'100%',playerVars:{playsinline:1,origin:window.location.origin},
        events:{
          onReady:function(event){
            if(epoch!==generation)return;
            clearTimeout(fallbackTimer);pending=null;player=event.target;ready=true;setLocalVolume();
            try{var frame=player.getIframe();frame.title='Player de música do YouTube';}catch(_){}
            aplicar();
            update();
          },
          onStateChange:function(event){
            if(epoch!==generation||index<0)return;
            if(event.data===1){
              if(panel.hidden||document.hidden||!listening){invoke('pauseVideo');return;}
              if(fadeScale===0&&!transitionId&&!fadeRaf)fadeTo(1);
              failure=false;status('Acompanhando a trilha da mesa.');
              var meta=invoke('getVideoData'), t=list[index];
              if(meta&&meta.video_id===t.id&&typeof meta.title==='string'&&meta.title&&titles[t.id]!==meta.title){titles[t.id]=meta.title.slice(0,160);selection();}
            }else if(event.data===0){
              reportEnd();
            }else if(event.data===2&&!failure)status(shared.startedAt?'Pausado nesta aba.':'Trilha pausada na mesa.');
            update();
          },
          onAutoplayBlocked:function(){
            if(epoch===generation){status('Se não tocar, aperte ▶ no player do YouTube.');update();}
          },
          onError:function(event){
            if(epoch!==generation)return;
            var bad=[100,101,150].includes(event.data);
            fail(bad?'O YouTube não permite tocar este vídeo aqui. Escolha outra faixa ou abra no YouTube.':'O YouTube não conseguiu tocar esta faixa aqui. Tente outra ou abra no YouTube.');
          }
        }
      });
      fallbackTimer=setTimeout(function(){
        if(epoch===generation&&!ready){stop();fail('O player não respondeu. Tente de novo ou abra no YouTube.');}
      },14000);
    }).catch(function(){if(epoch===generation){stop();fail('Não consegui carregar o YouTube. Tente de novo ou abra a faixa no YouTube.');}});
  }
  form.addEventListener('submit',function(e){
    e.preventDefault();var id=trackId(field.value);
    if(!id){status('Cole um link HTTPS de um vídeo do YouTube.');field.focus();return;}
    if(list.length>=40){status('A fila tem 40 faixas. Remova uma primeiro.');return;}
    if(index<0)listening=true;
    field.value='';acao('add',{id:id});
  });
  function ir(i){if(!list[i])return;listening=true;acao('select',{index:i});}
  btn.prev.addEventListener('click',function(){ir(index-1);});
  btn.next.addEventListener('click',function(){ir(index+1);});
  function seek(delta){acao('seek',{delta:delta,position:posicaoLocal(),duration:Number(invoke('getDuration'))||0});}
  btn.back.addEventListener('click',function(){seek(-10);});
  btn.forward.addEventListener('click',function(){seek(10);});
  btn.loop.addEventListener('click',function(){acao('loop');});
  btn.play.addEventListener('click',function(){
    if(shared.startedAt)acao('pause',{position:posicaoLocal()});
    else {listening=true;acao('play',{position:posicaoLocal()});}
  });
  listen.addEventListener('click',function(){
    listening=!listening;
    if(!listening){stop();status(shared.startedAt?'A trilha continua para quem está ouvindo.':'Trilha pausada na mesa.');}
    else aplicar();
    update();
  });
  document.addEventListener('frontiers:audio-enable',function(){
    syncRoom();
    if(!room||index<0)return;
    // Keep the official player visible so a blocked autoplay has a direct, legal recovery.
    panel.hidden=false;toggle.setAttribute('aria-expanded','true');
    listening=true;selection();aplicar();
  });
  toggle.addEventListener('click',function(){
    syncRoom();if(!panel.hidden){dismiss(true);return;}
    panel.hidden=false;toggle.setAttribute('aria-expanded','true');if(isMaster())field.focus({preventScroll:true});else listen.focus({preventScroll:true});selection();
  });
  get('close').addEventListener('click',function(){dismiss(true);});
  panel.addEventListener('keydown',function(e){if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dismiss(true);}});
  document.addEventListener('visibilitychange',function(){if(document.hidden)invoke('pauseVideo');else if(listening&&!panel.hidden)aplicar();});
  new MutationObserver(function(){if(table.hidden){dismiss(false);stop();room='';}}).observe(table,{attributes:true,attributeFilter:['hidden']});
  if(window.App&&App.onState)App.onState(syncRoom);
  setInterval(function(){
    if(panel.hidden||document.hidden)return;
    update();
    if(ready&&listening&&shared?.startedAt&&invoke('getPlayerState')===1&&performance.now()-sinceLoad>3500){
      var p=posicao(), here=Number(invoke('getCurrentTime'))||0;
      if(!transitionId&&loadedId===list[index]?.id&&Math.abs(p-here)>3)invoke('seekTo',p,true);
    }
  },1000);
  syncRoom();
})();
