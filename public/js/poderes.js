/* Biblioteca de poderes: interface, preferências, mira e execução na mesa. */
(function(w,d){
'use strict';
const M=w.FrontiersPoderesMotor,$=id=>d.getElementById(id), h=(tag,cls,text)=>{const e=d.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
const clamp=(v,l,h)=>Math.min(h,Math.max(l,v)), now=()=>Date.now();
const norm=M.normalize, stateLabels={mine:'Meus poderes',all:'Todos',favorites:'Favoritos',recent:'Recentes',crew:'Da mesa'};
const scenes=new Map(), seen=new Map(), scheduled=new Set(), timers=new Map();
let studioModule;
const getStudio=()=>studioModule||(studioModule=import('/js/estudio-vtt.mjs?v=88').catch(e=>{studioModule=null;throw e;}));
let bridge, data, index, loading, scope='local', activeTab='all', family='', power='', variant='', query='', page=0, preview=null, aim=null, raf=0, room='', member='', scene='', prevMap='', pending=0;
let lastServerTime=0;
let preferences={}, prefKey='', temporaryStyle=null, queue=[], activeDetails=false, presetLabel='', clockSkew=0;
const cheap=w.matchMedia('(pointer: coarse) or (max-width: 700px)');
const reduce=w.matchMedia('(prefers-reduced-motion: reduce)');
const tips={EU:'Use no seu personagem.',FOCO:'Toque no destino.',TOQUE:'Indique a direção do contato; o gesto é curto.',TIRO:'Toque no ponto de chegada.',ELO:'Toque na segunda âncora.',PULSO:'Toque no centro ou arraste para ajustar o raio.',ZONA:'Toque no centro ou arraste para ajustar o raio.',TRILHA:'Desenhe ou toque nos pontos. Depois, conclua.',CONE:'Arraste na direção e solte para lançar.',MURO:'Arraste do início ao fim ou marque dois pontos.',PASSO:'Toque na chegada. O token não vai sair do lugar.',CHUVA:'Toque no centro ou arraste para abrir a área.',SER:'Toque no ponto da invocação.'};
const selectors={local:'Só eu',gm:'Eu e o mestre',selected:'Participantes selecionados',table:'Mesa'};
const isLink=f=>['TIRO','TOQUE','ELO','PASSO','CONE','TRILHA','MURO'].includes(f);
const isArea=f=>['PULSO','ZONA','CHUVA'].includes(f);
const privateFamily=f=>f==='C01'||f==='C02'||f==='C03';
function status(msg,error){if(!$('powers-status'))return;$('powers-status').textContent=msg;$('powers-status').classList.toggle('pw-error',!!error);}
function announce(msg){status(msg,true);if(w.App)App.toast(msg);}
function button(label,fn,cls='btn'){const b=h('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;}
function option(label,value){return new Option(label,value);}
function pref(){
 const t=bridge?.selected(), owned=t&&(bridge.master()||t.ownerId===member);
 const id=owned?t.id:'mesa', next='fvtt:pow:v1:'+room+':'+member+':'+id;
 if(next!==prefKey){prefKey=next;try{preferences=JSON.parse(localStorage.getItem(next)||'{}')||{};}catch(_){preferences={};}}
 for(const k of ['mine','favorites','recent','presets'])if(!Array.isArray(preferences[k]))preferences[k]=[];
 return preferences;
}
function save(){try{localStorage.setItem(prefKey,JSON.stringify(preferences));}catch(_){status('O navegador não permitiu salvar. A alteração vale só nesta aba.',true);}}
function load(){
 if(index)return Promise.resolve(index);
 if(!loading) loading=Promise.all(['/data/poderes-v1.json?v=1','/data/poderes-fichas-v1.json?v=88','/data/poderes-arte-v1.json?v=1'].map(url=>fetch(url).then(r=>{if(!r.ok)throw new Error('Biblioteca indisponível.');return r.json();}))).then(([j,crew,art])=>{
   data={...j,art,families:[...j.families,...crew.families],powers:[...j.powers,...crew.powers],baseCount:j.powers.length};index=M.weave(data);const select=$('powers-family');select?.replaceChildren(option('Todas as famílias',''));
   for(const f of data.families)select?.append(option(f.name,f.id));bridge?.refreshHotbar();return index;
 }).catch(e=>{loading=null;throw e;});
 return loading;
}
function show(on,focus=true){
 const panel=$('powers-panel'), b=$('powers-open');if(!panel||!b)return;
 panel.hidden=!on; b.setAttribute('aria-expanded',String(on));
 if(!on){preview=null;if(focus&&!b.hidden)b.focus({preventScroll:true});return;}
 bridge?.closeDrawers();pref();
 if(!index) $('powers-content').replaceChildren(h('p','pw-meta','Abrindo a biblioteca…'));
 load().then(()=>{if(!panel.hidden){render();if(focus&&w.innerWidth>700&&!power)$('powers-search').focus({preventScroll:true});}}).catch(()=>{if(!panel.hidden){$('powers-content').replaceChildren(h('p','pw-error','Não consegui carregar os poderes.'),button('Tentar de novo',()=>show(true,false)));}});
}
function go(p,v='',keyFocus=false){
 power=p;variant=v;presetLabel='';temporaryStyle=null;preview=null;
 const r=index.recipes.get(v||index.powers.get(p)?.variations[0]?.id);scope='local';if(r&&privateFamily(r.familyId))scope='local';
 render(true);if(r&&!reduce.matches)playPreview(r,currentStyle(r));
 if(keyFocus)$('powers-content').querySelector('.pw-intro h3')?.focus({preventScroll:true});
}
const contains=(src,q)=>src.includes(q)||q.split(/\s+/).every(x=>src.includes(x));
function searchHits(){
 const q=norm(query.trim()), p=pref(), out=[];
 for(const item of data.powers){
   if(family&&item.familyId!==family)continue;
   if(activeTab==='crew'&&item.pack!=='fichas')continue;
   if(activeTab==='all'&&item.pack==='fichas'&&!query&&!family)continue;
   if(activeTab==='mine'&&!p.mine.includes(item.id))continue;
   if(activeTab==='favorites'&&!p.favorites.some(x=>x===item.id||x.startsWith(item.id+'.')))continue;
   if(activeTab==='recent'&&!p.recent.some(x=>x.startsWith(item.id+'.')))continue;
   const pname=norm(item.name), base=norm([item.name,index.families.get(item.familyId)?.name,item.signature,...item.aliases].join(' '));
   let match='', rank=0;
   if(q){
      const direct=item.variations.map(v=>index.recipes.get(v.id)).find(r=>r.search.split(' ').length&&contains(r.search,q));
      if(direct){match=direct.id;rank=direct.search===q||direct.aliases.some(a=>norm(a)===q)?6:4;}
      if(pname===q)rank=8;
      else if(item.aliases.some(a=>norm(a)===q))rank=Math.max(rank,7);
      else if(pname.includes(q))rank=Math.max(rank,5);
      else if(contains(base,q))rank=Math.max(rank,2);
      if(!rank)continue;
   }
   if(!match&&activeTab==='recent')match=p.recent.find(x=>x.startsWith(item.id+'.'))||'';
   if(!match&&activeTab==='favorites')match=p.favorites.find(x=>x.startsWith(item.id+'.'))||'';
   out.push({item,match,rank});
 }
 if(activeTab==='recent'&&!q)out.sort((a,b)=>p.recent.indexOf(a.match)-p.recent.indexOf(b.match));
 else if(q)out.sort((a,b)=>b.rank-a.rank);
 return out;
}
function art(kind,colors,large=false,recipe=null){
 const c=h('canvas');c.width=large?250:218;c.height=large?194:128;c.setAttribute('aria-hidden','true');
 const ctx=c.getContext('2d'), x=c.width*.57,y=c.height*.43,r=c.height*.31;
 ctx.save();ctx.globalAlpha=.65;
 const grad=ctx.createRadialGradient(x,y,0,x,y,r*1.9);grad.addColorStop(0,colors[0]+'44');grad.addColorStop(.4,colors[1]+'22');grad.addColorStop(1,colors[1]+'00');ctx.fillStyle=grad;ctx.fillRect(0,0,c.width,c.height);
 ctx.strokeStyle=colors[0]+'88';ctx.lineWidth=1;
 for(let j=0;j<2;j++){ctx.setLineDash(j?[2,4]:[16,5]);ctx.beginPath();ctx.ellipse(x,y,r*(1.31+j*.24),r*(.96+j*.17),-.23,.2,Math.PI*2-.4);ctx.stroke();}
 ctx.restore();
 if(!recipe||!w.FrontiersMateriais?.thumbnail(ctx,recipe,c.width,c.height))M.glyph(ctx,kind,x,y,r,-.2,.55,colors,.95,'normal');
 return c;
}
function currentStyle(r){return temporaryStyle||{colors:r.colors.slice(),size:2,rotation:0,opacity:1,intensity:1,speed:1,duration:60,quality:cheap.matches?'low':'normal',reduced:false};}
function starred(id){return pref().favorites.includes(id);}
function toggle(k,id){const p=pref();p[k]=p[k].includes(id)?p[k].filter(x=>x!==id):[id,...p[k]];save();render();}
function row(...children){const el=h('div','pw-row');el.append(...children);return el;}
function field(label,control){const el=h('label','pw-field',label);el.append(control);return el;}
function numberField(label,k,s,min,max,step){
 const n=h('input');n.type='number';n.min=min;n.max=max;n.step=step;n.value=s[k];n.addEventListener('change',()=>{if(Number.isFinite(n.valueAsNumber))s[k]=clamp(n.valueAsNumber,min,max);n.value=s[k];});return field(label,n);
}
function presetPane(r, activeStyle){
 const block=h('div','pw-recipes'), input=h('input');input.type='text';input.placeholder='Apelido da predefinição';input.maxLength=50;input.value=presetLabel;input.setAttribute('aria-label','Apelido da predefinição');
 block.append(input,button('Salvar preset',()=>{const name=input.value.trim();if(!name){input.focus();return;}const p=pref();p.presets=[{name,id:r.id,style:{...activeStyle,colors:activeStyle.colors.slice()}},...p.presets.filter(x=>x.name!==name)].slice(0,32);save();presetLabel=name;render();status('Predefinição salva neste navegador.');}));
 const p=pref(), presetList=[{name:'Kaito • Amplificação sensorial',id:'P001.01',style:{colors:['#8ceaff','#286da4','#f0ffff'],size:2,rotation:0,opacity:1,intensity:1,speed:1,duration:60,quality:cheap.matches?'low':'normal',reduced:false}},{name:'Kaito • Eclipse da campanha',id:'P901.03',style:{colors:['#85e8ff','#132f76','#f5fbff'],size:2,rotation:0,opacity:1,intensity:1,speed:1,duration:60,quality:cheap.matches?'low':'normal',reduced:false}},...p.presets];
 const sel=h('select');sel.setAttribute('aria-label','Predefinições');sel.append(option('Carregar predefinição…',''));
 presetList.forEach((ps,i)=>sel.append(option(ps.name,i.toString())));
 sel.addEventListener('change',()=>{if(sel.value==='')return;const ps=presetList[Number(sel.value)];if(!ps||!index.recipes.has(ps.id))return;const item=index.recipes.get(ps.id);power=item.powerId;variant=item.id;temporaryStyle={...ps.style,colors:[...ps.style.colors]};scope='local';presetLabel=ps.name;preview=null;render();});
 block.append(sel);return block;
}
function queuePane(r,s){
 const el=h('details','pw-settings');el.open=queue.length>0;el.append(h('summary','', 'Sequência de até 3'+(queue.length?' · '+queue.length:'')));
 const list=h('ol','pw-muted');queue.forEach((x,i)=>{const li=h('li','',''+index.recipes.get(x.id)?.name+' ');const delay=h('input');delay.type='number';delay.min='0';delay.max='5000';delay.step='100';delay.value=x.delay;delay.setAttribute('aria-label','Intervalo em ms da ação '+(i+1));delay.addEventListener('change',()=>{x.delay=clamp(delay.valueAsNumber||0,0,5000);delay.value=x.delay;});li.append(delay,button('Remover',()=>{queue.splice(i,1);render();}));list.append(li);});
 const add=button('Adicionar esta variação',()=>{if(queue.length>=3)return;queue.push({id:r.id,delay:queue.length?400:0,style:{...s,colors:s.colors.slice()}});render();});add.disabled=queue.length>=3;
 const run=button('Mirar sequência',()=>begin(queue.map(x=>({...x})),false,scope));
 run.disabled=!queue.length;el.append(h('p','pw-muted','Aponte cada ação. Só ao confirmar a última os efeitos começam.'),list,row(add,run));return el;
}
function settingsPane(r,s){
 const details=h('details','pw-settings');details.append(h('summary','','Ajustar o estilo'));
 const options=h('div','pw-settings-grid');
 const palette=h('div','pw-row');s.colors.forEach((c,i)=>{const inp=h('input');inp.type='color';inp.value=c;inp.setAttribute('aria-label',['Cor principal','Cor de sombra','Cor de luz'][i]);inp.addEventListener('input',()=>{s.colors[i]=inp.value;});palette.append(inp);});
 const q=h('select');[['Econômico','low'],['Normal','normal'],['Alto','high']].forEach(([label,val])=>q.append(option(label,val)));q.value=s.quality;q.addEventListener('change',()=>{s.quality=q.value;});
 const low=h('input');low.type='checkbox';low.checked=s.reduced;low.addEventListener('change',()=>{s.reduced=low.checked;});
 options.append(field('Paleta',palette),field('Qualidade local',q),numberField('Tamanho em casas','size',s,.5,12,.5),numberField('Rotação em graus','rotation',s,-180,180,5),numberField('Opacidade','opacity',s,.1,1,.1),numberField('Intensidade','intensity',s,.2,2,.1),numberField('Velocidade','speed',s,.35,2.5,.05),numberField('Duração ao Manter (s)','duration',s,5,900,5),field('Movimento reduzido',low));
 const audio=w.FrontiersPoderesSom; 
 if(audio){const pref=audio.get(), sound=h('input'), volume=h('input');sound.type='checkbox';sound.checked=pref.enabled;volume.type='range';volume.min='0';volume.max='1';volume.step='.05';volume.value=pref.volume;
   sound.addEventListener('change',()=>audio.set({enabled:sound.checked}));volume.addEventListener('input',()=>audio.set({volume:+volume.value}));
   options.append(field('Som dos VFX',sound),field('Volume dos VFX',volume));}
 details.append(options,row(button('Restaurar padrão',()=>{temporaryStyle=null;presetLabel='';render();const p=$('powers-content').querySelector('details');if(p)p.open=true;})),presetPane(r,s));return details;
}
function quickActions(r,s){
 const items=h('div');
 const who=h('select');for(const [val,label] of Object.entries(selectors))who.append(option(label,val));who.value=scope;
 const recipients=h('div','pw-recipients');recipients.hidden=scope!=='selected';
 (bridge.state().members||[]).filter(m=>m.id!==member).forEach(m=>{const label=h('label');const b=h('input');b.type='checkbox';b.value=m.id;b.checked=recipientChoices.has(m.id);b.addEventListener('change',()=>{if(b.checked)recipientChoices.add(m.id);else recipientChoices.delete(m.id);});label.append(b,d.createTextNode(' '+m.name));recipients.append(label);});
 who.addEventListener('change',()=>{scope=who.value;recipients.hidden=scope!=='selected';});
 items.append(field('Quem vê este efeito?',who),recipients);
 const onlyGM=r.id==='P905.04'&&!bridge.master();
 const once=button('Usar uma vez',()=>begin([{id:r.id,style:s}],false,scope),'btn pw-primary');once.disabled=onlyGM;
 const hold=button('Manter',()=>begin([{id:r.id,style:s}],true,scope));hold.hidden=!r.canHold||onlyGM;
 if(onlyGM)items.append(h('p','pw-muted','A aparição pode ser apresentada apenas pelo mestre.'));
 const pin=h('select');pin.setAttribute('aria-label','Fixar na barra de atalhos');pin.append(option('Fixar na barra…',''));
 for(let i=1;i<=5;i++)pin.append(option('Atalho '+i,''+i));
 pin.disabled=!bridge.canHotbar()||onlyGM;pin.addEventListener('change',()=>{if(pin.value&&bridge.pin(Number(pin.value)-1,r.id))status(r.name+' foi fixado no atalho '+pin.value+'.');pin.value='';});
 items.append(row(once,hold,pin));return items;
}
const recipientChoices=new Set();
function activePanel(){
 const el=h('details','pw-settings pw-active');el.open=activeDetails;el.addEventListener('toggle',()=>{activeDetails=el.open;});
 el.append(h('summary','','Efeitos ativos'));
 const list=h('ul');
 const refresh=()=>{
   list.replaceChildren();
   for(const ev of scenes.values()){
     if(!ev.persistent||ev.stopping)continue;
     const li=h('li','',index?.recipes.get(ev.variationId)?.name||'Efeito');
     if(ev.local||ev.actorId===member||bridge.master())li.append(button('Encerrar',()=>stop(ev)));
     list.append(li);
   }
   if(!list.childElementCount)list.append(h('li','pw-muted','Sem efeitos persistentes ativos.'));
 };
 const controls=row(button('Encerrar meus efeitos',()=>stopGroup(false)));
 if(bridge.master())controls.append(button('Limpar efeitos da cena',()=>stopGroup(true)));
 el.append(list,controls);el.refresh=refresh;refresh();return el;
}
function render(reset=false){
 if(!data||$('powers-panel').hidden)return;
 const box=$('powers-content');const scroll=reset?0:box.scrollTop;
 box.replaceChildren();const p=pref();
 for(const b of d.querySelectorAll('[data-pw-tab]'))b.setAttribute('aria-pressed',String(b.dataset.pwTab===activeTab));
 $('powers-search').value=query;$('powers-family').value=family;
 if(activeTab==='studio'){
   if(!bridge.state().plugins?.vfxstudio){activeTab='all';return render(reset);}
   box.append(h('p','pw-muted','Abrindo Estúdio…'));
   getStudio().then(()=>{
     if(activeTab!=='studio'||$('powers-panel').hidden||!bridge.state().plugins?.vfxstudio)return;
     w.FrontiersVfxStudio.mount(box,{cast:(recipe,to)=>begin([{id:recipe.id,recipe,style:{colors:recipe.colors,size:2,rotation:0,opacity:1,intensity:1,speed:1,duration:2,quality:cheap.matches?'normal':'high',reduced:false}}],false,to)});
   }).catch(()=>{if(activeTab==='studio')box.replaceChildren(h('p','pw-error','Não consegui abrir o Estúdio.'),button('Tentar de novo',()=>render(true)));});
   return;
 }
 if(!power){
   const result=searchHits(), pages=Math.max(1,Math.ceil(result.length/24));page=clamp(page,0,pages-1);
   box.append(h('p','pw-meta',result.length===512?'512 poderes • 2.064 variações':activeTab==='crew'&&!query&&!family?'6 conjuntos • 40 VFX autorais':result.length+' poderes • '+stateLabels[activeTab]));
   if(!result.length)box.append(h('p','pw-muted',activeTab==='all'?'Nenhum poder combina com essa busca.':'Use Todos para encontrar poderes e preencher esta coleção.'));
   const grid=h('div','pw-grid');
   result.slice(page*24,page*24+24).forEach(({item,match})=>{const r=index.recipes.get(match||item.variations[0].id);const b=button('',e=>go(item.id,match,e.detail===0),'pw-card');b.style.setProperty('--card',r.colors[0]);b.dataset.powerId=item.id;b.append(art(r.motif,r.colors,false,r),h('span','pw-code',item.id+' · '+item.familyId),h('strong','',item.name),h('small','',match?index.recipes.get(match).name:index.families.get(item.familyId).name+' • '+item.variations.length));grid.append(b);});
   box.append(grid);
   if(pages>1){const prev=button('Anterior',()=>{page--;render(true);}),next=button('Próxima',()=>{page++;render(true);});prev.disabled=page===0;next.disabled=page===pages-1;const nav=row(prev,h('span','pw-muted',(page+1)+' / '+pages),next);nav.classList.add('pw-pager');box.append(nav);}
   box.append(activePanel(),button('Abrir VFX legados',()=>{show(false,false);bridge.openLegacy();}));
 }else{
   const item=index.powers.get(power),r=index.recipes.get(variant||item.variations[0].id);variant=r.id;const s=currentStyle(r);temporaryStyle=s;
   box.append(button('← Voltar aos poderes',()=>{power='';variant='';preview=null;temporaryStyle=null;render(true);},'btn pw-back'));
   const header=h('div','pw-intro');header.style.setProperty('--card',r.colors[0]);const title=h('h3','',item.name);title.tabIndex=-1;
   header.append(art(r.motif,r.colors,true,r),h('span','pw-kicker',item.id+' · '+index.families.get(item.familyId).name),title,h('p','',item.signature),row(button(p.mine.includes(power)?'✓ Meu poder':'+ Meus poderes',()=>toggle('mine',power)),button(starred(power)?'★ Poder favorito':'☆ Favoritar poder',()=>toggle('favorites',power))));
   const vars=h('div','pw-variations');item.variations.forEach(v=>{const b=button(v.name,()=>{variant=v.id;temporaryStyle=null;preview=null;render();if(!reduce.matches)playPreview(index.recipes.get(v.id),currentStyle(index.recipes.get(v.id)));$('powers-content').querySelector('[data-variation-id="'+v.id+'"]')?.focus({preventScroll:true});},'pw-var');b.dataset.variationId=v.id;b.setAttribute('aria-pressed',String(v.id===variant));vars.append(b);});
   const meta=h('p','pw-meta',r.id+' · '+index.forms.get(r.form).name+' • '+tips[r.form]);
   const plate=h('div','pw-plate'),canvas=h('canvas');canvas.id='powers-preview';canvas.setAttribute('aria-label','Prévia visual de '+r.name);
   const mark=h('div','pw-playhead');mark.id='powers-playhead';mark.setAttribute('aria-hidden','true');
   const previewLabel=h('small','','PRÉVIA PRIVADA');previewLabel.id='powers-preview-status';
   const play=button('▶ Prévia',()=>{w.FrontiersPoderesSom?.unlock();playPreview(r,s);w.FrontiersPoderesSom?.play(r);},'btn');play.setAttribute('aria-label','▶ Prévia');play.title='Reproduzir animação privada';
   plate.append(canvas,previewLabel,mark,play);  
   box.append(header,vars,h('strong','',r.name),meta,...(r.authored?[h('p','pw-meta',r.choreography)]:r.art?[h('p','pw-meta pw-art-note',r.art[6])]:[]),plate,row(button(starred(r.id)?'★ Variação favorita':'☆ Favoritar variação',()=>toggle('favorites',r.id))),quickActions(r,s),settingsPane(r,s),queuePane(r,s),activePanel());
   drawPreview(canvas,r,s,1,performance.now(),true);
 }
 box.scrollTop=scroll;
}
function previewPoints(r,W,H){
 const a={x:W*.31,y:H*.57},b={x:W*.72,y:H*.46};
 if(r.form==='TRILHA')return [a,{x:W*.41,y:H*.38},{x:W*.55,y:H*.72},b];
 if(isLink(r.form))return [a,b];
 return [{x:W*.5,y:H*.5}];
}
function timeline(r,e,age,points){
 const total=r.times.reduce((a,b)=>a+b,0);
 let [prep,action,exit]=r.times.map(x=>x/(e.speed||1));
 if(!e.persistent&&e.duration){const s=e.duration/(prep+action+exit);prep*=s;action*=s;exit*=s;}
 if(['TIRO','PASSO'].includes(r.form)&&points.length>1&&!e.persistent){
   const dist=Math.hypot(points[0].x-points.at(-1).x,points[0].y-points.at(-1).y);
   const n=clamp(action*.73+dist*.24,action*.72,Math.min(action+prep*.5,action*1.35));
   prep=Math.max(prep*.45,prep+action-n);action=n;
 }
 if(age>=e.duration)return null;
 if(age<prep)return ['prep',clamp(age/prep,0,1)];
 if(e.persistent&&age>=prep+action){if(age>e.duration-exit)return ['exit',clamp((age-e.duration+exit)/exit,0,1)];return ['action',.96];}
 if(age<prep+action)return ['action',clamp((age-prep)/action,0,1)];
 return ['exit',clamp((age-prep-action)/exit,0,1)];
}
function frameFor(r,e,age,points,radius,quality,reduced){
 const stopping=e.stopping?now()-e.stopping.start:null;
 const t=stopping!==null?stopping>=e.stopping.ms?null:['exit',clamp(stopping/e.stopping.ms,0,1)]:timeline(r,e,age,points);if(!t)return null;
 const b=points.at(-1), p=points[0], angle=points.length>1?Math.atan2(b.y-p.y,b.x-p.x)+(e.angle||0):e.angle||0;
 return {points,radius,angle,arc:e.arc||Math.PI/3,colors:e.colors||r.colors,elapsed:age,phase:t[0],t:t[1],alpha:clamp((e.opacity??1)*(.75+.25*(e.intensity??1)),0,1),quality,reduced,persistent:e.persistent&&age>=r.times[0]+r.times[1],seed:e.seed||1,directional:r.id==='P001.03'&&points.length>1};
}
function surface(canvas,W,H,maxDpr){
 const dpr=Math.min(w.devicePixelRatio||1,maxDpr), wide=Math.max(1,Math.round(W*dpr)), high=Math.max(1,Math.round(H*dpr));
 if(canvas.width!==wide||canvas.height!==high){canvas.width=wide;canvas.height=high;}
 const c=canvas.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);return c;
}
function drawPreview(canvas,r,s,start,ts,poster=false){
 const W=canvas.clientWidth||340,H=canvas.clientHeight||106, c=surface(canvas,W,H,1.5), points=previewPoints(r,W,H);
 const duration=r.times.reduce((a,b)=>a+b,0)/s.speed, elapsed=poster?duration*.46:ts-start;
 c.save();c.strokeStyle='#d3bdff30';c.lineWidth=1;
 for(const p of points){c.beginPath();c.arc(p.x,p.y,7,0,Math.PI*2);c.stroke();}
 c.restore();
 const radius=Math.min(r.form==='EU'?56:74,28+s.size*8), e={...s,duration,arc:Math.PI/3,angle:s.rotation*Math.PI/180};
 const f=frameFor(r,e,Math.max(0,elapsed),points,radius,s.quality,s.reduced||reduce.matches);
 if(f)M.draw(c,r,f);
 const marker=$('powers-playhead'), tag=$('powers-preview-status');
 if(marker)marker.style.setProperty('--pw-progress',String(clamp(elapsed/duration,0,1)));
 if(tag)tag.textContent=poster?'PRÉVIA PRIVADA':f?{prep:'PREPARAÇÃO',action:'AÇÃO',exit:'DISSIPAÇÃO'}[f.phase]:'PRÉVIA PRIVADA';
 return elapsed<duration;
}
function playPreview(r,s){const c=$('powers-preview');if(!c)return;preview={r,s,start:performance.now(),canvas:c};kick();}
function eventKey(){return w.crypto.randomUUID?w.crypto.randomUUID():'pw-'+now().toString(36)+'-'+Array.from(w.crypto.getRandomValues(new Uint8Array(12))).map(x=>x.toString(16).padStart(2,'0')).join('');}
function receive(e){
 if(!e||!e.id||e.room!==room||(scene&&e.scene!==scene))return;
 if(e.kind==='stop'){const active=scenes.get(e.id);if(active&&e.reason==='stopped')fadeOut(active);else scenes.delete(e.id);seen.set(e.id,now());refreshActive();kick();return;}
 if(e.kind!=='start'||seen.has(e.id)||!e.variationId)return;
 if(!index){load().then(()=>receive(e)).catch(()=>{});return;}
 if(e.startedAt+e.duration<=now()+clockSkew-250)return;
 if(e.variationId==='ESTUDIO.01'){
   if(!bridge.state().plugins?.vfxstudio)return;
   if(!w.FrontiersVfxStudio){getStudio().then(()=>receive(e)).catch(()=>{});return;}
   try{e={...e,studioRecipe:w.FrontiersVfxStudio.compile(e.studio)};}catch{return;}
 }else if(!index.recipes.has(e.variationId))return;
 seen.set(e.id,now());scenes.set(e.id,e);w.FrontiersPoderesSom?.play(index.recipes.get(e.variationId));
 if(seen.size>896)for(const [k,v] of seen){if(now()-v>5000&&!scenes.has(k))seen.delete(k);}
 refreshActive();kick();
}
function refreshActive(){$('powers-content')?.querySelector('.pw-active')?.refresh?.();}
function clearRuntime(){scenes.clear();seen.clear();pending++;for(const t of timers.values())clearTimeout(t);timers.clear();scheduled.clear();cancel(false);kick();}
function stateChanged(s,reason){
 if(!bridge||!s)return;
 const nextRoom=App.roomCode()||s.code||'', nextMember=bridge.me().id||'';
 const mapKey=s.powersScene||s.fogScene||s.map?.image||String(s.map?.blank||false);
 if(nextRoom!==room||nextMember!==member||mapKey!==prevMap){
   clearRuntime();scene=s.powersScene||'';prevMap=mapKey;room=nextRoom;member=nextMember;prefKey='';
   if(!$('powers-panel').hidden){power='';variant='';preview=null;render(true);}
 }
 scene=s.powersScene||scene;
 if(Number.isFinite(s.powersServerTime)&&lastServerTime!==s.powersServerTime){lastServerTime=s.powersServerTime;clockSkew=s.powersServerTime-now();}
 if(Array.isArray(s.powersActive)&&['sse','fetch','resume','curtain','campaign','immediate'].includes(reason||'')){
   const ids=new Set(s.powersActive.map(e=>e.id));for(const [id,e] of scenes)if(!e.local&&!ids.has(id))scenes.delete(id);
   s.powersActive.forEach(receive);kick();
 }
 const studioTab=$('powers-studio-tab');
 if(studioTab)studioTab.hidden=!s.plugins?.vfxstudio;
 if(!s.plugins?.vfxstudio){
   for(const [id,e] of scenes)if(e.studio||e.studioRecipe){scenes.delete(id);kick();}
   if(activeTab==='studio'){activeTab='all';if(aim?.r?.studio)cancel(false);if(!$('powers-panel').hidden)render(true);}
 }
 $('powers-open').hidden=!bridge.enabled()||bridge.spectator()||(!bridge.master()&&s.curtain);
 if(!bridge.enabled()||s.curtain&&!bridge.master()){cancel(false);show(false,false);}
 if(hotbarPending&&!index)load().catch(()=>{});
}
function projection(p){const v=bridge.camera();return {x:v.x+p.x*v.scale,y:v.y+p.y*v.scale};}
function visible(p){
 if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))return false;
 if(bridge.master()&&!bridge.presetFog())return true;
 if(bridge.state().curtain)return false;
 if(!bridge.state().fog?.on&&!bridge.vision())return true;
 const stage=$('stage'), c=$('fog-canvas'), z=projection(p), wr=stage.clientWidth, hr=stage.clientHeight;
 if(z.x<0||z.y<0||z.x>=wr||z.y>=hr||!c.width||!c.height)return false;
 return c.getContext('2d').getImageData(Math.floor(z.x*c.width/wr),Math.floor(z.y*c.height/hr),1,1).data[3]<75;
}
function hit(p){
 if(!visible(p))return null;
 const tokens=bridge.state().tokens||[];
 for(let i=tokens.length-1;i>=0;i--){const t=tokens[i];if(!bridge.master()&&['secret','secreta','gm','hidden'].includes(t.layer))continue;
   const x=bridge.position(t);const rr=(t.size<=4?t.size*bridge.grid():(t.size||64))*.52;
   if(Math.hypot(x.x-p.x,x.y-p.y)<=rr&&visible(x))return t;
 }
 return null;
}
function framePoints(e,r){
 let pts=e.points||[];
 const origin=e.originId?bridge.token(e.originId):null, target=e.targetId?bridge.token(e.targetId):null;
 if(e.originId&&!origin||e.targetId&&!target)return null;
 const restricted=(!bridge.master()||bridge.presetFog())&&(bridge.state().fog?.on||bridge.vision());
 // Não renderizar ancoragem privada à frente da máscara nem adivinhar alvos.
 if(restricted&&target&&!visible(bridge.position(target)))return null;
 if(origin&&(['EU','ELO'].includes(r.form)||r.id==='P001.03')&&pts.length)pts=[bridge.position(origin),...pts.slice(1)];
 if(target&&r.form==='ELO'&&pts.length>1)pts=[...pts.slice(0,-1),bridge.position(target)];
 return pts;
}
function drawAim(c,live){
 if(!aim)return;
 const initial=aim.points.length?aim.points:aim.origin&&isLink(aim.r.form)?[aim.origin]:[];
 const livePath=aim.r.form==='TRILHA'&&aim.pointer!==null?aim.path:live?[live]:[];
 const p=initial.concat(livePath).map(projection);
 if(!p.length&&aim.origin)p.push(projection(aim.origin));
 if(!p.length)return;
 const r=aim.style.size*bridge.grid()*bridge.camera().scale;
 c.save();c.strokeStyle='#e6c8ff';c.fillStyle='#d7a6ff21';c.lineWidth=1.5;c.setLineDash([6,5]);c.beginPath();
 if(p.length>1){c.moveTo(p[0].x,p[0].y);for(let i=1;i<p.length;i++)c.lineTo(p[i].x,p[i].y);c.stroke();}
 if(p.length>1&&['CONE','TOQUE','TIRO','PASSO'].includes(aim.r.form)){
   const from=p[0],to=p.at(-1),a=Math.atan2(to.y-from.y,to.x-from.x);
   if(aim.r.form==='CONE'&&Math.hypot(to.x-from.x,to.y-from.y)>1){const rr=Math.hypot(to.x-from.x,to.y-from.y);c.beginPath();c.moveTo(from.x,from.y);c.arc(from.x,from.y,rr,a-Math.PI/6,a+Math.PI/6);c.closePath();c.fill();c.stroke();}
   c.beginPath();c.moveTo(to.x-12*Math.cos(a-.51),to.y-12*Math.sin(a-.51));c.lineTo(to.x,to.y);c.lineTo(to.x-12*Math.cos(a+.51),to.y-12*Math.sin(a+.51));c.stroke();
 }
 if(isArea(aim.r.form)||!isLink(aim.r.form)){const b=p[0];c.beginPath();c.arc(b.x,b.y,Math.min(420,aim.radius?aim.radius*bridge.camera().scale:r),0,Math.PI*2);c.fill();c.stroke();}
 c.setLineDash([]);for(const v of p){c.beginPath();c.arc(v.x,v.y,4,0,Math.PI*2);c.stroke();}c.restore();
}
let drew=false;
function tick(ts){
 raf=0;
 if(preview){if(!preview.canvas.isConnected||$('powers-panel').hidden){preview=null;}else if(!drawPreview(preview.canvas,preview.r,preview.s,preview.start,ts)){const last=preview;preview=null;drawPreview(last.canvas,last.r,last.s,0,ts,true);}}
 const stage=$('stage'), canvas=$('powers-ground'), contact=$('powers-contact');const W=stage.clientWidth,H=stage.clientHeight;
 if((scenes.size||aim||drew)&&W>0&&H>0&&bridge.active()){
   const view=bridge.camera(), inverse='translate('+(-view.x/view.scale)+'px,'+(-view.y/view.scale)+'px) scale('+(1/view.scale)+')';
   if(canvas._powersPosition!==inverse){canvas._powersPosition=inverse;canvas.style.transform=inverse;}
   if(canvas.style.width!==W+'px'){canvas.style.width=W+'px';canvas.style.height=H+'px';}
   else if(canvas.style.height!==H+'px')canvas.style.height=H+'px';
   const c=surface(canvas,W,H,cheap.matches?1.25:1.5);
   const upper=surface(contact,W,H,cheap.matches?1.25:1.5);drew=scenes.size>0||!!aim;
   if(!bridge.state().curtain||bridge.master()){
     for(const [id,e] of scenes){
       const age=now()+(e.local?0:clockSkew)-e.startedAt,r=e.studioRecipe||index?.recipes.get(e.variationId);
       if(!r||age>=e.duration||e.stopping&&now()-e.stopping.start>=e.stopping.ms){scenes.delete(id);refreshActive();continue;}
       if(age<0)continue;
       if(e.originId&&!bridge.token(e.originId)||e.targetId&&!bridge.token(e.targetId)){scenes.delete(id);refreshActive();continue;}
       const world=framePoints(e,r);if(!world?.length)continue;
       const p=world.map(projection), radius=clamp(e.radius*bridge.camera().scale,8,Math.max(W,H)*1.1);
       const xs=p.map(i=>i.x),ys=p.map(i=>i.y), m=radius*2;
       if(Math.max(...xs)<-m||Math.min(...xs)>W+m||Math.max(...ys)<-m||Math.min(...ys)>H+m)continue;
       const quality=scenes.size>6?'low':e.quality||(cheap.matches?'low':'normal');
       const f=frameFor(r,e,age,p,radius,quality,e.reduced||reduce.matches);
       if(f){
         if(r.studio)w.FrontiersVfxStudio?.draw(c,r.studio,f);else M.draw(c,r,f);
         if(!f.reduced&&quality!=='low'&&['TIRO','TOQUE'].includes(r.form)&&f.phase==='exit'&&f.t<.54){
           const hit=p.at(-1),fade=(1-f.t/.54)*f.alpha,range=Math.min(21,radius*.24)*(.22+f.t);
           for(let i=0;i<3;i++){const a=f.angle+(i-1)*.53,dx=Math.cos(a),dy=Math.sin(a);
             upper.save();upper.globalAlpha=fade*.74;upper.strokeStyle=f.colors[2];upper.lineWidth=1.05;
             upper.beginPath();upper.moveTo(hit.x+dx*range*.65,hit.y+dy*range*.65);upper.lineTo(hit.x+dx*range*1.34,hit.y+dy*range*1.34);upper.stroke();upper.restore();
           }
         }
       }
     }
     drawAim(upper,aim?.live);
     if((!bridge.master()||bridge.presetFog())&&(bridge.state().fog?.on||bridge.vision())){
       const fog=$('fog-canvas');
       for(const layer of [c,upper]){
         layer.save();layer.globalCompositeOperation='destination-out';
         if(fog.width&&fog.height)for(let i=0;i<3;i++)layer.drawImage(fog,0,0,W,H);layer.restore();
       }
     }
   }
 }else if(drew&&(!W||!H||!bridge.active())){canvas.width=contact.width=1;canvas.height=contact.height=1;drew=false;scenes.clear();}
 if(scenes.size||aim||preview||drew)kick();
}
function kick(){if(!raf)raf=requestAnimationFrame(tick);}
const cloneStyle=s=>({...s,colors:s.colors.slice()});
function belowRole(){return !bridge.master()&&bridge.state().curtain;}
let plan=null;
function begin(steps,persistent,to){
 w.FrontiersPoderesSom?.unlock();
 if(!index||!bridge.active()||!bridge.enabled()||bridge.spectator()||belowRole()||!steps.length)return;
 if(steps.some(step=>step.id==='P905.04')&&!bridge.master()){announce('Só o mestre apresenta a aparição.');return;}
 const t=bridge.selected(), owned=t&&(bridge.master()||t.ownerId===member);
 if(!owned&&!bridge.master()){announce('Selecione um token seu no mapa antes de usar um poder.');return;}
 if(owned&&!visible(bridge.position(t))){announce('Seu token precisa estar visível para servir de origem.');return;}
 if(to!=='local'&&bridge.state().powersTransport===false){announce('Entre novamente na mesa para compartilhar. Em Só eu, você já pode usar.');return;}
 if(to==='selected'&&!recipientChoices.size){announce('Escolha pelo menos um participante.');return;}
 bridge.cancelLegacy();preview=null;
 plan={steps,completed:[],i:0,scope:to,recipients:[...recipientChoices],persistent,originId:owned?t.id:null,origin:owned?bridge.position(t):null};
 beginStep();
}
function beginStep(){
 const step=plan.steps[plan.i], r=step.recipe||index.recipes.get(step.id), style=cloneStyle(step.style||currentStyle(r));
 aim={r,style,origin:plan.origin,originId:plan.originId,points:[],targetId:null,pointer:null,radius:style.size*bridge.grid(),needOrigin:!plan.origin,persistent:plan.persistent};
 if(!aim.needOrigin&&r.form==='EU'&&r.id!=='P001.07'&&r.id!=='P001.11'){
   aim.points=[aim.origin];complete();return;
 }
 if(!aim.needOrigin&&['TRILHA'].includes(r.form)) aim.points=[];
 show(false,false);$('stage').classList.add('powers-aim');$('powers-aim-bar').hidden=false;guide();kick();
}
function guide(){
 if(!aim)return;
 const tip=aim.needOrigin?'Toque no mapa para marcar a origem do mestre.':aim.r.id==='P001.03'?'Indique o rumo do eco ou conclua para um retorno uniforme.':tips[aim.r.form];
 $('powers-aim-hint').textContent=(plan.steps.length>1?(plan.i+1)+'/'+plan.steps.length+' · ':'')+aim.r.name+' · '+tip;
 $('powers-undo').hidden=!['TRILHA','MURO'].includes(aim.r.form);
 $('powers-undo').disabled=!aim.points.length;
 $('powers-commit').hidden=aim.needOrigin||!['TRILHA','MURO'].includes(aim.r.form)&&aim.r.id!=='P001.03';
 $('powers-commit').disabled=aim.r.id!=='P001.03'&&aim.points.length<2;
}
function cancel(reopen){
 if(!aim&&!plan)return;aim=null;plan=null;$('stage').classList.remove('powers-aim');$('powers-aim-bar').hidden=true;
 if(reopen)show(true,false);kick();
}
function complete(){
 if(!aim||!plan)return;
 const a=aim, p=plan;
 if(!a.points.length)a.points=[a.origin];
 const orig=a.origin;
 const angle=(a.style.rotation||0)*Math.PI/180;
 let points=a.points.filter(Boolean);
 if(a.r.form==='TOQUE'&&points.length>1){
   const z=points.at(-1), dist=Math.hypot(z.x-orig.x,z.y-orig.y), max=bridge.grid()*1.25;
   if(dist>max){points=[orig,{x:orig.x+(z.x-orig.x)*max/dist,y:orig.y+(z.y-orig.y)*max/dist}];a.targetId=null;}
 }
 const {r,style}=a,duration=p.persistent?style.duration*1000:Math.round(r.times.reduce((a,b)=>a+b,0)/style.speed);
 const cmd={id:eventKey(),scene:scene||undefined,variationId:r.id,originId:a.originId,targetId:a.targetId,points,radius:a.radius,angle,arc:Math.PI/3,colors:style.colors,opacity:style.opacity,intensity:style.intensity,speed:style.speed,scope:p.scope,recipients:p.recipients,persistent:p.persistent,duration,...(r.studio?{studio:r.studio}:{})};
 // O servidor usa points[0] como origem livre. A posição visual é independente;
 // para uma origem livre/sem token nos efeitos de ponto, o ponto confirmado é a origem transmitida.
 p.completed.push({cmd,r,style,delay:p.steps[p.i].delay||0});
 p.i++;if(p.i<p.steps.length){beginStep();return;}
 aim=null;plan=null;$('stage').classList.remove('powers-aim');$('powers-aim-bar').hidden=true;
 const gen=pending, batches=p.completed;let accumulated=0;
 for(const item of batches){accumulated+=item.delay;const ms=accumulated;
  if(!ms){fire(item,gen);continue;}
  const id=item.cmd.id;scheduled.add(id);timers.set(id,setTimeout(()=>{scheduled.delete(id);timers.delete(id);if(gen===pending)fire(item,gen);},ms));
 }
 kick();if(batches.length>1)status('Sequência confirmada.');
}
async function fire({cmd,r,style},gen){
 if(gen!==pending||!bridge.active()||!bridge.enabled()||belowRole())return;
 const origin=cmd.originId?bridge.token(cmd.originId):null;
 if(cmd.originId&&!origin)return;
 if(r.powerId==='P902'&&(cmd.persistent||r.id==='P902.06')){
   const prev=[...scenes.values()].filter(e=>e.actorId===member&&e.persistent&&!e.stopping&&e.variationId.startsWith('P902.')&&e.originId===cmd.originId&&e.scope===cmd.scope);
   await Promise.all(prev.map(stop));
   if(gen!==pending)return;
 }
 if(r.id==='P001.12'){
   const own=[...scenes.values()].filter(e=>e.actorId===member&&e.persistent&&e.variationId==='P001.01'&&e.originId===cmd.originId&&e.scope===cmd.scope);
   await Promise.all(own.map(stop));
   if(gen!==pending)return;
 }
 if(cmd.scope==='local'){
   const e={...cmd,local:true,room,scene,actorId:member,startedAt:now(),seed:w.crypto.getRandomValues(new Uint32Array(1))[0],quality:style.quality,reduced:style.reduced,...(r.studio?{studioRecipe:r}:{})};
   if(scenes.size>=42){announce('Encerre um efeito antes de adicionar outro.');return;}
   scenes.set(cmd.id,e);w.FrontiersPoderesSom?.play(r);refreshActive();kick();
 }else{
  try{await App.api('powers.play',cmd);}catch(err){if(gen===pending)announce(err.message||'O VFX não foi compartilhado. Você pode usar Só eu.');return;}
  if(gen!==pending)return;
  const seen=scenes.get(cmd.id);if(seen){seen.quality=style.quality;seen.reduced=style.reduced;}
 }
 if(!r.studio){const p=pref();p.recent=[r.id,...p.recent.filter(id=>id!==r.id)].slice(0,40);save();}
 status(r.name+' · '+selectors[cmd.scope]);
}
function fadeOut(e){
 if(e.stopping)return;
 e.stopping={start:now(),ms:Math.min(420,index?.recipes.get(e.variationId)?.times[2]||250)};
 refreshActive();kick();
}
async function stop(e){
 if(e.local){fadeOut(e);return;}
 try{await App.api('powers.stop',{id:e.id});}catch(err){announce(err.message||'Não consegui encerrar esse efeito.');}
}
async function stopGroup(all){
 for(const e of scenes.values())if(e.local)fadeOut(e);
 for(const t of timers.values())clearTimeout(t);timers.clear();scheduled.clear();refreshActive();kick();
 if([...scenes.values()].some(e=>!e.local&&(all||e.actorId===member))||all){
   try{await App.api('powers.stop',all?{scene:true}:{allOwn:true});}catch(err){announce(err.message||'Não consegui encerrar os efeitos compartilhados.');}
 }
}
function worldPoint(ev){
 const w=bridge.world(),z=bridge.screenToWorld(ev.clientX,ev.clientY);
 return{x:clamp(z.x,0,w.w),y:clamp(z.y,0,w.h)};
}
function pointerDown(ev){
 if(!aim||!$('stage').contains(ev.target))return;
 if(ev.button===2){ev.preventDefault();ev.stopImmediatePropagation();cancel(true);return;}
 if(ev.button!==0||aim.pointer!==null||ev.isPrimary===false)return;
 const p=worldPoint(ev);ev.preventDefault();ev.stopImmediatePropagation();
 aim.pointer=ev.pointerId;aim.down=p;aim.path=[p];aim.live=p;
 try{$('stage').setPointerCapture(ev.pointerId);}catch(_){}
}
function pointerMove(ev){
 if(!aim||aim.pointer!==ev.pointerId)return;
 ev.preventDefault();ev.stopImmediatePropagation();const p=worldPoint(ev);
 aim.live=p;
 if(aim.r.form==='TRILHA'&&aim.path.length<80&&Math.hypot(p.x-aim.path.at(-1).x,p.y-aim.path.at(-1).y)>Math.max(4,bridge.grid()*.13))aim.path.push(p);
 if(isArea(aim.r.form)&&aim.down&&Math.hypot(p.x-aim.down.x,p.y-aim.down.y)>7/bridge.camera().scale)aim.radius=clamp(Math.hypot(p.x-aim.down.x,p.y-aim.down.y),bridge.grid()*.3,bridge.grid()*12);
}
function pointerUp(ev){
 if(!aim||aim.pointer!==ev.pointerId)return;
 const a=aim;ev.preventDefault();ev.stopImmediatePropagation();
 a.pointer=null;a.live=null;
 if(ev.type==='pointercancel'){guide();return;}
 const p=worldPoint(ev),moved=Math.hypot(p.x-a.down.x,p.y-a.down.y)>8/bridge.camera().scale;
 if(a.needOrigin){
   a.origin=p;a.needOrigin=false;plan.origin=p;
   if(a.r.form==='EU'&&!['P001.07','P001.11'].includes(a.r.id)){a.points=[p];complete();return;}
   guide();return;
 }
 const f=a.r.form;
 if(f==='TRILHA'){
   const path=moved?a.path.concat(p):[p];
   if(path.every(visible)){a.points=a.points.concat(path).slice(0,90);guide();}else status('Escolha um caminho na área visível.',true);
   return;
 }
 if(f==='MURO'){
   const pts=moved?[a.down,p]:[p];
   if(!pts.every(visible)){App.toast('Escolha uma área visível.');return;}
   if(moved||a.points.length===1){a.points=moved?pts:[a.points[0],p];complete();return;}
   a.points=[p];guide();return;
 }
 if(!visible(p)){App.toast('Escolha um ponto visível do mapa.');return;}
 const t=['FOCO','TOQUE','TIRO','ELO'].includes(f)?hit(p):null;
 let b=t?bridge.position(t):p;
 if(f==='CONE'&&Math.hypot(b.x-a.origin.x,b.y-a.origin.y)<.5){App.toast('Arraste para indicar a direção.');return;}
 if(f==='CONE'&&moved)a.radius=clamp(Math.hypot(b.x-a.origin.x,b.y-a.origin.y),bridge.grid()*.4,bridge.grid()*12);
 const canSendTarget=bridge.master()||(!bridge.state().fog?.on&&!bridge.vision());
 a.targetId=t&&(plan.scope==='local'||canSendTarget)?t.id:null;
 if(isArea(f)&&a.r.id!=='P001.03')a.points=[moved?a.down:b];
 else if(isLink(f)||a.r.id==='P001.03'||f==='EU')a.points=[a.origin,b];
 else a.points=[b];
 if(!a.points.every(visible)){App.toast('Escolha âncoras visíveis.');return;}
 complete();
}
let hotbarPending=false;
function hotbarOptions(slots){
 const ids=slots.filter(x=>x.startsWith('poder:')).map(x=>x.slice(6));
 if(!ids.length)return [];
 if(!index){hotbarPending=true;return [];}
 return [...new Set(ids)].filter(id=>index.recipes.has(id)).map(id=>({id:'poder:'+id,name:index.recipes.get(id).name,icon:'✧'}));
}
function useHotbar(value){load().then(()=>{const r=index.recipes.get(value.slice(6));if(!r){announce('Poder indisponível.');return;}begin([{id:r.id,style:currentStyle(r)}],false,'local');}).catch(()=>announce('Não consegui abrir o atalho de poder.'));}
function bind(next){
 bridge=next;if(!M||!$('powers-open'))return;
 $('powers-open').addEventListener('click',()=>{$('powers-panel').hidden?show(true):show(false);});
 $('powers-close').addEventListener('click',()=>show(false));
 $('powers-search').addEventListener('input',e=>{query=e.target.value;page=0;power='';variant='';preview=null;render(true);});
 $('powers-family').addEventListener('change',e=>{family=e.target.value;page=0;power='';variant='';preview=null;render(true);});
 for(const b of d.querySelectorAll('[data-pw-tab]'))b.addEventListener('click',()=>{activeTab=b.dataset.pwTab;query='';family='';page=0;power='';variant='';preview=null;render(true);});
 $('powers-cancel').addEventListener('click',()=>cancel(true));
 $('powers-undo').addEventListener('click',()=>{if(aim){aim.points.pop();guide();}});
 $('powers-commit').addEventListener('click',()=>{if(aim&&(!aim.needOrigin)&&(aim.points.length>=2||aim.r.id==='P001.03'))complete();});
 d.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(aim||!$('powers-panel').hidden){e.preventDefault();e.stopImmediatePropagation();if(aim)cancel(true);else show(false);}},true);
 d.addEventListener('pointerdown',pointerDown,true);d.addEventListener('pointermove',pointerMove,true);
 d.addEventListener('pointerup',pointerUp,true);d.addEventListener('pointercancel',pointerUp,true);
 $('stage').addEventListener('contextmenu',e=>{if(aim||!$('powers-aim-bar').hidden){e.preventDefault();e.stopImmediatePropagation();cancel(true);}},true);
 for(const sel of ['nav-chat','nav-dice','nav-sheet','nav-more','nav-initiative','quick-fx'])$(sel)?.addEventListener('click',()=>{cancel(false);show(false,false);},true);
 w.addEventListener('frontiers:powers',e=>receive(e.detail));
}
w.FrontiersPoderes={bind,stateChanged,hotbarOptions,useHotbar};
})(window,document);
