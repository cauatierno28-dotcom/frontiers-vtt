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
      v = [[0, 1.25, 0], [0, -1.25, 0]];
      for (i = 0; i < 5; i++) {
        var a1 = i / 5 * Math.PI * 2;
        v.push([Math.cos(a1), 0.32, Math.sin(a1)]);
      }
      for (i = 0; i < 5; i++) {
        var a2 = (i + 0.5) / 5 * Math.PI * 2;
        v.push([Math.cos(a2), -0.32, Math.sin(a2)]);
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
    var z = face.normal;
    var candidatos = face.verts.slice();
    face.verts.forEach(function (v, i) {
      var prox = face.verts[(i + 1) % face.verts.length];
      candidatos.push([(v[0] + prox[0]) / 2, (v[1] + prox[1]) / 2, (v[2] + prox[2]) / 2]);
    });
    var topo = candidatos.reduce(function (melhor, v) {
      var dv = dot(v, [0, 1, 0]), dm = dot(melhor, [0, 1, 0]);
      if (dv > dm + 0.001) return v;
      if (Math.abs(dv - dm) <= 0.001 &&
          Math.hypot(v[0], v[1], v[2]) < Math.hypot(melhor[0], melhor[1], melhor[2])) return v;
      return melhor;
    }, candidatos[0]);
    var y = norm(sub(topo, face.centro).map(function (c, i) { return c - z[i] * dot(sub(topo, face.centro), z); }));
    if (!isFinite(y[0]) || Math.hypot(y[0], y[1], y[2]) < 0.1) {
      y = norm(cross(z, [1, 0, 0]));
    }
    var x = cross(y, z);
    return [x, y, z]; // linhas: R * normal = (0,0,1), R * topo = (0,1,0)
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

  /* ---------- textura da face (skin + número), gerada por código ---------- */
  function texturaFace(skin, rotulo) {
    var c = document.createElement('canvas');
    c.width = c.height = 256;
    var ctx = c.getContext('2d');
    var grad = ctx.createRadialGradient(96, 84, 20, 128, 128, 190);
    grad.addColorStop(0, skin.luz); grad.addColorStop(0.55, skin.base); grad.addColorStop(1, skin.sombra);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 256, 256);
    var semente = 1234567;
    function rnd() { semente = (semente * 48271) % 2147483647; return semente / 2147483647; }
    if (skin.padrao === 'estrelas') {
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
    /* número gravado com sombra */
    var texto = String(rotulo);
    var tamanho = texto.length >= 3 ? 96 : texto.length === 2 ? 128 : 156;
    ctx.font = '900 ' + tamanho + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText(texto, 128, 134);
    ctx.fillStyle = skin.numero;
    ctx.fillText(texto, 128, 128);
    /* sublinhado do 6/9 pra não confundir */
    if (texto === '6' || texto === '9' || texto === '60' || texto === '90') {
      ctx.fillRect(88, 196, 80, 8);
    }
    return c;
  }

  /* ---------- WebGL ---------- */
  var glCache = new WeakMap();
  function contextoGL(canvas) {
    if (glCache.has(canvas)) return glCache.get(canvas);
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
      ' vPos = p; gl_Position = proj * vec4(centro + p * escala, 1.0); }';
    var fs = 'precision mediump float;' +
      'uniform sampler2D textura; uniform float alfa;' +
      'varying vec3 vNormal; varying vec2 vUv; varying vec3 vPos;' +
      'void main(){ vec3 n = normalize(vNormal);' +
      ' vec3 luz = normalize(vec3(-0.45, 0.75, 0.85));' +
      ' float difusa = max(dot(n, luz), 0.0);' +
      ' vec3 vista = vec3(0.0, 0.0, 1.0);' +
      ' vec3 meio = normalize(luz + vista);' +
      ' float espec = pow(max(dot(n, meio), 0.0), 42.0) * 0.55;' +
      ' vec4 cor = texture2D(textura, vUv);' +
      ' float sombreamento = 0.34 + difusa * 0.78;' +
      ' gl_FragColor = vec4(cor.rgb * sombreamento + espec, cor.a * alfa); }';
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
      gl: gl, prog: prog, texturas: {}, buffers: {},
      loc: {
        pos: gl.getAttribLocation(prog, 'pos'),
        normal: gl.getAttribLocation(prog, 'normal'),
        uv: gl.getAttribLocation(prog, 'uv'),
        proj: gl.getUniformLocation(prog, 'proj'),
        rot: gl.getUniformLocation(prog, 'rot'),
        centro: gl.getUniformLocation(prog, 'centro'),
        escala: gl.getUniformLocation(prog, 'escala'),
        textura: gl.getUniformLocation(prog, 'textura'),
        alfa: gl.getUniformLocation(prog, 'alfa')
      }
    };
    glCache.set(canvas, estado);
    return estado;
  }

  function bufferFace(estado, sides, face) {
    var chave = sides + ':' + face.valor;
    if (estado.buffers[chave]) return estado.buffers[chave];
    var gl = estado.gl;
    var u = norm(sub(face.verts[0], face.centro));
    var w = cross(face.normal, u);
    var dados = [];
    function vertice(v) {
      var rel = sub(v, face.centro);
      var raio = Math.max.apply(null, face.verts.map(function (x) {
        return Math.hypot(dot(sub(x, face.centro), u), dot(sub(x, face.centro), w));
      })) || 1;
      dados.push(v[0], v[1], v[2], face.normal[0], face.normal[1], face.normal[2],
        0.5 + dot(rel, u) / raio * 0.46, 0.5 + dot(rel, w) / raio * 0.46);
    }
    for (var i = 1; i + 1 < face.verts.length; i++) {
      vertice(face.verts[0]); vertice(face.verts[i]); vertice(face.verts[i + 1]);
    }
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dados), gl.STATIC_DRAW);
    var saida = { buf: buf, qtd: dados.length / 8 };
    estado.buffers[chave] = saida;
    return saida;
  }
  function texturaGL(estado, skin, rotulo) {
    var chave = skin.id + ':' + rotulo;
    if (estado.texturas[chave]) return estado.texturas[chave];
    var gl = estado.gl;
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texturaFace(skin, rotulo));
    estado.texturas[chave] = tex;
    return tex;
  }

  /* Renderiza corpos {x,y,r,sides,valor,rotulo,skinId,rotX,rotY,angulo,
   * alturaVisual,dropped,previa,coberto} num canvas WebGL W×H (CSS px).
   * Devolve false se WebGL indisponível (chamador usa o desenho 2D). */
  function render(canvas, corpos, W, H, skinsPorId) {
    var estado = contextoGL(canvas);
    if (!estado) return false;
    var gl = estado.gl;
    var dpr = Math.min(global.devicePixelRatio || 1, 2);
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
    /* projeção ortográfica com leve perspectiva pelo z no shader via escala */
    var proj = new Float32Array([
      2 / W, 0, 0, 0,
      0, -2 / H, 0, 0,
      0, 0, -0.01, 0,
      -1, 1, 0, 1
    ]);
    gl.uniformMatrix4fv(estado.loc.proj, false, proj);
    var ordenados = corpos.slice().sort(function (a, b) { return a.y - b.y; });
    ordenados.forEach(function (corpo) {
      var skin = skinsPorId(corpo.skinId);
      var valorFace = corpo.faceValor != null ? corpo.faceValor
        : corpo.valor != null ? corpo.valor : corpo.sides;
      if (corpo.sides === 10 && corpo.rotulo != null && /^\d+$/.test(corpo.rotulo)) {
        valorFace = Math.floor(parseInt(corpo.rotulo, 10) / (corpo.rotulo.length > 1 ? 10 : 1)) % 10;
        if (corpo.rotulo.length === 1) valorFace = parseInt(corpo.rotulo, 10) % 10;
      }
      var alvo = orientacaoAlvo(corpo.sides, valorFace);
      var giro = matrizEuler(corpo.rotX || 0, corpo.rotY || 0, corpo.angulo || 0);
      /* câmera inclinada: face oficial dominante + laterais visíveis */
      var vista = matrizEuler(-0.46, 0.38, 0);
      var rot = multiplicarMatriz(vista, multiplicarMatriz(giro, alvo));
      /* linhas -> colunas p/ uniformMatrix3fv */
      var rotGL = new Float32Array([
        rot[0][0], rot[1][0], rot[2][0],
        rot[0][1], rot[1][1], rot[2][1],
        rot[0][2], rot[1][2], rot[2][2]
      ]);
      gl.uniformMatrix3fv(estado.loc.rot, false, rotGL);
      var escala = corpo.r * (1 + (corpo.alturaVisual || 0) * 0.18);
      gl.uniform3f(estado.loc.centro, corpo.x, corpo.y, 0);
      gl.uniform1f(estado.loc.escala, escala);
      gl.uniform1f(estado.loc.alfa, corpo.dropped ? 0.38 : 1);
      var geo = geometria(corpo.sides);
      geo.faces.forEach(function (face) {
        var rotulo = corpo.coberto ? '?'
          : corpo.previa ? (face.valor === valorFace ? corpo.rotulo : String(face.valor))
          : corpo.sides === 10 && corpo.rotulo && corpo.rotulo.length > 1 && face.valor === valorFace
            ? corpo.rotulo
            : String(face.valor);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texturaGL(estado, skin, rotulo));
        gl.uniform1i(estado.loc.textura, 0);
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
    geometria: geometria,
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
