/* espera a mensagem da cortina (que vem depois do mapa novo);
         se ela não chegar, levanta mesmo assim em instantes */
      CURTAIN_REVEAL_TIMER=setTimeout(function(){
        CURTAIN_REVEAL_TIMER=null;
        var b2=window.__frontiersBoardCurtain;
        if(curtainActive()&&b2&&!b2.hidden)receiveCurtain(false,b2.at,b2.revision);
      },1400);
    }
  }
  renderCurtain();
}
/* ============================================================
   GEOMETRIA CORRETA DOS SÓLIDOS
   D4 tetraedro (leitura pelo vértice superior) · D6 cubo ·
   D8 octaedro · D10 trapezoedro pentagonal de faces pipa planas
   (12 vértices, 20 arestas, 10 quadriláteros planos; polos ±1,18,
   anéis ±1,18·tan²(18°)) · D12 dodecaedro (20 vértices, 30
   arestas, 12 pentágonos; direções (0,±φ,±1),(±φ,±1,0),(±1,0,±φ)) ·
   D20 icosaedro · D100 = par de D10 dezenas/unidades.
   ============================================================ */
var V={add:function(a,b){return[a[0]+b[0],a[1]+b[1],a[2]+b[2]]},sub:function(a,b){return[a[0]-b[0],a[1]-b[1],a[2]-b[2]]},
  mul:function(a,k){return[a[0]*k,a[1]*k,a[2]*k]},dot:function(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]},
  cross:function(a,b){return[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]},
  len:function(a){return Math.hypot(a[0],a[1],a[2])||1},norm:function(a){return V.mul(a,1/V.len(a))}};
function hullFaces(verts){
  var faces=[],seen={};
  for(var i=0;i<verts.length;i++)for(var j=i+1;j<verts.length;j++)for(var k=j+1;k<verts.length;k++){
    var a=verts[i],b=verts[j],c=verts[k],n=V.cross(V.sub(b,a),V.sub(c,a));
    if(V.len(n)<1e-9)continue;var d=V.dot(n,a),pos=false,neg=false;
    for(var m=0;m<verts.length;m++){var s=V.dot(n,verts[m])-d;if(s>1e-7)pos=true;if(s<-1e-7)neg=true}
    if(pos&&neg)continue;var key=[i,j,k].join('-');if(seen[key])continue;seen[key]=1;
    faces.push({vertices:[i,j,k]});
  }return faces;
}
function oppositeValues(faces,sides){
  var dirs=faces.map(function(f){return f.normal}),used=faces.map(function(){return false}),vals=faces.map(function(){return 1}),pair=0;
  for(var i=0;i<faces.length;i++){if(used[i])continue;var best=-1,bd=2;
    for(var j=0;j<faces.length;j++){if(j===i||used[j])continue;var d=V.dot(dirs[i],dirs[j]);if(d<bd){bd=d;best=j}}
    used[i]=true;if(best>=0)used[best]=true;
    if(sides===10){vals[i]=pair;if(best>=0)vals[best]=9-pair}
    else{vals[i]=pair+1;if(best>=0)vals[best]=sides-pair}
    pair++;
  }return vals;
}
function finishSolid(sides,verts,rawFaces){
  var maxR=Math.max.apply(null,verts.map(V.len)),vs=verts.map(function(v){return V.mul(v,1.0/maxR)});
  var faces=rawFaces.map(function(f){
    var center=[0,0,0];f.vertices.forEach(function(i){center=V.add(center,vs[i])});center=V.mul(center,1/f.vertices.length);
    /* Normal VERDADEIRA do plano da face (Newell). Usar a direção do centro
       inclinava o d10 em ~11°: a face de cima ficava torta e uma face
       lateral parecia ser o resultado (o bug do "6 em cima, total 12"). */
    var approx=V.norm(center);
    var ref0=Math.abs(approx[1])<0.9?[0,1,0]:[1,0,0];
    var u0=V.norm(V.cross(ref0,approx)),w0=V.cross(approx,u0);
    var ordered=f.vertices.slice().sort(function(p,q){
      var bp=V.sub(vs[p],center),bq=V.sub(vs[q],center);
      return Math.atan2(V.dot(bp,w0),V.dot(bp,u0))-Math.atan2(V.dot(bq,w0),V.dot(bq,u0));
    });
    var nrm=[0,0,0];
    for(var i=0;i<ordered.length;i++)nrm=V.add(nrm,V.cross(vs[ordered[i]],vs[ordered[(i+1)%ordered.length]]));
    if(V.dot(nrm,center)<0){ordered.reverse();nrm=V.mul(nrm,-1)}
    var normal=V.norm(nrm);
    var ref=Math.abs(normal[1])<0.9?[0,1,0]:[1,0,0];
    var u=V.norm(V.cross(ref,normal)),w=V.cross(normal,u);
    return{vertices:ordered,center:center,normal:normal,u:u,w:w,
      support:Math.abs(V.dot(center,normal)),value:f.value};
  });
  if(faces.some(function(f){return f.value==null})){
    var vals=oppositeValues(faces,sides);faces.forEach(function(f,i){f.value=vals[i]});
  }
  var support=Math.min.apply(null,faces.map(function(f){return f.support}));
  return{sides:sides,vertices:vs,faces:faces,radius:1.0,support:support};
}
var SOLID_CACHE={};
function solid(sides){
  if(sides===100)sides=10;
  if(SOLID_CACHE[sides])return SOLID_CACHE[sides];
  var phi=(1+Math.sqrt(5))/2,verts=[],faces,t;
  if(sides===4){
    verts=[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]];
    faces=verts.map(function(_,s){return{vertices:verts.map(function(__,c){return c}).filter(function(c){return c!==s}),value:s+1}});
    t=finishSolid(4,verts,faces);
  }else if(sides===6){
    [-1,1].forEach(function(x){[-1,1].forEach(function(y){[-1,1].forEach(function(z){verts.push([x,y,z])})})});
    var idx=function(x,y,z){return verts.findIndex(function(v){return v[0]===x&&v[1]===y&&v[2]===z})};
    faces=[{vertices:[idx(1,-1,-1),idx(1,1,-1),idx(1,1,1),idx(1,-1,1)],value:3},
      {vertices:[idx(-1,-1,-1),idx(-1,-1,1),idx(-1,1,1),idx(-1,1,-1)],value:4},
      {vertices:[idx(-1,1,-1),idx(-1,1,1),idx(1,1,1),idx(1,1,-1)],value:2},
      {vertices:[idx(-1,-1,-1),idx(1,-1,-1),idx(1,-1,1),idx(-1,-1,1)],value:5},
      {vertices:[idx(-1,-1,1),idx(1,-1,1),idx(1,1,1),idx(-1,1,1)],value:6},
      {vertices:[idx(-1,-1,-1),idx(-1,1,-1),idx(1,1,-1),idx(1,-1,-1)],value:1}];
    t=finishSolid(6,verts,faces);
  }else if(sides===8){
    verts=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
    t=finishSolid(8,verts,hullFaces(verts));
  }else if(sides===10){
    var h=1.18*Math.pow(Math.tan(Math.PI/10),2); /* 1,18 · tan²(18°) */
    verts=[[0,1.18,0],[0,-1.18,0]];
    for(var f=0;f<5;f++){var g=f/5*Math.PI*2;verts.push([Math.cos(g),h,Math.sin(g)])}
    for(var f2=0;f2<5;f2++){var g2=(f2+0.5)/5*Math.PI*2;verts.push([Math.cos(g2),-h,Math.sin(g2)])}
    var n=function(i){return 2+((i%5)+5)%5},s=function(i){return 7+((i%5)+5)%5};
    faces=[];
    for(var f3=0;f3<5;f3++){faces.push({vertices:[0,n(f3),s(f3),n(f3+1)]});faces.push({vertices:[1,s(f3+1),n(f3+1),s(f3)]})}
    t=finishSolid(10,verts,faces);
  }else if(sides===12){
    [-1,1].forEach(function(x){[-1,1].forEach(function(y){[-1,1].forEach(function(z){verts.push([x,y,z])})})});
    [-1,1].forEach(function(a){[-1,1].forEach(function(b){
      verts.push([0,a/phi,b*phi]);verts.push([a/phi,b*phi,0]);verts.push([a*phi,0,b/phi]);
    })});
    var dirs=[];
    [-1,1].forEach(function(a){[-1,1].forEach(function(b){
      dirs.push(V.norm([0,a*phi,b]));dirs.push(V.norm([a*phi,b,0]));dirs.push(V.norm([a,0,b*phi]));
    })});
    faces=dirs.map(function(d){
      var dots=verts.map(function(v){return V.dot(v,d)}),mx=Math.max.apply(null,dots);
      return{vertices:verts.map(function(_,i){return i}).filter(function(i){return dots[i]>mx-1e-6})};
    });
    t=finishSolid(12,verts,faces);
  }else{ /* 20 */
    [-1,1].forEach(function(a){[-1,1].forEach(function(b){
      verts.push([0,a,b*phi]);verts.push([a,b*phi,0]);verts.push([a*phi,0,b]);
    })});
    t=finishSolid(20,verts,hullFaces(verts));
  }
  SOLID_CACHE[sides]=t;return t;
}
function faceLabel(sides,value,tens){
  if(sides===100||sides===10){
    if(tens)return value===0?'00':String(value*10);
    return String(value%10);
  }
  return String(value);
}
function d100Pair(total){var t=total===100?0:Math.floor(total/10),u=total%10;return{tens:t,units:u,tensLabel:t===0?'00':String(t*10),unitsLabel:String(u),total:(t*10+u===0?100:t*10+u)}}
/* ---------- fórmula e resolução ---------- */
var DICE_SIDES=[4,6,8,10,12,20,100];
function parseFormula(str){
  var src=String(str||'').trim().toLowerCase().replace(/\s+/g,'');
  if(!src)throw new Error('Escreva uma fórmula, por exemplo 1d12!+3.');
  var terms=[],modifier=0,rest=src,guard=0;
  while(rest.length&&guard++<24){
    var m=rest.match(/^([+-]?)(\d*)d(\d+)(!)?(kh|kl)?(\d+)?/);
    if(m){
      var count=m[2]?parseInt(m[2],10):1,sides=parseInt(m[3],10);
      if(DICE_SIDES.indexOf(sides)<0)throw new Error('Dado d'+sides+' não existe na bandeja. Use d4, d6, d8, d10, d12, d20 ou d100.');
      if(count<1||count>32)throw new Error('Quantidade de dados fora do limite (1 a 32 por termo).');
      terms.push({count:count,sides:sides,explode:!!m[4],keep:m[5]||null,keepN:m[6]?parseInt(m[6],10):null,sign:m[1]==='-'?-1:1});
      rest=rest.slice(m[0].length);continue;
    }
    var m2=rest.match(/^([+-])(\d+)/);
    if(m2){modifier+=(m2[1]==='-'?-1:1)*parseInt(m2[2],10);rest=rest.slice(m2[0].length);continue}
    throw new Error('Não entendi a fórmula perto de “'+rest.slice(0,10)+'”. Exemplo válido: 2d6+3, 1d12!+3, 4d6kh3.');
  }
  if(!terms.length)throw new Error('A fórmula precisa de pelo menos um dado.');
  var totalDice=terms.reduce(function(a,t){return a+t.count},0);
  if(totalDice>32)throw new Error('Máximo de 32 dados por rolagem oficial.');
  terms.forEach(function(t){if(t.keep&&(!t.keepN||t.keepN<1||t.keepN>t.count))throw new Error('Manter (kh/kl) precisa ser entre 1 e a quantidade de dados.')});
  return{terms:terms,modifier:modifier,src:src};
}
function formulaText(p){
  return p.terms.map(function(t,i){return (i&&t.sign>0?'+':'')+(t.sign<0?'−':'')+t.count+'d'+t.sides+(t.explode?'!':'')+(t.keep?t.keep+t.keepN:'')}).join(' ')
    +(p.modifier?(p.modifier>0?' + '+p.modifier:' − '+Math.abs(p.modifier)):'');
}
function secureFace(sides){
  