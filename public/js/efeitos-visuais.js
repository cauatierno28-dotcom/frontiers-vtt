/* Frontiers VTT: efeitos vetoriais autorais, em coordenadas locais ao mapa.
   A composição não depende de imagens, WebGL, fontes ou serviços externos. */
(function (global) {
  'use strict';
  var TAU = Math.PI * 2;
  // matiz, saturação, tempo (ms). Todas as seis variantes usam a mesma coreografia.
  var themes = {
    fogo: [20, 96, 1280], gelo: [194, 89, 1320], raio: [47, 98, 820],
    cura: [145, 72, 1500], escudo: [218, 85, 1250], veneno: [87, 77, 1500],
    explosao: [33, 99, 1120], portal: [271, 87, 1530], flechas: [34, 70, 1120],
    sombra: [258, 61, 1440], luz: [49, 94, 1350], terra: [28, 59, 1450],
    visao: [154, 82, 1700], sonar: [186, 86, 1640], rastros: [42, 67, 1710],
    pressentir: [278, 79, 1620], teleporte: [259, 89, 1510], correntes: [209, 71, 1460],
    nevoeiro: [198, 43, 1930], corte: [26, 84, 990], agua: [185, 84, 1390],
    vendaval: [167, 59, 1690], gravidade: [273, 81, 1610], selo: [42, 78, 1680],
    fuligem: [32, 42, 1450], sinos: [45, 75, 1750], fitas: [330, 65, 1510], vidro: [185, 54, 1410], flora: [108, 57, 1670], engrenagem: [33, 60, 1580], origami: [42, 59, 1500], plasma: [304, 93, 1410]
  };

  var clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };
  var smooth = function (v) { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
  var out = function (v) { return 1 - Math.pow(1 - clamp(v, 0, 1), 3); };
  var pulse = function (t, up, down) { return smooth(t / up) * (1 - smooth((t - up) / down)); };
  var lerp = function (a, b, f) { return a + (b - a) * f; };
  function random(seed, channel) {
    var n = Math.sin(seed * 139.185 + (channel + 1) * 723.07) * 43758.5453123;
    return n - Math.floor(n);
  }

  function duration(family, motion) {
    return motion ? 625 : (Object.prototype.hasOwnProperty.call(themes, family) ? themes[family] : themes.fogo)[2];
  }

  function path(ctx, points, closed) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (var i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    if (closed) ctx.closePath();
  }

  function circle(ctx, x, y, r, fill) {
    if (!(r > 0)) return;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    if (fill) ctx.fill(); else ctx.stroke();
  }

  function ring(ctx, x, y, r, flatten, start, end) {
    if (!(r > 0)) return;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * flatten, 0, start, end);
    ctx.stroke();
  }

  function rgba(hue, sat, light, alpha) {
    return 'hsla(' + hue + ',' + sat + '%,' + light + '%,' + clamp(alpha, 0, 1) + ')';
  }

  function palette(theme, variant) {
    var h = theme[0] + clamp(Number(variant) || 0, -45, 54) * .26;
    var s = theme[1];
    return {
      edge: function (a) { return rgba(h, s, 52, a); },
      hot: function (a) { return rgba(h + 7, s, 81, a); },
      white: function (a) { return rgba(h + 8, Math.min(90, s), 94, a); },
      deep: function (a) { return rgba(h - 13, Math.max(18, s - 24), 17, a); },
      mist: function (a) { return rgba(h - 12, Math.max(22, s - 20), 33, a); }
    };
  }

  function bloom(ctx, x, y, r, pal, strength) {
    if (strength < .006 || r < .01) return;
    var gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, pal.white(strength * .88));
    gradient.addColorStop(.14, pal.hot(strength * .69));
    gradient.addColorStop(.42, pal.edge(strength * .43));
    gradient.addColorStop(1, pal.edge(0));
    ctx.fillStyle = gradient;
    circle(ctx, x, y, r, true);
  }

  function ground(ctx, radius, strength, pal, shape) {
    var f = shape || .36;
    ctx.save();
    ctx.scale(1, f);
    bloom(ctx, 0, .18, radius, pal, strength * .48);
    ctx.restore();
    ctx.strokeStyle = pal.deep(strength * .62);
    ctx.lineWidth = .038;
    ring(ctx, 0, .09, radius, f, 0, TAU);
    ctx.strokeStyle = pal.hot(strength * .75);
    ctx.lineWidth = .015;
    ring(ctx, 0, .09, radius, f, 0, TAU);
  }

  function streak(ctx, x, y, dx, dy, pal, a, width) {
    if (a < .012) return;
    ctx.lineWidth = width;
    ctx.strokeStyle = pal.edge(a * .67);
    path(ctx, [[x - dx, y - dy], [x, y]], false);
    ctx.stroke();
    ctx.fillStyle = pal.white(a);
    circle(ctx, x, y, width * .85, true);
  }

  function cross(ctx, x, y, length, pal, a) {
    ctx.lineWidth = .024;
    ctx.strokeStyle = pal.white(a);
    path(ctx, [[x - length, y], [x + length, y]], false); ctx.stroke();
    path(ctx, [[x, y - length], [x, y + length]], false); ctx.stroke();
  }

  function rune(ctx, radius, t, pal, strength, count) {
    ctx.strokeStyle = pal.edge(strength * .65);
    ctx.lineWidth = .018;
    ring(ctx, 0, 0, radius, .48, 0, TAU);
    ctx.strokeStyle = pal.hot(strength);
    ctx.lineWidth = .018;
    for (var i = 0; i < count; i++) {
      var at = i * TAU / count + t * .7;
      ring(ctx, 0, 0, radius * .84, .48, at, at + .28);
      var x = Math.cos(at) * radius, y = Math.sin(at) * radius * .48;
      var ix = Math.cos(at + .3) * radius * .87, iy = Math.sin(at + .3) * radius * .42;
      path(ctx, [[x, y], [ix, iy]], false); ctx.stroke();
    }
  }

  function fire(ctx, t, seed, pal, n) {
    var impact = pulse(t, .13, .43), heat = pulse(t, .25, .65);
    ground(ctx, .27 + out(t) * .88, impact, pal);
    bloom(ctx, 0, -.24, .95 + t * .30, pal, heat * .74);
    // Several individually shaped tongues, a warm core, then rising embers.
    for (var i = 0; i < Math.min(n, 7); i++) {
      var x = (random(seed, i) - .5) * .90;
      var height = (.60 + random(seed, 9 + i) * .76) * (.58 + impact * .65);
      var w = (.12 + random(seed, 23 + i) * .13);
      var lean = Math.sin(t * 11 + i * 1.4) * .22;
      var body = ctx.createLinearGradient(x, .15, x + lean, -height);
      body.addColorStop(0, pal.white(heat * .83));
      body.addColorStop(.35, pal.hot(heat * .72));
      body.addColorStop(.76, pal.edge(heat * .55));
      body.addColorStop(1, pal.deep(0));
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(x - w, .15);
      ctx.bezierCurveTo(x - w * 2.0, -height * .37, x + lean + w * .15, -height * .66, x + lean, -height);
      ctx.bezierCurveTo(x + lean + w * .34, -height * .53, x + w * 1.72, -height * .33, x + w, .15);
      ctx.closePath(); ctx.fill();
    }
    for (var j = 0; j < n; j++) {
      var delay = random(seed, j + 40) * .3;
      var u = clamp((t - delay) / (1 - delay), 0, 1);
      var px = (random(seed, 100 + j) - .5) * (.42 + u * 1.62) + Math.sin(j + u * 4) * u * .17;
      var py = .1 - u * (1 + random(seed, j + 80) * 1.24);
      streak(ctx, px, py, px * .105, -.11 - u * .13, pal, pulse(u, .13, .85), .012 + random(seed, j + 121) * .023);
    }
  }

  function explosion(ctx, t, seed, pal, n) {
    var shock = out(t), first = pulse(t, .07, .36), dust = pulse(t, .23, .74);
    ground(ctx, .20 + shock * 1.55, pulse(t, .11, .67), pal, .49);
    bloom(ctx, 0, -.10, .76 + shock * .60, pal, first * .95);
    for (var i = 0; i < Math.min(n, 12); i++) {
      var a = random(seed, i) * TAU, g = .32 + random(seed, 20 + i) * .81;
      var x = Math.cos(a) * g * shock, y = Math.sin(a) * g * shock * .59 - .19;
      var r = .21 + shock * (.21 + random(seed, 40 + i) * .12);
      ctx.fillStyle = pal.deep(dust * .22);
      circle(ctx, x, y, r, true);
      ctx.fillStyle = pal.edge(first * .17);
      circle(ctx, x * .79, y - .08, r * .71, true);
    }
    for (var j = 0; j < n; j++) {
      var angle = random(seed, 200 + j) * TAU;
      var d = shock * (.6 + random(seed, 300 + j) * 1.08);
      var dx = Math.cos(angle) * d, dy = Math.sin(angle) * d * .84;
      streak(ctx, dx, dy, dx * (.42 - t * .24), dy * (.42 - t * .24), pal, pulse(t, .09, .73), .017);
    }
  }

  function facets(ctx, t, seed, pal, n, isEarth) {
    var strength = pulse(t, .12, .77);
    var beat = out(t * 1.6);
    ground(ctx, .40 + beat * (isEarth ? .86 : .67), strength, pal, .38);
    bloom(ctx, 0, .04, .82, pal, strength * (isEarth ? .29 : .43));
    for (var i = 0; i < Math.min(n, isEarth ? 12 : 15); i++) {
      var delay = random(seed, i + 19) * .19;
      var u = clamp((t - delay) / (1 - delay), 0, 1);
      var phi = TAU * i / Math.min(n, isEarth ? 12 : 15) + random(seed, i) * .34;
      var start = .23 + random(seed, i + 41) * .61;
      var r = start + out(u) * (isEarth ? .48 : .17);
      var x = Math.cos(phi) * r, y = Math.sin(phi) * r * .39 + .08;
      var height = (.26 + random(seed, i + 67) * .83) * pulse(u, isEarth ? .19 : .24, isEarth ? .53 : .72);
      var w = (.07 + random(seed, i + 83) * .12) * (isEarth ? 1.56 : .80);
      var skew = (random(seed, i + 105) - .5) * height * .83;
      if (height < .013) continue;
      var tip = [x + skew, y - height], left = [x - w, y + w * .11], right = [x + w, y + w * .1];
      var ridge = [x + skew * .24, y + w * .36];
      path(ctx, [left, tip, right, ridge], true);
      ctx.fillStyle = pal.deep(strength * .88); ctx.fill();
      path(ctx, [left, tip, ridge], true);
      ctx.fillStyle = pal.edge(strength * .88); ctx.fill();
      path(ctx, [tip, ridge, [x + skew * .42 - w * .3, y - height * .64]], true);
      ctx.fillStyle = pal.hot(strength * (isEarth ? .53 : .88)); ctx.fill();
      ctx.strokeStyle = pal.white(strength * (isEarth ? .21 : .65));
      ctx.lineWidth = .013;
      path(ctx, [left, tip, right], false); ctx.stroke();
    }
    for (var j = 0; j < n; j++) {
      var a = random(seed, j + 148) * TAU, d = beat * (.45 + random(seed, j + 177) * .95);
      var dx = Math.cos(a) * d, dy = Math.sin(a) * d * .46;
      var leaf = dx * .082, tail = dy * .11 - .05;
      streak(ctx, dx, dy - (.04 + .27 * Math.sin(t * Math.PI)) * random(seed, j + 203), leaf, tail, pal, strength * .56, .015);
    }
  }

  function bolt(ctx, start, end, seed, t, pal, strength, thick) {
    if (strength < .012) return;
    var points = [start], dx = end[0] - start[0], dy = end[1] - start[1];
    var phase = Math.floor(t * 6);
    for (var i = 1; i < 7; i++) {
      var jitter = (random(seed + phase * .37, i) - .5) * .28 * Math.sin(i * Math.PI / 7);
      points.push([start[0] + dx * i / 7 + jitter * dy, start[1] + dy * i / 7 - jitter * dx]);
    }
    points.push(end);
    path(ctx, points, false);
    ctx.strokeStyle = pal.edge(strength * .22); ctx.lineWidth = thick * 3.7; ctx.stroke();
    ctx.strokeStyle = pal.hot(strength * .73); ctx.lineWidth = thick * 1.8; ctx.stroke();
    ctx.strokeStyle = pal.white(strength); ctx.lineWidth = thick * .73; ctx.stroke();
  }

  function lightning(ctx, t, seed, pal, n) {
    var charge = pulse(t, .065, .64), strike = pulse(t, .10, .44);
    ground(ctx, .37 + out(t) * .94, charge, pal);
    bloom(ctx, 0, -.02, 1.02, pal, strike * .56);
    bolt(ctx, [-.34, -2.11], [0, .01], seed, t, pal, strike, .052);
    bolt(ctx, [.52, -1.64], [-.10, -.31], seed + 32, t, pal, strike * .61, .028);
    bolt(ctx, [-.73, -.95], [.11, -.55], seed + 58, t, pal, strike * .54, .019);
    for (var i = 0; i < Math.min(n, 13); i++) {
      var a = random(seed, i + 60) * TAU, r = out(t) * (.43 + random(seed, i + 82) * .95);
      var x = Math.cos(a) * r, y = Math.sin(a) * r * .58;
      streak(ctx, x, y, x * .23, y * .25 - .04, pal, charge * .81, .019);
    }
  }

  function heal(ctx, t, seed, pal, n) {
    var glow = pulse(t, .20, .73), lift = out(t);
    rune(ctx, lerp(.49, .92, lift), t, pal, glow, 8);
    bloom(ctx, 0, -.38, .84, pal, glow * .37);
    cross(ctx, 0, -.68, .21 + lift * .12, pal, glow * .95);
    for (var i = 0; i < n; i++) {
      var u = (t * 1.24 + random(seed, i)) % 1;
      var a = random(seed, 47 + i) * TAU + u * 1.6;
      var r = .48 + random(seed, 79 + i) * .37;
      var x = Math.cos(a) * r * (1 - u * .37);
      var y = Math.sin(a) * r * .39 - u * 1.17;
      var life = pulse(u, .19, .75) * glow;
      if (i % 5 === 0) cross(ctx, x, y, .038 + life * .045, pal, life);
      else streak(ctx, x, y, -.067 * Math.sin(a), -.115, pal, life, .018);
    }
  }

  function shield(ctx, t, seed, pal, n) {
    var strength = pulse(t, .16, .73), grow = .48 + out(t * 2.5) * .43;
    var outer = [];
    for (var k = 0; k < 6; k++) {
      var a = -Math.PI / 2 + k * TAU / 6;
      outer.push([Math.cos(a) * grow, -.11 + Math.sin(a) * grow * .92]);
    }
    var pane = ctx.createLinearGradient(0, -.95, 0, .79);
    pane.addColorStop(0, pal.white(strength * .16));
    pane.addColorStop(.53, pal.edge(strength * .13));
    pane.addColorStop(1, pal.deep(strength * .42));
    path(ctx, outer, true); ctx.fillStyle = pane; ctx.fill();
    ctx.strokeStyle = pal.edge(strength * .33); ctx.lineWidth = .076; ctx.stroke();
    ctx.strokeStyle = pal.hot(strength); ctx.lineWidth = .022; ctx.stroke();
    for (var i = 0; i < 6; i++) {
      var p = outer[i], o = outer[(i + 1) % 6];
      var f = (t + i / 6) % 1;
      var x = lerp(p[0], o[0], f), y = lerp(p[1], o[1], f);
      cross(ctx, x, y, .045, pal, strength * .63);
    }
    ring(ctx, 0, .15, grow * 1.17, .44, 0, TAU);
    for (var j = 0; j < Math.min(n, 14); j++) {
      var ang = random(seed, 23 + j) * TAU + t * .65;
      var r = grow * (.95 + random(seed, 49 + j) * .39);
      streak(ctx, Math.cos(ang) * r, Math.sin(ang) * r * .49, -.065 * Math.sin(ang), .036 * Math.cos(ang), pal, strength * .40, .013);
    }
  }

  function poison(ctx, t, seed, pal, n) {
    var strength = pulse(t, .22, .73), spread = .61 + out(t) * .46;
    ground(ctx, spread, strength * .68, pal, .46);
    for (var i = 0; i < Math.min(n, 12); i++) {
      var u = (t + random(seed, i)) % 1;
      var x = (random(seed, i + 23) - .5) * spread * 1.78 + Math.cos(u * 4 + i) * u * .15;
      var y = .11 - u * (.55 + random(seed, i + 46) * .79);
      var radius = .12 + u * .32;
      ctx.fillStyle = pal.deep(pulse(u, .22, .66) * strength * .24);
      circle(ctx, x, y, radius, true);
      bloom(ctx, x - .07, y - .08, radius * 1.23, pal, pulse(u, .23, .67) * strength * .38);
      ctx.strokeStyle = pal.hot(strength * pulse(u, .36, .43) * .49); ctx.lineWidth = .013;
      ring(ctx, x, y, radius * .45, .90, 3.12, 5.12);
    }
    ctx.strokeStyle = pal.edge(strength * .85); ctx.lineWidth = .014;
    ring(ctx, 0, .12, .24 + out(t) * spread, .34, 0, TAU);
  }

  function portal(ctx, t, seed, pal, n, shadow) {
    var strength = pulse(t, shadow ? .25 : .16, .79);
    var grow = (shadow ? 1.18 - out(t) * .47 : .42 + out(t * 2.2) * .48);
    var cy = shadow ? -.02 : -.25, squash = shadow ? .42 : .77;
    ctx.save();
    ctx.translate(0, cy); ctx.scale(1, squash);
    var core = ctx.createRadialGradient(0, 0, 0, 0, 0, grow * 1.15);
    core.addColorStop(0, pal.deep(strength * .95));
    core.addColorStop(.67, pal.deep(strength * .86));
    core.addColorStop(.79, pal.edge(strength * .67));
    core.addColorStop(.91, pal.hot(strength * .27));
    core.addColorStop(1, pal.edge(0));
    ctx.fillStyle = core;
    circle(ctx, 0, 0, grow * 1.15, true);
    for (var i = 0; i < 4; i++) {
      var d = grow * (.77 + i * .10), a = t * (shadow ? -2.7 : 3.4) + i * .93;
      ctx.strokeStyle = i % 2 === 0 ? pal.hot(strength * .81) : pal.edge(strength * .62);
      ctx.lineWidth = i % 2 === 0 ? .025 : .047;
      ring(ctx, 0, 0, d, 1, a, a + (shadow ? 2.85 : 3.84));
    }
    ctx.restore();
    for (var j = 0; j < n; j++) {
      var u = (t * 1.2 + random(seed, j)) % 1, a2 = random(seed, 33 + j) * TAU + t * (shadow ? -4.8 : 4.1);
      var r = shadow ? (1.50 - u * 1.30) : (grow * (.79 + u * .68));
      streak(ctx, Math.cos(a2) * r, cy + Math.sin(a2) * r * squash,
        (shadow ? -.20 : .16) * Math.cos(a2) - .07 * Math.sin(a2),
        (shadow ? -.11 : .13) * Math.sin(a2) + .055 * Math.cos(a2),
        pal, strength * pulse(u, .24, .71), .015 + random(seed, 77 + j) * .011);
    }
  }

  function arrows(ctx, t, seed, pal, n) {
    for (var i = 0; i < Math.min(n, 15); i++) {
      var delay = random(seed, i) * .53;
      var u = (t - delay) / .27;
      if (u < 0 || u > 1.52) continue;
      var x = (random(seed, i + 19) - .5) * 2.1, y = (random(seed, i + 49) - .5) * .88;
      if (u > 1) {
        var impact = pulse(u - 1, .10, .43);
        ctx.strokeStyle = pal.hot(impact * .84); ctx.lineWidth = .018;
        ring(ctx, x, y, .036 + (u - 1) * .29, .57, 0, TAU);
        continue;
      }
      var ax = x + (1 - u) * 1.06, ay = y - (1 - u) * 1.72;
      var alpha = smooth(u * 3.4);
      ctx.strokeStyle = pal.edge(alpha * .35); ctx.lineWidth = .071;
      path(ctx, [[ax + .34, ay - .56], [ax, ay]], false); ctx.stroke();
      ctx.strokeStyle = pal.hot(alpha * .95); ctx.lineWidth = .024;
      path(ctx, [[ax + .23, ay - .38], [ax, ay]], false); ctx.stroke();
      ctx.fillStyle = pal.white(alpha * .94);
      path(ctx, [[ax, ay], [ax + .038, ay - .14], [ax + .11, ay - .10]], true); ctx.fill();
    }
  }

  function holy(ctx, t, seed, pal, n) {
    var strength = pulse(t, .21, .68), r = .27 + out(t) * .73;
    rune(ctx, r, -.63 * t, pal, strength, 10);
    bloom(ctx, 0, -.10, .95, pal, strength * .53);
    var gradient = ctx.createLinearGradient(0, -1.92, 0, .12);
    gradient.addColorStop(0, pal.hot(0)); gradient.addColorStop(.56, pal.edge(strength * .45)); gradient.addColorStop(1, pal.white(strength * .62));
    ctx.fillStyle = gradient;
    path(ctx, [[-.74, -1.7], [.74, -1.7], [.26, .11], [-.26, .11]], true); ctx.fill();
    for (var i = 0; i < n; i++) {
      var u = (t * 1.2 + random(seed, i + 9)) % 1;
      var x = (random(seed, i + 45) - .5) * (1.32 - u * .78), y = .06 - u * 1.79;
      var a = strength * pulse(u, .22, .72);
      if (i % 4 === 0) cross(ctx, x, y, .036 + a * .076, pal, a);
      else streak(ctx, x, y, -x * .1, -.16, pal, a, .013);
    }
  }


  // Sentidos: indicadores narrativos de percepção, não alteram visão real/Fog of War.
  function visao(ctx, t, seed, pal, n) {
    var a = -.74 + Math.sin((t - .24) * 3.9) * .43, spread = .43;
    var depth = .58 + out(t * 1.65) * 1.48, strength = pulse(t, .18, .74);
    var g = ctx.createRadialGradient(0, 0, .08, 0, 0, depth);
    g.addColorStop(0, pal.white(strength * .59));
    g.addColorStop(.24, pal.hot(strength * .28));
    g.addColorStop(.76, pal.edge(strength * .19));
    g.addColorStop(1, pal.edge(strength * .045));
    ctx.beginPath(); ctx.moveTo(0,0);
    ctx.arc(0, 0, depth, a - spread, a + spread); ctx.closePath();
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = pal.hot(strength * .79); ctx.lineWidth = .019; ctx.stroke();
    ctx.strokeStyle = pal.edge(strength * .66); ctx.lineWidth = .013;
    for (var i = 1; i < 4; i++) ring(ctx, 0, 0, depth * i / 4, 1, a - spread, a + spread);
    // Um feixe mais estreito varre o interior, como reflexão numa lente.
    var scan = a + Math.sin(t * 8.8 - .92) * spread * .69;
    ctx.strokeStyle = pal.edge(strength * .22); ctx.lineWidth = .078;
    path(ctx, [[0,0],[Math.cos(scan)*depth,Math.sin(scan)*depth]], false); ctx.stroke();
    ctx.strokeStyle = pal.white(strength * .78); ctx.lineWidth = .013; ctx.stroke();
    var tipX = Math.cos(scan)*depth, tipY = Math.sin(scan)*depth;
    bloom(ctx,tipX,tipY,.22,pal,strength * .50);
    cross(ctx,tipX,tipY,.047,pal,strength*.78);
    bloom(ctx,0,0,.42,pal,strength*.63);
    glowEye(ctx, -.05, .05, .32, strength, pal, .44 + a * .15);
    for (var j = 0; j < Math.min(n, 16); j++) {
      var phi = a + (random(seed, j + 111) - .5) * spread * 2;
      var d = (random(seed, j + 51) * .8 + .12) * depth;
      streak(ctx, Math.cos(phi) * d, Math.sin(phi) * d, Math.cos(phi) * .06,
        Math.sin(phi) * .06, pal, strength * .46, .013);
    }
  }

  function glowEye(ctx, x, y, w, strength, pal, openness) {
    ctx.save(); ctx.translate(x,y);
    var h = w * openness;
    ctx.beginPath(); ctx.moveTo(-w, 0);
    ctx.quadraticCurveTo(0, -h * 2, w, 0);
    ctx.quadraticCurveTo(0, h * 2, -w, 0); ctx.closePath();
    ctx.fillStyle = pal.deep(strength * .84); ctx.fill();
    ctx.strokeStyle = pal.hot(strength * .97); ctx.lineWidth = .023; ctx.stroke();
    ctx.fillStyle = pal.white(strength * .93);
    circle(ctx, 0, 0, Math.min(h * .78, w * .22), true);
    ctx.restore();
  }

  function sonar(ctx, t, seed, pal, n) {
    var strength = pulse(t, .12, .71);
    bloom(ctx, 0, 0, .54, pal, strength * .45);
    ctx.strokeStyle = pal.hot(strength * .82); ctx.lineWidth = .017;
    ring(ctx, 0, 0, .20 + t * .12, 1, 0, TAU);
    for (var i = 0; i < 4; i++) {
      var u = (t - i * .125) / .67;
      if (u <= 0 || u >= 1) continue;
      var r = .15 + out(u * .83) * 1.89;
      var wave = pulse(u, .08, .87) * (1 - i * .09);
      ctx.strokeStyle = pal.edge(wave * .19); ctx.lineWidth = .074;
      ring(ctx, 0, 0, r, .76, 0, TAU);
      ctx.strokeStyle = pal.hot(wave * .91); ctx.lineWidth = .014;
      ring(ctx, 0, 0, r, .76, 0, TAU);
      for (var j = 0; j < Math.min(n / 4, 4); j++) {
        var theta = random(seed, i * 10 + j + 30) * TAU;
        cross(ctx, Math.cos(theta) * r, Math.sin(theta) * r * .76, .025, pal, wave * .49);
      }
    }
  }

  function rastros(ctx, t, seed, pal, n) {
    var trail = pulse(t, .34, .59);
    ctx.save(); ctx.rotate(-.44);
    ctx.strokeStyle = pal.edge(trail * .52); ctx.lineWidth = .015;
    ctx.beginPath(); ctx.moveTo(-1.4,.14);
    ctx.bezierCurveTo(-.52,-.20,.14,.33,1.51,-.12); ctx.stroke();
    for (var i = 0; i < 9; i++) {
      var u = (t - i * .057) / .52;
      if (u <= 0 || u >= 1) continue;
      var x = -.99 + i * .28, y = Math.sin(i * .53) * .13 + (i % 2 ? .17 : -.15);
      var a = pulse(u, .17, .83), size = .10 + random(seed, i + 15) * .022;
      ctx.save(); ctx.translate(x,y); ctx.rotate(i%2 ? .92 : 1.43);
      ctx.beginPath(); ctx.ellipse(0,0,size * .68,size,0,0,TAU);
      ctx.fillStyle = pal.hot(a * .49); ctx.fill();
      ctx.lineWidth = .014; ctx.strokeStyle = pal.white(a * .74); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, size * 1.34,size * .47,size * .41,0,0,TAU); ctx.fill();
      ctx.restore();
      if (i % 2 === 0 || n > 12) bloom(ctx,x,y,.24,pal,a * .23);
    }
    ctx.restore();
  }

  function pressentir(ctx, t, seed, pal, n) {
    var a = pulse(t, .21, .74), reach = .47 + out(t) * .56;
    ctx.strokeStyle = pal.edge(a * .64); ctx.lineWidth = .018;
    ring(ctx, 0, 0, reach, 1, 0, TAU);
    for (var i = 0; i < 8; i++) {
      ctx.save(); ctx.rotate(i * TAU / 8 + Math.sin(t * 5) * .19);
      path(ctx, [[reach + .21,0],[reach-.09,-.09],[reach+.025,0],[reach-.09,.09]], true);
      ctx.fillStyle = i % 2 ? pal.edge(a * .60) : pal.hot(a * .89); ctx.fill();
      ctx.restore();
    }
    var h = .48 + .22 * Math.sin(t * Math.PI), w = .29;
    path(ctx, [[0,-h], [w,0], [0,h], [-w,0]], true);
    ctx.fillStyle = pal.deep(a * .71); ctx.fill();
    ctx.strokeStyle = pal.hot(a); ctx.lineWidth = .027; ctx.stroke();
    cross(ctx, 0, 0, .12, pal, a);
    for (var j = 0; j < Math.min(n, 11); j++) {
      var f = random(seed, j + 80) * TAU;
      streak(ctx, Math.cos(f) * reach * 1.18, Math.sin(f) * reach * 1.18,
        Math.cos(f) * .07, Math.sin(f) * .07, pal, .65 * a, .015);
    }
  }

  function teleporte(ctx, t, seed, pal, n) {
    var a = pulse(t, .20, .70), h = 1.18 * (.76 + out(t) * .24);
    var stride = .52 + out(t * 1.3) * .38;
    for (var k = -1; k <= 1; k += 2) {
      var x = k * stride;
      ctx.strokeStyle = pal.hot(a * .83); ctx.lineWidth = .019;
      ring(ctx, x, .10, .29 + out(t) * .14, .29, 0, TAU);
      var g = ctx.createLinearGradient(x,.15,x,-h);
      g.addColorStop(0,pal.white(a * .71)); g.addColorStop(.33,pal.edge(a * .42)); g.addColorStop(1,pal.edge(0));
      ctx.fillStyle = g;
      path(ctx, [[x-.31,.13],[x+.31,.13],[x+.20,-h],[x-.20,-h]], true); ctx.fill();
      // Laterais arredondadas, núcleo refletido e um segundo aro com atraso.
      ctx.strokeStyle = pal.edge(a * .27); ctx.lineWidth = .078;
      ctx.beginPath();ctx.moveTo(x-.30,.12);
      ctx.bezierCurveTo(x-.36,-h*.41,x-.23,-h,x,-h);
      ctx.bezierCurveTo(x+.23,-h,x+.36,-h*.41,x+.30,.12);ctx.stroke();
      ctx.strokeStyle = pal.hot(a * .83);ctx.lineWidth=.017;ctx.stroke();
      var bright = pulse(t,.35,.55) * (k>0 ? 1 : .74);
      bloom(ctx,x,k>0 ? -.63 : -.48,.47,pal,bright*.50);
      ctx.strokeStyle = pal.white(bright*.60);ctx.lineWidth=.013;
      ring(ctx,x,.10,.27+t*.29,.30,.18,TAU-.15);
    }
    for (var i = 0; i < n; i++) {
      var u = (t * 1.6 + random(seed, i+31)) % 1;
      var dx = lerp(-stride,stride,out(u)), dy = -.39 - Math.sin(Math.PI*u) * .57 +
        (random(seed,i+62)-.5)*.49;
      streak(ctx, dx, dy, .18, -.035, pal, a * pulse(u,.18,.78), .012);
    }
  }

  function correntes(ctx, t, seed, pal, n) {
    var a = pulse(t, .18, .71), tighten = out(t * 3);
    ground(ctx, .70 + (1-tighten)*.48, a, pal, .43);
    for (var k = 0; k < 3; k++) {
      var tilt = k * TAU / 3 + .31;
      ctx.save(); ctx.rotate(tilt);
      for (var i = 0; i < 5; i++) {
        var r = .27 + i * .24 + (1-tighten) * .26, y = -Math.sin(i*.44)*.095;
        var vertical = i % 2 === 0;
        ctx.strokeStyle = pal.deep(a * .85); ctx.lineWidth = .058;
        ring(ctx, r, y, .17, vertical ? .50 : .29, 0, TAU);
        ctx.strokeStyle = pal.hot(a * (.78 - i * .06)); ctx.lineWidth = .019;
        ring(ctx, r, y, .17, vertical ? .50 : .29, 0, TAU);
        ctx.strokeStyle = pal.white(a*.41); ctx.lineWidth=.009;
        ring(ctx,r,y,.171,vertical?.51:.30,3.6,5.42);
      }
      ctx.restore();
    }
    for (var j = 0; j < Math.min(n, 12); j++) {
      var ang = random(seed,j+31)*TAU, rr = .42+random(seed,j+69)*.28;
      streak(ctx, Math.cos(ang)*rr, Math.sin(ang)*rr, .055*Math.sin(ang),
        .055*Math.cos(ang), pal, a * .73, .015);
    }
  }

  function nevoeiro(ctx, t, seed, pal, n) {
    var strength = pulse(t, .25, .74);
    for (var i = 0; i < Math.min(14,n); i++) {
      var u = random(seed,i+10), w = .34 + random(seed,i+63) * .52;
      var x = (u-.5)*1.68 + .83*(t-.3), y = (random(seed,i+33)-.5)*.82;
      var a = strength * (.12 + (1-u)*.24);
      ctx.save(); ctx.translate(x,y); ctx.scale(1,.55);
      bloom(ctx,0,0,w,pal,a);
      ctx.restore();
    }
    for (var j = 0; j < 4; j++) {
      var yy = -.28 + j*.16, edge = (t-.5)*.49;
      ctx.strokeStyle = pal.hot(strength * (.28 - j * .04)); ctx.lineWidth = .017;
      ctx.beginPath(); ctx.moveTo(-1.05+edge,yy);
      ctx.bezierCurveTo(-.25+edge,yy-.13,.43+edge,yy+.25,1.08+edge,yy-.05); ctx.stroke();
    }
  }

  function corte(ctx, t, seed, pal, n) {
    var a = pulse(t,.10,.63), moved = out(t * 1.9), tilt = -.66 + (random(seed,103)-.5)*.36;
    ctx.save(); ctx.rotate(tilt); ctx.translate((moved-.53)*.44,0);
    var g = ctx.createLinearGradient(-1.48,0,1.47,0);
    g.addColorStop(0, pal.edge(0)); g.addColorStop(.31,pal.hot(a*.58));
    g.addColorStop(.62,pal.white(a*.91)); g.addColorStop(1,pal.edge(0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-1.50,.13);
    ctx.bezierCurveTo(-.73,-.73,.58,-.64,1.47,.15);
    ctx.bezierCurveTo(.55,-.25,-.59,-.42,-1.50,.13); ctx.fill();
    ctx.strokeStyle = g; ctx.lineWidth = .017;
    ctx.beginPath(); ctx.moveTo(-.97,.26); ctx.quadraticCurveTo(.10,-.24,1.19,.24); ctx.stroke();
    for (var i = 0; i < Math.min(n, 18); i++) {
      var x = (random(seed,i+27)-.5)*2.48, y = -.27 + t * (random(seed,i+65)-.5)*1.25;
      streak(ctx,x,y,-.12,.03,pal,a*.61,.016);
    }
    ctx.restore();
  }

  function agua(ctx, t, seed, pal, n) {
    var a = pulse(t,.16,.81), advance = .65 + out(t*1.2) * .47;
    ground(ctx, .40 + out(t) * .83, a * .78, pal, .50);
    var width = 1.24, x = out(t) * .51 - .16;
    var g = ctx.createLinearGradient(x,-.75,x,.29);
    g.addColorStop(0,pal.white(a*.72));g.addColorStop(.43,pal.hot(a*.52));g.addColorStop(1,pal.edge(0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x-width,.27);
    ctx.bezierCurveTo(x-.35,.21,x-.38,-.67*advance,x+.37,-.64*advance);
    ctx.bezierCurveTo(x+.64,-.69*advance,x+.86,-.57*advance,x+.93,-.35*advance);
    ctx.bezierCurveTo(x+.68,-.57*advance,x+.40,-.36*advance,x+.64,-.17*advance);
    ctx.quadraticCurveTo(x+.87,.08,x+width,.27); ctx.closePath();ctx.fill();
    ctx.strokeStyle = pal.hot(a*.48);ctx.lineWidth=.041;
    ctx.beginPath();ctx.moveTo(x-.72,.09);
    ctx.bezierCurveTo(x-.31,-.12,x-.18,-.60*advance,x+.34,-.66*advance);
    ctx.bezierCurveTo(x+.58,-.69*advance,x+.76,-.59*advance,x+.93,-.35*advance);ctx.stroke();
    ctx.strokeStyle = pal.white(a*.83);ctx.lineWidth=.014;ctx.stroke();
    bloom(ctx,x+.58,-.54*advance,.48,pal,a*.39);
    for (var i = 0; i < n; i++) {
      var r = random(seed,i+54), dx = .22 + out(t)*r*1.18;
      var dy = -.57 + Math.sin(Math.PI*t)*-.41 + t*t*(.36+r*.74);
      streak(ctx,dx,dy,-.094,.07,pal,a*(.30+r*.58),.014+r*.014);
    }
  }

  function vendaval(ctx, t, seed, pal, n) {
    var a = pulse(t,.21,.74), twist = t * 4.4;
    for (var i = 0; i < 7; i++) {
      var at = twist + i*1.19, r = .28+i*.110;
      var yy = .20-i*.195;
      ctx.strokeStyle = pal.edge(a*.30);ctx.lineWidth=.055;
      ring(ctx,0,yy,r,.41,at-.3,at+2.31);
      ctx.strokeStyle = pal.white(a*.59);ctx.lineWidth=.014;
      ring(ctx,0,yy,r,.41,at,at+1.05);
    }
    for (var j = 0; j < n; j++) {
      var u = (t*1.10+random(seed,j+10))%1, phi = twist + random(seed,j+51)*TAU;
      var radius = .34 + u * .76;
      streak(ctx,Math.cos(phi)*radius,.30-u*1.54+Math.sin(phi)*radius*.37,
        -.106*Math.sin(phi),.050*Math.cos(phi),pal,a*pulse(u,.16,.80),.013);
    }
  }

  function gravidade(ctx, t, seed, pal, n) {
    var a = pulse(t,.17,.75), compress = 1-out(t)*.70, r = .37+compress*.51;
    var g = ctx.createRadialGradient(0,0,0,0,0,r);
    g.addColorStop(0,pal.deep(a*.97));g.addColorStop(.69,pal.deep(a*.83));g.addColorStop(1,pal.edge(0));
    ctx.fillStyle = g; circle(ctx,0,0,r,true);
    ctx.save();ctx.rotate(-.31);
    for(var i=0;i<4;i++){
      var disc = r+(.23+i*.23)*compress, theta = -t*4.6+i*1.72;
      ctx.strokeStyle=pal.edge(a*(.34-i*.052));ctx.lineWidth=.093-i*.014;
      ring(ctx,0,0,disc,.59,theta-.37,theta+3.99);
      ctx.strokeStyle=pal.hot(a*(.87-i*.16));ctx.lineWidth=.025-i*.004;
      ring(ctx,0,0,disc,.59,theta,theta+3.70);
      ctx.strokeStyle=pal.white(a*(.70-i*.15));ctx.lineWidth=.010;
      ring(ctx,0,0,disc,.59,theta+1.15,theta+2.47);
    }
    var curve = -.91 - t * 2.41, rim = r+.23*compress;
    bloom(ctx,Math.cos(curve)*rim,Math.sin(curve)*rim*.59,.49,pal,a*.64);
    ctx.restore();
    for(var j=0;j<n;j++){
      var phi=random(seed,j+71)*TAU-t*1.9;
      var d=compress*(.49+random(seed,j+42)*1.14);
      var x=Math.cos(phi)*d,y=Math.sin(phi)*d*.74;
      streak(ctx,x,y,-x*.29,-y*.29,pal,a*.73,.015+random(seed,j+86)*.012);
    }
  }

  function selo(ctx, t, seed, pal, n) {
    var a = pulse(t,.21,.72), commit = out(t*2.1), r = .49 + commit * .44;
    ground(ctx,r,a*.82,pal,.74);
    ctx.strokeStyle=pal.hot(a*.79);ctx.lineWidth=.024;
    ring(ctx,0,0,r,.74,.10,TAU-.10);
    ctx.strokeStyle=pal.edge(a*.47);ctx.lineWidth=.014;
    ring(ctx,0,0,r*.79,.74,.04,TAU-.04);
    for(var d=0;d<8;d++){
      var edge=d*TAU/8+t*.57, px=Math.cos(edge)*r, py=Math.sin(edge)*r*.74;
      var ix=Math.cos(edge)*r*.85, iy=Math.sin(edge)*r*.63;
      ctx.lineWidth=.014;ctx.strokeStyle=pal.hot(a*.70);
      path(ctx,[[px,py],[ix,iy]],false);ctx.stroke();
      if(d%2===0)bloom(ctx,px,py,.31,pal,a*.31);
    }
    bloom(ctx,0,0,.58,pal,pulse(t,.46,.49)*.62);
    for(var i=0;i<2;i++){
      var corners=[];
      for(var j=0;j<3;j++){
        var f = j*TAU/3 + i*Math.PI + .50*(1-commit);
        corners.push([Math.cos(f)*r*.91,Math.sin(f)*r*.68]);
      }
      ctx.strokeStyle = i ? pal.hot(a*.78) : pal.edge(a*.77);ctx.lineWidth=.020;
      path(ctx,corners,true);ctx.stroke();
    }
    for(var k=0;k<Math.min(n,18);k++){
      var theta=random(seed,k+24)*TAU, d=r*(1.05+random(seed,k+49)*.34);
      cross(ctx,Math.cos(theta)*d,Math.sin(theta)*d*.75,.024,pal,a*.50);
    }
  }

  // Carvão pesado assenta; a fuligem leve deriva em faixas ascendentes.
  function fuligem(ctx,t,seed,pal,n) {
    var a=pulse(t,.23,.68);
    for(var i=0;i<n;i++){
      var q=random(seed,i+10), s=random(seed,i+29), d=out(t);
      var x=(q-.5)*(1.3+d*1.7)+t*t*.51;
      var y=.16-d*(.27+s*1.05)+t*t*.50;
      ctx.fillStyle=i%3?pal.mist(a*(.29+s*.31)):pal.deep(a*.88);
      var r=.028+s*.10;
      path(ctx,[[x-r,y],[x-r*.42,y-r],[x+r*.43,y-r*.62],[x+r,y+r*.35],[x,y+r*.68]],true);
      ctx.fill();
      if(i%4===0)streak(ctx,x,y,-.13,.04,pal,a*.29,.018);
    }
  }
  // Pêndulo, badalo e ecos em arco, todos em fases distintas.
  function sinos(ctx,t,seed,pal,n,low) {
    var a=pulse(t,.12,.80), sway=Math.sin(t*19)*.33*(1-t);
    for(var i=0;i<Math.min(n,low?3:6);i++){
      var p=clamp((t-.10-i*.074)*2.05,0,1), r=.38+p*1.24;
      ctx.strokeStyle=pal.hot(pulse(p,.17,.67)*a);ctx.lineWidth=.019;
      ring(ctx,0,.24,r,.61,.19,Math.PI-.19);
    }
    ctx.save();ctx.translate(0,-.68);ctx.rotate(sway);
    ctx.beginPath();ctx.moveTo(-.09,0);ctx.bezierCurveTo(-.45,.15,-.21,.48,-.53,.67);
    ctx.quadraticCurveTo(0,.86,.53,.67);ctx.bezierCurveTo(.21,.48,.45,.15,.09,0);
    ctx.closePath();ctx.fillStyle=pal.deep(a*.83);ctx.fill();
    ctx.strokeStyle=pal.hot(a*.90);ctx.lineWidth=.030;ctx.stroke();
    ctx.fillStyle=pal.white(a*.90);circle(ctx,Math.sin(t*28)*.16,.78,.064,true);
    ctx.restore();
  }
  // Superfícies em frente e verso: o sinal da dobra altera a iluminação.
  function fitas(ctx,t,seed,pal,n,low) {
    var a=pulse(t,.23,.72), m=Math.min(n,low?3:8), seg=low?9:16;
    for(var i=0;i<m;i++){
      var phase=random(seed,i+70)*TAU, w=.054+random(seed,i+40)*.044;
      for(var j=0;j<seg;j++){
        var v=j/seg,u=(j+1)/seg, sl=Math.sin(v*9+t*8+phase), sr=Math.sin(u*9+t*8+phase);
        var x=(v-.5)*(1+out(t)*1.88), xx=(u-.5)*(1+out(t)*1.88);
        var y=(i/m-.5)*1.22+sl*.24, yy=(i/m-.5)*1.22+sr*.24;
        var k=Math.cos(v*11+t*9+phase), kk=Math.cos(u*11+t*9+phase);
        path(ctx,[[x,y-w*k],[xx,yy-w*kk],[xx,yy+w*kk],[x,y+w*k]],true);
        var alpha=a*Math.sin((v+.025)*Math.PI)*.78;
        ctx.fillStyle=k>0?pal.hot(alpha):pal.deep(alpha);ctx.fill();
      }
    }
  }
  // Vitrais poligonais giram, refratam e se afastam como lâminas quebradas.
  function vidro(ctx,t,seed,pal,n,low) {
    var a=pulse(t,.17,.76), m=Math.min(n,low?5:11);
    for(var i=0;i<m;i++){
      var d=.11+out(t)*(.55+random(seed,i+39)*.73), th=i/m*TAU;
      ctx.save();ctx.translate(Math.cos(th)*d,Math.sin(th)*d*.83);
      ctx.rotate(th+t*(2+random(seed,i+8)*2));
      var w=.11+random(seed,i+14)*.18,l=.22+random(seed,i+15)*.33;
      path(ctx,[[-w,.12],[w*.24,-l],[w,.15],[.04,l]],true);
      ctx.fillStyle=pal.edge(a*.19);ctx.fill();ctx.lineWidth=.020;ctx.strokeStyle=pal.hot(a*.77);ctx.stroke();
      path(ctx,[[-w,.12],[w*.32,-.02],[.04,l]],false);ctx.strokeStyle=pal.white(a*.72);ctx.stroke();
      if(i%3===0)cross(ctx,w*.24,-l,.045,pal,a*.66);
      ctx.restore();
    }
  }
  function flora(ctx,t,seed,pal,n,low) {
    var a=pulse(t,.18,.77), m=Math.min(n,low?3:7);
    for(var i=0;i<m;i++){
      var u=out(clamp((t-random(seed,i+17)*.15)*1.9,0,1)), dir=(i/(m-1)-.5)*1.86;
      var h=.6+random(seed,i+31)*.57;
      ctx.save();ctx.rotate(dir*.65);ctx.translate(dir*.22,.40);
      ctx.strokeStyle=pal.edge(a*.90);ctx.lineWidth=.043;
      ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(dir*.16*u,-h*u*.48,dir*.22*u,-h*u);ctx.stroke();
      for(var j=0;j<4;j++){
        var v=(j+1)/5,k=out(clamp((u-v)*3,0,1)), x=dir*.22*v,y=-h*v, side=j%2?-1:1;
        if(k<.01)continue;
        ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+side*.20*k,y-.02,x+side*.30*k,y-.19*k);
        ctx.quadraticCurveTo(x+side*.07*k,y-.22*k,x,y);ctx.fillStyle=pal.hot(a*.72);ctx.fill();
      }
      ctx.fillStyle=pal.white(a*.67);circle(ctx,dir*.22*u,-h*u,.066*pulse(u,.50,.60),true);
      ctx.restore();
    }
  }
  // Engrenagens encaixam, marcham em ritmos opostos e retraem.
  function engrenagem(ctx,t,seed,pal,n,low) {
    var a=pulse(t,.20,.72), spread=out(t*2.2)*.66+t*t*.34;
    for(var i=0;i<(low?2:3);i++){
      var teeth=(low?5:8)+i*2, r=.27+i*.053, side=i===1?-1:1, ang=i*TAU/3+t*.39;
      ctx.save();ctx.translate(Math.cos(ang)*spread,Math.sin(ang)*spread*.75);
      ctx.rotate(side*t*5.4-i*.49);
      var pts=[];
      for(var j=0;j<teeth*4;j++){
        var phi=j/(teeth*4)*TAU,d=r*(j%4===1||j%4===2?1.27:1);
        pts.push([Math.cos(phi)*d,Math.sin(phi)*d]);
      }
      path(ctx,pts,true);ctx.fillStyle=pal.deep(a*.89);ctx.fill();
      ctx.lineWidth=.024;ctx.strokeStyle=pal.hot(a*.88);ctx.stroke();
      ctx.strokeStyle=pal.edge(a*.8);circle(ctx,0,0,r*.38,false);
      for(var k=0;k<3;k++){
        var th=k*TAU/3;
        path(ctx,[[Math.cos(th)*r*.40,Math.sin(th)*r*.40],[Math.cos(th)*r*.84,Math.sin(th)*r*.84]],false);ctx.stroke();
      }
      ctx.restore();
    }
  }
  // Dobras triangulares se fecham como asas e se abrem na descida.
  function origami(ctx,t,seed,pal,n,low) {
    var a=pulse(t,.19,.75), m=Math.min(n,low?3:7);
    for(var i=0;i<m;i++){
      var u=clamp(t*1.18-random(seed,i+21)*.24,0,1), th=TAU*i/m;
      var r=.16+out(u)*.98, wing=.09+Math.abs(Math.cos(u*10+i))*.22;
      ctx.save();ctx.translate(Math.cos(th)*r,Math.sin(th)*r*.54-Math.sin(u*Math.PI)*.77);
      ctx.rotate(th-.3+u*2);
      path(ctx,[[-.28,0],[.13,-wing],[.02,0],[.13,wing]],true);
      ctx.fillStyle=pal.hot(a*.81);ctx.fill();
      path(ctx,[[-.28,0],[.02,0],[.13,wing]],true);ctx.fillStyle=pal.deep(a*.72);ctx.fill();
      ctx.lineWidth=.012;ctx.strokeStyle=pal.white(a*.82);
      path(ctx,[[-.28,0],[.02,0],[.13,-wing]],false);ctx.stroke();
      ctx.restore();
    }
  }
  // Uma membrana deformável pulsa; filamentos partem e voltam ao núcleo.
  function plasma(ctx,t,seed,pal,n,low) {
    var a=pulse(t,.21,.70), r=.32+Math.sin(t*Math.PI)*.39;
    bloom(ctx,0,0,r*1.13,pal,a*.72);
    var contour=[], res=low?17:32;
    for(var i=0;i<res;i++){
      var phi=i*TAU/res,d=r*(1+.16*Math.sin(5*phi+t*18)+.071*Math.cos(3*phi-t*11));
      contour.push([Math.cos(phi)*d,Math.sin(phi)*d*.86]);
    }
    path(ctx,contour,true);ctx.lineWidth=.037;ctx.strokeStyle=pal.edge(a*.94);ctx.stroke();
    for(var k=0;k<Math.min(n,low?6:13);k++){
      var th=k*TAU/13+t*1.8, reach=r+.17+pulse(t,.43,.47)*random(seed,k+63)*.91;
      var x=Math.cos(th)*reach,y=Math.sin(th)*reach*.87;
      ctx.beginPath();ctx.moveTo(Math.cos(th)*r*.25,Math.sin(th)*r*.25);
      ctx.quadraticCurveTo(x*.35-y*.36,y*.35+x*.36,x,y);
      ctx.lineWidth=.014;ctx.strokeStyle=pal.hot(a*.83);ctx.stroke();
      ctx.fillStyle=pal.white(a*.69);circle(ctx,x,y,.031,true);
    }
  }

  function still(ctx, t, pal, icon) {
    var alpha = 1 - smooth((t - .67) / .33);
    ctx.lineWidth = .046;
    ctx.strokeStyle = 'rgba(14, 9, 24, ' + alpha * .84 + ')';
    circle(ctx, 0, 0, .59, false);
    ctx.lineWidth = .022;
    ctx.strokeStyle = pal.hot(alpha * .95);
    circle(ctx, 0, 0, .59, false);
    ctx.fillStyle = pal.white(alpha);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Text uses CSS pixels before scene scaling. Font size must be >= 1px.
    ctx.save();
    ctx.scale(.01, .01);
    ctx.font = '42px system-ui, sans-serif';
    ctx.fillText(icon || '✦', 0, 3);
    ctx.restore();
  }

  function paint(ctx, effect, x, y, size, progress, options) {
    if (!ctx || !effect || !Number.isFinite(x) || !Number.isFinite(y) ||
        !Number.isFinite(size) || size <= 0 || !Number.isFinite(progress)) return;
    options = options || {};
    var family = Object.prototype.hasOwnProperty.call(themes, effect.family) ? effect.family : 'fogo';
    var pal = palette(Number.isFinite(effect.castHue) ? [effect.castHue, themes[family][1], themes[family][2]] : themes[family], effect.hue), t = clamp(progress, 0, 1);
    var seed = Number.isFinite(options.seed) ? options.seed : 0;
    var detail = clamp(Number(effect.power) || 1, .65, 1.55);
    var n = options.reducedQuality ? Math.round(8 * detail) : Math.round(20 * detail);
    ctx.save();
    try {
      ctx.translate(x, y); ctx.scale(size, size);
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      if (options.reducedMotion) { still(ctx, t, pal, effect.icon); return; }
      if (options.reducedQuality) ctx.globalAlpha *= .70;
      switch (family) {
        case 'fogo': fire(ctx, t, seed, pal, n); break;
        case 'gelo': facets(ctx, t, seed, pal, n, false); break;
        case 'raio': lightning(ctx, t, seed, pal, n); break;
        case 'cura': heal(ctx, t, seed, pal, n); break;
        case 'escudo': shield(ctx, t, seed, pal, n); break;
        case 'veneno': poison(ctx, t, seed, pal, n); break;
        case 'explosao': explosion(ctx, t, seed, pal, n); break;
        case 'portal': portal(ctx, t, seed, pal, n, false); break;
        case 'flechas': arrows(ctx, t, seed, pal, n); break;
        case 'sombra': portal(ctx, t, seed, pal, n, true); break;
        case 'luz': holy(ctx, t, seed, pal, n); break;
        case 'terra': facets(ctx, t, seed, pal, n, true); break;
        case 'visao': visao(ctx, t, seed, pal, n); break;
        case 'sonar': sonar(ctx, t, seed, pal, n); break;
        case 'rastros': rastros(ctx, t, seed, pal, n); break;
        case 'pressentir': pressentir(ctx, t, seed, pal, n); break;
        case 'teleporte': teleporte(ctx, t, seed, pal, n); break;
        case 'correntes': correntes(ctx, t, seed, pal, n); break;
        case 'nevoeiro': nevoeiro(ctx, t, seed, pal, n); break;
        case 'corte': corte(ctx, t, seed, pal, n); break;
        case 'agua': agua(ctx, t, seed, pal, n); break;
        case 'vendaval': vendaval(ctx, t, seed, pal, n); break;
        case 'gravidade': gravidade(ctx, t, seed, pal, n); break;
        case 'selo': selo(ctx, t, seed, pal, n); break;
        case 'fuligem': fuligem(ctx, t, seed, pal, n); break;
        case 'sinos': sinos(ctx, t, seed, pal, n, options.reducedQuality); break;
        case 'fitas': fitas(ctx, t, seed, pal, n, options.reducedQuality); break;
        case 'vidro': vidro(ctx, t, seed, pal, n, options.reducedQuality); break;
        case 'flora': flora(ctx, t, seed, pal, n, options.reducedQuality); break;
        case 'engrenagem': engrenagem(ctx, t, seed, pal, n, options.reducedQuality); break;
        case 'origami': origami(ctx, t, seed, pal, n, options.reducedQuality); break;
        case 'plasma': plasma(ctx, t, seed, pal, n, options.reducedQuality); break;
      }
    } finally {
      ctx.restore();
    }
  }

  global.FrontiersVfx = { paint: paint, duration: duration };
})(typeof window !== 'undefined' ? window : globalThis);

