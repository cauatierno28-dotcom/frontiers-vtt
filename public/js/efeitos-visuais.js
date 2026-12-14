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
    sombra: [258, 61, 1440], luz: [49, 94, 1350], terra: [28, 59, 1450]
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
    var pal = palette(themes[family], effect.hue), t = clamp(progress, 0, 1);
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
      }
    } finally {
      ctx.restore();
    }
  }

  global.FrontiersVfx = { paint: paint, duration: duration };
})(typeof window !== 'undefined' ? window : globalThis);
