import {readScene} from '../public/js/estudio-cena.mjs';

const MATERIALS=[
 ['electric','Elétrico',['#74b7ff','#34298f','#f2fcff'],/\b(?:eletric\w*|relamp\w*|trovo(?:ada|es)|trovao|voltagem)\b/],
 ['ice','de Gelo',['#86ddff','#2e65be','#f3fdff'],/\b(?:gelo|gelad\w*|congel\w*|cristal\w*|neve|polar)\b/],
 ['fire','de Fogo',['#ff7947','#9c2527','#fff1ae'],/\b(?:fogo|flam\w*|brasas?|lava|quente|fenix|chamas?|incend\w*)\b/],
 ['shadow','Sombrio',['#b28de9','#2f1749','#eed9ff'],/\b(?:vazio|sombr\w*|trevas?|escur\w*|abiss\w*|gosma)\b/],
 ['water','Aquático',['#55e2de','#18567b','#d9fffb'],/\b(?:agua|oceano|onda|marinh\w*|aquatic\w*)\b/],
 ['spirit','Espectral',['#c88ef2','#473378','#f7e8ff'],/\b(?:almas?|espirit\w*|espectr\w*|etere\w*|fantasm\w*|telecines\w*|psiquic\w*)\b/],
 ['light','Luminoso',['#ffd267','#8a5c26','#fff6cb'],/\b(?:luzes?|luz|divin\w*|solar|sagrad\w*|cura\w*|radiant\w*)\b/],
 ['stone','de Pedra',['#cfad85','#523b2e','#ffeccc'],/\b(?:rocha\w*|pedras?|destroc\w*|terra|granito)\b/],
 ['nature','Natural',['#7edd82','#285949','#e3ffd6'],/\b(?:plant\w*|espinh\w*|raiz|raizes|natureza|venen\w*|folhas?|vinha)\b/],
 ['arcane','Arcano',['#b782ff','#563491','#f4e5ff'],/\b(?:arcan\w*|mana|energia|magia)\b/]
];
const COLORS=[
 [/\brox\w*\b/,['#c28cff','#593584','#fbe8ff']],[/\bvermelh\w*\b/,['#ff5964','#812538','#ffe2d5']],[/\bazul\w*\b/,['#74b7ff','#2d4a91','#e9f8ff']],
 [/\bverd\w*\b/,['#6cf2a0','#1d674a','#dfffe9']],[/\bdourad\w*\b/,['#ffc66a','#905218','#fff2cb']],[/\bros\w*\b/,['#ff99d6','#7b2c59','#ffe5f6']],
 [/\bbranc\w*\b/,['#e0ebff','#747b9c','#ffffff']],[/\bpret\w*\b/,['#756785','#1b1224','#d2bce2']]
];
const PLURALS={electric:'Elétricos',shadow:'Sombrios',water:'Aquáticos',spirit:'Espectrais',light:'Luminosos',arcane:'Arcanos',nature:'Naturais'};
const words={um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10,onze:11,doze:12};
const part=(kind,motion,count,startMs,endMs,width,spread,glow)=>({kind,motion,count,startMs,endMs,width,spread,glow});
const ask=message=>{throw Object.assign(new Error(message),{status:422,code:'studio_needs_details'});};
const RX={
 whip:/\b(?:chicot\w*|tentacul\w*)\b/,
 punch:/\b(?:socos?|socao|punhos?|pancad\w*|murro\w*)\b/,
 cut:/\b(?:cortes?|corta|cortar|cortando|cortantes?|fati\w*|cutil\w*|golpe de espada|espadad\w*)\b/,
 barrier:/\b(?:muralh\w*|muro\w*|barreira\w*|parede\w*)\b/,
 aura:/\b(?:aura\w*|escud\w*|reforc\w*|prote[gc]\w*|amplific\w*|sentid\w*|curar|cura|fortalec\w*)\b/,
 rain:/\b(?:chuva|tempest\w*|meteoros?|graniz\w*)\b/,
 shot:/\b(?:tiros?|dispar\w*|proj[ee][jt]\w*|flechas?|orbes?|bola|bolas|sopro|raios?|feix\w*|rajad\w*|atira\w*|lanc[ao]\w*|arremess\w*)\b/,
 burst:/\b(?:explos\w*|explode\w*|anel|aneis|estour\w*|onda de choque|puls\w*|impact\w*)\b/,
 weapon:/\b(?:armas?|canhao|pistol\w*|carabin\w*|lancador|foco arcano)\b/,
 movement:/\b(?:teleport\w*|voar|voando|corr\w*|mov[ea]\w*|empurr\w*|pux\w*|arrast\w*)\b/,
 explicitHit:/\b(?:ating\w*|acert\w*|colid\w*|impact\w*|inimig\w*|alvos?)\b/
};
const strip=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
// Quick mode recognizes the same core shapes in PT-BR and English. Normalize
// only an internal matching copy; never rewrite the player's text.
const englishTokens = [
  [/\b(?:without|no)\s+(?=smoke|fog|trail|residue|impact|explosion|shockwave)/g,'sem '],
  [/\bthen\b/g,'depois'],
  [/\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g,
   x=>({one:'um',two:'dois',three:'tres',four:'quatro',five:'cinco',six:'seis',seven:'sete',eight:'oito',nine:'nove',ten:'dez',eleven:'onze',twelve:'doze'})[x]],
  [/\bwhips?\b/g,'chicote'],[/\b(?:punch(?:es)?|fists?)\b/g,'soco'],[/\b(?:slash(?:es)?|cuts?)\b/g,'corte'],
  [/\b(?:wall|barrier)s?\b/g,'barreira'],[/\bshields?\b/g,'escudo'],[/\b(?:healing|heal)s?\b/g,'cura'],
  [/\b(?:rain|storm|meteor)s?\b/g,'chuva'],[/\b(?:shots?|shoots?|fires(?= (?:\d+|um|dois|tres|quatro|cinco|projectile))|projectiles?|arrows?|beams?)\b/g,'disparo'],
  [/\b(?:blasts?|bursts?|explosions?)\b/g,'explosao'],[/\bshockwaves?\b/g,'onda de choque'],
  [/\b(?:weapon|cannon|pistol)s?\b/g,'arma'],[/\b(?:enemy|enemies|targets?)\b/g,'alvo'],
  [/\b(?:smoke|fog|trail|residue|impact)s?\b/g,x=>({smoke:'fumaca',fog:'nevoa',trail:'rastro',residue:'residuo',impact:'impacto'})[x.replace(/s$/,'')]],
  [/\b(?:spark|shard|ember|fragment)s?\b/g,'faisca'],
  [/\b(?:electric|lightning)\b/g,'eletrico'],[/\b(?:ice|frost|frozen)\b/g,'gelo'],[/\b(?:fire|flame|flames)\b/g,'fogo'],
  [/\b(?:spectral|ghostly|ethereal)\b/g,'espectral'],[/\b(?:stone|stones|rocks?)\b/g,'pedra'],
  [/\b(?:shadow|darkness)\b/g,'sombra'],[/\b(?:water|ocean)\b/g,'agua'],[/\b(?:sacred|holy)\b/g,'sagrado'],
  [/\b(?:purple|red|blue|green|golden|pink|white|black)\b/g,x=>({purple:'roxo',red:'vermelho',blue:'azul',green:'verde',golden:'dourado',pink:'rosa',white:'branco',black:'preto'})[x]]
];
const studioMatchingText=s=>englishTokens.reduce((v,[pattern,to])=>v.replace(pattern,to),strip(s));
function reading(s){
 const positive=[],negative=[];
 for(const clause of studioMatchingText(s).split(/[.;!?\n,]+|\b(?:mas|porem|contudo|s[oó] que)\b/g)){
  // Negated fragments do not overwrite the chosen material, gesture, or accent.
  const match=clause.match(/\b(?:sem|n[aã]o (?:quero|use|usar|coloque|coloqu[ea]r|faca|ter|deixe|deixar)|evite)\b/);
  if(!match){positive.push(clause);continue;}
  const after=clause.slice(match.index+match[0].length);
  const continuation=after.match(/\b(?:so quero|apenas (?:um|uma|dois|duas)|e (?:depois|quero|faz|cria|usa))\b/);
  positive.push(clause.slice(0,match.index));
  if(continuation){negative.push(after.slice(0,continuation.index));positive.push(after.slice(continuation.index));}
  else negative.push(after);
 }
 return {yes:positive.join(' ').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim(),no:negative.join(' ')};
}
function ranked(text,list,reg=x=>x[0]){
 return list.map(x=>[x,text.search(reg(x))]).filter(x=>x[1]>=0).sort((a,b)=>a[1]-b[1]).map(x=>x[0]);
}
export function createVfxLocally(description){
 const {yes,no}=reading(description);
 const size=String(description||'').trim().length;
 if(size<5||size>900)ask('Escreva em uma frase o que o efeito faz: gesto, elemento e como termina.');
 const wanted=Object.fromEntries(Object.entries(RX).map(([k,re])=>[k,re.test(yes)]));
 const shape=!wanted.whip&&!wanted.punch&&!wanted.cut&&!wanted.barrier&&!wanted.aura&&!wanted.rain&&!wanted.shot&&!wanted.burst;
 if(shape&&wanted.weapon)ask('A arma dispara ou corta? Diga a ação e o elemento, por exemplo: uma arma espectral que dá dois tiros.');
 if(shape&&wanted.movement)ask('O Estúdio não move tokens. Descreva o efeito visual: por exemplo, uma rajada roxa de energia até o alvo.');
 if(/\b(?:invoc\w+|conjur\w+|cria\w*|fa[cz]\w*)\b.{0,38}\b(?:dragao|criatura|personagem|lobo|serpente|humanoid\w*)\b/.test(yes)&&!wanted.rain)ask('O modo rápido ainda não anima criaturas. Descreva o gesto visual da magia, por exemplo: um jato de fogo até o alvo.');
 if(shape)ask('Faltou dizer o que a magia faz. Tente “dois chicotes elétricos acertam o alvo” ou “um escudo de gelo cobre meu token”.');
 if(/\b(?:depois|em seguida)\b/.test(yes)&&[wanted.whip,wanted.punch,wanted.cut,wanted.barrier,wanted.rain,wanted.shot].filter(Boolean).length>1)
   ask('Separe as duas ações em dois efeitos. O modo rápido consegue fazer um gesto principal e um impacto por receita.');
 const [m,style,base]=ranked(yes,MATERIALS,x=>x[3]).find(x=>x[0]!=='arcane')||(/\braios?\b/.test(yes)?MATERIALS[0]:MATERIALS.at(-1));
 const chosen=ranked(yes,COLORS).map(([,palette])=>palette);
 const palette=chosen[0]?.slice()||base.slice();
 if(chosen[1]){palette[1]=chosen[1][1];palette[2]=chosen[1][2];}
 const n=/(?:^|\s)(\d{1,3}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)\s+(?:(?:rox\w*|vermelh\w*|azul\w*|verd\w*|dourad\w*|ros\w*|branc\w*|pret\w*|eletric\w*|espectr\w*)\s+){0,3}(?:chicot\w*|tentacul\w*|dispar\w*|tiros?|proje\w*|orbes?|feix\w*|rajad\w*|lami\w*|cort\w*|socos?)(?:\s|$)/.exec(yes)?.[1];
 const amount=n?(words[n]||Number(n)):1;
 if(amount>5||amount<1)ask('Use de 1 a 5 projéteis, chicotes ou cortes por efeito no modo rápido.');
 if(amount>1&&(wanted.punch||wanted.cut)&&!wanted.whip&&!wanted.shot)ask('O modo rápido encena um soco ou corte por vez. Para vários acertos a distância, peça uma rajada.');
 const residue=!/\b(?:fumaca|nevoa|rastro|residuo)\b/.test(no),burstOff=/\b(?:impacto|explos\w*|onda de choque)\b/.test(no);
 const wide=/\b(?:grande|largo|aberto|ampl[oa]|onda de choque)\b/.test(yes)?1.22:/\b(?:pequeno|discreto|curto|estreito|sutil)\b/.test(yes)?.83:1;
 const fragments=/\b(?:estilha\w*|faisc\w*|lascas?|fragment\w*|brasas?)\b/.test(yes);
 const namedEnemy=wanted.explicitHit;
 let form='FOCO',noun='Impacto',desc='',durationMs=1400,tracks;
 const conjuredShot=wanted.weapon&&wanted.shot;
 if(wanted.whip){
  form='ELO';noun=amount===1?'Chicote':'Chicotes';durationMs=1600;
  desc=amount===1?'Um chicote parte da origem, estala no alvo e se recolhe.':'Os chicotes se abrem em arcos separados e estalam no alvo em sequência.';
  tracks=[part('aura','gather',1,0,490,.49,.48,.62),part('lash','snap',amount,160,1210,1.04,1.15,.98),part('smoke','drift',3,840,1600,.49,.61,.34)];
 }else if(wanted.punch){
  form='TOQUE';noun='Soco';desc='A energia toma o punho durante a aproximação e se espalha só no contato.';
  tracks=[part('aura','gather',1,0,380,.44,.4,.62),part('strike','snap',1,132,1200,1.14,.84,.98),part('smoke','drift',2,700,1400,.45,.42,.25)];
 }else if(wanted.cut&&!conjuredShot){
  form='TOQUE';noun='Corte';desc='Um arco de lâmina cruza a curta distância; a luz segue a trajetória e se abre no contato.';
  tracks=[part('aura','gather',1,0,370,.41,.37,.62),part('slash','sweep',1,280,1080,1.1,.9,.95),part('smoke','drift',2,760,1400,.47,.47,.28)];
 }else if(conjuredShot){
  form='TIRO';noun=m==='spirit'?'Arma':'Canhão';durationMs=1940;
  desc='A arma mágica se materializa na origem, carrega e dispara. O impacto só começa quando o disparo chega ao alvo.';
  tracks=[part('conjure','gather',1,0,970,.92,.62,.97),part('aura','gather',1,0,590,.36,.52,.63),part('projectile','snap',amount,640,1260,1.04,.84,.99),part('impact','snap',2,1260,1780,1.14,.83,.97),part('smoke','drift',3,1370,1940,.6,.73,.37)];
 }else if(wanted.barrier){
  form='MURO';noun='Barreira';durationMs=1850;desc='Placas se erguem ao longo da linha, encaixam e se desfazem no fim.';
  tracks=[part('barrier','gather',1,116,1850,1.03,.9,.86),part('shower','drift',3,750,1850,.52,.55,.52)];
 }else if(wanted.rain){
  noun='Tempestade';durationMs=1700;desc='Fragmentos caem em tempos diferentes sobre o ponto escolhido e deixam pequenos impactos.';
  tracks=[part('ring','gather',1,0,590,.8,.56,.55),part('shower','snap',fragments?5:4,180,1560,1.12,1.15,.88),part('smoke','drift',3,900,1700,.7,.93,.33)];
 }else if(wanted.shot&&!/\b(?:lanc[ao]\w*|arremess\w*)\b.{0,23}\b(?:escudo|barreira|muro)\b/.test(yes)){
  form='TIRO';noun=amount>1?'Disparos':'Disparo';durationMs=1540;
  desc=amount===1?'Um projétil sai da origem, deixa um rastro e atinge o alvo.':'Projéteis saem em sequência, com rastros e contato no destino.';
  tracks=[part('aura','gather',1,0,390,.45,.4,.55),part('projectile','snap',amount,360,975,.94,.9,.96),part('impact','snap',2,975,1420,.83,.91,.88),part('smoke','drift',3,1050,1540,.56,.64,.28)];
 }else if(wanted.aura){
  form='EU';noun=/escud/.test(yes)?'Escudo':/cura/.test(yes)?'Aura de cura':/sentid|amplific/.test(yes)?'Expansão':'Aura';
  durationMs=1450;desc='A energia se reúne em torno do token e se abre em anéis concêntricos.';
  tracks=[part('aura','gather',3,0,1300,.93,.77,.79),part('ring','sweep',2,360,1450,1.16,.72,.85)];
 }else{
  noun=/explos|explode/.test(yes)?'Explosão':'Pulso';desc='A energia se concentra e se abre em uma onda no ponto escolhido.';
  tracks=[part('ring','gather',1,0,590,.66,.58,.61),part('impact','snap',2,370,1300,1.12,.93,.94),part('smoke','drift',2,760,1400,.5,.68,.3)];
 }
 if(!residue)tracks=tracks.filter(t=>t.kind!=='smoke');
 if(burstOff)tracks=tracks.filter(t=>t.kind!=='impact');
 if(wide!==1)tracks=tracks.map(t=>({...t,width:Math.min(1.65,Math.max(.25,t.width*wide))}));
 if(fragments&&residue){const end=Math.min(durationMs,tracks.find(t=>t.kind==='impact')?.endMs||durationMs);const start=Math.max(0,end-340);if(tracks.length<7&&end-start>=120)tracks.push(part('shower','snap',2,start,end,.42,.68,.64));}
 if(!namedEnemy&&form==='TIRO')desc=desc.replace('o alvo','o ponto marcado');
 const label=amount>1&&['Chicotes','Disparos'].includes(noun)?PLURALS[m]||style:style;
 return readScene({version:1,name:noun+' '+label,description:desc,form,material:m,palette,durationMs,tracks});
}
