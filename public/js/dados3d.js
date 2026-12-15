/*
 * Frontiers VTT — Dados 3D de verdade (WebGL próprio, sem biblioteca).
 * Geometria real de cada poliedro: D4 tetraedro, D6 cubo, D8 octaedro,
 * D10 trapezoedro pentagonal, D12 dodecaedro, D20 icosaedro, D100 par
 * de D10. Cada face tem número (textura gerada por código com a skin),
 * luz difusa + especular, sombra no feltro e giro tridimensional.
 * Orientação final: a face do valor oficial fica de frente pra câmera,
 * número em pé — M = R_giro * M_alvo, e o giro assenta em zero.
 */
(function (global) {
  'use strict';

  /* ---------- álgebra linear mínima ---------- */
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function norm(a) {
    var l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  }
  function centroide(verts) {
    var c = [0, 0, 0];
    verts.forEach(function (v) { c[0] += v[0]; c[1] += v[1]; c[2] += v[2]; });
    return [c[0] / verts.length, c[1] / verts.length, c[2] / verts.length];
  }

  /* ---------- geometrias ---------- */
  var PHI = (1 + Math.sqrt(5)) / 2;
  function verticesIcosa() {
    var v = [], t = PHI;
    [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
     [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
     [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]
    ].forEach(function (p) { v.push(norm(p)); });
    return v;
  }
  var FACES_ICOSA = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
  ];
  function verticesDodeca() {
    var v = [], t = PHI, it = 1 / PHI;
    [-1, 1].forEach(function (x) { [-1, 1].forEach(function (y) {
      [-1, 1].forEach(function (z) { v.push(norm([x, y, z])); });
    }); });
    [-1, 1].forEach(function (a) { [-1, 1].forEach(function (b) {
      v.push(norm([0, a * t, b * it]));
      v.push(norm([b * it, 0, a * t]));
      v.push(norm([a * t, b * it, 0]));
    }); });
    return v;
  }
  /* Faces do dodecaedro: planos cuja normal é vértice do icosaedro. */
  function facesDodeca(verts) {
    var faces = [];
    verticesIcosa().forEach(function (n) {
      var dots = verts.map(function (v) { return dot(v, n); }).sort(function (a, b) { return b - a; });
      var plano = dots[0]; // 5 vértices da face
      var idx = verts.map(function (v, i) { return [dot(v, n), i]; })
        .filter(function (p) { return Math.abs(p[0] - plano) < 0.01; })
        .map(function (p) { return p[1]; });
      var c = centroide(idx.map(function (i) { return verts[i]; }));
      var u = norm(sub(verts[idx[0]], c));
      var w = cross(n, u);
      idx.sort(function (a, b) {
        var pa = sub(verts[a], c), pb = sub(verts[b], c);
        return Math.atan2(dot(pa, w), dot(pa, u)) - Math.atan2(dot(pb, w), dot(pb, u));
      });
      faces.push(idx);
    });
    return faces;
  }
  function geometriaBruta(sides) {
    var v, f, i;
    if (sides === 4) {
      v = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(norm);
      f = [[0, 1, 2], [0, 3, 1], [0, 2, 3], [1, 3, 2]];
    } else if (sides === 6) {
      v = [];
      [-1, 1].forEach(function (x) { [-1, 1].forEach(function (y) {
        [-1, 1].forEach(function (z) { v.push(norm([x, y, z])); });
      }); });
      // índices: x*4+y*2+z (0=-,1=+)
      f = [[4, 5, 7, 6], [0, 1, 3, 2], [2, 3, 7, 6], [0, 1, 5, 4], [1, 3, 7, 5], [0, 2, 6, 4]];
      // reordena p/ valores opostos somarem 7 (atribuídos depois por normal)
    } else if (sides === 8) {
      v = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
      f = [[2, 4, 0], [2, 0, 5], [2, 5, 1], [2, 1, 4],
           [3, 0, 4], [3, 5, 0], [3, 1, 5], [3, 4, 1]];
    } else if (sides === 10 || sides === 100) {
      // trapezoedro pentagonal: 2 ápices + 2 anéis de 5 deslocados
      // As quatro pontas de cada pipa precisam ser coplanares, inclusive após normalizar.
      var c36 = Math.cos(Math.PI / 5);
      var h = (1 - c36) / (1 + c36), raioAnel = Math.sqrt(1 - h * h);
      v = [[0, 1, 0], [0, -1, 0]];
      for (i = 0; i < 5; i++) {
        var a1 = i / 5 * Math.PI * 2;
        v.push([raioAnel * Math.cos(a1), h, raioAnel * Math.sin(a1)]);
      }
      for (i = 0; i < 5; i++) {
        var a2 = (i + 0.5) / 5 * Math.PI * 2;
        v.push([raioAnel * Math.cos(a2), -h, raioAnel * Math.sin(a2)]);
      }
      v = v.map(norm);
      f = [];
      for (i = 0; i < 5; i++) {
        var prox = (i + 1) % 5;
        f.push([0, 2 + i, 7 + i, 2 + prox]);       // pipa de cima
        f.push([1, 7 + prox, 2 + prox, 7 + i]);   // pipa de baixo
      }
    } else if (sides === 12) {
      v = verticesDodeca();
      f = facesDodeca(v);
    } else { // 20
      v = verticesIcosa();
      f = FACES_ICOSA;
    }
    return { vertices: v, facesIdx: f };
  }

  var cacheGeo = {};
  function geometria(sides) {
    if (cacheGeo[sides]) return cacheGeo[sides];
    var bruta = geometriaBruta(sides);
    var faces = bruta.facesIdx.map(function (idx) {
      var verts = idx.map(function (i) { return bruta.vertices[i]; });
      var c = centroide(verts);
      var n = norm(cross(sub(verts[1], verts[0]), sub(verts[2], verts[0])));
      if (dot(n, c) < 0) { // normal pra fora; inverte ordem p/ CCW visto de fora
        idx = idx.slice().reverse();
        verts = idx.map(function (i) { return bruta.vertices[i]; });
        n = norm(cross(sub(verts[1], verts[0]), sub(verts[2], verts[0])));
      }
      return { idx: idx, verts: verts, centro: c, normal: n, valor: null };
    });
    /* valores: faces opostas somam sides+1 (d10: 0–9, opostas somam 9) */
    var valores = sides === 10 || sides === 100
      ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
      : Array.from({ length: sides }, function (_, i) { return i + 1; });
    var usados = {};
    faces.forEach(function (face, i) {
      if (face.valor !== null) return;
      var valor = valores.find(function (x) { return !usados[x]; });
      face.valor = valor; usados[valor] = 1;
      var oposta = faces.find(function (outra, j) {
        return j !== i && outra.valor === null && dot(outra.normal, face.normal) < -0.9;
      });
      if (oposta) {
        var soma = sides === 10 || sides === 100 ? 9 : sides + 1;
        var valorOposto = soma - valor;
        if (!usados[valorOposto]) { oposta.valor = valorOposto; usados[valorOposto] = 1; }
      }
    });
    faces.forEach(function (face) {
      if (face.valor === null) {
        face.valor = valores.find(function (x) { return !usados[x]; });
        usados[face.valor] = 1;
      }
    });
    var geo = { sides: sides, vertices: bruta.vertices, faces: faces };
    cacheGeo[sides] = geo;
    return geo;
  }

  /* Matriz 3x3 (linhas) que põe a face do valor de frente (+Z), número em pé. */
  function orientacaoAlvo(sides, valor) {
    var geo = geometria(sides);
    var face = geo.faces.find(function (f) { return f.valor === valor; }) || geo.faces[0];
    if (face.axes) return face.axes;
    // A mesma base orienta a câmera e a textura. +Y local aponta para o topo da tela.
    var z = face.normal, topo = face.verts[0];
    if (sides === 6) topo = centroide(face.verts.slice(0, 2));
    var y = norm(sub(topo, face.centro)), x = norm(cross(y, z));
    face.axes = [x, cross(z, x), z];
    return face.axes;
  }
  function matrizEuler(rx, ry, rz) {
    var cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry);
    var cz = Math.cos(rz), sz = Math.sin(rz);
    // Rz * Ry * Rx
    return [
      [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx],
      [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx],
      [-sy, cy * sx, cy * cx]
    ];
  }
  function multiplicarMatriz(a, b) {
    return a.map(function (linha) {
      return [0, 1, 2].map(function (j) {
        return linha[0] * b[0][j] + linha[1] * b[1][j] + linha[2] * b[2][j];
      });
    });
  }
  function aplicarMatriz(m, v) {
    return m.map(function (linha) { return dot(linha, v); });
  }

  var materiais = global.FrontiersDadosMateriais;
  function hex(s, fallback) {
    if (!/^#[0-9a-fA-F]{6}$/.test(s || '')) return fallback;
    return [1,3,5].map(function (i) { return parseInt(s.slice(i,i+2),16)/255; });
  }
  /* ---------- textura da face (skin + número), gerada por código ---------- */
  function texturaFace(skin, rotulo, sides, vertices4) {
    var c = document.createElement('canvas');
    c.width = c.height = 256;
    var ctx = c.getContext('2d');
    var grad = ctx.createRadialGradient(96, 84, 20, 128, 128, 190);
    grad.addColorStop(0, skin.luz); grad.addColorStop(0.55, skin.base); grad.addColorStop(1, skin.sombra);
    var tipoMaterial = materiais ? materiais.tipo(skin) : (skin.cristal ? 1 : 0);
    if (!tipoMaterial) { ctx.fillStyle = grad; ctx.fillRect(0, 0, 256, 256); }
    var semente = 1234567;
    function rnd() { semente = (semente * 48271) % 2147483647; return semente / 2147483647; }
    if (skin.padrao === 'colecao' && materiais) {
      if (tipoMaterial) {
        var sobre = document.createElement('canvas'); sobre.width = sobre.height = 256;
        materiais.paint(sobre.getContext('2d'), skin, rnd, false);
        ctx.globalAlpha = skin.id === 'gosma-anomala' ? .24 : .47;
        ctx.drawImage(sobre, 0, 0); ctx.globalAlpha = 1;
      } else materiais.paint(ctx, skin, rnd, false);
    } else if (skin.padrao === 'estrelas') {
      for (var i = 0; i < 90; i++) {
        ctx.beginPath();
        ctx.arc(rnd() * 256, rnd() * 256, 0.8 + rnd() * 2.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,' + (0.35 + rnd() * 0.65) + ')'; ctx.fill();
      }
      ctx.fillStyle = 'rgba(150,120,255,0.20)';
      ctx.beginPath(); ctx.ellipse(100, 170, 130, 48, -0.6, 0, Math.PI * 2); ctx.fill();
    } else if (skin.padrao === 'pixel') {
      var px = 16;
      for (var gx = 0; gx < 16; gx++) for (var gy = 0; gy < 16; gy++) {
        if (rnd() > 0.42) continue;
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(139,108,255,0.35)' : 'rgba(0,0,0,0.35)';
        ctx.fillRect(gx * px, gy * px, px - 1, px - 1);
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(78, 58, 22, 30); ctx.fillRect(156, 58, 22, 30); // olhos do Ryn
    } else if (skin.padrao === 'lava') {
      ctx.strokeStyle = 'rgba(255,122,60,0.9)'; ctx.lineWidth = 5;
      for (var l = 0; l < 7; l++) {
        ctx.beginPath();
        var x = rnd() * 256; ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x + 60, 80, x - 60, 170, x + 30, 256); ctx.stroke();
      }
    } else if (skin.padrao === 'flocos' || skin.padrao === 'vidro') {
      for (var f = 0; f < 50; f++) {
        ctx.beginPath();
        ctx.arc(rnd() * 256, rnd() * 256, 2 + rnd() * 7, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,' + (0.15 + rnd() * 0.4) + ')'; ctx.fill();
      }
    } else if (skin.padrao === 'marmore') {
      ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 2;
      for (var m = 0; m < 6; m++) {
        ctx.beginPath();
        var mx = rnd() * 256; ctx.moveTo(mx, 0);
        ctx.bezierCurveTo(mx + 70, 80, mx - 70, 170, mx + 30, 256); ctx.stroke();
      }
    }
    // A tetrahedron lands on its base. Mark each corner with the value of
    // the opposite face so the exposed apex reads the same from all sides.
    if(vertices4){
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='900 41px system-ui';
      vertices4.forEach(function(v){
        var x=128+v.x*.64,y=128+v.y*.64;
        ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(v.y,v.x)+Math.PI/2);
        ctx.lineWidth=4;ctx.strokeStyle=skin.sombra;ctx.strokeText(v.label,0,0,48);
        ctx.fillStyle=skin.numero;ctx.fillText(v.label,0,0,48);ctx.restore();
      });
      return c;
    }
    /* número gravado com sombra */
    var texto = String(rotulo);
    var triangular = sides === 4 || sides === 8 || sides === 20;
    var tamanho = triangular ? 86 : (sides === 10 ? 80 : 109);
    var maxWidth = triangular ? 93 : (sides === 10 ? 91 : 132);
    var baseline = triangular ? 134 : 128;
    ctx.font = '900 ' + tamanho + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var assinatura = skin.id === 'gosma-anomala' && sides === 6;
    var x = 128;
    var y = assinatura ? 116 : baseline;
    var h = assinatura ? tamanho*.70 : skin.id === 'gosma-anomala' ? tamanho*.66 : tamanho*.76;
    if (!materiais || !materiais.gravar(ctx, texto, x, y, h, maxWidth, skin.numero)) {
      if (tipoMaterial) {
        ctx.lineJoin = 'round'; ctx.lineWidth = 8; ctx.strokeStyle = '#15122c';
        ctx.strokeText(texto, x, y, maxWidth);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillText(texto, x, y + 3, maxWidth);
      ctx.fillStyle = skin.numero; ctx.fillText(texto, x, y, maxWidth);
    }
    if (skin.id === 'gosma-anomala' && sides === 6) {
      ctx.font = '700 10px system-ui'; ctx.strokeStyle = '#161026'; ctx.lineWidth = 3;
      ctx.strokeText('GOSMA ANÔMALA',128,170,112);
      ctx.fillStyle = '#e6d9ff';ctx.fillText('GOSMA ANÔMALA',128,170,112);
    }
    return c;
  }

  /* ---------- WebGL ---------- */
  var glCache = new WeakMap();
  function contextoGL(canvas) {
    if (glCache.has(canvas)) return glCache.get(canvas);
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); });
    canvas.addEventListener('webglcontextrestored', function () { glCache.delete(canvas); });
    var gl = null;
    try {
      gl = canvas.getContext('webgl', { alpha: true, antialias: true }) ||
           canvas.getContext('experimental-webgl');
    } catch (e) { gl = null; }
    if (!gl) { glCache.set(canvas, null); return null; }
    var vs = 'attribute vec3 pos; attribute vec3 normal; attribute vec2 uv;' +
      'uniform mat4 proj; uniform mat3 rot; uniform vec3 centro; uniform float escala;' +
      'varying vec3 vNormal; varying vec2 vUv; varying vec3 vPos;' +
      'void main(){ vec3 p = rot * pos; vNormal = rot * normal; vUv = uv;' +
      ' vPos = p; gl_Position = proj * vec4(centro + vec3(p.x,-p.y,p.z) * escala, 1.0); }';
    var fs = 'precision mediump float;' +
      'uniform sampler2D textura; uniform sampler2D marcaZap; uniform float alfa; uniform float cristal; uniform float fase; uniform vec3 casco; uniform vec3 energia;' +
      'varying vec3 vNormal; varying vec2 vUv; varying vec3 vPos;' +
      'void main(){ vec3 n = normalize(vNormal);' +
      ' vec3 luz = normalize(vec3(-0.45, 0.75, 0.85));' +
      ' float difusa = max(dot(n, luz), 0.0);' +
      ' vec3 vista = vec3(0.0, 0.0, 1.0);' +
      ' vec3 meio = normalize(luz + vista);' +
      ' float espec = pow(max(dot(n, meio), 0.0), 42.0) * 0.55;' +
      ' vec4 cor = texture2D(textura, vUv);' +
      ' float lateral = smoothstep(0.12, 0.97, n.z);' +
      ' float brilho = pow(1.0 - max(n.z, 0.0), 3.0);' +
      ' float sombreamento = (0.43 + difusa * 0.72) * (0.67 + 0.33 * lateral);' +
      ' if (cristal > 15.5) {' +
      ' vec2 p=vPos.xy-n.xy*(.085+.066*vPos.z);' +
      ' vec2 uv=vec2(.5)+vec2(p.x,-p.y)/.86;' +
      ' float dentro=step(0.0,uv.x)*step(uv.x,1.0)*step(0.0,uv.y)*step(uv.y,1.0);' +
      ' float marca=texture2D(marcaZap,clamp(uv,0.0,1.0)).a*dentro;' +
      ' float halo=exp(-5.5*dot(p,p));' +
      ' vec3 gel=mix(vec3(.018,.26,.145),vec3(.062,.70,.35),difusa);' +
      ' gel+=vec3(.11,.27,.15)*halo + vec3(.20,.46,.28)*brilho + espec*.52;' +
      ' gel=mix(gel,vec3(.84,1.0,.885),marca*.98);' +
      ' gl_FragColor=vec4(mix(gel,cor.rgb,cor.a),alfa*max(cor.a,.91+marca*.09));' +
      ' } else if (cristal > 0.5) {' +
      (materiais ? 'if (cristal < 14.5) {' + materiais.shader + '} else {' : '') +
      // Interseção da projeção ortográfica com uma gema interna de oito
      // faces. O raio refrata levemente pelo plano da face antes do teste.
      ' vec2 raio = vPos.xy - n.xy * (0.14 + 0.08 * vPos.z);' +
      ' vec2 centro = vec2(0.07*sin(fase), 0.035*cos(fase*1.4));' +
      ' vec2 q = raio-centro;' +
      ' float a = 0.35 + 0.36*sin(fase + vPos.z*.4);' +
      ' vec2 p = mat2(cos(a),-sin(a),sin(a),cos(a))*q;' +
      ' float dist = abs(p.x) / .32 + abs(p.y) / .56;' +
      ' float gema = 1.0-smoothstep(.92,1.04,dist);' +
      ' float profundidade = max(0.0,1.0-dist);' +
      ' float pulso = .82 + .18*sin(fase*1.8 + 1.0);' +
      ' float halo = exp(-4.5*dot(q,q)) * pulso;' +
      ' float faceta = .58 + .24*step(0.0,p.x) + .18*step(0.0,p.y);' +
      ' vec3 base = mix(vec3(.045,.048,.135),vec3(.13,.20,.39),difusa);' +
      ' base += vec3(.23,.17,.60)*halo;' +
      ' base += gema * mix(vec3(.29,.36,.98),vec3(.43,1.0,.91), profundidade) * faceta * pulso;' +
      ' base += pow(max(0.0,n.y),3.0)*vec3(.10,.17,.23) + brilho*vec3(.29,.37,.50) + espec*.48;' +
      ' float ranhura = min(min(vUv.x,1.0-vUv.x),min(vUv.y,1.0-vUv.y));' +
      ' base += vec3(.10,.17,.25)*(1.0-smoothstep(.035,.14,ranhura));' +
      ' gl_FragColor = vec4(mix(base,cor.rgb,cor.a),alfa);' +
      (materiais ? '}' : '') +
      ' } else { gl_FragColor = vec4(cor.rgb * sombreamento + espec * 0.62 + brilho * vec3(.09,.07,.16), cor.a * alfa); } }';
    function compilar(tipo, fonte) {
      var sh = gl.createShader(tipo);
      gl.shaderSource(sh, fonte); gl.compileShader(sh);
      return sh;
    }
    var prog = gl.createProgram();
    gl.attachShader(prog, compilar(gl.VERTEX_SHADER, vs));
    gl.attachShader(prog, compilar(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { glCache.set(canvas, null); return null; }
    var estado = {
      gl: gl, prog: prog, texturas: new Map(), buffers: {},
      loc: {
        pos: gl.getAttribLocation(prog, 'pos'),
        normal: gl.getAttribLocation(prog, 'normal'),
        uv: gl.getAttribLocation(prog, 'uv'),
        proj: gl.getUniformLocation(prog, 'proj'),
        rot: gl.getUniformLocation(prog, 'rot'),
        centro: gl.getUniformLocation(prog, 'centro'),
        escala: gl.getUniformLocation(prog, 'escala'),
        textura: gl.getUniformLocation(prog, 'textura'),
        marcaZap: gl.getUniformLocation(prog, 'marcaZap'),
        alfa: gl.getUniformLocation(prog, 'alfa'),
        cristal: gl.getUniformLocation(prog, 'cristal'),
        fase: gl.getUniformLocation(prog, 'fase'),
        casco: gl.getUniformLocation(prog, 'casco'),
        energia: gl.getUniformLocation(prog, 'energia')
      }
    };
    glCache.set(canvas, estado);
    return estado;
  }

  function bufferFace(estado, sides, face) {
    var chave = sides + ':' + face.valor;
    if (estado.buffers[chave]) return estado.buffers[chave];
    var gl = estado.gl;
    var axes = orientacaoAlvo(sides, face.valor), u = axes[0], w = axes[1];
    var dados = [], verts = face.verts;
    var raio = Math.max.apply(null, verts.map(function (v) { return Math.hypot.apply(null, sub(v, face.centro)); }));
    function vertice(v, borda) {
      var rel = sub(v, face.centro);
      var normal = borda ? norm(v) : face.normal;
      dados.push(v[0], v[1], v[2], normal[0], normal[1], normal[2],
        0.5 + dot(rel, u) / raio * 0.46, 0.5 - dot(rel, w) / raio * 0.46);
    }
    // Faixa estreita com normais interpoladas cria um reflexo contínuo nas arestas.
    var inner = verts.map(function (v) {
      return v.map(function (p, j) { return .935 * p + .065 * face.centro[j]; });
    });
    for (var i = 0; i < verts.length; i++) {
      var k = (i + 1) % verts.length;
      vertice(face.centro); vertice(inner[i]); vertice(inner[k]);
      vertice(inner[i]); vertice(verts[i], true); vertice(verts[k], true);
      vertice(inner[i]); vertice(verts[k], true); vertice(inner[k]);
    }
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dados), gl.STATIC_DRAW);
    var saida = { buf: buf, qtd: dados.length / 8 };
    estado.buffers[chave] = saida;
    return saida;
  }
  function rotuloVertice4(v,coberto){
    if(coberto)return '?';
    return String(geometria(4).faces.find(function(face){return face.verts.indexOf(v)<0;}).valor);
  }
  function marcas4(face,coberto){
    var axes=orientacaoAlvo(4,face.valor), vs=face.verts;
    var raio=Math.max.apply(null,vs.map(function(v){return Math.hypot.apply(null,sub(v,face.centro));}));
    return vs.map(function(v){
      var rel=sub(v,face.centro);
      return {x:117.76*dot(rel,axes[0])/raio,y:-117.76*dot(rel,axes[1])/raio,label:rotuloVertice4(v,coberto)};
    });
  }
  function prepararMarcaZap(estado){
    if(estado.marcaZap)return;
    var gl=estado.gl,c=document.createElement('canvas');c.width=c.height=128;
    if(materiais&&materiais.desenharMarcaZap)materiais.desenharMarcaZap(c.getContext('2d'),64,64,118);
    estado.marcaZap=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,estado.marcaZap);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);
  }
  function texturaGL(estado, skin, rotulo, sides, vertices4) {
    var chave = skin.id + ':' + sides + ':' + rotulo;
    var texturas = estado.texturas, gl = estado.gl;
    if (texturas.has(chave)) {
      var atual = texturas.get(chave);
      texturas.delete(chave); texturas.set(chave, atual);
      return atual;
    }
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texturaFace(skin, rotulo, sides, vertices4));
    gl.generateMipmap(gl.TEXTURE_2D);
    texturas.set(chave, tex);
    if (texturas.size > 96) {
      var antiga = texturas.keys().next().value;
      gl.deleteTexture(texturas.get(antiga)); texturas.delete(antiga);
    }
    return tex;
  }

  /* Renderiza corpos {x,y,r,sides,valor,rotulo,skinId,rotX,rotY,angulo,
   * alturaVisual,dropped,previa,coberto} num canvas WebGL W×H (CSS px).
   * Devolve false se WebGL indisponível (chamador usa o desenho 2D). */
  function faceAlvo(corpo) {
    if (corpo.sides !== 10) return corpo.valor || corpo.sides;
    if (corpo.parte === 'dezenas') return Math.floor(corpo.valor / 10) % 10;
    return (corpo.valor || 0) % 10;
  }
  function textoFace(corpo, face) {
    if (corpo.coberto) return '?';
    if (corpo.previa && corpo.skinId==='zap') return '';
    // A amostra não deve sugerir um resultado em nenhuma face.
    if (corpo.previa) return face.valor === faceAlvo(corpo) ? corpo.rotulo : '·';
    if (corpo.parte === 'dezenas') return String(face.valor) + '0';
    if (corpo.sides === 10 && !corpo.parte && !face.valor) return '10';
    return String(face.valor);
  }
  function rotacao(corpo) {
    if (corpo.fisicaMatriz) return corpo.fisicaMatriz;
    var alvo = orientacaoAlvo(corpo.sides, faceAlvo(corpo));
    var giro = matrizEuler(corpo.rotX || 0, corpo.rotY || 0, corpo.angulo || 0);
    var tilt = corpo.previa ? .23 : 0;
    return multiplicarMatriz(matrizEuler(tilt, -tilt * .72, 0), multiplicarMatriz(giro, alvo));
  }
  function render(canvas, corpos, W, H, skinsPorId, segundos, emMovimento) {
    var estado = contextoGL(canvas);
    if (!estado) return false;
    var gl = estado.gl;
    if (gl.isContextLost() || !W || !H) return false;
    var dpr = Math.min(global.devicePixelRatio || 1, emMovimento ? 1 : 2);
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(estado.prog);
    /* Vista ortográfica perpendicular; Z só ordena profundidade. */
    var proj = new Float32Array([
      2 / W, 0, 0, 0,
      0, -2 / H, 0, 0,
      0, 0, -0.5 / Math.max(W,H), 0,
      -1, 1, 0, 1
    ]);
    gl.uniformMatrix4fv(estado.loc.proj, false, proj);
    // Skip off-canvas meshes and faces looking away from the overhead camera.
    // Fewer texture changes also keeps the first bounce visible on phones.
    gl.activeTexture(gl.TEXTURE1);
    prepararMarcaZap(estado);gl.bindTexture(gl.TEXTURE_2D,estado.marcaZap);gl.uniform1i(estado.loc.marcaZap,1);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(estado.loc.textura,0);
    gl.uniform1f(estado.loc.fase,Number.isFinite(segundos)?segundos*4.4:0);
    var ordenados = corpos.filter(function(c){return c.r>0&&c.x+c.r>0&&c.y+c.r>0&&c.x-c.r<W&&c.y-c.r<H;})
      .sort(function (a, b) { return a.y - b.y; });
    ordenados.forEach(function (corpo) {
      var skin = skinsPorId(corpo.skinId);
      var material = materiais ? materiais.tipo(skin) : (skin.cristal ? 1 : 0);
      gl.uniform1f(estado.loc.cristal, corpo.coberto ? 0 : material);
      if (material && !corpo.coberto) {
        gl.uniform3fv(estado.loc.casco, hex(skin.sombra, [.08,.06,.19]));
        gl.uniform3fv(estado.loc.energia, hex(skin.energia, [.42,.92,.88]));
      }
      var rot = rotacao(corpo);
      /* linhas -> colunas p/ uniformMatrix3fv */
      var rotGL = new Float32Array([
        rot[0][0], rot[1][0], rot[2][0],
        rot[0][1], rot[1][1], rot[2][1],
        rot[0][2], rot[1][2], rot[2][2]
      ]);
      gl.uniformMatrix3fv(estado.loc.rot, false, rotGL);
      var real = corpo.fisicaMatriz;
      var escala = corpo.r * (real ? 1 : 1 + (corpo.alturaVisual || 0) * 0.18);
      gl.uniform3f(estado.loc.centro, corpo.x, corpo.y, real ? corpo.fisicaAltura : 0);
      gl.uniform1f(estado.loc.escala, escala);
      gl.uniform1f(estado.loc.alfa, corpo.dropped ? 0.38 : 1);
      var geo = geometria(corpo.sides);
      geo.faces.forEach(function (face) {
        var n=face.normal, z=rot[2];
        if(z[0]*n[0]+z[1]*n[1]+z[2]*n[2]<=.0001)return;
        var rotulo = textoFace(corpo, face);
        // O dado cego continua com o material antigo e todas as faces '?';
        // não mostra nenhuma pista visual ligada ao núcleo ou ao resultado.
        var pele = corpo.coberto && material ? skinsPorId('frontiers') : skin;
        var tetra=real&&corpo.sides===4&&!corpo.previa;
        gl.bindTexture(gl.TEXTURE_2D,texturaGL(estado,pele,tetra?'apex-'+face.valor+(corpo.coberto?'?':''):rotulo,
          corpo.sides,tetra?marcas4(face,corpo.coberto):null));
        var dados = bufferFace(estado, corpo.sides, face);
        gl.bindBuffer(gl.ARRAY_BUFFER, dados.buf);
        gl.enableVertexAttribArray(estado.loc.pos);
        gl.enableVertexAttribArray(estado.loc.normal);
        gl.enableVertexAttribArray(estado.loc.uv);
        gl.vertexAttribPointer(estado.loc.pos, 3, gl.FLOAT, false, 32, 0);
        gl.vertexAttribPointer(estado.loc.normal, 3, gl.FLOAT, false, 32, 12);
        gl.vertexAttribPointer(estado.loc.uv, 2, gl.FLOAT, false, 32, 24);
        gl.drawArrays(gl.TRIANGLES, 0, dados.qtd);
      });
    });
    return true;
  }

  var api = {
    geometria: geometria, rotacao: rotacao, textoFace: textoFace, rotuloVertice4: rotuloVertice4, faceAlvo: faceAlvo,
    orientacaoAlvo: orientacaoAlvo,
    matrizEuler: matrizEuler,
    multiplicarMatriz: multiplicarMatriz,
    aplicarMatriz: aplicarMatriz,
    render: render,
    disponivel: function (canvas) { return !!contextoGL(canvas); }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.FrontiersDados3D = api;
})(typeof window !== 'undefined' ? window : globalThis);
