import {readScene} from '../public/js/estudio-cena.mjs';
const mat={
 electric:['Elétrico','#74b7ff','#34298f','#f2fcff'],fire:['de Fogo','#ff7947','#9c2527','#fff1ae'],
 ice:['de Gelo','#86ddff','#2e65be','#f3fdff'],shadow:['Sombrio','#b28de9','#2f1749','#eed9ff'],
 water:['Aquático','#55e2de','#18567b','#d9fffb'],spirit:['Espectral','#c88ef2','#473378','#f7e8ff'],
 light:['Luminoso','#ffd267','#8a5c26','#fff6cb'],arcane:['Arcano','#b782ff','#563491','#f4e5ff'],
 stone:['de Pedra','#cfad85','#523b2e','#ffeccc'],nature:['Natural','#7edd82','#285949','#e3ffd6']
};
const colors={
 rox:['#c28cff','#593584','#fbe8ff'],vermelh:['#ff5964','#812538','#ffe2d5'],azul:['#74b7ff','#2d4a91','#e9f8ff'],
 verd:['#6cf2a0','#1d674a','#dfffe9'],dourad:['#ffc66a','#905218','#fff2cb'],ros:['#ff99d6','#7b2c59','#ffe5f6'],
 branc:['#e0ebff','#747b9c','#ffffff'],pret:['#756785','#1b1224','#d2bce2']
};
const palettes=[[/\brox/,colors.rox],[/\bvermelh/,colors.vermelh],[/\bazul/,colors.azul],[/\bverd/,colors.verd],[/\bdourad/,colors.dourad],[/\bros/,colors.ros],[/\bbranc/,colors.branc],[/\bpret/,colors.pret]];
const numberWords={um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5};
export function createVfxLocally(description){
 const q=description.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 const clean=q.replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ');
 const m=[[/eletric|relamp|\braio|trovao|volt/, 'electric'],[/gelo|gelad|congel|cristal|neve/,'ice'],[/fogo|flam|brasa|lava|quente|feni[xz]/,'fire'],[/vazio|sombra|treva|escur|abiss|gosm/,'shadow'],[/agua|oceano|onda|marinh/,'water'],[/alma|espirit|espectral|etere|fantasma|telecines|psi/,'spirit'],[/luz|divin|solar|sagrad|cura/,'light'],[/rocha|pedra|destroc|terra/,'stone'],[/planta|espinho|raiz|natureza|veneno/,'nature']].find(([rx])=>rx.test(clean))?.[1]||'arcane';
 const [style,...base]=mat[m], palette=(palettes.find(([r])=>r.test(clean))?.[1]||base).slice();
 const n=clean.match(/\b([1-5]|um|uma|dois|duas|tres|quatro|cinco) (?:chicot|dispar|projet|orbe|feix|rajad|estoqu)/)?.[1];
 const amount=n?(numberWords[n]||Number(n)):1;
 const t=(kind,motion,count,startMs,endMs,width,spread,glow)=>({kind,motion,count,startMs,endMs,width,spread,glow});
 let kind='FOCO', noun='Impacto',desc='Um núcleo de energia se concentra e rompe em uma onda curta. O brilho se dissipa sem cobrir o mapa.',durationMs=1400,tracks;
 if(/chicot|tentacul/.test(clean)){
  kind='ELO';noun=amount===1?'Chicote':'Chicotes';desc='Os arcos partem da origem, estalam no alvo e recolhem. Cada golpe deixa rastros breves no ponto de contato.';durationMs=1600;
  tracks=[t('aura','gather',1,0,490,.49,.48,.62),t('lash','snap',amount,160,1210,1.04,1.15,.98),t('smoke','drift',3,840,1600,.49,.61,.34)];
 }else if(/\bsoco|\bpunho|\bpancad|\bgolpe corpo/.test(clean)){
  kind='TOQUE';noun='Soco';desc='A energia toma o punho durante a aproximação e explode só no contato. Não vira projétil.';
  tracks=[t('aura','gather',1,0,380,.44,.4,.62),t('strike','snap',1,132,1200,1.14,.84,.98),t('smoke','drift',2,700,1400,.45,.42,.25)];
 }else if(/\bmuro|barreira|parede/.test(clean)){
  kind='MURO';noun='Barreira';desc='Placas surgem ao longo da linha, encaixam-se e se desfazem na ordem inversa.';durationMs=1850;
  tracks=[t('barrier','gather',1,116,1850,1.03,.9,.86),t('shower','drift',3,750,1850,.52,.55,.52)];
 }else if(/aura|escudo|reforc|protec|amplific|sentid/.test(clean)){
  kind='EU';noun=/sentid|amplific/.test(clean)?'Expansão':'Aura';desc='A energia se reúne junto ao token e se abre em anéis concêntricos.';durationMs=1450;
  tracks=[t('aura','gather',3,0,1300,.93,.77,.79),t('ring','sweep',2,360,1450,1.16,.72,.85)];
 }else if(/chuva|tempest|meteor|graniz/.test(clean)){
  kind='FOCO';noun='Tempestade';desc='Fragmentos caem em ritmos diferentes e deixam pequenos pontos de impacto.';durationMs=1700;
  tracks=[t('ring','gather',1,0,590,.8,.56,.55),t('shower','snap',5,180,1560,1.12,1.15,.88),t('smoke','drift',3,900,1700,.7,.93,.33)];
 }else if(/\barma\b|canhao|pistola|carabina|lancador|foco arcano/.test(clean)&&/tiro|dispar|projet|atira|rajad|feix/.test(clean)){
  kind='TIRO';noun=m==='spirit'?'Arma':'Canhão Arcano';desc='Um foco em forma de arma se condensa na origem, carrega na direção do inimigo e dispara. O rastro acompanha a distância e estilhaça só ao chegar.';durationMs=1940;
  tracks=[t('conjure','gather',1,0,970,.92,.62,.97),t('aura','gather',1,0,590,.36,.52,.63),
   t('projectile','snap',amount,640,1260,1.04,.84,.99),t('impact','snap',2,1260,1780,1.14,.83,.97),
   t('smoke','drift',3,1370,1940,.6,.73,.37)];
 }else if(/tiro|dispar|projet|orbe|flecha|bola|sopro|feix|rajad/.test(clean)){
  kind='TIRO';noun=amount>1?'Rajada':'Disparo';desc='A energia viaja da origem ao alvo com rastro curto e faíscas na chegada.';durationMs=1460;
  tracks=[t('aura','gather',1,0,390,.45,.4,.55),t('projectile','snap',amount,360,975,.94,.9,.96),t('impact','snap',2,975,1420,.83,.91,.88),t('smoke','drift',3,1050,1540,.56,.64,.28)];durationMs=1540;
 }else{
  noun=/explos/.test(clean)?'Explosão':/cur|restaur/.test(clean)?'Pulso':'Impacto';
  tracks=[t('ring','gather',1,0,590,.66,.58,.61),t('impact','snap',2,370,1300,1.12,.93,.94),t('smoke','drift',2,760,1400,.5,.68,.3)];
 }
 const plural={electric:"Elétricos",shadow:"Sombrios",water:"Aquáticos",spirit:"Espectrais",light:"Luminosos",arcane:"Arcanos",nature:"Naturais"};
 const label=amount>1&&(noun==="Chicotes")?plural[m]||style:style;
 return readScene({version:1,name:noun+' '+label,description:desc,form:kind,material:m,palette,durationMs,tracks});
}
