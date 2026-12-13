
(function(){
'use strict';
/* ============================================================
   FRONTIERS PLUS — camada sobre o pacote compilado existente.
   O HTML original (v4) foi preservado em cópia antes da edição;
   campanhas, imagens e fichas do app continuam onde estavam.
   Esta camada adiciona: rolagem oficial única com autoridade do
   anfitrião, bandeja com geometria corrigida, Minha mesa com
   trackers individuais, token com foto própria, editor de
   cenário na grade, narrativa dirigida, caderno com sigilo e
   testes reproduzíveis. Sem nota fixa de qualidade.
   ============================================================ */
var $=function(s,r){return (r||document).querySelector(s)};
var $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};
function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function uid(p){return (p||'id')+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9)}
function clamp(v,a,b){return Math.max(a,Math.min(b,v))}
function fmtTime(t){try{return new Date(t).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}catch(e){return ''}}
var FX_CONFIRM={};
function fxConfirmOnce(key,msg){
  var now=Date.now();
  if(FX_CONFIRM[key]&&now-FX_CONFIRM[key]<8000){delete FX_CONFIRM[key];return true}
  FX_CONFIRM[key]=now;toast(msg+' Toque de novo para confirmar.');return false;
}
function toast(msg,actions){
  var old=$('.fx-toast');if(old)old.remove();
  var el=document.createElement('div');el.className='fx-toast';el.setAttribute('role','status');
  el.innerHTML='<span>'+esc(msg)+'</span>';
  (actions||[]).forEach(function(a){var b=document.createElement('button');b.className='fx-btn small'+(a.primary?' primary':'');b.textContent=a.label;b.onclick=function(){el.remove();a.fn&&a.fn()};el.appendChild(b)});
  if(actions&&actions.length){
    var x=document.createElement('button');x.className='fx-btn small';x.textContent='Fechar';x.onclick=function(){el.remove()};el.appendChild(x);
  }else{
    el.title='Toque para dispensar';el.style.cursor='pointer';
    el.onclick=function(){el.remove()};
  }
  document.body.appendChild(el);setTimeout(function(){if(el.parentNode&&!(actions&&actions.length))el.remove()},4200);
}
/* ---------- identidade e campanha (leitura do app existente) ---------- */
function readIdentity(){
  var name='';try{name=(localStorage.getItem('frontiers-amigos-nome')||'').trim()}catch(e){}
  try{var t=JSON.parse(localStorage.getItem('vtt-identity')||'null');if(t&&t.playerId)return{playerId:String(t.playerId),name:String(t.name||name||'Jogador')}}catch(e){}
  /* sem identidade salva: não grava nada nem concede papel —
     o app cria a identidade como jogador e promove a mestre
     só ao criar/hospedar uma mesa com a chave dela */
  return{playerId:uid('jogador'),name:name||'Jogador'};
}
var ME=readIdentity();
var CAMP_CACHE={key:null,info:null};
function readCampaignInfo(){
  var info={hostCode:'',hostName:'',guestCode:'',characters:[],campaignId:''};
  try{
    var q=new URLSearchParams(location.search);var qc=(q.get('codigo')||q.get('code')||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
    if(qc)info.guestCode=qc;
    var raw=localStorage.getItem('frontiers-amigos-completo-v2');
    var gmRaw='';try{gmRaw=localStorage.getItem('vtt-gmkeys')||''}catch(e){}
    var lastRaw='';try{lastRaw=localStorage.getItem('vtt-last-campaign')||''}catch(e){}
    /* Frente 11: isto roda a cada 4s; sem mudança no texto salvo,
       devolve o mesmo resultado sem reparsear a campanha inteira. */
    var cacheKey=qc+'\u0001'+(raw||'')+'\u0001'+gmRaw+'\u0001'+lastRaw;
    if(CAMP_CACHE.key===cacheKey&&CAMP_CACHE.info)return CAMP_CACHE.info;
    if(raw){var data=JSON.parse(raw);var camps=Array.isArray(data.campaigns)?data.campaigns:[];
      var gmkeys={};try{gmkeys=JSON.parse(gmRaw||'{}')}catch(e){}
      var last=lastRaw;
      var mine=camps.filter(function(c){return c&&!c.deletedAt&&gmkeys[c.id]});
      var chosen=mine.filter(function(c){return c.id===last})[0]||mine[0]||null;
      if(chosen){info.hostCode=String(chosen.code||'').toUpperCase();info.hostName=String(chosen.name||'');info.campaignId=chosen.id;
        var st=chosen.state||{};var seen={};
        (st.scenes||[]).forEach(function(sc){(sc.tokens||[]).forEach(function(tk){
          if(!tk||seen[tk.id])return;seen[tk.id]=1;
          info.characters.push({id:tk.id,name:tk.name||'Sem nome',kind:tk.kind||'heroi',ownerId:tk.ownerId||'',hp:tk.hp,maxHp:tk.maxHp,image:tk.image||null,claimable:tk.claimable!==false,hidden:!!tk.hidden});
        })});
      }
      if(!info.guestCode&&Array.isArray(data.knownRemote)&&data.knownRemote[0]&&data.knownRemote[0].code&&String(data.knownRemote[0].code).toUpperCase()!==info.hostCode)info.guestCode=String(data.knownRemote[0].code).toUpperCase();
    }
    CAMP_CACHE={key:cacheKey,info:info};
  }catch(e){}
  return info;
}
var CAMP=readCampaignInfo();
