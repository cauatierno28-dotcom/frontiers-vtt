/* Frontiers :: receitas composicionais. Base, gesto e cadência vêm do catálogo, nunca do ID. */
(function (w) {
  'use strict';
  const PI=Math.PI, TAU=PI*2, unit=n=>Math.max(0,Math.min(1,n)), lerp=(a,b,t)=>a+(b-a)*t, ease=t=>1-Math.pow(1-unit(t),3);
  const normalize=s=>(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const material=[
    ['iris',/iris|pupila|palpebra|olho|sensor/],['prism',/prism|espectro|dispersao optica/],['wing',/alado|asas|pav[aã]o|aves|bandos/],['hoof',/cavalo|cascos|equino|pegadas|passos/],['vessel',/vaso|jarro|cantil|garrafa|recipiente|frasco|pocao/],['cog',/engren|helic|pist|bobin|eixos|rold|rotor/],['bell',/sinos?|badalada|sininho/],['card',/baralho|cartas|pelicula|fotogram|paginas|livro/],['seed',/sement|frutos|colheita|graos/],['fang',/dentes|mordida|presas|predador/],['fork',/ramific|bifurc|arcos entre/],['loop',/alcas|no de|nos apert|polos|atam|anelados/],['swirl',/sulcos|po[cç]o|grade curva|depressao/],['scar',/fecha uma fenda|fecham uma fenda|cicatriz|regener|cura/],['ghost',/papel recort|porcelan|origami|vulto|espectral|ectoplasma/],['ink',/escorre|amassam|rasgam|viscos|respinga|pincel|manchas/],['thorn',/espinho|ferr[aã]o|tendril|tentacul/],['bubble',/bolhas|membrana|capsul|celulas|celular/],['lens',/lente|espelho|reflexo|retrovisor/],['waves',/onda|batiment|pulso|frente de pressao|vibrac/],
    ['wire',/fio|costura|linha|veio|tranc|cord|teia|fitilho/],['helix',/espira|redemoinho|vortic|ciclo|orbita|enrol/],['fire',/chama|fogo|brasas|labared|fuligem|carvao/],
    ['liquid',/gota|liquid|espuma|agua|bolh|corrente|poca/],['frost',/gelad|floco|geada|fissuras angulares|congel|neve|faceta/],['bolt',/raio|eletric|arco voltaico|estalo|centelh|chisp/],
    ['petal',/flor|folha|petal|broto|pena|asa/],['branch',/galho|raiz|bifurc|ramo|crescem em degraus|coral/],['plate',/placa|escama|escudo|peca|mosaico|madeira|engren/],
    ['glyph',/simbolo|glifo|runas|letras|inscric|notas|numer|pictograma/],['shard',/fragment|caco|corte|estilh|farp|detrito|terminal/],['shade',/sombra|silhueta|vulto|fantasm|ausenc/],
    ['smoke',/nevoa|fumac|vapor|nuvem|sopro|fiapo|poeira/],['star',/estrela|constel|cometa|firmamento|lanterna|pontos luminosos/],['grid',/malha|hexagon|diagrama|regua|quadrad|pixels|tabuleiro/],
    ['arch',/arcos|port[aã]|limiar|moldura|janela|contornos|aneis/],['beast',/mandibul|animal|dentes|garras|focinho|olhos/],['beam',/refra|facho|seta|feixe|tracos|risco/],
    ['clock',/pendulo|ponteiro|relogio|ampulhet|eixo|roda|coroa/],['shell',/casca|camadas|couro|armadura|casul|bordas/],['pin',/agulha|crista|pontas|espinho/]
  ];
  const moves=[
    ['reverse',/soltar|recolh|drena|apaga|abafa|suga|absor|desat|volt|recua|esfria|reduz|consum|desfaz|inver/],
    ['orbit',/anel|roda|circul|giro|redem|rotac|orbit|vort|espira|torvel/],
    ['strike',/soco|punho|golpe|impact|rach|choque|chute|pisao|corte|romp|estour|explos|esmag|rajada/],
    ['build',/reserva|courac|muralh|mont|armad|tece|cria|brot|nasce|forma|erig|une|prende|ponte|refor|sela/],
    ['scan',/ver|foc|lei[t r]|ca[cç]|eco|varr|busca|rast|olhar|inspec|escut|analis/],
    ['split',/enxam|multip|fragment|clon|bifurc|divid|chuva|bando|dupl|nuvem|multid/],
    ['calm',/cura|renova|restau|limpa|calm|pure|tranquil|seren|sonho|leve|silencio|paz|descanso/],
    ['flow',/rio|mar[eé]|corr|desliz|costur|trilh|fio|fuga|lanc|dispar|arrem|passo|salt|viag|percur/],
    ['signal',/aviso|sinal|mensag|brad|voz|trom|sussur|grit|ritmo|soar|cham|eco|fala/]
  ];
  const familyBase=['iris','helix','lens','shade','fire','liquid','frost','smoke','bolt','shard','plate','branch','beast','petal','beam','shade','waves','grid','arch','clock','star','glyph','wire','pin','petal','shell','beast','plate','grid','shard','arch','glyph'];
  const verbs={
    reverse:[-1,.83,.65,'recolhimento'],orbit:[1,.62,1.5,'órbita'],strike:[1,.24,1.18,'impacto seco'],build:[1,1.5,.6,'encaixe em camadas'],scan:[1,1.2,.8,'varredura'],split:[1,.76,1.7,'fragmentação'],calm:[.65,1.55,.4,'respiração suave'],flow:[1,1.05,1.05,'corrente'],signal:[1,.63,.95,'eco'],hold:[1,1,.8,'sustentação']
  };
  const gestureTextures=[
  ['spine',/caminho|rota|estrada|costura|linha|fio|costura|fileira|marcha|trilho|fila/],
  ['diagonal',/diagonal|zigue|rebelde|inclinad|torcid|quebradic/],
  ['gather',/reserva|reun|concentr|conver|comprim|semente|centro|fixar|ponto/],
  ['open',/libert|soltar|espalh|abrir|desatar|fuga|rachar|expand|rebent/],
  ['veil',/pel[ee]|manto|capa|cobrir|sombra|v[eé]u|aura|roupa|traje|disfar/],
  ['crown',/coroa|coracao|selo|rei|reliquia|estatua|pedestal|cabeca/],
  ['wing',/asa|voo|planar|pena|passaro|cavalo|salto|mergulho|guelra|pulmao/],
  ['chain',/elo|ligar|corrente|jun[cç]|prender|vinculo|conex|entranc|laco/],
  ['echo',/eco|ondas|palavra|passos|varr|puls|retor|sinal|aviso|cadencia|som/],
  ['scatter',/chuva|fragment|ilha|mosaico|cardume|enchame|asteroid|detrito/],
  ['step',/torre|coluna|pilar|barreira|muralha|bloco|escada|parede/]
];
const kin=[
  [/sentidos/,5,1.18,.42,.16], [/mente/,6,.95,-.25,.29], [/sonhos/,3,1.38,.31,.19],
  [/corpo/,4,.9,-.55,.18], [/fogo/,7,1.31,.62,.09], [/agua/,5,1.39,.16,.32],
  [/gelo/,6,1.01,.01,.16], [/vento/,4,1.42,-.31,.37], [/eletricidade/,5,.83,.79,.1],
  [/terra/,4,.84,.47,.24], [/metais/,8,1.01,-.12,.18], [/plantas/,5,1.16,.29,.38],
  [/instintos/,3,.94,.5,.23], [/fungos/,7,1.13,.26,.43], [/luz/,6,1.26,.78,.13],
  [/sombra/,3,1.31,-.22,.34], [/^som/,5,.97,-.47,.2], [/forcas/,7,.87,.18,.11],
  [/espaco/,6,1.44,-.39,.16], [/tempo/,8,.93,-.13,.21], [/cosmos/,7,1.34,.62,.25],
  [/magia/,6,1.06,.47,.16], [/espiritos/,4,1.37,.33,.27], [/maldicoes/,5,.98,-.44,.22],
  [/cura/,5,1.12,.17,.35], [/protecao/,4,.91,.51,.11], [/invocacoes/,3,1.19,.07,.23],
  [/engenhocas/,8,.81,.09,.14], [/tecnologia/,6,.94,-.08,.3], [/materia/,6,1.06,.39,.19],
  [/arte/,5,1.23,.24,.27], [/sorte/,7,1.18,.48,.21]
];
const motionDial=[
  [/sincroni|alterna|reves|contrari/,1.5,.6], [/lento|respira|suave|pouco/, .65, .41],
  [/sobe|ascend|ergu|eleva|infl|brot/,1.13,.54], [/desce|cai|tomba|desliza/, .91,-.45],
  [/trem|vibra|pulsa|estalo|pulso/,1.9,.47], [/camadas|cascata|leque|sequencia/,1.38,.34],
  [/aperta|comprim|conver|fecha|recolhe/,.83,-.72], [/surge|acende|abre|expande/,1.19,.71],
  [/desfaz|desmancha|dissolve|apaga|perde/,.73,-.58]
];
const defaults={EU:'hold',FOCO:'scan',TOQUE:'strike',TIRO:'flow',ELO:'signal',PULSO:'reverse',ZONA:'build',TRILHA:'flow',CONE:'scan',MURO:'build',PASSO:'flow',CHUVA:'split',SER:'build'};
  const stable=new Set(['EU','ELO','ZONA','MURO','SER']);
  const glyphNames={prism:'Prisma',wing:'Asas',hoof:'Pegadas',vessel:'Frasco',cog:'Engrenagem',bell:'Sino',card:'Arcano',seed:'Semente',fang:'Presa',fork:'Ramificação',loop:'Alça',swirl:'Malha curva',scar:'Fissura',ghost:'Vulto',ink:'Mancha',thorn:'Espinho',bubble:'Bolha',iris:'Íris',lens:'Lentes',waves:'Ondas',wire:'Filamentos',helix:'Espiral',fire:'Chamas',liquid:'Gotas',frost:'Cristais',bolt:'Raios',petal:'Pétalas',branch:'Ramos',plate:'Placas',glyph:'Glifos',shard:'Estilhaços',shade:'Silhueta',smoke:'Névoa',star:'Estrelas',grid:'Malha',arch:'Moldura',beast:'Criatura',beam:'Feixes',clock:'Relógio',shell:'Carapaça',pin:'Agulhas'};
  function weave(data){
    const arsenal=w.FrontiersMateriais;
    const recipes=new Map(), powers=new Map(), families=new Map(data.families.map(f=>[f.id,f])), forms=new Map(data.forms.map(f=>[f.id,f]));
    data.powers.forEach(p=>{
      powers.set(p.id,p);
      const f=families.get(p.familyId), src=normalize(p.signature), matches=material.filter(x=>x[1].test(src)).map(x=>x[0]);
      const named=material.find(x=>x[1].test(normalize(p.name)));
      const base=named?.[0]||matches[0]||familyBase[Number(p.familyId.slice(1))-1]||'glyph';
      const accent=matches.find(x=>x!==base)||familyBase[Number(p.familyId.slice(1))-1]||'star';
      const flow=/para dentro|conver|recolh|alinham|apertam/.test(src)?-1:1;
      const profile=kin.find(k=>k[0].test(normalize(f.name)))||kin[0];
      const dynamics=motionDial.filter(m=>m[0].test(src));
      const tempo=dynamics.length?dynamics.reduce((a,m)=>a*m[1],1):1;
      const tilt=dynamics.length?dynamics.reduce((a,m)=>a+m[2],0)/dynamics.length:0;
      const art=data.art?.[p.id]||null;
      const body=art?[art[2],art[4],art[3]*.37,art[5]]:profile.slice(1);
      const sigGesture=(moves.find(x=>x[1].test(src))||[])[0]||'hold';
      p.variations.forEach(v=>{
        const name=normalize(v.name), specific=material.find(x=>x[1].test(name)), isWide=/coletiv|grupo|campo|coro|coroa|terreno|manto|muralha|multid|massa|superf/.test(name);
        const gesture=(moves.find(x=>x[1].test(name))||[])[0]||defaults[v.form]||sigGesture;
        const authored=p.pack==='fichas';
        const directed=authored||p.id==='P001'||p.id==='P065';
        const canHold=authored?v.canHold===true:directed?['P001.01','P001.11','P065.05','P065.08','P065.10','P065.11'].includes(v.id):stable.has(v.form)&&!['strike','reverse','split'].includes(gesture);
        const overlay=specific&&specific[0]!==base?specific[0]:accent;
        const search=normalize([v.name,...(v.aliases||[])].join(' '));
        const texture=(gestureTextures.find(x=>x[1].test(name))||gestureTextures.find(x=>x[1].test(src))||[])[0]||'plain';
        const spec=art&&arsenal?arsenal.interpret(v.name,p.signature,art[6],v.form):null;
        recipes.set(v.id,{...v,art,spec,authored,pack:p.pack||null,familyId:p.familyId,powerName:p.name,signature:p.signature,motif:base,accent:overlay,gesture,flow,texture,body,tempo,tilt,wide:isWide,colors:f.colors,search,canHold,directed,
          layers:['glow',base,overlay,'contact','residue'],trajectory:v.form,curve:verbs[gesture][3],contact:isWide?'distribuído':gesture==='strike'?'quebra concentrada':gesture==='calm'?'fechamento':'marca breve',exit:gesture==='reverse'?'contração':'dissipação'});
      });
    });
    return {recipes,powers,families,forms};
  }
  function poly(c,n,r,rot=0){for(let i=0;i<=n;i++){const a=rot+i*TAU/n;(i?c.lineTo:c.moveTo).call(c,Math.cos(a)*r,Math.sin(a)*r)}}
  function trace(c,steps,point){c.beginPath();for(let i=0;i<=steps;i++){const [x,y]=point(i/steps,i);(i?c.lineTo:c.moveTo).call(c,x,y)}c.stroke()}
  function glyph(c,kind,x,y,r,a,u,colors,alpha,q){
    if(r<1||alpha<=.003)return;
    const [main,deep,core]=colors;
    c.save();c.translate(x,y);c.rotate(a);c.scale(r,r);c.globalAlpha*=alpha;
    c.lineCap='round';c.lineJoin='round';c.strokeStyle=main;c.fillStyle=deep;c.lineWidth=Math.max(.018,1.1/r);
    if(q!=='low'){c.shadowColor=main;c.shadowBlur=q==='high'?11:5;}
    c.beginPath();
    switch(kind){
    case 'iris': c.moveTo(-1,0);c.quadraticCurveTo(0,-1.05,1,0);c.quadraticCurveTo(0,1.05,-1,0);c.stroke();c.beginPath();c.ellipse(0,0,.29,.42,0,0,TAU);c.fill();c.stroke();break;
    case 'prism':c.moveTo(-1,.72);c.lineTo(0,-.96);c.lineTo(1,.72);c.closePath();c.fill();c.stroke();c.beginPath();c.moveTo(-1,.72);c.lineTo(.12,.18);c.lineTo(1,.72);c.moveTo(0,-.96);c.lineTo(.12,.18);c.stroke();break;
    case 'wing':for(const side of [-1,1]){c.moveTo(0,.56);c.quadraticCurveTo(.34*side,-.82,side,-.52);c.bezierCurveTo(.74*side,-.28,.96*side,-.22,.72*side,.22);c.quadraticCurveTo(.58*side,.69,0,.56);c.stroke();c.beginPath();c.moveTo(.15*side,.33);c.quadraticCurveTo(.55*side,-.21,.85*side,-.31);c.stroke()}break;
    case 'hoof':c.moveTo(-.58,.61);c.bezierCurveTo(-1,.13,-.8,-.8,-.29,-.9);c.lineTo(-.19,-.42);c.quadraticCurveTo(-.57,-.35,-.44,.27);c.quadraticCurveTo(0,.78,.44,.27);c.quadraticCurveTo(.57,-.35,.19,-.42);c.lineTo(.29,-.9);c.bezierCurveTo(.8,-.8,1,.13,.58,.61);c.quadraticCurveTo(0,1,-.58,.61);c.stroke();break;
    case 'vessel':c.moveTo(-.31,-.94);c.lineTo(.31,-.94);c.lineTo(.26,-.39);c.quadraticCurveTo(.99,.01,.73,.61);c.quadraticCurveTo(0,1.02,-.73,.61);c.quadraticCurveTo(-.99,.01,-.26,-.39);c.closePath();c.fill();c.stroke();c.beginPath();c.moveTo(-.7,.24);c.quadraticCurveTo(0,.07,.7,.23);c.stroke();break;
    case 'cog':for(let i=0;i<=32;i++){const a=i*TAU/32,rr=i%4===0||i%4===3?.62:.91;(i?c.lineTo:c.moveTo).call(c,rr*Math.cos(a),rr*Math.sin(a))}c.stroke();c.beginPath();c.arc(0,0,.33,0,TAU);c.stroke();break;
    case 'bell':c.moveTo(-.84,.52);c.quadraticCurveTo(-.45,.2,-.44,-.38);c.bezierCurveTo(-.48,-1,.49,-1,.44,-.38);c.quadraticCurveTo(.45,.2,.84,.52);c.quadraticCurveTo(0,.76,-.84,.52);c.stroke();c.beginPath();c.arc(0,.64,.21,0,PI);c.stroke();break;
    case 'card':c.rect(-.63,-.9,1.26,1.8);c.stroke();c.beginPath();poly(c,4,.42,.03);c.stroke();break;
    case 'seed':c.moveTo(.67,-.85);c.bezierCurveTo(.9,-.25,.45,.91,-.37,.73);c.bezierCurveTo(-1,.39,-.42,-.76,.67,-.85);c.fill();c.stroke();c.beginPath();c.moveTo(-.66,.89);c.quadraticCurveTo(-.38,.19,.43,-.61);c.stroke();break;
    case 'fang':c.moveTo(-.53,-.77);c.quadraticCurveTo(0,-1,.56,-.65);c.quadraticCurveTo(.38,.21,-.48,.95);c.quadraticCurveTo(-.23,.12,-.53,-.77);c.stroke();break;
    case 'fork':trace(c,17,(t,i)=>[t*1.85-.92, (i%3-1)*.16+t*.2]);c.beginPath();c.moveTo(-.31,0);c.lineTo(.24,-.78);c.lineTo(.79,-.67);c.moveTo(.17,.09);c.lineTo(.51,.64);c.lineTo(.82,.43);c.stroke();break;
    case 'loop':trace(c,24,t=>[Math.sin(t*TAU)*.91,Math.sin(t*TAU*2)*.4]);break;
    case 'swirl':for(let i=-2;i<=2;i++){const a=i*.37;c.moveTo(-.98,a);c.bezierCurveTo(-.41,a,.24,a*.17,.95,a);c.moveTo(a,-.95);c.bezierCurveTo(a,-.38,a*.13,.13,a,.95)}c.stroke();c.beginPath();c.ellipse(0,0,.37,.24,0,0,TAU);c.stroke();break;
    case 'scar':for(let j=0;j<2;j++)trace(c,9,(t,i)=>[t*1.8-.9,(i%3-1)*.18+(j?1:-1)*Math.sin(PI*t)*(.06+.28*(1-u))]);break;
    case 'ghost':c.moveTo(-.83,.7);c.quadraticCurveTo(-.65,.08,-.6,-.36);c.bezierCurveTo(-.54,-1,.71,-1,.71,-.27);c.quadraticCurveTo(.7,.23,.87,.53);c.quadraticCurveTo(.62,.31,.33,.75);c.quadraticCurveTo(.18,.51,-.13,.68);c.quadraticCurveTo(-.42,.5,-.83,.7);c.stroke();c.beginPath();c.moveTo(-.39,-.24);c.lineTo(-.11,-.24);c.moveTo(.22,-.26);c.lineTo(.48,-.29);c.stroke();break;
    case 'ink':trace(c,33,t=>{const a=t*TAU,rr=.72+.14*Math.sin(a*3)+.13*Math.cos(a*5+u);return [rr*Math.cos(a),rr*Math.sin(a)]});break;
    case 'thorn':c.moveTo(-.8,.85);c.quadraticCurveTo(-.38,-.17,.92,-.77);for(let i=0;i<3;i++){const x=-.62+i*.38,y=.48-i*.4;c.moveTo(x,y);c.lineTo(x-.25,y-.36);c.moveTo(x,y);c.lineTo(x+.3,y+.14)}c.stroke();break;
    case 'bubble':c.ellipse(0,0,.89,.71,-.31,0,TAU);c.stroke();c.beginPath();c.arc(0,-.05,.61,3.43,4.7);c.stroke();break;
    case 'lens': for(let i=0;i<3;i++){c.beginPath();c.ellipse(0,(i-1)*.2,.92-i*.26,.4-i*.07,u*.4,0,TAU);c.stroke()}break;
    case 'waves': for(let i=0;i<4;i++){c.beginPath();c.arc(-.69,0,.4+i*.35,-.74,.74);c.stroke()}break;
    case 'wire': for(let i=0;i<3;i++)trace(c,18,t=>[t*2-1,.2*Math.sin(t*8+u*4+i*TAU/3)]);break;
    case 'helix': trace(c,28,t=>[Math.cos(t*TAU*1.35)*t,Math.sin(t*TAU*1.35)*t]);break;
    case 'fire':c.moveTo(-.7,.62);c.bezierCurveTo(-1,-.17,-.24,-.25,-.31,-.92);c.quadraticCurveTo(.05,-.83,.06,-.36);c.quadraticCurveTo(.38,-.5,.38,-.78);c.bezierCurveTo(1,-.36,1,.53,.68,.72);c.quadraticCurveTo(0,1,-.7,.62);c.fill();c.stroke();c.beginPath();c.moveTo(-.22,.7);c.quadraticCurveTo(-.4,.34,.13,-.18);c.quadraticCurveTo(.63,.55,.22,.72);c.stroke();break;
    case 'liquid': c.moveTo(.02,-1);c.bezierCurveTo(.1,-.46,1.04,-.06,.6,.67);c.bezierCurveTo(.28,1.15,-.9,.92,-.64,.16);c.quadraticCurveTo(-.46,-.43,.02,-1);c.fill();c.stroke();c.beginPath();c.arc(0,.27,.43,.54,2.28);c.stroke();break;
    case 'frost':for(let i=0;i<6;i++){c.rotate(TAU/6);c.moveTo(0,0);c.lineTo(0,-1);c.moveTo(-.24,-.74);c.lineTo(0,-.47);c.lineTo(.24,-.74)}c.stroke();break;
    case 'bolt':c.moveTo(-.94,-.19);c.lineTo(-.24,-.5);c.lineTo(-.36,.08);c.lineTo(.34,-.16);c.lineTo(.18,.41);c.lineTo(.96,.16);c.stroke();break;
    case 'petal':for(let i=0;i<5;i++){c.rotate(TAU/5);c.moveTo(0,0);c.quadraticCurveTo(-.52,-.49,0,-.99);c.quadraticCurveTo(.52,-.49,0,0)}c.stroke();break;
    case 'branch':c.moveTo(0,.96);c.quadraticCurveTo(.13,.2,.02,-.95);for(let i=0;i<4;i++){const y=.58-i*.38;c.moveTo(0,y);c.quadraticCurveTo(-.43,y-.1,-.55,y-.38);c.moveTo(.05,y-.13);c.quadraticCurveTo(.5,y-.18,.62,y-.51)}c.stroke();break;
    case 'plate':poly(c,6,1,PI/6);c.fill();c.stroke();c.beginPath();poly(c,6,.68,PI/6);c.stroke();break;
    case 'glyph':poly(c,4,.91,0);c.stroke();c.beginPath();c.moveTo(-.52,.2);c.lineTo(.06,-.64);c.lineTo(.48,.4);c.lineTo(-.24,.4);c.stroke();break;
    case 'shard':c.moveTo(-.75,.27);c.lineTo(-.13,-1);c.lineTo(.83,-.16);c.lineTo(.06,.94);c.closePath();c.fill();c.stroke();c.beginPath();c.moveTo(-.13,-1);c.lineTo(.17,.05);c.lineTo(.06,.94);c.moveTo(-.75,.27);c.lineTo(.17,.05);c.lineTo(.83,-.16);c.stroke();break;
    case 'shade':c.moveTo(0,-.94);c.bezierCurveTo(.82,-.9,.8,-.13,.49,.18);c.quadraticCurveTo(1.01,.3,.67,.89);c.quadraticCurveTo(0,.62,-.67,.89);c.quadraticCurveTo(-1,.29,-.49,.18);c.bezierCurveTo(-.8,-.2,-.69,-.94,0,-.94);c.fill();c.stroke();break;
    case 'smoke': trace(c,28,t=>[(t-.5)*2, .32*Math.sin(t*TAU+u*2)+.17*Math.sin(t*TAU*2)]);trace(c,21,t=>[(t-.5)*1.6,.36+.2*Math.sin(t*TAU+u*2.5)]);break;
    case 'star':for(let i=0;i<=8;i++){const an=i*PI/4, rr=i%2?.22:1;(i?c.lineTo:c.moveTo).call(c,Math.cos(an)*rr,Math.sin(an)*rr)}c.fill();c.stroke();break;
    case 'grid':for(let i=-2;i<=2;i++){const y=i*.35;c.moveTo(-.95,y);c.quadraticCurveTo(0,y*.45,.95,y);c.moveTo(y,-.95);c.quadraticCurveTo(y*.45,0,y,.95)}c.stroke();break;
    case 'arch':for(let i=0;i<2;i++){const s=1-i*.22;c.moveTo(-s,s*.85);c.lineTo(-s,-s*.05);c.quadraticCurveTo(-s,-s*.85,0,-s);c.quadraticCurveTo(s,-s*.85,s,-s*.05);c.lineTo(s,s*.85)}c.stroke();break;
    case 'beast': c.moveTo(-.93,-.65);c.lineTo(-.43,-.36);c.quadraticCurveTo(0,-.56,.43,-.36);c.lineTo(.93,-.65);c.lineTo(.6,.17);c.lineTo(.28,.74);c.lineTo(-.28,.74);c.lineTo(-.6,.17);c.closePath();c.fill();c.stroke();c.beginPath();c.moveTo(-.49,-.12);c.lineTo(-.18,.04);c.moveTo(.49,-.12);c.lineTo(.18,.04);c.stroke();break;
    case 'beam': for(let i=0;i<3;i++){c.moveTo(-1.02,(i-1)*.4);c.lineTo(.85-i*.16,(i-1)*.16);c.lineTo(.51-i*.17,(i-1)*.14-.22)}c.stroke();break;
    case 'clock':c.arc(0,0,.83,0,TAU);for(let i=0;i<12;i++){const a=i*TAU/12;c.moveTo(Math.cos(a)*.7,Math.sin(a)*.7);c.lineTo(Math.cos(a)*.86,Math.sin(a)*.86)}c.moveTo(-.38,.17);c.lineTo(0,0);c.lineTo(.2,-.5);c.stroke();break;
    case 'shell':c.moveTo(-.91,-.47);c.quadraticCurveTo(0,-1,.91,-.47);c.quadraticCurveTo(.78,.46,0,.94);c.quadraticCurveTo(-.78,.46,-.91,-.47);c.fill();c.stroke();break;
    default:c.moveTo(-.86,.59);c.lineTo(.79,-.85);c.lineTo(.21,.21);c.closePath();c.stroke();
    }
    c.shadowBlur=0;c.strokeStyle=core;c.lineWidth=Math.max(.014,.75/r);c.globalAlpha*=.68;
    c.beginPath();c.moveTo(-.16,-.04);c.lineTo(.04,-.21);c.lineTo(.19,-.04);c.stroke();c.restore();
  }
  function route(points){
    const lengths=[0];for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y));
    return t=>{if(points.length<2)return points[0];const at=unit(t)*lengths.at(-1);let i=1;while(i<lengths.length-1&&lengths[i]<at)i++;const u=(at-lengths[i-1])/(lengths[i]-lengths[i-1]||1);return {x:lerp(points[i-1].x,points[i].x,u),y:lerp(points[i-1].y,points[i].y,u)}};
  }
  const burst=(c,x,y,r,angle,t,colors,alpha,q,kind)=>{const n=q==='low'?4:8;for(let i=0;i<n;i++){const a=angle+(i-n/2)*.36;const d=r*(.1+ease(t)*(.35+(i%3)*.15));glyph(c,i%3===0?kind:'star',x+Math.cos(a)*d,y+Math.sin(a)*d,r*(.045+(i%3)*.022),a,t,colors,alpha*(1-t*.72),q)}};
  function draw(c,r,f){
    if(!r||!f.points.length||f.alpha<=0)return false;
    c.save();
    if(r.authored && w.FrontiersFichaFx?.[r.powerId]?.(c,r,f)){c.restore();return true;}
    if(r.directed && w.FrontiersVfxDirigidos && w.FrontiersVfxDirigidos.draw(c,r,f)){c.restore();return true;}
    const p=f.points[0],b=f.points.at(-1),R=Math.max(8,f.radius), t=unit(f.t), act=f.phase==='prep'?0:f.phase==='exit'?1:t, css=f.colors, q=f.quality;
    const intro=f.phase==='prep'?lerp(.16,.88,ease(t)):1, fade=f.phase==='exit'?Math.pow(1-t,1.25):1;
    const alpha=f.alpha*intro*fade, a=f.angle, form=r.form, phase=verbs[r.gesture]||verbs.hold;
    const [sides,stretch,slant,gap]=r.body||[5,1,0,.26];
    const motion=f.reduced?0:f.elapsed*.004*(r.tempo||1);
    const pulse=f.reduced?.03:Math.sin(motion/phase[1])*.1;
    const textured=r.texture||'plain';
    const u=f.reduced&&f.phase==='action'?.78:unit(ease(act)*.5+act*.5), sign=phase[0]<0?-1:r.flow;
    const n=q==='low'?Math.max(3,Math.ceil(sides*.66)):r.wide?sides+5:sides+2, travel=['TIRO','TOQUE','ELO','PASSO','TRILHA','MURO'].includes(form);
    const along=route(f.points);
    const field=(x,y,s,amount=1)=>{if(q==='low')return;const gr=c.createRadialGradient(x,y,0,x,y,s);gr.addColorStop(0,css[0]+'44');gr.addColorStop(.44,css[1]+'22');gr.addColorStop(1,css[1]+'00');c.save();c.globalAlpha=alpha*amount;c.fillStyle=gr;c.fillRect(x-s,y-s,2*s,2*s);c.restore()};
    const mark=(k,x,y,s,rot,m=1)=>glyph(c,k,x,y,s,rot+slant*.3,u,css,alpha*m*(r.art?.58:1),q);
    const focal=(x,y,s)=>{
      if(q==='low')return;
      if(textured==='spine'||textured==='step'){
        for(let j=0;j<3;j++)mark(textured==='step'?'plate':'wire',x+(j-1)*s*.78,y+(j-1)*s*(r.tilt||.2),s*(.66-j*.08),a,.46);
      }else if(textured==='gather'||textured==='crown'||textured==='wing'){
        mark(textured==='crown'?'star':textured==='gather'?'lens':'petal',x,y,s*(.9+pulse),a+(r.tilt||0),.78);
      }else if(textured==='veil'||textured==='open'){
        for(const sign of [-1,1])mark(textured==='open'?'shard':'shell',x+Math.cos(a)*s*sign*(.52+u*.28),y+Math.sin(a)*s*sign*(.52+u*.28),s*.58,a+sign*slant,.63);
      }else if(textured==='echo'||textured==='diagonal'||textured==='chain'||textured==='scatter'){
        for(let i=0;i<3;i++){const x1=(i-1)*s*.83,y1=(i%2===0?.34:-.34)*s;mark(textured==='echo'?'waves':textured==='scatter'?'star':textured==='chain'?'wire':'shard',x+x1,y+y1,s*.38,a+.4*i,.66);}
      }else{
        const len=s*(.8+gap);mark(r.accent,x+Math.cos(a)*len,y+Math.sin(a)*len,s*.31,a+slant,.55);
      }
    };
    if(r.art&&r.spec&&w.FrontiersMateriais)w.FrontiersMateriais.draw(c,r,f,{u:f.phase==='prep'?0:f.phase==='exit'?1:t,alpha,form});
    const small=r.wide?.16:.21;
    if(travel){
      const distance=Math.hypot(b.x-p.x,b.y-p.y);
      if(form==='MURO'||form==='TRILHA'||form==='ELO'){
        const density=Math.min(q==='low'?12:22,Math.max(n,Math.round(distance/(R*.5))));
        c.save();c.globalAlpha=alpha*.35;c.strokeStyle=css[0];c.lineWidth=Math.max(1,R*.029);
        trace(c,density*2,t=>{const z=along(t);const s=form==='ELO'||textured==='diagonal'?Math.sin(t*TAU*(textured==='diagonal'?2:3)-motion)*R*(gap+(textured==='diagonal'?.22:0))*.48:0;return [z.x-Math.sin(a)*s,z.y+Math.cos(a)*s]});c.restore();
        for(let i=0;i<=density;i++){const raw=i/density,j=sign<0?1-raw:raw;if(f.phase==='prep'&&i>1)break;if(form!=='ELO'&&!f.persistent&&raw>u+.12)break;
          const z=along(j), swell=form==='MURO'?1.5:i%3===0?1.22:.78;
          const zz=(textured==='diagonal'?(i%2?1:-1)*gap*R:0);
          mark(i%3===0?r.accent:r.motif,z.x-Math.sin(a)*zz,z.y+Math.cos(a)*zz,R*small*swell*(1+pulse),a+(form==='MURO'?-PI/2:0),.65+Math.sin(raw*PI)*.27);
          if(i>0&&i%4===0)focal(z.x,z.y,R*.34);
        }
        if(form==='ELO'){const z=along(sign<0?1-u:u);field(z.x,z.y,R*.55);mark(r.accent,z.x,z.y,R*.32,a);mark(r.motif,p.x,p.y,R*.26,a);mark(r.motif,b.x,b.y,R*.26,a+PI);}
      }else{
        const direction=sign<0?1-u:u, pos=along(direction), arrival=f.phase==='exit'||act>.84;
        for(let i=n;i>=1;i--){const k=unit(direction-sign*i/(n*5)),z=along(k);if(form==='TOQUE'&&i>3)continue;mark(i%2?r.accent:r.motif,z.x,z.y,R*(.19-i*.011),a,(1-i/(n+1))*.66);}
        field(pos.x,pos.y,R*.67);mark(form==='PASSO'?'shade':r.motif,pos.x,pos.y,R*(form==='TOQUE'?.48:.36),a+(form==='TOQUE'?-PI/5:0));
        if(arrival){focal(b.x,b.y,R*.53);mark(r.accent,b.x,b.y,R*.31*(1+pulse),a);burst(c,b.x,b.y,R,a,f.phase==='exit'?t:unit((act-.84)/.16),css,alpha,q,r.accent);}
      }
    }else if(form==='CONE'){
      const reach=R*(.28+.72*u), spread=f.arc||PI/3;
      field(p.x+Math.cos(a)*reach*.55,p.y+Math.sin(a)*reach*.55,reach*.65,.5);
      c.save();c.globalAlpha=alpha*.55;c.strokeStyle=css[0];c.lineWidth=Math.max(1,R*.014);
      for(let j=1;j<=3;j++){c.beginPath();c.arc(p.x,p.y,Math.max(1,reach*j/3),a-spread*.5,a+spread*.5);c.stroke()}c.restore();
      for(let i=0;i<n;i++){const k=i/(n-1), aa=a+(k-.5)*spread;const rr=reach*(.72+.24*Math.sin(k*PI));mark(i%2?r.accent:r.motif,p.x+Math.cos(aa)*rr,p.y+Math.sin(aa)*rr,R*.12,aa,.75);}
    }else if(form==='CHUVA'){
      for(let i=0;i<n+3;i++){const k=(i+.5)/(n+3),ang=i*2.399963+a,rr=R*Math.sqrt(k)*.82, x=p.x+Math.sin(ang)*rr,y=p.y+Math.cos(ang)*rr;
        const d=unit((u-k*.57)*2.3);mark(r.accent,x,y,R*.12,ang,.27+d*.62);if(d>0)mark(r.motif,x-12*(1-d),y-R*.7*(1-d),R*.21,ang,.83);if(d>.85&&q!=='low')burst(c,x,y,R*.28,ang,(d-.85)/.15,css,alpha*.65,q,r.accent);}
    }else{
      const personal=form==='EU', radial=form==='PULSO'||form==='ZONA'||personal;
      const ringRadius=R*(personal?.61:form==='PULSO'?(sign<0?1-u*.79:.13+u*.85):form==='ZONA'?.85:.35);
      field(p.x,p.y,Math.max(R*.58,ringRadius),personal?.35:1);
      if(radial){
        c.save();c.globalAlpha=alpha*.47;c.strokeStyle=css[0];c.lineWidth=Math.max(1,R*.018);for(let i=0;i<n;i++){const aa=a+i*TAU/n; c.beginPath();c.arc(p.x,p.y,Math.max(1,ringRadius),aa,aa+(r.gesture==='build'?.82:.53)*TAU/n);c.stroke()}c.restore();
        for(let i=0;i<n;i++){const aa=a+i*TAU/n+(r.gesture==='orbit'?u*.75:0),d=ringRadius*(1+(pulse+gap*.34)*(i%2?1:-1));mark(i%3===0?r.accent:r.motif,p.x+d*Math.cos(aa),p.y+d*Math.sin(aa)*stretch,R*small*(personal?.8:1),aa+PI*.5,.78);
          if(i%3===1&&!personal)focal(p.x+d*.58*Math.cos(aa),p.y+d*.58*Math.sin(aa)*stretch,R*.3);}
        if(personal)focal(p.x,p.y+ringRadius*.94,R*.41);
        if(form==='ZONA')for(let i=0;i<n-2;i++){const angle=i*2.4+a,d=R*(.18+.46*i/n);mark(r.accent,p.x+d*Math.cos(angle),p.y+d*Math.sin(angle),R*.12,angle,.65);}
      }else{
        mark(form==='SER'&&['star','waves','beam'].includes(r.motif)?'beast':r.motif,p.x,p.y,R*(form==='SER'?.66:.47)*(1+pulse),a);focal(p.x,p.y+R*.53,R*.45);
        for(let i=0;i<n;i++){const an=a+TAU*i/n,d=R*(.44+.23*u);mark(r.accent,p.x+Math.cos(an)*d,p.y+Math.sin(an)*d,R*.12,an,.7);}
      }
    }
    c.restore();return true;
  }
  w.FrontiersPoderesMotor={weave,draw,normalize,glyph,glyphNames,unit};
})(window);
