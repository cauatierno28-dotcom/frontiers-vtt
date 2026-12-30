import {readScene} from '../public/js/estudio-cena.mjs';

// Quick Studio is a deterministic interpreter, not a free-text generative AI.
// Material, colour, choreography and exclusions are independent decisions.
const MATERIALS=[
 ['electric','Elétrico',['#74b7ff','#34298f','#f2fcff'],/\b(?:eletric\w*|relamp\w*|trovo(?:ada|es)|trovao|voltagem|eletro\w*)\b/],
 ['ice','de Gelo',['#86ddff','#2e65be','#f3fdff'],/\b(?:gelo|gelad\w*|congel\w*|cristal\w*|neve|polar|geada)\b/],
 ['fire','de Fogo',['#ff7947','#9c2527','#fff1ae'],/\b(?:fogo|flam\w*|brasas?|lava|quente|fenix|chamas?|incend\w*)\b/],
 ['shadow','Sombrio',['#b28de9','#2f1749','#eed9ff'],/\b(?:vazio|sombr\w*|trevas?|escuridao|abiss\w*|gosma)\b/],
 ['water','Aquático',['#55e2de','#18567b','#d9fffb'],/\b(?:agua|oceano|ondas? de agua|marinh\w*|aquatic\w*)\b/],
 ['spirit','Espectral',['#c88ef2','#473378','#f7e8ff'],/\b(?:almas?|espirit\w*|espectr\w*|etere\w*|fantasm\w*|telecines\w*|psiquic\w*)\b/],
 ['light','Luminoso',['#ffd267','#8a5c26','#fff6cb'],/\b(?:luzes?|luz|divin\w*|solar|sagrad\w*|cura\w*|radiant\w*)\b/],
 ['stone','de Pedra',['#cfad85','#523b2e','#ffeccc'],/\b(?:rocha\w*|pedras?|destroc\w*|terra|granito)\b/],
 ['nature','Natural',['#7edd82','#285949','#e3ffd6'],/\b(?:plant\w*|espinh\w*|raiz|raizes|natureza|venen\w*|folhas?|vinha)\b/],
 ['arcane','Arcano',['#b782ff','#563491','#f4e5ff'],/\b(?:arcan\w*|mana|energia|magia)\b/]
];
const COLOR_NAMES=[
 ['roxo',/^(?:rox[oa]s?|violetas?|purpur[oa]s?|purpure[oa]s?)$/,'#a66bff'],
 ['lilas',/^lilas$/,'#c89aff'],
 ['vermelho',/^(?:vermelh[oa]s?|carmim|escarlates?|carmesim)$/,'#f04452'],
 ['azul',/^(?:azu(?:l|is)|azulad[oa]s?)$/,'#397fff'],
 ['ciano',/^(?:cian[oa]s?|turquesas?|aqua)$/,'#28dcde'],
 ['verde',/^verd(?:e|es)$/,'#36dc85'],
 ['ouro',/^(?:dourad[oa]s?|ouro)$/,'#ffc65a'],
 ['amarelo',/^amarel[oa]s?$/,'#f8db49'],
 ['laranja',/^laranjas?$/,'#fc841c'],
 ['rosa',/^(?:rosas?|rosad[oa]s?)$/,'#f973c9'],
 ['magenta',/^(?:magentas?|fucsias?)$/,'#e92ac3'],
 ['branco',/^branc[oa]s?$/,'#ffffff'],
 ['preto',/^(?:pret[oa]s?|negr[oa]s?)$/,'#171220'],
 ['cinza',/^(?:cinzas?|prat[ae]ad[oa]s?|prata)$/,'#9ca8b5'],
 ['marrom',/^(?:marrons?|castanh[oa]s?|cafes?)$/,'#9b6249'],
 ['bege',/^(?:beges?|corais?|coral)$/,'#ff997f']
];
const PLURALS={electric:'Elétricos',shadow:'Sombrios',water:'Aquáticos',spirit:'Espectrais',light:'Luminosos',arcane:'Arcanos',nature:'Naturais'};
const WORDS={um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10,onze:11,doze:12,treze:13,quatorze:14,catorze:14,quinze:15,dezesseis:16,dezessete:17,dezoito:18,dezenove:19,vinte:20,trinta:30,quarenta:40,cinquenta:50,cem:100,mil:1000,zero:0};
const NUM='(?:\\d+|'+Object.keys(WORDS).join('|')+')';
const part=(kind,motion,count,startMs,endMs,width,spread,glow)=>({kind,motion,count,startMs,endMs,width,spread,glow});
const ask=message=>{throw Object.assign(new Error(message),{status:422,code:'studio_needs_details'});};
const RX={
 whip:/\b(?:chicot\w*|tentacul\w*)\b/,
 punch:/\b(?:socos?|socao|punhos?|pancad\w*|murro\w*)\b/,
 cut:/\b(?:cortes?|corta|cortar|cortando|cortantes?|fati\w*|cutil\w*|golpe de espada|espadad\w*|laminad\w*)\b/,
 barrier:/\b(?:muralh\w*|muro\w*|barreira\w*|parede\w*)\b/,
 aura:/\b(?:aura\w*|escud\w*|reforc\w*|prote[gc]\w*|amplific\w*|sentid\w*|curar|cura|fortalec\w*)\b/,
 rain:/\b(?:chuva|tempest\w*|meteoros?|graniz\w*)\b/,
 shot:/\b(?:tiros?|dispar\w*|proj[ee][jt]\w*|flechas?|orbes?|bolas?|sopro|feix\w*|rajad\w*|atira\w*|lanc[ao]\w*|arremess\w*)\b/,
 ray:/\b(?:raios?|relampagos?)\b/,
 burst:/\b(?:explos\w*|explode\w*|anel|aneis|estour\w*|onda de choque|puls\w*|impact\w*)\b/,
 ring:/\b(?:anel|aneis|pulsos?)\b/,
 weapon:/\b(?:armas?|canhao|pistol\w*|carabin\w*|lancador|foco arcano)\b/,
 movement:/\b(?:teleport\w*|voar|voando|corr\w*|mov[ea]\w*|empurr\w*|pux\w*|arrast\w*)\b/,
 explicitHit:/\b(?:ating\w*|acert\w*|colid\w*|impact\w*|inimig\w*|alvos?)\b/
};
const strip=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
// Normalize a matching copy only. Keep punctuation for scoped negations, colour
// role assignment, quantities, and explicit colour codes.
const englishTokens = [
 [/\b(?:without|avoid|never)\b/g,' sem '],
 [/\bno(?=\s+(?:smoke|fog|trails?|residues?|impacts?|explosions?|shockwaves?|sparks?|particles?|shards?|embers?|fragments?|sounds?|glow|light|red|blue|green|purple|yellow|orange|white|black|pink|cyan|fire|ice|shadow|water|lightning)\b)/g,' sem '],
 [/\b(?:do not|don't|not)\b/g,' nao '],
 [/\b(?:but|however)\b/g,' mas '],
 [/\b(?:instead of|rather than)\b/g,' em vez de '],
 [/\b(?:with|including)\b/g,' com '],
 [/\b(?:afterwards|then)\b/g,' depois '],
 [/\b(?:and|or)\b/g,x=>x==='and'?' e ':' ou '],
 [/\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|zero)\b/g,x=>({one:'um',two:'dois',three:'tres',four:'quatro',five:'cinco',six:'seis',seven:'sete',eight:'oito',nine:'nove',ten:'dez',eleven:'onze',twelve:'doze',zero:'zero'})[x]],
 [/\b(?:single|double|triple|quadruple)\b/g,x=>({single:'unico',double:'duplo',triple:'triplo',quadruple:'quadruplo'})[x]],
 [/\b(?:whips?|tentacles?)\b/g,x=>x.endsWith('s')?'chicotes':'chicote'],
 [/\b(?:punch(?:es)?|fists?)\b/g,x=>x.endsWith('s')?'socos':'soco'],
 [/\b(?:slash(?:es)?|cuts?)\b/g,x=>x.endsWith('s')?'cortes':'corte'],
 [/\b(?:wall|barrier)s?\b/g,'barreira'],[/\bshields?\b/g,'escudo'],[/\b(?:healing|heal)s?\b/g,'cura'],
 [/\b(?:rain|storm)\b/g,'chuva'],[/\bmeteors?\b/g,x=>x.endsWith('s')?'meteoros':'meteoro'],
 [/\btimes\b/g,'vezes'],
 [/\b(?:shots?|shoots?|shooting|fires(?= (?:\d+|um|dois|tres|quatro|cinco|projectile))|projectiles?|arrows?|beams?|bolts?|orbs?)\b/g,x=>x.endsWith('s')?'disparos':'disparo'],
 [/\b(?:blasts?|bursts?|explosions?)\b/g,'explosao'],[/\bshockwaves?\b/g,'onda de choque'],
 [/\b(?:rings?|pulses?)\b/g,'aneis'],
 [/\b(?:weapon|cannon|pistol)s?\b/g,'arma'],[/\b(?:enemy|enemies|targets?)\b/g,'alvo'],
 [/\b(?:smoke|fog|trail|residue|impacts?)\b/g,x=>({smoke:'fumaca',fog:'nevoa',trail:'rastro',residue:'residuo',impact:'impacto',impacts:'impactos'})[x]],
 [/\b(?:sparks?|particles?)\b/g,x=>x.startsWith('spark')?'faiscas':'particulas'],
 [/\b(?:shards?|fragments?)\b/g,'estilhacos'],[/\bembers?\b/g,'brasas'],
 [/\b(?:electric(?:al)?)\b/g,'eletrico'],[/\blightning\b/g,'relampago'],[/\bthunder\b/g,'trovao'],[/\b(?:ice|frost|frozen)\b/g,'gelo'],[/\bfireballs?\b/g,x=>x.endsWith('s')?'bolas de fogo':'bola de fogo'],[/\b(?:fire|flame|flames)\b/g,'fogo'],
 [/\b(?:spectral|ghostly|ethereal|spirit)\b/g,'espectral'],[/\b(?:stone|stones|rocks?)\b/g,'pedra'],
 [/\b(?:darkness|shadowy|void)\b/g,'sombrio'],[/\b(?:water|ocean)\b/g,'agua'],
 [/\blight(?=\s+(?:blue|green|purple|red|pink|yellow|gray|grey|orange))\b/g,'claro'],
 [/\b(?:sacred|holy|radiant)\b/g,'sagrado'],[/\blight\b/g,'luz'],[/\b(?:poison|venom|nature)\b/g,'natureza'],
 [/\b(?:main colou?r|primary colou?r|base colou?r|main|primary)\b/g,'cor principal'],
 [/\b(?:core|center|centre)\b/g,'nucleo'],
 [/\b(?:highlight|highlights|glow)\b/g,'brilho'],
 [/\b(?:outline|edge|edges|border|borders|shadow|shadows)\b/g,'contorno'],
 [/\b(?:dark|deep)\b/g,'escuro'],[/\b(?:pale|bright|light(?= blue| green| purple| red| pink))\b/g,'claro'],
 [/\b(?:straight(?: line)?|linear)\b/g,'reta'],[/\b(?:curved|curve|arcing|arc|arched)\b/g,'curvo'],
 [/\b(?:zig-?zag|zigzagging|zigue[- ]?zague)\b/g,'ziguezague'],
 [/\b(?:slow|slower)\b/g,'lento'],[/\b(?:fast|quick|faster)\b/g,'rapido'],
 [/\b(?:wide|large|big|broad)\b/g,'grande'],[/\b(?:small|tiny|narrow|subtle)\b/g,'pequeno'],
 [/\b(?:duration|lasting|lasts|for (?=\d|um|dois|tres))\b/g,'duracao '],
 [/\b(?:seconds?|secs?)\b/g,'segundos'],
 [/\b(?:purple|violet|red|blue|green|golden|gold|yellow|orange|pink|white|black|cyan|teal|turquoise|magenta|gray|grey|silver|brown|beige|lilac)\b/g,x=>({purple:'roxo',violet:'violeta',red:'vermelho',blue:'azul',green:'verde',golden:'dourado',gold:'dourado',yellow:'amarelo',orange:'laranja',pink:'rosa',white:'branco',black:'preto',cyan:'ciano',teal:'turquesa',turquoise:'turquesa',magenta:'magenta',gray:'cinza',grey:'cinza',silver:'prata',brown:'marrom',beige:'bege',lilac:'lilas'})[x]]
];
const studioMatchingText=s=>englishTokens.reduce((v,[pattern,to])=>v.replace(pattern,to),strip(s)).replace(/\s+/g,' ').trim();

// Negation scopes last through a comma-list of things to omit. A new explicit
// action ("com faíscas", "mas quero...") re-enters the positive scope. We never
// turn "sem fumaça, explosão ou rastro" into a requested explosion by accident.
function reading(s){
 const text=studioMatchingText(s);
 const yes=[],no=[];
 const chunks=text.split(/([.;!?\n]+|,(?!\d)|\b(?:mas|porem|contudo|todavia|entretanto|em vez disso)\b)/g);
 let negative=false;
 const neg=/\b(?:sem|nao(?:\s+(?:quero(?:\s+que\s+tenha)?|use|usar|coloque|colocar|faca|fazer|ter|deixe|deixar|adicione|adicionar|inclua|incluir|precisa))?|evite|retire|remova|nada de|em vez de)\b/;
 const pos=/\b(?:com|cor principal|cor base|luz principal|tom principal|nucleo|centro|contorno|bordas?|duracao|trajetoria|direcao|em (?:arco|linha reta|ziguezague)|(?:so|apenas|somente)\s+(?:quero|use|faca|crie|um|uma|dois|duas)|(?:quero|use|faca|crie|coloque|adicione|inclua|depois|em seguida))\b/;
 for(let i=0;i<chunks.length;i++){
  let v=chunks[i];
  if(i%2===1){ // contrast and sentence terminators reset scope; comma does not.
   if(v!==','){negative=false;yes.push(v);}
   else (negative?no:yes).push(',');
   continue;
  }
  while(v){
   // In a negative fragment, skip positive verbs that were themselves consumed
   // by the negation marker; a later "com ..." starts a new instruction.
   const mark=negative?pos.exec(v):neg.exec(v);
   if(!mark){(negative?no:yes).push(v);break;}
   (negative?no:yes).push(v.slice(0,mark.index));
   negative=!negative;
   if(!negative)yes.push(mark[0]);
   v=v.slice(mark.index+mark[0].length);
  }
 }
 return {yes:yes.join(' ').replace(/\s+/g,' ').trim(),no:no.join(' ').replace(/\s+/g,' ').trim()};
}
const ranked=(text,list,reg=x=>x[0])=>list.map(x=>[x,text.search(reg(x))]).filter(x=>x[1]>=0).sort((a,b)=>a[1]-b[1]).map(x=>x[0]);
const ROLE_PATTERN='(?:cor principal|cor base|luz principal|tom principal|principal|base|nucleo|centro|brilho|realce|contorno|bordas?|sombra)';
const roleIndex=r=>/^(?:nucleo|centro|brilho|realce)$/.test(r)?2:/^(?:contorno|borda|bordas|sombra)$/.test(r)?1:0;
const roleBefore=new RegExp('\\b('+ROLE_PATTERN+')\\b(?:\\s+(?:da|do|das|dos|de|na|no|nas|nos|cor|em|ser|seja|com|mais)){0,4}\\s*[:=(\\[]?\\s*$');
const roleAfter=new RegExp('^\\s*(?:[)\\]]\\s*)?(?:(?:no|na|nos|nas|do|da|dos|das|para o|para a|como|de|em)\\s+)?(?:cor\\s+)?('+ROLE_PATTERN+')\\b');
const mixed=/^#[0-9a-f]{6}$/i;
const blend=(h,t,n)=>{
 const a=h.slice(1).match(/../g),b=t.slice(1).match(/../g);
 return '#'+a.map((x,i)=>Math.round(parseInt(x,16)*(1-n)+parseInt(b[i],16)*n).toString(16).padStart(2,'0')).join('');
};
function colorToken(raw){return COLOR_NAMES.find(([,p])=>p.test(raw));}
function getColors(s){
 const found=[];
 for(const m of s.matchAll(/#[a-z0-9]+|\b[a-z]+\b/g)){
  const raw=m[0], match=colorToken(raw);
  const hex3=/^#[0-9a-f]{3}$/.test(raw);
  if(!match&&!mixed.test(raw)&&!hex3){
   if(raw.startsWith('#'))ask('Use hexadecimal #RRGGBB (ex.: #38A3FF) ou #RGB. Esse código não parece uma cor válida.');
   continue;
  }
  let value=match?.[2]||raw;
  if(hex3)value='#'+raw.slice(1).split('').map(c=>c+c).join('');
  let start=m.index,end=m.index+raw.length;
  const tail=s.slice(end).match(/^\s+(claro|clar[oa]s?|escuro|escur[oa]s?|neon|pastel|vivo|viv[oa]s?)\b/);
  const head=s.slice(0,start).match(/\b(claro|clar[oa]s?|escuro|escur[oa]s?|neon|pastel|vivo|viv[oa]s?)\s*$/);
  if(match&&(tail||head)){
   const shade=(tail||head)[1];
   if(tail)end+=tail[0].length;else start-=head[0].length;
   value=shade.startsWith('escur')?blend(value,'#181225',.55):shade.startsWith('clar')||shade==='pastel'?blend(value,'#ffffff',.40):shade==='neon'?blend(value,'#ffffff',.15):value;
  }
  let before=s.slice(Math.max(0,start-70),start).match(roleBefore);
  // "de sombra roxa" describes the material and the hue, not a shadow-colour
  // override. "com sombra roxa" is an explicit outline/shading instruction.
  if(before?.[1]==='sombra'&&/\b(?:de|da|do)\s+(?:uma?\s+)?sombra\s*[:=]?\s*$/.test(s.slice(0,start)))before=null;
  const after=s.slice(end,end+70).match(roleAfter);
  // "roxo (#ab12cd)" is one explicit colour; the hex is authoritative.
  const prev=found.at(-1);
  const gap=prev?s.slice(prev.end,start):'';
  if(!match&&prev?.named&&(/^[\s(\[]*$/.test(gap)||prev.role!==null&&new RegExp('^\\s*'+ROLE_PATTERN+'\\s*[(:=\\[]\\s*$').test(gap))){
   prev.value=value;prev.end=end;prev.named=false;prev.role=prev.role??(before?roleIndex(before[1]):after?roleIndex(after[1]):null);continue;
  }
  // For "chamas vermelhas com núcleo azul", after-role only matches an
  // immediately attached phrase, never an unrelated later "com núcleo".
  found.push({value, family:match?.[0]||null,named:!!match,role:before?roleIndex(before[1]):after?roleIndex(after[1]):null,start,end});
 }
 return found;
}
const hsv=hex=>{
 const [r,g,b]=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255),max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;
 const h=d===0?0:((max===r?(g-b)/d:max===g?(b-r)/d+2:(r-g)/d+4)*60+360)%360;
 return {h,s:max?d/max:0,v:max};
};
function namedColorFits(c,hex,tolerance=32){
 if(!c.family)return c.value===hex;
 const want=hsv(c.value),got=hsv(hex),distance=Math.min(Math.abs(want.h-got.h),360-Math.abs(want.h-got.h));
 return c.family==='preto'?got.v<.30:c.family==='branco'?got.v>.78&&got.s<.20:c.family==='cinza'?got.s<.38&&got.v>=.30&&got.v<=.85:got.s>.18&&distance<=tolerance;
}
function paletteFor(base,yes,no){
 const explicit=getColors(yes),excluded=getColors(no.replace(/\bcinzas\b/g,' '));
 if(/\b(?:arco.?iris|rainbow|multicolor\w*|aleator\w* de cor)\b/.test(yes))ask('O compositor usa três tons. Escolha a cor principal, a sombra e o brilho.');
 if(explicit.some(c=>excluded.some(x=>x.value===c.value||(x.family&&c.family===x.family))))ask('Há uma cor pedida e proibida ao mesmo tempo. Qual cor devo manter?');
 if(/\b(?:outro|outra|cada)\b/.test(yes)&&explicit.length>1&&/\b(?:chicot\w*|proj\w*|dispar\w*|tiros?|laminas?)\b/.test(yes))ask('A receita usa uma paleta para todas as cópias. Crie uma receita por cor se cada chicote ou disparo precisar de uma cor diferente.');
 const roles=[null,null,null],rest=[];
 for(const c of explicit){
  if(c.role===null){rest.push(c);continue;}
  if(roles[c.role]&&roles[c.role].value!==c.value)ask('Duas cores diferentes foram ligadas à mesma parte do efeito. Diga qual vai no núcleo, contorno e cor principal.');
  roles[c.role]=c;
 }
 const order=[0,2,1]; // First unqualified colour is main; next is highlight.
 for(const c of rest){
  if(roles.some(x=>x?.value===c.value))continue;
  const i=order.find(k=>!roles[k]);
  if(i===undefined)ask('O efeito usa no máximo três cores. Indique a principal, a sombra e o brilho.');
  roles[i]=c;
 }
 const palette=base.slice();
 // When only a core is explicit, preserve the material's main colour. When the
 // main is explicit, derive the unused slots from it, never from a different hue.
 if(roles[0]){palette[0]=roles[0].value;palette[1]=blend(palette[0],'#100d20',.65);palette[2]=blend(palette[0],'#ffffff',.50);}
 if(roles[1])palette[1]=roles[1].value;
 if(roles[2])palette[2]=roles[2].value;
 if(excluded.length){
  // Preserve the recipe if the excluded hue never occurs in the palette.
  // For a forbidden default or generated shade, request an explicit substitute.
  if(palette.some(p=>excluded.some(x=>x.value===p||x.named&&namedColorFits(x,p,22))))ask('A paleta teria uma cor proibida. Diga qual tom deve entrar no lugar dela.');
 }
 return {palette,roles};
}
const qtyValue=s=>Object.hasOwn(WORDS,s)?WORDS[s]:Number(s);
const QTY_NOUN={
 whip:/\b(?:chicotes?|tentaculos?)\b/g,
 punch:/\b(?:socos?|punhos?|murros?|pancadas?)\b/g,
 cut:/\b(?:cortes?|cutiladas?|laminas?)\b/g,
 barrier:/\b(?:barreiras?|muros?|paredes?|muralhas?)\b/g,
 aura:/\b(?:auras?|escudos?)\b/g,
 rain:/\b(?:meteoros?|pedras?|rochas?|fragmentos?|estilhacos?|gotas?)\b/g,
 shot:/\b(?:tiros?|disparos?|projet(?:il|is|eis)\w*|flechas?|orbes?|bolas?|raios?|relampagos?|feixes?|rajadas?)\b/g,
 burst:/\b(?:explos(?:ao|oes)|pulsos?|anel|aneis|impactos?)\b/g
};
const multiplier={unico:1,unica:1,duplo:2,dupla:2,triplo:3,tripla:3,quadruplo:4,quadrupla:4};
const modifier=w=>colorToken(w)||/^(?:de|do|da|dos|das|cor|long[oa]s?|curt[oa]s?|grand\w*|pequen\w*|fin\w*|gross\w*|rapido\w*|lent\w*|fort\w*|enorm\w*|gigant\w*|brilhant\w*|lumin\w*|claro\w*|escuro\w*|neon|pastel|eletric\w*|relamp\w*|espectr\w*|fantasm\w*|sagrad\w*|arcan\w*|ardent\w*|gelad\w*|congel\w*|ignea?s?|fogo|gelo|agua|pedra|luz|terra|sombra|sombr\w*)$/.test(w);
function qtyFor(text,kind){
 let count=[],containerCount=[];
 const nouns=QTY_NOUN[kind];
 if(!nouns)return null;
 for(const m of text.matchAll(nouns)){
  const noun=m[0];
  const before=text.slice(Math.max(0,m.index-110),m.index);
  const after=text.slice(m.index+noun.length,m.index+noun.length+80);
  // Counts are bound to a shape: "uma arma que dispara três tiros" is
  // three shots, not one. Reject an explicit alternative or range.
  if(new RegExp('\\b'+NUM+'\\s*(?:ou|a|ate|-)\\s*'+NUM+'\\s*(?:[a-z]+\\s+){0,4}$').test(before))ask('Escolha uma quantidade única para o gesto, entre 1 e 5.');
  const prefix=before.match(new RegExp('\\b('+NUM+')\\s*(?:x\\s*)?((?:[a-z]+\\s+){0,5})$'));
  if(prefix&&prefix[2].trim().split(/\s+/).filter(Boolean).every(modifier)){
   if(kind==='shot'&&/^rajadas?$/.test(noun))containerCount.push(qtyValue(prefix[1]));else count.push(qtyValue(prefix[1]));
  }
  // "chicotes x2", "disparos: 3", "chicotes (3)".
  const suffix=after.match(new RegExp('^\\s*(?:[a-z]+\\s*){0,3}?(?:[=:x(]\\s*)('+NUM+')\\b'));
  if(suffix){if(kind==='shot'&&/^rajadas?$/.test(noun))containerCount.push(qtyValue(suffix[1]));else count.push(qtyValue(suffix[1]));}
  const simple=before.match(/\b(par de|trio de|unico|unica|dupl[oa]|tripl[oa]|quadrupl[oa])\s*$/)||after.match(/^\s*(unico|unica|dupl[oa]|tripl[oa]|quadrupl[oa])s?\b/);
  if(simple)count.push(simple[1]==='par de'?2:simple[1]==='trio de'?3:multiplier[simple[1]]);
  if(new RegExp('\\b(?:varios?|varias?|muitos?|muitas?|inumer\\w*|alguns?|algumas?)\\s+(?:[a-z]+\\s+){0,3}$').test(before)&&!prefix)ask('Diga quantos elementos devem aparecer: entre 1 e 5.');
  const direct=after.match(new RegExp('^\\s+('+NUM+')\\b(?!\\s*(?:ms|s|segundos?|metros?|casas?|m|px)\\b)'));
  if(direct)count.push(qtyValue(direct[1]));
 }
 if(kind==='shot'){
  // "dispara três vezes", "faz 3 disparos" are equally valid quantities.
  const times=text.match(new RegExp('\\b(?:dispar\\w*|atira\\w*)[^,.;!?]{0,36}?\\b('+NUM+')\\s+vezes?\\b'));
  if(times)count.push(qtyValue(times[1]));
  if(!count.length){const verb=text.match(new RegExp('\\b(?:dispara|atira|lanca)\\s+('+NUM+')\\b(?!\\s*(?:ms|s|segundos?|metros?|casas?|m|px)\\b)'));if(verb)count.push(qtyValue(verb[1]));}
 }
 if(containerCount.length){
  if(containerCount.some(n=>n!==1)&&count.length)ask('Uma rajada pode ter de 1 a 5 disparos. Para rajadas múltiplas, faça uma receita por rajada.');
  if(!count.length)count.push(...containerCount);
 }
 if(count.some(n=>!Number.isInteger(n)||n<1||n>5))ask('Escolha entre 1 e 5 repetições por efeito no compositor.');
 if(new Set(count).size>1)ask('Encontrei duas quantidades diferentes para este gesto. Escolha uma única quantidade.');
 return count.length?count[0]:null;
}
function durationFor(text,base){
 // Accept an explicit duration, not a nearby distance/quantity.
 const regex=/\b(?:duracao(?: total)?(?: de| e)?|dure|dura|durando)\s*[:=]?\s*(\d+(?:[.,]\d+)?)\s*(ms|milissegundos?|segundos?|s)\b|\b(\d+(?:[.,]\d+)?)\s*(ms|milissegundos?|segundos?|s)\s+de duracao\b/;
 const m=text.match(regex);
 if(!m)return base;
 const unit=m[2]||m[4],n=Number((m[1]||m[3]).replace(',','.'));
 const durationMs=Math.round(n*(unit==='ms'||unit.startsWith('miliss')?1:1000));
 if(!Number.isFinite(durationMs)||durationMs<600||durationMs>2900)ask('A duração do efeito precisa ficar entre 0,6 e 2,9 segundos antes de ajustar o percurso no mapa.');
 return durationMs;
}
function adjustTime(tracks,from,to){
 if(from===to)return tracks;
 return tracks.map(t=>{const startMs=Math.min(to-120,Math.round(t.startMs*to/from));return {...t,startMs,endMs:Math.min(to,Math.max(startMs+120,Math.round(t.endMs*to/from)))};});
}
function mainGesture(yes){
 const w=Object.fromEntries(Object.entries(RX).map(([k,re])=>[k,re.test(yes)]));
 // A lightning adjective or a ray decorating a whip is not a separate shot.
 const attached=w.whip||w.punch||w.cut||w.barrier||w.aura||w.rain;
 if(w.ray&&!attached)w.shot=true;
 // "lançar um escudo" is still a shield unless a real projectile is requested.
 if(w.aura&&/\b(?:lanc[ao]\w*|arremess\w*)\b.{0,28}\b(?:escudo|barreira|muro)\b/.test(yes)&&!RX.weapon.test(yes)&&!/\b(?:tiros?|proj\w*|dispar\w*)\b/.test(yes))w.shot=false;
 // An impact/burst is a valid termination of any single primary gesture. All
 // other distinct gestures need separate recipes.
 const main=['whip','punch','cut','barrier','aura','rain','shot'].filter(k=>w[k]);
 if(main.includes('aura')&&main.length>1&&(/\b(?:aura|brilho|luz)\b.{0,24}\b(?:no|na|do|da|ao redor d[oa])\b/.test(yes)||/\b(?:com|envolt[oa]s? em)\s+(?:uma?\s+)?aura\b/.test(yes)))main.splice(main.indexOf('aura'),1);
 if(main.includes('rain')&&main.includes('shot')&&!/\b(?:dispar\w*|tiros?)\b/.test(yes))main.splice(main.indexOf('shot'),1);
 if(main.length>1)ask('Encontrei mais de um gesto principal. O compositor faz um gesto por receita (o impacto pode completar esse gesto). Separe as ações em dois efeitos.');
 if(main.length===1)return {gesture:main[0],w};
 if(w.burst)return {gesture:'burst',w};
 if(w.weapon)ask('Esse foco mágico dispara ou corta? Diga a ação, por exemplo: uma arma espectral que dá dois disparos.');
 if(w.movement)ask('O Estúdio não move tokens. Descreva só o efeito visual, por exemplo: uma rajada roxa de energia até o alvo.');
 ask('Faltou dizer o gesto. Tente “dois chicotes elétricos roxos acertam o alvo” ou “um escudo de gelo cobre meu token”.');
}
export function createVfxLocally(description){
 const size=typeof description==='string'?description.trim().length:0;
 if(size<5||size>900)ask('Escreva em 5 a 900 caracteres o gesto, elemento, cor e como termina.');
 const {yes,no}=reading(description);
 if(/\b(?:invoc\w+|conjur\w+|cria\w*|fa[cz]\w*)\b.{0,38}\b(?:dragao|criatura|personagem|lobo|serpente|humanoid\w*)\b/.test(yes)&&!RX.rain.test(yes))ask('O compositor não anima criaturas. Descreva o gesto visual da magia, por exemplo: um jato de fogo até o alvo.');
 if(/\b(?:cone|sector|setor)\b|\b(?:em|num)\s+leque\b/.test(yes)&&!RX.punch.test(yes)&&!RX.cut.test(yes))ask('O compositor ainda não desenha um cone independente. Escolha uma rajada direcionada, um impacto no ponto ou uma barreira em linha.');
 if(/\b(?:tela inteira|toda a tela|mapa inteiro|todo o mapa|full.?screen)\b/.test(yes))ask('Para proteger a leitura da mesa, o efeito fica numa área local. Escolha o ponto, linha ou alvo da ação.');
 const {gesture,w}=mainGesture(yes);
 const quantity=qtyFor(yes,gesture);
 const amount=quantity??1;
 if(amount>1&&['punch','cut','barrier','aura','burst'].includes(gesture))ask('O compositor encena um golpe curto, barreira, aura ou pulso por vez. Para várias cópias, faça uma receita por ação ou peça disparos/chicotes.');
 const materialText=yes.replace(/\b(?:cor principal|cor base|luz principal|tom principal|nucleo|centro|brilho|realce|contorno|bordas?)\b(?:\s+(?:de|do|da|em|na|no)){0,2}\s+(?:#[0-9a-f]+|[a-z]+)(?=\s|[,;.]|$)/g,' ')
 .replace(/\bcom\s+(?:uma?\s+)?sombra\s+(?:#[0-9a-f]+|[a-z]+)(?=\s|[,;.]|$)/g,' ');
 const materialMatches=ranked(materialText,MATERIALS,x=>x[3]).filter(x=>x[0]!=='arcane');
 // The renderer uses one material silhouette. A second independent material
 // would not actually animate the different effect the player described.
 if(materialMatches.length>1)ask('Há mais de um material neste pedido. A receita tem uma única silhueta de material: escolha o elemento principal e use outra cor, ou faça dois efeitos.');
 const [m,style,base]=materialMatches[0]||((w.ray||/\b(?:eletric\w*|relamp\w*)\b/.test(yes))?MATERIALS[0]:MATERIALS.at(-1));
 const {palette}=paletteFor(base,yes,no);
 const noSmoke=/\b(?:fumaca|nevoa|residuo|fumo|vapor|cinzas)\w*\b/.test(no),noTrail=/\b(?:rastro\w*|trilha\w*)\b/.test(no.replace(/\b(?:rastro|trilha) de (?:fumaca|nevoa|fumo|vapor|cinzas)\b/g,' '));
 const noImpact=/\bimpact\w*\b/.test(no),noBurst=/\b(?:explos\w*|onda de choque)\b/.test(no);
 const noParticles=/\b(?:particulas?|faisc\w*|estilha\w*|brasas?|fragment\w*)\b/.test(no);
 const noGlow=/\b(?:brilho|clar\w*|luz\w*)\b/.test(no)&&getColors(no).length===0;
 if(/\b(?:som|sfx|audio|sound|ruido)\b/.test(no))ask('O som é uma preferência individual do jogador nas opções de VFX. Desative-o lá; uma receita não pode silenciar o áudio das outras pessoas.');
 if(noTrail&&['shot','whip','punch','cut'].includes(gesture))ask('O rastro é parte da silhueta deste gesto no compositor. Escolha um impacto no ponto ou uma aura se precisar de zero rastro.');
 if(noImpact&&['whip','punch','cut','rain'].includes(gesture))ask('Esse gesto tem contato embutido. Para nenhum impacto, peça uma aura ou um disparo sem impacto.');
 if(noParticles)ask('O motor usa pequenos componentes e partículas na silhueta dos gestos. Não consigo garantir zero partículas, faíscas ou estilhaços neste gesto.');
 if(noGlow)ask('O brilho faz parte do material neste gesto. Posso criar um efeito de brilho discreto, mas não garantir ausência total.');
 if((noBurst||noImpact)&&gesture==='burst')ask('Você pediu um pulso/impacto e também que ele não exista. Escolha uma aura ou outro gesto.');
 const wide=/\b(?:grande|largo|larg[oa]s?|abert[oa]|ampl[oa]|gross\w*|espess\w*|gigant\w*|enorm\w*)\b/.test(yes)?1.24:/\b(?:pequen\w*|discret\w*|estreit\w*|sutil|fin\w*)\b/.test(yes)?.80:1;
 const glow=/\b(?:brilho|luminosidade)\s+(?:forte|intens\w*)\b|\b(?:intensamente brilhante|muito brilhante|neon)\b/.test(yes)?1.15:/\b(?:brilho|luminosidade)\s+(?:discret\w*|baix\w*|suave)\b/.test(yes)?.65:1;
 const fragments=/\b(?:estilha\w*|faisc\w*|lascas?|fragment\w*|brasas?|particulas?)\b/.test(yes);
 const namedEnemy=w.explicitHit;
 const cone=/\b(?:cone|sector|setor)\b|\b(?:em|num)\s+leque\b/.test(yes);
 if(cone&&!['punch','cut'].includes(gesture))ask('O compositor ainda não desenha um cone independente. Escolha uma rajada direcionada (origem e alvo), um impacto no ponto ou uma barreira em linha.');
 if(/\b(?:espiral|serpentina|vai e volta|trajetoria circular|retorna ao lancador|volta a origem|boomerang)\b/.test(yes))ask('O compositor não reproduz essa trajetória. Escolha uma linha reta, um arco simples ou ziguezague para disparos.');
 const linePath=/\b(?:linha reta|reta|retiline\w*|linear)\b/.test(yes),arcPath=/\b(?:curv\w*|arcos?|arque\w*)\b/.test(yes),zigPath=/\b(?:ziguezague|zig zag|serpenteando)\b/.test(yes);
 if([linePath,arcPath,zigPath].filter(Boolean).length>1)ask('Escolha uma trajetória: reta, curvada ou ziguezague.');
 if(gesture==='whip'&&linePath)ask('Um chicote forma um arco preso à origem. Para uma trajetória reta, peça um feixe ou disparo.');
 if(gesture==='cut'&&linePath)ask('O corte percorre um arco curto, não uma linha reta. Para uma linha reta, escolha um disparo.');
 if((linePath||arcPath||zigPath)&&!['whip','shot','punch','cut','barrier'].includes(gesture))ask('Esse gesto fica no ponto marcado ou ao redor de um alvo, sem trajetória. Para viajar pelo mapa, peça um disparo.');
 if(arcPath&&['punch','barrier'].includes(gesture))ask('Este gesto segue uma linha curta. Se quiser uma curva em arco, peça um corte ou disparo.');
 if(zigPath&&gesture!=='shot')ask('A trajetória em ziguezague é para disparos; descreva um disparo se quiser esse movimento.');
 let form='FOCO',noun='Impacto',desc='',durationMs=1400,tracks;
 const conjuredShot=w.weapon&&gesture==='shot',flight=zigPath?'drift':arcPath?'sweep':'snap';
 const pathLabel=zigPath?' em ziguezague':arcPath?' em arco':linePath?' em linha reta':'';
 if(gesture==='whip'){
  form='ELO';noun=amount===1?'Chicote':'Chicotes';durationMs=1600;
  desc=amount===1?'Um chicote parte da origem, estala no alvo e se recolhe.':amount+' chicotes se abrem em arcos separados e estalam em sequência.';
  tracks=[part('aura','gather',1,0,490,.49,.48,.62),part('lash','snap',amount,160,1210,1.04,1.15,.98),part('smoke','drift',3,840,1600,.49,.61,.34)];
 }else if(gesture==='punch'){
  form='TOQUE';noun='Soco';desc='A energia toma o punho durante a aproximação e abre um leque curto no contato.';
  tracks=[part('aura','gather',1,0,380,.44,.4,.62),part('strike','snap',1,132,1200,1.14,.84,.98),part('smoke','drift',2,700,1400,.45,.42,.25)];
 }else if(gesture==='cut'){
  form='TOQUE';noun='Corte';desc='Um arco de lâmina cruza a curta distância e se abre no contato.';
  tracks=[part('aura','gather',1,0,370,.41,.37,.62),part('slash','sweep',1,280,1080,1.1,.9,.95),part('smoke','drift',2,760,1400,.47,.47,.28)];
 }else if(conjuredShot){
  form='TIRO';noun='Foco';durationMs=1940;
  desc='O foco mágico se materializa na origem, carrega e lança '+amount+(amount===1?' disparo':' disparos')+pathLabel+'.';
  tracks=[part('conjure','gather',1,0,970,.92,.62,.97),part('aura','gather',1,0,590,.36,.52,.63),part('projectile',flight,amount,640,1260,1.04,.84,.99),part('impact','snap',2,1260,1780,1.14,.83,.97),part('smoke','drift',3,1370,1940,.6,.73,.37)];
 }else if(gesture==='barrier'){
  form='MURO';noun='Barreira';durationMs=1850;desc='Placas se erguem ao longo da linha, encaixam e se desfazem.';
  tracks=[part('barrier','gather',1,116,1850,1.03,.9,.86),part('shower','drift',3,750,1850,.52,.55,.52)];
 }else if(gesture==='rain'){
  noun='Tempestade';durationMs=1700;const drops=quantity??(fragments?5:4);desc=drops+' fragmentos caem em tempos diferentes sobre o ponto escolhido.';
  tracks=[part('ring','gather',1,0,590,.8,.56,.55),part('shower','snap',drops,180,1560,1.12,1.15,.88),part('smoke','drift',3,900,1700,.7,.93,.33)];
 }else if(gesture==='shot'){
  form='TIRO';noun=amount>1?'Disparos':'Disparo';durationMs=1540;
  desc=amount+(amount===1?' projétil viaja':' projéteis viajam')+pathLabel+' da origem até '+(namedEnemy?'o alvo.':'o ponto marcado.');
  tracks=[part('aura','gather',1,0,390,.45,.4,.55),part('projectile',flight,amount,360,975,.94,.9,.96),part('impact','snap',2,975,1420,.83,.91,.88),part('smoke','drift',3,1050,1540,.56,.64,.28)];
 }else if(gesture==='aura'){
  const other=/\b(?:alvos?|inimig\w*|outro token|outro personagem|ponto marcado|area marcada)\b/.test(yes)&&!/\b(?:meu token|minha volta|em mim|proprio token|em volta de mim)\b/.test(yes);
  form=other?'FOCO':'EU';noun=/escud/.test(yes)?'Escudo':/cura/.test(yes)?'Aura de cura':/sentid|amplific/.test(yes)?'Expansão':'Aura';
  durationMs=1450;desc='A energia se reúne '+(other?'no ponto escolhido':'em torno do token')+' e se abre em anéis concêntricos.';
  tracks=[part('aura','gather',3,0,1300,.93,.77,.79),part('ring','sweep',2,360,1450,1.16,.72,.85)];
 }else{
  noun=/explos|explode/.test(yes)?'Explosão':'Pulso';desc='A energia se concentra e se abre em uma onda no ponto escolhido.';
  tracks=[part('ring','gather',1,0,590,.66,.58,.61),part('impact','snap',2,370,1300,1.12,.93,.94),part('smoke','drift',2,760,1400,.5,.68,.3)];
 }
 if(noSmoke||noBurst||noImpact)tracks=tracks.filter(t=>t.kind!=='smoke');
 if(noBurst||noImpact)tracks=tracks.filter(t=>t.kind!=='impact');
 if(noSmoke)desc+=' Sem fumaça residual.';
 if(noBurst)desc+=' Sem explosão separada.';
 if(noImpact)desc+=' Sem impacto final.';
 if(wide!==1||glow!==1)tracks=tracks.map(t=>({...t,width:Math.min(1.65,Math.max(.25,t.width*wide)),glow:Math.min(1,Math.max(.1,t.glow*glow))}));
 if(fragments&&gesture!=='rain'&&!noImpact&&!noBurst&&gesture!=='barrier'){
  const end=Math.min(durationMs,tracks.find(t=>t.kind==='impact')?.endMs||durationMs),start=Math.max(0,end-340);
  if(tracks.length<7&&end-start>=120)tracks.push(part('shower','snap',2,start,end,.42,.68,.64));
 }
 const total=durationFor(yes,durationMs);
 tracks=adjustTime(tracks,durationMs,total);durationMs=total;
 const label=amount>1&&['Chicotes','Disparos'].includes(noun)?PLURALS[m]||style:style;
 return readScene({version:1,name:noun+' '+label,description:desc,form,material:m,palette,durationMs,tracks});
}

// Keep the optional configured AI honest for explicit palette slots and smoke
// exclusions. Complex prompts beyond local grammar are still legal to that
// provider; this check is intentionally narrow and never calls external code.
export function validateVfxPromptConstraints(description,scene){
 const {yes,no}=reading(description);
 const explicit=getColors(yes),roles=[null,null,null],rest=[];
 for(const c of explicit){if(c.role===null)rest.push(c);else if(!roles[c.role])roles[c.role]=c;}
 for(const c of rest){if(roles.some(r=>r?.value===c.value))continue;const i=[0,2,1].find(k=>!roles[k]);if(i!==undefined)roles[i]=c;}
 // Named colours have several defensible shades; do not force one RGB
 // value. Validate hue for coloured names and luminosity for neutrals.
 roles.forEach((c,i)=>{
  if(!c)return;
  if(!c.named&&scene.palette[i]!==c.value)ask('A IA não preservou um código de cor indicado. Tente novamente com principal, sombra e núcleo separados.');
  if(c.named&&!namedColorFits(c,scene.palette[i]))ask('A IA trocou um dos tons indicados. Use o código hexadecimal se precisar de uma cor exata.');
 });
 if(scene.palette.some(p=>getColors(no.replace(/\bcinzas\b/g,' ')).some(c=>c.value===p||c.named&&namedColorFits(c,p,22))))ask('A IA incluiu uma cor proibida. Tente novamente.');
 if(/\b(?:fumaca|nevoa|residuo|fumo|vapor|cinzas)\w*\b/.test(no)&&scene.tracks.some(t=>t.kind==='smoke'))ask('A IA incluiu fumaça apesar do pedido. Tente gerar novamente.');
 if(/\b(?:impacto|explos\w*)\b/.test(no)&&scene.tracks.some(t=>t.kind==='impact'))ask('A IA incluiu um impacto separado apesar do pedido. Tente novamente.');
 // Verify count and path when the quick grammar recognizes a single gesture.
 // A richer model-only formulation remains valid if its own schema is valid.
 let parsed;
 try{parsed=mainGesture(yes);}catch{parsed=null;}
 if(parsed){
  const gesture=parsed.gesture,kind={whip:'lash',shot:'projectile',punch:'strike',cut:'slash',barrier:'barrier',rain:'shower',aura:'aura'}[gesture];
  if(kind&&!scene.tracks.some(t=>t.kind===kind))ask('A IA trocou o gesto solicitado. Diga novamente a ação principal.');
  const amount=qtyFor(yes,gesture);
  if(kind&&amount!==null&&['whip','shot','punch','cut','rain'].includes(gesture)){
   const count=scene.tracks.filter(t=>t.kind===kind).reduce((n,t)=>n+t.count,0);
   if(count!==amount)ask('A IA mudou a quantidade do gesto. Use um número de 1 a 5 e tente novamente.');
  }
  if(gesture==='shot'){
   const motion=/\b(?:linha reta|reta|retiline\w*|linear)\b/.test(yes)?'snap':/\b(?:curv\w*|arcos?|arque\w*)\b/.test(yes)?'sweep':/\b(?:ziguezague|zig zag|serpenteando)\b/.test(yes)?'drift':null;
   if(motion&&scene.tracks.some(t=>t.kind==='projectile'&&t.motion!==motion))ask('A trajetória gerada não corresponde à indicada. Tente novamente.');
  }
 }
 return scene;
}

// Pure text helpers are reused by the compositional director; no external
// provider, prompt transmission or key is needed.
export const studioText={reading,paletteFor,ranked,materials:MATERIALS,qtyFor,ask,strip,getColors,words:WORDS};
