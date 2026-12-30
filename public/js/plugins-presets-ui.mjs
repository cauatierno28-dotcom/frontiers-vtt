import {PLUGIN_PRESETS,missingPresetModules} from './plugins-presets.mjs?v=124';
const A=window.App, language=()=>window.FrontiersIdioma.lang()==='en'?'en':'pt';
const t=(pt,en)=>language()==='en'?en:pt;
const localized=(key)=>PLUGIN_PRESETS[key][language()];
const node=(tag,text)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;return el;};
const button=(text,action)=>{const b=node('button',text);b.type='button';b.className='btn';b.addEventListener('click',action);return b;};
const panel=node('dialog');panel.className='plugin-presets-dialog';panel.id='plugin-presets';
const title=node('h2');title.id='plugin-presets-title';panel.setAttribute('aria-labelledby',title.id);
const intro=node('p'), choices=node('nav'), detail=node('div'), footer=node('footer');
const notice=node('p');notice.setAttribute('role','status');
const apply=button('',send);apply.classList.add('primary');apply.id='plugin-presets-apply';
const cancel=button('',()=>panel.close());
footer.append(apply,cancel);panel.append(title,intro,choices,detail,notice,footer);document.body.append(panel);
const choiceButtons={};let preset='essential',preview=[],code='',busy=false,launchNode,labels={};
for(const key of Object.keys(PLUGIN_PRESETS)){
  const b=button('',()=>{preset=key;notice.textContent='';paint();});
  b.dataset.preset=key;choices.append(b);choiceButtons[key]=b;
}
function list(heading, keys){
  if(!keys.length)return;
  const ul=node('ul');
  for(const key of keys)ul.append(node('li',key==='vfx' ? t('Motor de VFX','VFX engine') : window.FrontiersIdioma.t(labels[key]||key)));
  detail.append(node('h3',heading),ul);
}
function paint(confirmed){
  const state=A.state();
  if(!A.isMaster()||state?.code!==code){panel.close();return;}
  const [name,description]=localized(preset);
  title.textContent=t('Conjuntos de módulos','Module presets');
  choices.setAttribute('aria-label',t('Conjuntos disponíveis','Available presets'));
  intro.textContent=t('Escolha um conjunto e confira o que vai mudar nesta mesa. Nenhum módulo ativo será desligado.','Choose a preset and review what will change for this table. No enabled module will be turned off.');
  for(const [key,b] of Object.entries(choiceButtons)){
    b.textContent=localized(key)[0];b.setAttribute('aria-pressed',String(key===preset));b.disabled=busy;
  }
  preview=missingPresetModules(preset,confirmed||state.plugins);
  detail.replaceChildren(node('h3',name),node('p',description));
  if(!preview.length)detail.append(node('p',t('Tudo deste conjunto já está ativo.','Everything in this preset is already on.')));
  list(t('Vai ativar','Will turn on'),preview);
  list(t('Já ativo neste conjunto','Already on in this preset'),PLUGIN_PRESETS[preset].modules.filter(key=>!preview.includes(key)));
  apply.disabled=busy||!preview.length;
  apply.textContent=busy?t('Ativando…','Enabling…'):t('Ativar módulos selecionados','Enable selected modules');
  cancel.textContent=t('Fechar','Close');
}
async function send(){
  if(busy||!preview.length||!A.isMaster()||A.state()?.code!==code)return;
  const submitted={preset,expected:[...preview]};
  busy=true;notice.textContent='';apply.disabled=true;
  Object.values(choiceButtons).forEach(b=>{b.disabled=true;});
  let confirmed;
  try{
    const result=await A.api('plugin.applyPreset',submitted);
    confirmed=result?.plugins;
    if(panel.open)notice.textContent=t('Módulos ativados nesta mesa.','Modules enabled for this table.');
  }catch(e){
    if(e?.data?.code==='plugin_preset_changed')await A.refresh().catch(()=>{});
    if(panel.open)notice.textContent=e?.data?.code==='plugin_preset_changed'
      ? t('Os módulos mudaram. Confira a prévia antes de aplicar.','Modules changed. Review the preview before applying.')
      : t('Não consegui ativar os módulos. Verifique a conexão e tente novamente.','Could not enable modules. Check your connection and try again.');
  }finally{busy=false;if(panel.open)paint(confirmed);}
}
panel.addEventListener('close',()=>{
  if(!launchNode?.isConnected)launchNode=document.querySelector('#plugin-presets-open');
  launchNode?.focus({preventScroll:true});
});
window.addEventListener('frontiers:language',()=>{if(panel.open)paint();});
A.onState(()=>{if(panel.open&&(!A.isMaster()||A.state()?.code!==code))panel.close();});
window.FrontiersPluginPresetsUI={
  mount(heading,info){
    if(!heading||!A.isMaster()||heading.parentElement.querySelector('#plugin-presets-open'))return;
    labels=Object.fromEntries(info.map(([id,name])=>[id,name]));
    const open=button(t('Ver conjuntos de módulos','Browse module presets'),()=>{
      if(!A.isMaster())return;
      code=A.state()?.code;launchNode=open;preset='essential';notice.textContent='';
      panel.showModal();paint();choiceButtons.essential.focus();
    });
    open.id='plugin-presets-open';open.setAttribute('aria-haspopup','dialog');open.setAttribute('aria-controls',panel.id);
    heading.after(open);
  },
};
