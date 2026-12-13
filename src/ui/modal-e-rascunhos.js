
(function(){
function modal(title,body,confirmLabel,onConfirm){
 var wrap=document.createElement('div');wrap.className='fx-modal';wrap.setAttribute('role','dialog');wrap.setAttribute('aria-modal','true');wrap.setAttribute('aria-label',title);
 wrap.innerHTML='<div class="fx-card"><h2></h2><div class="fx-body"></div><div class="fx-actions"><button type="button" class="fx-btn fx-gold"></button><button type="button" class="fx-btn">Cancelar</button></div></div>';
 wrap.querySelector('h2').textContent=title;wrap.querySelector('.fx-body').innerHTML=body;
 var ok=wrap.querySelector('.fx-gold'),cancel=wrap.querySelectorAll('.fx-btn')[1];ok.textContent=confirmLabel;
 function close(){wrap.remove()} ok.onclick=function(){close();onConfirm()};cancel.onclick=close;
 wrap.addEventListener('pointerdown',function(e){if(e.target===wrap)close()});
 document.body.appendChild(wrap);ok.focus();
}
function esc(x){return String(x==null?'':x).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
document.addEventListener('change',function(e){
 var input=e.target;
 if(!input||input.getAttribute('aria-label')!=='Importar campanha em JSON'||input.dataset.fxConfirmed==='1')return;
 var file=input.files&&input.files[0];if(!file)return;
 e.stopPropagation();e.preventDefault();
 file.text().then(function(text){
  var data;try{data=JSON.parse(text)}catch(err){modal('Arquivo incompatível','<p>Esse arquivo não é um JSON válido de campanha. Nada foi importado.</p>','Entendi',function(){input.value=''});return}
  var raw=data&&data.state&&typeof data.state==='object'?data.state:data,scenes=0,pieces=0,sheets=0,format='';
  if(Array.isArray(raw.actors)){format='formato antigo (actors)';scenes=1;pieces=raw.actors.length;sheets=raw.actors.filter(function(a){return a&&a.sheet}).length||pieces}
  else if(Array.isArray(raw.tokens)&&typeof raw.campaign==='string'){format='versão anterior dos amigos';scenes=1;pieces=raw.tokens.length;sheets=pieces}
  else if(Array.isArray(raw.scenes)){format=data.kind==='frontiers-backup-privado'?'backup privado do mestre':'campanha atual';scenes=raw.scenes.length;raw.scenes.forEach(function(sc){pieces+=(sc.tokens||[]).length;sheets+=(sc.tokens||[]).filter(function(t){return t.sheet}).length});if(Array.isArray(raw.characters))sheets=raw.characters.length}
  else{modal('Arquivo incompatível','<p>Não reconheci cenas, peças nem <strong>actors</strong> de uma campanha do Frontiers. Nada foi importado e nenhuma cena vazia foi criada.</p>','Entendi',function(){input.value=''});return}
  modal('Prévia da importação','<p>Formato reconhecido: <strong>'+esc(format)+'</strong>.</p><ul><li>'+scenes+' cena(s)</li><li>'+pieces+' peça(s)</li><li>'+sheets+' ficha(s)</li></ul><p>A importação cria uma campanha nova; a atual não é apagada.</p>','Importar campanha',function(){input.dataset.fxConfirmed='1';input.dispatchEvent(new Event('change',{bubbles:true}));setTimeout(function(){delete input.dataset.fxConfirmed},500)});
 }).catch(function(){input.value=''});
},true);
document.addEventListener('click',function(e){
 var btn=e.target.closest&&e.target.closest('button');
 if(!btn||btn.dataset.fxConfirmed==='1'||!/Exportar para jogadores/.test(btn.textContent||''))return;
 e.stopPropagation();e.preventDefault();
 modal('Prévia: exportar para jogadores','<p>Esta cópia leva somente:</p><ul><li>a cena ao vivo e peças visíveis;</li><li>documentos revelados para todos;</li><li>lugares conhecidos, pistas reveladas e diário público.</li></ul><p>Ficam de fora cenas secretas, peças ocultas, documentos restritos, notas e escudo do mestre. Para levar tudo, use o <strong>backup privado do mestre</strong>.</p>','Baixar cópia segura',function(){btn.dataset.fxConfirmed='1';btn.click();setTimeout(function(){delete btn.dataset.fxConfirmed},500)});
},true);
var PREFILL_CODE='';try{var _q=new URLSearchParams(window.location.search);PREFILL_CODE=(_q.get('codigo')||_q.get('code')||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6)}catch(err){}
var prefillObserver=null;
function prefillCode(){
 try{
  if(!PREFILL_CODE)return;
  var input=document.querySelector('input[aria-label="Código da mesa"]');
  if(input&&!input.value){var setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;setter.call(input,PREFILL_CODE);input.dispatchEvent(new Event('input',{bubbles:true}));var name=document.querySelector('input[aria-label="Seu nome na mesa"]');if(name)name.focus();if(prefillObserver){prefillObserver.disconnect();prefillObserver=null}}
 }catch(err){}
}
/* Frente 11: sem código no link, nenhum observador; com código,
   desliga assim que preenche (antes varria a cada mutação). */
if(PREFILL_CODE){prefillObserver=new MutationObserver(function(){prefillCode()});prefillObserver.observe(document.documentElement,{childList:true,subtree:true});prefillCode()}
/* Rascunhos em memória: se a tela remontar durante uma reconexão, o texto volta. */
var drafts={};
document.addEventListener('input',function(e){var el=e.target;if(el&&(el.tagName==='TEXTAREA'||el.tagName==='INPUT')&&el.getAttribute('aria-label'))drafts[el.getAttribute('aria-label')]={value:el.value,at:Date.now()}},true);
new MutationObserver(function(muts){
 if(!Object.keys(drafts).length)return;
 muts.forEach(function(m){m.addedNodes.forEach(function(node){
  if(node.nodeType!==1)return;
  var fields=node.matches&&node.matches('textarea,input')?[node]:node.querySelectorAll?node.querySelectorAll('textarea,input'):[];
  fields.forEach(function(el){var label=el.getAttribute&&el.getAttribute('aria-label'),d=label&&drafts[label];
   if(d&&!el.value&&Date.now()-d.at<600000&&!/código|chave/i.test(label)){var setter=Object.getOwnPropertyDescriptor(el.tagName==='TEXTAREA'?window.HTMLTextAreaElement.prototype:window.HTMLInputElement.prototype,'value');if(setter&&setter.set){setter.set.call(el,d.value);el.dispatchEvent(new Event('input',{bubbles:true}))}}});
 })});
}).observe(document.documentElement,{childList:true,subtree:true});
})();
