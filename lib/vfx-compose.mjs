import {createVfxLocally,studioText} from './vfx-local.mjs';
import {newLayer,readScene,upgradeScene} from '../public/js/estudio-cena.mjs';
const {reading,paletteFor,ranked,materials,qtyFor,ask,strip,getColors,words}=studioText;
const labels={projectile:'Projétil',lash:'Chicote',strike:'Soco',slash:'Corte',aura:'Aura',barrier:'Barreira',conjure:'Foco',ring:'Anel',shower:'Chuva',impact:'Impacto',smoke:'Fumaça',beam:'Feixe',cone:'Cone',glyph:'Círculo rúnico',vortex:'Vórtice',orbit:'Órbita',portal:'Portal',scatter:'Dispersão',figure:'Figura'};
const motionName={snap:'reta',sweep:'arco',orbit:'espiral',gather:'convergência',drift:'zigue-zague'};
const shapeName={classic:'',orb:'orbe',spear:'lança',crescent:'lua crescente',star:'estrela',diamond:'cristal',petal:'pétala',rune:'runa',hex:'hexágono',circle:'círculo',flame:'chama',butterfly:'borboleta',feather:'pena',wing:'asa',skull:'crânio',eye:'olho'};
const directed=new Set(['projectile','lash','strike','slash','barrier','beam','cone']);
const shapeRules=[
 ['butterfly',/\b(?:borbolet\w*|butterfl\w*)\b/],['wing',/\b(?:asas?|wings?)\b/],['skull',/\b(?:cranios?|caveiras?|skulls?)\b/],['eye',/\b(?:olhos?|eyes?)\b/],['feather',/\b(?:penas?|feathers?)\b/],['petal',/\b(?:petalas?|flores?|folhas?|petals?|leaves)\b/],['spear',/\b(?:lancas?|flechas?|agulhas?|spears?|arrows?)\b/],['crescent',/\b(?:crescentes?|meia lua|lua crescente|crescents?)\b/],['diamond',/\b(?:cristais?|diamantes?|estilhac\w*|shards?|crystals?)\b/],['star',/\b(?:estrelas?|stars?)\b/],['hex',/\b(?:hexagon\w*|hexagons?)\b/],['rune',/\b(?:runas?|runic\w*|runicos?|runicas?|sigilos?|glyphs?|runes?)\b/],['orb',/\b(?:orbes?|bolas?|esferas?|orbs?|spheres?)\b/],['flame',/\b(?:chamas?|flames?)\b/],['circle',/\b(?:circulos?|circles?)\b/]
];
const shapeFor=(s,kind,mat)=>shapeRules.find(([,re])=>re.test(s))?.[0]||({projectile:mat==='ice'||mat==='stone'?'diamond':mat==='fire'?'flame':'orb',glyph:'rune',orb:'orb',cone:'flame',scatter:mat==='ice'?'diamond':mat==='fire'?'flame':'star',figure:'star',orbit:'diamond',portal:'circle',slash:'crescent'}[kind]||'classic');
const matsFor=s=>ranked(s.replace(/\b(?:cor principal|cor base|nucleo|centro|brilho|contorno|bordas?|sombra)\s*(?:de|do|da|em|na|no)?\s*(?:#[0-9a-f]+|[a-z]+)(?=\s|[,;.]|$)/g,' '),materials,m=>m[3]).filter(x=>x[0]!=='arcane');
const has=(s,re)=>re.test(s);
const shapeOnly=/\b(?:asas?|borbolet\w*|cranios?|caveiras?|olhos?|penas?|petalas?|estrelas?|hexagon\w*|crescentes?|meia lua|lua crescente|wings?|butterfl\w*|skulls?|eyes?|feathers?|petals?|stars?)\b/;
const fly=/\b(?:dispar\w*|tiros?|proj[ee][jt]\w*|flechas?|lancas?|orbes?|bolas?|esferas?|arremess\w*|atira\w*|rajad\w*|viaj\w*|avanc\w*|ating\w*|acert\w*|lanc\w* ao|shot|spears?|orbs?|projectiles?)\b/;
const newShape=/\b(?:porta(?:l\w*|is)|runas?|runic\w*|runicos?|runicas?|sigilos?|glyphs?|runes?|circulos? magicos?|vortice\w*|redemoinho\w*|tornado\w*|vortex|whirlwind|cone|leque|feixe\w*|laser\w*|beam\w*|orbita\w*|orbit\w*|espiral\w*|serpentina|lancas?|spears?|estrelas?|hexagon\w*)\b/;
const sequence=/\b(?:depois(?: disso)?|em seguida|a seguir|por fim|ao atingir(?: o alvo| o inimigo)?|ao acertar(?: o alvo| o inimigo)?|no impacto|quando atingir(?: o alvo| o inimigo)?|then|afterwards|on impact)\b/;
const globalNeg=s=>({smoke:/\b(?:fumaca|nevoa|residuo|fumo|vapor|cinzas)\w*\b/.test(s),trail:/\b(?:rastro\w*|trilha\w*)\b/.test(s.replace(/\b(?:rastro|trilha) de (?:fumaca|nevoa|fumo|vapor|cinzas)\b/g,' ')),impact:/\b(?:impact\w*|explos\w*|onda de choque)\b/.test(s),particles:/\b(?:particulas?|faisc\w*|estilha\w*|brasas?|fragment\w*)\b/.test(s),glow:/\b(?:brilho|luminosidade|luz)\w*\b/.test(s)&&getColors(s).length===0});
const motionFor=s=>/\b(?:espiral|serpentina|ondulad\w*|orbita\w*|gira\w*|spiral|orbit\w*)\b/.test(s)?'orbit':/\b(?:ziguezague|zig zag)\b/.test(s)?'drift':/\b(?:arco|curv\w*)\b/.test(s)?'sweep':/\b(?:converge\w*|reune\w*|junta\w*|atrai\w*)\b/.test(s)?'gather':'snap';
const numWords=Object.keys(words).join('|'),numberRE=new RegExp('\\b(\\d+|'+numWords+')\\b');
function qty(s,k,def=1){
 const old={projectile:'shot',lash:'whip',strike:'punch',slash:'cut',barrier:'barrier',aura:'aura',shower:'rain',ring:'burst',impact:'burst'}[k];
 if(old&&['lash','strike','slash','barrier','aura','shower','ring','impact'].includes(k))return qtyFor(s,old)??def;
 // Exclude times and distances; numbers attached to a new primitive describe its literal count.
 const cleaned=s.replace(/#[a-f0-9]+/g,' ').replace(/\b\d+(?:[.,]\d+)?\s*(?:ms|segundos?|s|metros?|m|casas?|px)\b/g,' ');
 const m=cleaned.match(numberRE);
 const n=m?(words[m[1]]??Number(m[1])):def;
 const max=['scatter','orbit','figure','glyph'].includes(k)?12:['cone','portal','vortex'].includes(k)?1:5;
 if(!Number.isInteger(n)||n<1||n>max)ask('Informe entre 1 e '+max+' elementos nesta camada.');
 if(new RegExp('\\b(?:varios?|varias?|muitos?|muitas?|some|many)\\b').test(cleaned)&&!m)ask('Diga quantos elementos devem aparecer nesta camada (1 a '+max+').');
 return n;
}
function getDuration(desc,base) {
 const s=strip(desc),x=s.match(/\b(?:duracao(?: total)?(?: de| e)?|dure|dura|durando|duration|lasting)\s*[:=]?\s*(\d+(?:[.,]\d+)?)\s*(ms|milissegundos?|segundos?|seconds?|s)\b/);
 if(!x)return base;
 const n=Math.round(Number(x[1].replace(',','.'))*(x[2]==='ms'||x[2].startsWith('miliss')?1:1000));
 if(n<600||n>6000)ask('Escolha uma duração total entre 0,6 e 6 segundos.');
 return n;
}
const align=(tracks,from,to)=>tracks.map(t=>{const startMs=Math.min(to-120,Math.round(t.startMs*to/from));return {...t,startMs,endMs:Math.min(to,Math.max(startMs+120,Math.round(t.endMs*to/from)))}});

// Identify a visual primitive in a concrete clause, rather than retrieving a
// predefined spell. Specialized geometry precedes general motion words.
function classify(s){
 if(/\b(?:porta(?:l\w*|is))\b/.test(s))return 'portal';
 if(/\b(?:runas?|runic\w*|runicos?|runicas?|sigilos?|glyphs?|runes?|circulos? magicos?)\b/.test(s))return 'glyph';
 if(/\b(?:cone|leque|setor)\b/.test(s)&&!/\b(?:soco|punho|corte)\b/.test(s))return 'cone';
 if(/\b(?:feixes?|laser\w*|beam\w*)\b/.test(s))return 'beam';
 if(/\b(?:vortice\w*|redemoinho\w*|tornado\w*|vortex|whirlwind)\b/.test(s))return 'vortex';
 if(/\b(?:orbita\w*|orbit\w*|giram? ao redor|giram? em volta|orbiting)\b/.test(s)&&!/\b(?:dispar\w*|viaj\w*|lanc\w* ate)\b/.test(s))return 'orbit';
 if(/\b(?:chicot\w*|tentacul\w*)\b/.test(s))return 'lash';
 if(/\b(?:socos?|punhos?|murros?|pancad\w*)\b/.test(s))return 'strike';
 if(/\b(?:cortes?|corta\w*|cutil\w*|espadad\w*|lamin\w*)\b/.test(s)&&!fly.test(s))return 'slash';
 if(/\b(?:barreira\w*|muro\w*|muralh\w*|parede\w*)\b/.test(s))return 'barrier';
 if(/\b(?:chuva|tempest\w*|meteoros?|graniz\w*)\b/.test(s))return 'shower';
 if(/\b(?:solta\w*|espalha\w*|dispersa\w*|libera\w*|se divide|se transforma|explode em|estilha\w*|faisc\w*|fragment\w*|particulas?|brasas?)\b/.test(s)&&!fly.test(s))return 'scatter';
 if(fly.test(s)&&!/\b(?:escud\w*|aura\w*)\b/.test(s))return 'projectile';
 if(shapeOnly.test(s)&&!/\b(?:escud\w*|aura\w*)\b/.test(s))return 'figure';
 if(/\b(?:escud\w*|aura\w*|cura\w*|prote[gc]\w*|amplific\w*)\b/.test(s))return 'aura';
 if(/\b(?:aneis?|anel|puls\w*)\b/.test(s))return 'ring';
 if(/\b(?:explos\w*|explode\w*|impact\w*|onda de choque)\b/.test(s))return 'impact';
 if(/\b(?:fumaca|nevoa|vapor|cinzas)\b/.test(s))return 'smoke';
 if(/\b(?:armas?|foco arcano|cajado|orbe magico)\b/.test(s))return 'conjure';
 return null;
}
function anchorFor(s,k,defaultAnchor){
 if(directed.has(k))return 'line';
 if(/\b(?:no alvo|na chegada|no inimigo|no destino|ao redor do inimigo|em volta do inimigo|ponto marcado)\b/.test(s))return 'target';
 if(/\b(?:origem|meu token|minha volta|em mim|proprio token|ao redor de mim|em volta de mim|atras do token)\b/.test(s))return 'origin';
 return defaultAnchor;
}
function params(s,k,neg,anchor,mat,pal){
 const wide=/\b(?:enorm\w*|gigant\w*|grande\w*|larg\w*|ampl\w*|gross\w*)\b/.test(s)?1.35:/\b(?:pequen\w*|sutil|discret\w*|estreit\w*|fin\w*)\b/.test(s)?.64:1;
 const glow=neg.glow?0:/\b(?:neon|intens\w*|muito brilhante|brilho forte)\b/.test(s)?1:/\b(?:brilho suave|brilho discreto)\b/.test(s)?.35:.82;
 const motion=motionFor(s);
 let def=['scatter','orbit'].includes(k)?5:k==='shower'?4:1;
 return newLayer(k,{anchor,material:mat,palette:pal,shape:shapeFor(s,k,mat),count:qty(s,k,def),motion:motion==='snap'&&['glyph','portal','orbit','vortex','figure','aura'].includes(k)?'orbit':motion,width:wide,spread:k==='cone'?1.27:1.05,glow,trail:!neg.trail,particles:!neg.particles});
}
function mergeClauses(positive){
 // A transition creates a successive phase; ordinary conjunctions allow
 // simultaneous layers when followed by another recognizable visual action.
 const raw=positive.split(new RegExp('('+sequence.source+')','g')).filter(x=>x.trim());
 let groups=[[]];
 for(const chunk of raw){
  // The outer capture with the embedded expression has no other groups.
  if(sequence.test(chunk)&&chunk.trim().match(new RegExp('^'+sequence.source+'$'))){if(groups.at(-1).length)groups.push([]);continue;}
  const parts=chunk.split(/\s+com\s+(?=(?:(?:um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|\d+)\s+)?(?:runas?|sigilos?|circulos?|borboletas?|petalas?|penas?|estrelas?|cristais?|estilhac\w*|faisc\w*|particulas?|fragmentos?|asas?|olhos?|cranios?)\b)|\s*;\s*|\s*[.!?]\s+|\s*,\s*(?=(?:um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|\d+)\s+(?:portal|circulo|runas?|vortice|cone|feixe|orbita|lancas?|projeteis?|chicotes?|escudo|barreira|estrelas?|borboletas?|asas?|petalas?|cristais?))|\s+e\s+(?=(?:(?:um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|\d+)\s+)?(?:cria\w*|forma\w*|invoca\w*|abre\w*|lan[çc]a\w*|dispara\w*|solta\w*|libera\w*|espalha\w*|porta(?:l\w*|is)|runa\w*|circulo\w*|vortice\w*|cone\w*|feixe\w*|orbita\w*|escudo\w*|barreira\w*|chicot\w*|socos?|cortes?|projeteis?|disparos?|estrelas?|borboletas?|asas?|petalas?|cristais?)\b)/);
  for(let p of parts){p=p.trim();if(p)groups.at(-1).push(p);}
 }
 return groups.filter(g=>g.length);
}
function legacyV2(description,neg){
 const original=createVfxLocally(description),r=upgradeScene(original);
 const {yes}=reading(description),shape=shapeFor(yes,r.tracks.find(t=>directed.has(t.kind))?.kind||'',r.material);
 const recipe={...r,tracks:r.tracks.map(t=>({...t,shape:directed.has(t.kind)?shape:t.shape,trail:!neg.trail,particles:!neg.particles}))};
 return readScene(recipe);
}
export function composeVfx(description){
 if(typeof description!=='string'||description.trim().length<5||description.length>900)ask('Descreva o gesto, forma, cor e como termina em 5 a 900 caracteres.');
 const {yes,no}=reading(description),neg=globalNeg(no);
 if(/\b(?:tela inteira|toda a tela|mapa inteiro|todo o mapa|full.?screen)\b/.test(yes))ask('Os efeitos são locais. Escolha origem, alvo, linha ou área.');
 if(/\b(?:invoc\w*|conjur\w*|cria\w*|fa[cz]\w*)\b.{0,40}\b(?:dragao|criatura|personagem|lobo|serpente|humanoid\w*|dragon|wolf)\b/.test(yes))ask('Ainda não desenho criaturas livres. Posso construir uma silhueta de asas, olho, crânio ou crie um efeito de energia com as camadas.');
 if(/\b(?:som|sfx|audio|sound|ruido)\b/.test(no))ask('O som é uma preferência individual do jogador.');
 // Preserve prior exact interpretation for unambiguous short requests, while
 // new geometry and explicit multi-stage phrases use the new director.
 const layersNeeded=newShape.test(yes)||shapeOnly.test(yes)||sequence.test(yes)&&!(/\b(?:dispar\w*|atira\w*)\b/.test(yes)&&/\b(?:armas?|foco arcano)\b/.test(yes))||/\b(?:e depois|se transforma|se divide)\b/.test(yes)||neg.trail||neg.particles||neg.glow;
 if(!layersNeeded){try{return legacyV2(description,neg)}catch(e){if(!/mais de um (?:gesto|material)|por vez|paleta|cone|trajetoria/.test(strip(e.message)))throw e;}}
 const groups=mergeClauses(yes),plan=[];
 let lastMat=null,lastPal=null,firstMat=null,firstPal=null,stageIndex=0;
 for(const group of groups){
  const stage=[];
  for(const c of group){
   const k=classify(c);
   if(!k){
     // Pure style or end location can be interpreted with the previous layer.
     // Do not claim a recognizable visual for unknown actions.
     if(/\b(?:duracao|durando|cor principal|contorno|nucleo|brilho|em linha reta|ziguezague|no alvo|no inimigo)\b/.test(c)&&stage.length)continue;
     if(c.trim().replace(/[\s,.;!?]/g,'').length<4)continue;
     ask('Não reconheci esta parte: "'+c.slice(0,90)+'". Escolha uma forma visual ou acrescente uma camada no editor.');
   }
   if(neg.smoke&&k==='smoke'||neg.impact&&k==='impact'||neg.particles&&['scatter','shower'].includes(k))ask('Uma camada foi solicitada e proibida ao mesmo tempo. Ajuste a descrição.');
   if(neg.particles&&['strike','slash','lash'].includes(k))ask('Para garantir ausência de partículas nesse gesto, use o editor e escolha um feixe ou figura sem partículas.');
   if(neg.impact&&['lash','strike','slash'].includes(k))ask('Esse golpe inclui o contato. Use um feixe ou figura se não quiser contato.');
   const matches=matsFor(c);if(matches.length>1)ask('Há vários materiais na mesma camada. Descreva a forma e o material de cada parte, separados por “e” ou “depois”.');
   const material=matches[0]||materials.at(-1),mat=material[0]==='arcane'&&lastMat?lastMat:material[0];
   const base=material[0]==='arcane'&&lastPal?lastPal:material[2];
   const palette=paletteFor(base,c,no).palette;
   if(!firstMat){firstMat=mat;firstPal=palette;}
   lastMat=mat;lastPal=palette;
   let previous=stage.at(-1);
   let anchor=anchorFor(c,k,previous&&previous.anchor!=='line'?previous.anchor:stageIndex===0&&['glyph','portal','conjure','aura','orbit'].includes(k)?'origin':'target');
   const l=params(c,k,neg,anchor,mat,palette);
   if(k==='projectile'&&/\b(?:armas?|foco arcano)\b/.test(c)){
     stage.push(newLayer('conjure',{anchor:'origin',material:mat,palette,shape:'classic',width:.85,glow:l.glow,trail:false,particles:l.particles,startMs:0,endMs:650}));
   }
   stage.push(l);
  }
  if(stage.length){plan.push(stage);stageIndex++;}
 }
 if(!plan.length)ask('Indique uma forma ou movimento visual.');
 const all=plan.flat(),hasKind=k=>all.some(t=>t.kind===k);
 let form=hasKind('projectile')||hasKind('beam')?'TIRO':hasKind('lash')?'ELO':hasKind('cone')?'CONE':hasKind('barrier')?'MURO':hasKind('strike')||hasKind('slash')?'TOQUE':all.some(t=>t.anchor==='origin')&&all.some(t=>t.anchor==='target')?'ELO':all.some(t=>t.anchor==='origin')?'EU':'FOCO';
 if(['EU','FOCO'].includes(form))for(const t of all)if(t.anchor==='line')ask('Indique a origem e o alvo.');
 // Different anchors, palettes and forms remain visible in the authored recipe.
 const phases=Math.min(4,plan.length);
 if(plan.length>4||all.length>9)ask('Use até quatro fases e nove camadas por efeito para a mesa continuar leve.');
 const duration=getDuration(description,Math.min(6000,Math.max(1400,phases*1250+500)));
 let tracks=[],offset=0;
 for(let i=0;i<plan.length;i++){
  const stage=plan[i],stageLen=Math.floor((duration-offset)/(plan.length-i));
  for(const t of stage){
    const prep=t.kind==='conjure'?0:t.kind==='projectile'&&stage.some(a=>a.kind==='conjure')?.36:0;
    const len=t.kind==='conjure'&&stage.some(a=>a.kind==='projectile')?.62:1;
    const startMs=offset+Math.round(stageLen*prep),endMs=Math.min(duration,Math.max(startMs+120,offset+Math.round(stageLen*len)));
    tracks.push({...t,startMs,endMs,palette:t.palette.every((v,j)=>v===firstPal[j])?null:t.palette,material:t.material===firstMat?null:t.material});
  }
  offset+=stageLen;
 }
 // Distinct shape + color + material + animation, not an index into an effect catalog.
 const name=tracks.slice(0,3).map(t=>labels[t.kind]).join(' + ').slice(0,70);
 const desc=tracks.map(t=>labels[t.kind]+(t.count>1?' ×'+t.count:'')+(shapeName[t.shape]?' ('+shapeName[t.shape]+')':'')+(t.kind==='projectile'?' em '+motionName[t.motion]:'')).join('; ').slice(0,260);
 try{return readScene({version:2,name,description:desc,form,material:firstMat,palette:firstPal,durationMs:duration,tracks});}
 catch(e){ask(e.message+' Ajuste as quantidades ou separe a ação em dois efeitos.');}
}
