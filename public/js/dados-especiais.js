/* Frontiers: coleção especial de dados, texturas procedurais autorais.
   Os motivos decoram a face de 256 px; o algarismo e a borda são desenhados depois. */
(function (global) {
  'use strict';
  var TAU = Math.PI * 2;
  function skin(id, nome, base, luz, sombra, numero, borda, nucleo, energia) {
    return { id: id, nome: nome, base: base, luz: luz, sombra: sombra, numero: numero,
      borda: borda, padrao: 'colecao', grupo: 'especiais', nucleo: nucleo, energia: energia };
  }
  var skins = [
    skin('eclipse-solar', 'Eclipse Solar Total', '#16121d', '#423649', '#080710', '#fff0cd', '#cc8945', 'anel', '#ffae66'),
    skin('nebulosa-orion', 'Nebulosa de Órion', '#25214e', '#5b407e', '#0b1332', '#f8ecff', '#a577c8', 'nuvem', '#dc82f9'),
    skin('aurora', 'Aurora Boreal', '#12324b', '#226876', '#0b152d', '#ecfffa', '#70c5ae', 'nuvem', '#78f5bc'),
    skin('coracao-dragao', 'Coração de Dragão', '#3c1428', '#753649', '#190912', '#ffe7d6', '#c87567', 'chama', '#ff7357'),
    skin('lagrima-sereia', 'Lágrima de Sereia', '#123b57', '#366f84', '#091d3a', '#eaffff', '#82ccd1', 'gema', '#78efde'),
    skin('vidro-dicroico', 'Vidro Dicróico', '#242b54', '#594578', '#111934', '#fff5ff', '#bea6ef', 'gema', '#e0a8ff'),
    skin('reliquia-celestial', 'Relíquia Celestial', '#30283f', '#655771', '#181321', '#fff7dc', '#dcc491', 'anel', '#ffdf98'),
    skin('abismo-eldritch', 'Abismo Eldritch', '#1f2532', '#42374c', '#100d18', '#f3f7df', '#826e9f', 'olho', '#bdc285'),
    skin('tempestade-raios', 'Tempestade de Raios', '#172b48', '#3c4f73', '#091526', '#f5fdff', '#8caadf', 'raio', '#b8d8ff'),
    skin('sangue-fenix', 'Sangue de Fênix', '#431521', '#813545', '#200a16', '#fff1d0', '#dc7750', 'chama', '#ff9846'),
    skin('quartzo-rosa', 'Cristal de Quartzo Rosa com Folhas de Prata', '#472842', '#875875', '#29162f', '#fff4fb', '#e1b7cf', 'folha', '#ffc6df'),
    skin('areia-tempo', 'Areia do Tempo', '#4b382e', '#806247', '#241a18', '#fff3cf', '#d8b279', 'ampulheta', '#ffc977'),
    skin('jardim-cerejeira', 'Jardim de Cerejeira', '#442744', '#785478', '#27172d', '#fff2f9', '#dfa3bf', 'folha', '#fba4c4'),
    skin('ciberespaco', 'Ciberespaço Holográfico', '#222648', '#3b426c', '#0f172e', '#f0fffd', '#7ebae0', 'glitch', '#58e3e5'),
    skin('gelo-abissal', 'Gelo Abissal', '#1a3156', '#3e668e', '#0a1933', '#edfaff', '#81b5df', 'gema', '#89e9ff'),
    skin('buraco-negro', 'Buraco Negro', '#141020', '#403454', '#060610', '#f9f0ff', '#8f75b8', 'anel', '#b494fa'),
    skin('supernova', 'Supernova', '#4b2839', '#804a52', '#251324', '#fff7e2', '#eda278', 'chama', '#ffc177')
  ];

  function rgba(hex, alpha) {
    var c = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((c >> 16) & 255) + ',' + ((c >> 8) & 255) + ',' + (c & 255) + ',' + alpha + ')';
  }
  function circle(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  function line(ctx, points, color, width, close, fill) {
    ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
    for (var i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    if (close) ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (width) { ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke(); }
  }
  function arc(ctx, x, y, r, sy, rotation, start, end, color, width) {
    ctx.beginPath(); ctx.ellipse(x, y, r, r * sy, rotation, start, end);
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  }
  function glow(ctx, x, y, r, color, alpha, keepCore) {
    var g = ctx.createRadialGradient(x, y, r * .05, x, y, r);
    g.addColorStop(0, rgba(color, keepCore ? 0 : alpha));
    g.addColorStop(.45, rgba(color, alpha * .72));
    g.addColorStop(1, rgba(color, 0));
    circle(ctx, x, y, r, g);
  }
  function mark(ctx, x, y, len, color, alpha) {
    var c = rgba(color, alpha);
    line(ctx, [[x - len,y],[x + len,y]], c, .8);
    line(ctx, [[x,y - len],[x,y + len]], c, .8);
  }
  function specks(ctx, rnd, color, n, radius, alpha) {
    for (var i = 0; i < n; i++) {
      var a = rnd() * TAU, r = 29 + Math.sqrt(rnd()) * radius;
      var x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r;
      var light = rnd() * alpha * (r < 46 ? .42 : 1);
      circle(ctx, x, y, .45 + rnd() * 1.8, rgba(color, light));
      if (i % 13 === 0) mark(ctx, x, y, 2.1 + rnd() * 2.6, color, light * .85);
    }
  }
  function gem(ctx, x, y, w, h, rot, color, opacity) {
    ctx.save(); ctx.translate(x,y); ctx.rotate(rot);
    var a = [0,-h], b = [w,0], c = [0,h], d = [-w,0];
    line(ctx, [a,b,c,d], rgba(color,opacity * .68), .9, true, rgba(color,opacity * .26));
    line(ctx, [a,d,c], null, 0, true, rgba(color,opacity * .36));
    line(ctx, [a,[-w * .16,-h * .31],[0,h]], rgba(color,opacity * .75), .8);
    ctx.restore();
  }
  function lightning(ctx, rnd, x, y, dx, dy, color, brightness, n) {
    var points = [[x,y]];
    for (var j = 1; j < n; j++) {
      var wobble = (rnd() - .5) * 35 * Math.sin(j * Math.PI / n);
      points.push([x + dx * j / n + wobble, y + dy * j / n - wobble * .4]);
    }
    points.push([x + dx,y + dy]);
    line(ctx, points, rgba(color,brightness * .19), 6.5);
    line(ctx, points, rgba(color,brightness), 1.15);
    return points;
  }
  function petal(ctx, x, y, size, rot, col, al) {
    ctx.save(); ctx.translate(x,y); ctx.rotate(rot);
    ctx.beginPath(); ctx.moveTo(0,size);
    ctx.bezierCurveTo(-size * .71, size * .06, -size * .76, -size * .88, -size * .14, -size * .78);
    ctx.quadraticCurveTo(size * .02, -size * .75, size * .11, -size * .56);
    ctx.quadraticCurveTo(size * .48, -size * 1.01, size * .72, -size * .50);
    ctx.bezierCurveTo(size * .95, -size * .02, size * .28, size * .72, 0,size);
    ctx.fillStyle = rgba(col, al * .52); ctx.fill();
    ctx.strokeStyle = rgba(col, al * .67); ctx.lineWidth = .75; ctx.stroke();
    line(ctx, [[0,size * .86],[size * .15,-size * .17]], rgba('#ffffff',al * .44), .65);
    ctx.restore();
  }
  function plume(ctx, x, y, size, rotate, color, alpha) {
    ctx.save(); ctx.translate(x,y); ctx.rotate(rotate);
    var g = ctx.createLinearGradient(0, size * .5, 0, -size);
    g.addColorStop(0, rgba(color,0)); g.addColorStop(.38, rgba(color,alpha)); g.addColorStop(1, rgba(color,0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-size * .29, size * .40);
    ctx.bezierCurveTo(-size * .69, size * .15, size * .20,-size * .43, size * .08,-size);
    ctx.bezierCurveTo(size * .71,-size * .39, size * .31,size * .37, size * .19,size * .56);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function folds(ctx, rnd, colors, rows, angle) {
    ctx.save(); ctx.translate(128,128); ctx.rotate(angle);
    for (var i = 0; i < rows; i++) {
      var y = (i - (rows - 1) / 2) * 15, color = colors[i % colors.length];
      var a = rnd() * 47, b = rnd() * 58;
      var g = ctx.createLinearGradient(-124, y, 126, y + 4);
      g.addColorStop(0, rgba(color,0)); g.addColorStop(.23, rgba(color,.47));
      g.addColorStop(.50, rgba(color,.12)); g.addColorStop(.78, rgba(color,.39)); g.addColorStop(1, rgba(color,0));
      ctx.beginPath(); ctx.moveTo(-159,y + 27);
      ctx.bezierCurveTo(-64,y - a, 36,y + b, 147,y - 44);
      ctx.strokeStyle = g; ctx.lineWidth = (i % 2 ? 8 : 17); ctx.stroke();
      ctx.lineWidth = 1.1; ctx.stroke();
    }
    ctx.restore();
  }
  function branches(ctx, rnd, color, flowers) {
    for (var side = 0; side < 2; side++) {
      ctx.save(); ctx.translate(128,128); ctx.rotate(side * Math.PI + .14);
      var points = [];
      for (var i = 0; i < 6; i++) {
        var x = -100 + i * 29, y = -76 - Math.sin(i * .75) * 19;
        points.push([x,y]);
        var twig = [x + 17, y + (i % 2 ? -23 : 21)];
        line(ctx, [[x,y],twig], rgba(color,.45), 1.1);
        if (flowers && i % 2 === 0) {
          for (var j = 0; j < 5; j++) {
            var a = j * TAU / 5;
            petal(ctx, twig[0] + Math.cos(a) * 6, twig[1] + Math.sin(a) * 6, 5.3,
              a + TAU / 4, i % 4 === 0 ? '#ffc7dc' : '#ea81ad', .54);
          }
          circle(ctx,twig[0],twig[1],1.5,rgba('#fff0c3',.78));
        } else petal(ctx, twig[0], twig[1], 7 + rnd() * 4, i % 2 ? 1.2 : -1.1, color, .59);
      }
      line(ctx, points, rgba(color,.54), 1.7);
      ctx.restore();
    }
  }

  function paint(ctx, data, rnd) {
    if (!ctx || !data) return;
    var seed = 4969;
    if (typeof rnd !== 'function') rnd = function () {
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    var i, j, a, r, x, y, p, cool = data.energia || '#e9d4ff';
    ctx.save();
    ctx.lineJoin = ctx.lineCap = 'round';
    try {
      switch (data.id) {
        case 'eclipse-solar':
          glow(ctx,128,128,112,'#fa842f',.47,true);
          circle(ctx,128,128,47,'#17101e');
          arc(ctx,128,128,48,1,0,0,TAU,rgba('#ee9656',.66),1.2);
          arc(ctx,128,128,50,1,0,3.5,5.1,rgba('#ffdd91',.91),3.2);
          for (i=0; i<29; i++) {
            a = i * TAU / 29; r = 52 + rnd()*13;
            line(ctx, [[128+Math.cos(a)*r,128+Math.sin(a)*r],
              [128+Math.cos(a-.09)*(r+16+rnd()*11),128+Math.sin(a-.09)*(r+16+rnd()*11)]],rgba('#fbb56f',rnd()*.35),.85);
          }
          specks(ctx,rnd,'#f9c793',23,84,.41);
          break;
        case 'nebulosa-orion':
          glow(ctx,79,99,90,'#d25dc7',.32,false);
          glow(ctx,185,158,96,'#478cf1',.25,false);
          folds(ctx,rnd,['#e185db','#658ef8','#fbc0d3'],6,.54);
          specks(ctx,rnd,'#fff4fd',79,102,.78);
          break;
        case 'aurora':
          folds(ctx,rnd,['#65f6b5','#46b6de','#aca1ff','#a6ffce'],9,-.33);
          glow(ctx,147,58,94,'#58f9b1',.25,false);
          glow(ctx,68,183,66,'#719af7',.17,false);
          specks(ctx,rnd,'#dafff6',45,112,.47);
          break;
        case 'coracao-dragao':
          for (i=-1; i<10; i++) for (j=-1; j<8; j++) {
            x = i * 33 + (j % 2) * 16; y = j * 35;
            arc(ctx,x,y,16.8,.75,0,.10,Math.PI - .10,rgba('#f1997c',.17+rnd()*.22),1.12);
          }
          glow(ctx,128,128,107,'#e34837',.35,false);
          lightning(ctx,rnd,19,202,49,-70,'#ff7e63',.39,6);
          lightning(ctx,rnd,208,32,-20,65,'#ffc981',.49,5);
          specks(ctx,rnd,'#f59e79',33,104,.53);
          break;
        case 'lagrima-sereia':
          for (i=0; i<6; i++) arc(ctx,128,132,34+i*14,.56,-.24,.04,TAU-.15,
            rgba(i%2 ? '#8df7d9' : '#a6c8ff',.34-i*.035),1.0);
          for (i=0; i<21; i++) {
            a = rnd()*TAU; r = 42 + rnd()*85; x = 128+Math.cos(a)*r; y = 128+Math.sin(a)*r;
            arc(ctx,x,y,2+rnd()*5,1,0,3.2,5.6,rgba('#e6fffb',.39),.82);
          }
          glow(ctx,72,101,60,'#54e4d4',.26,false);
          gem(ctx,178,163,11,22,.28,'#a0ffed',.51);
          break;
        case 'vidro-dicroico':
          for (i=0; i<10; i++) {
            a = i * TAU/10; p = ['#d2aaff','#63f0de','#79a9ff','#ffb591'][i%4];
            line(ctx, [[128+Math.cos(a)*37,128+Math.sin(a)*40],[128+Math.cos(a+.34)*146,128+Math.sin(a+.34)*139],
              [128+Math.cos(a+.55)*139,128+Math.sin(a+.55)*137]],rgba(p,.40),.9,true,rgba(p,.11+rnd()*.13));
            gem(ctx,128+Math.cos(a+.21)*83,128+Math.sin(a+.21)*93,7+rnd()*7,20+rnd()*13,a+1,p,.46);
          }
          folds(ctx,rnd,['#e4c1ff','#7cdcd8'],3,.95);
          break;
        case 'reliquia-celestial':
          arc(ctx,128,128,70,1,0,0,TAU,rgba('#d8ba77',.52),1.1);
          arc(ctx,128,128,77,1,0,0,TAU,rgba('#fff2c4',.35),1);
          for (i=0; i<16; i++) {
            a=i*TAU/16; x=128+Math.cos(a)*83; y=128+Math.sin(a)*83;
            gem(ctx,x,y,i%4===0?4:1.9,i%4===0?8:4,a+TAU/4,'#ffe7a9',i%4===0?.80:.51);
            if (i%4===0) mark(ctx,128+Math.cos(a)*54,128+Math.sin(a)*54,4,'#fff3ca',.55);
          }
          specks(ctx,rnd,'#ffebbc',28,105,.37);
          break;
        case 'abismo-eldritch':
          for (i=0; i<9; i++) {
            a = TAU*i/9; ctx.save(); ctx.translate(128,128); ctx.rotate(a);
            ctx.beginPath(); ctx.moveTo(46,3); ctx.bezierCurveTo(89,-27,87,34,136,-1);
            ctx.strokeStyle = rgba(i%2?'#9b80bc':'#a7b678',.31); ctx.lineWidth = .93; ctx.stroke();
            ctx.restore();
          }
          ctx.save(); ctx.translate(128,128); ctx.rotate(-.26);
          ctx.beginPath(); ctx.moveTo(-58,0); ctx.quadraticCurveTo(0,-51,58,0);
          ctx.quadraticCurveTo(0,51,-58,0); ctx.strokeStyle=rgba('#b2bd8e',.32); ctx.lineWidth=1.3; ctx.stroke();
          arc(ctx,0,0,23,.86,0,0,TAU,rgba('#babc86',.36),1.3);
          ctx.restore();
          specks(ctx,rnd,'#a6b080',30,102,.34);
          break;
        case 'tempestade-raios':
          glow(ctx,91,101,88,'#6695db',.37,false);
          glow(ctx,161,146,79,'#6a73d9',.22,false);
          p=lightning(ctx,rnd,28,0,72,109,'#c5e6ff',.77,8);
          lightning(ctx,rnd,p[3][0],p[3][1],-29,56,'#a7c4ff',.42,5);
          p=lightning(ctx,rnd,225,32,-61,98,'#edf6ff',.62,7);
          lightning(ctx,rnd,p[2][0],p[2][1],31,53,'#a1baff',.37,5);
          lightning(ctx,rnd,167,260,-48,-83,'#96caff',.46,6);
          specks(ctx,rnd,'#ddefff',38,108,.53);
          break;
        case 'sangue-fenix':
          glow(ctx,126,161,108,'#ff7349',.40,true);
          for (i=0; i<11; i++) {
            a = i*TAU/11; r=50+rnd()*43;
            plume(ctx,128+Math.cos(a)*r,128+Math.sin(a)*r,15+rnd()*29,a+TAU*.29,
              i%3===0 ? '#ffdb9d' : '#f98c5b',.45);
          }
          specks(ctx,rnd,'#ffd89d',61,94,.62);
          break;
        case 'quartzo-rosa':
          glow(ctx,73,80,101,'#f7a9c7',.26,false);
          for (i=0;i<6;i++) {
            a=i*TAU/6;
            gem(ctx,128+Math.cos(a)*76,128+Math.sin(a)*80,11+rnd()*8,32+rnd()*24,a,
              i%2===0?'#f9b6d3':'#edc7ef',.52);
          }
          branches(ctx,rnd,'#e9edf4',false);
          specks(ctx,rnd,'#fff2fb',27,89,.48);
          break;
        case 'areia-tempo':
          ctx.save(); ctx.translate(128,128);
          line(ctx,[[-31,-46],[31,-46],[25,-25],[4,-2],[4,2],[25,25],[31,46],[-31,46],[-25,25],
            [-4,2],[-4,-2],[-25,-25]],rgba('#ffd791',.39),1.2,true);
          line(ctx,[[-39,-49],[39,-49]],rgba('#ffe4b0',.58),2.8);
          line(ctx,[[-39,49],[39,49]],rgba('#ffe4b0',.58),2.8);
          line(ctx,[[-24,-32],[24,-32],[2,-5],[-2,-5]],null,0,true,rgba('#ffba68',.27));
          line(ctx,[[-26,40],[-5,21],[18,34],[26,40]],null,0,true,rgba('#ffbb6a',.36));
          ctx.restore();
          for(i=0;i<3;i++) arc(ctx,128,128,65+i*10,.92,-.21,1.2+i*.13,5.8-i*.13,rgba('#ffd999',.19),.9);
          specks(ctx,rnd,'#ffe0a6',89,98,.49);
          break;
        case 'jardim-cerejeira':
          glow(ctx,196,64,69,'#ff8db5',.28,false);
          glow(ctx,56,180,87,'#eb84b9',.23,false);
          branches(ctx,rnd,'#dc9ba7',true);
          for(i=0;i<17;i++) {
            a=rnd()*TAU; r=47+rnd()*71;
            petal(ctx,128+Math.cos(a)*r,128+Math.sin(a)*r,2.4+rnd()*5,a,'#ffaeca',.44);
          }
          break;
        case 'ciberespaco':
          for(i=0;i<25;i++) {
            x=18+rnd()*218; y=18+rnd()*219;
            if (Math.hypot(x-128,y-128)<44) continue;
            var dir=x>128?-1:1;
            line(ctx,[[x,y],[x+dir*12,y],[x+dir*21,y+9],[x+dir*38,y+9]],
              rgba(i%3?'#64e8e9':'#ad87ff',.42),.85);
            circle(ctx,x+dir*38,y+9,1.9,rgba('#ceeaff',.54));
          }
          for(i=0;i<7;i++) {
            y=49+i*25; x=i%2?41:170;
            ctx.fillStyle=rgba(i%2?'#6ee8dd':'#de89fa',.33);
            ctx.fillRect(x+rnd()*19,y,15+rnd()*21,i%3===0?2:1);
          }
          arc(ctx,128,128,55,1,0,.3,2.1,rgba('#7bf2f2',.35),1);
          arc(ctx,128,128,55,1,0,3.3,5.2,rgba('#ac91fa',.36),1);
          break;
        case 'gelo-abissal':
          glow(ctx,174,108,87,'#5ee8fa',.31,false);
          for(i=0;i<8;i++) {
            a=i*TAU/8; x=128+Math.cos(a)*82; y=128+Math.sin(a)*86;
            gem(ctx,x,y,9+rnd()*11,23+rnd()*24,a+TAU/4,'#a6edff',.53);
            line(ctx,[[x,y],[128+Math.cos(a+.16)*109,128+Math.sin(a+.16)*111],
              [128+Math.cos(a+.10)*139,128+Math.sin(a+.10)*140]],rgba('#b0e8f5',.31),.8);
          }
          specks(ctx,rnd,'#d1f7ff',43,105,.47);
          break;
        case 'buraco-negro':
          specks(ctx,rnd,'#dad1ff',73,118,.55);
          glow(ctx,128,128,126,'#9882fa',.25,true);
          circle(ctx,128,128,47,'#090711');
          arc(ctx,128,128,47,1,0,0,TAU,rgba('#cbb7ff',.49),1.6);
          for(i=0;i<7;i++) {
            r=50+i*13;
            arc(ctx,128,128,r,.39,-.46,.17,Math.PI-.19,rgba(i%2?'#ab81ed':'#e7c8ff',.56-i*.055),i===0?2.7:1.0);
            if(i<5) arc(ctx,128,128,r,.42,-.46,Math.PI+.35,TAU-.24,rgba('#7869d9',.30-i*.046),.89);
          }
          break;
        case 'supernova':
          glow(ctx,128,128,116,'#ed814d',.28,true);
          glow(ctx,128,128,65,'#ffd39b',.27,false);
          for(i=0;i<31;i++) {
            a=i*TAU/31+(rnd()-.5)*.12; r=35+rnd()*41;
            x=128+Math.cos(a)*r; y=128+Math.sin(a)*r;
            line(ctx,[[x,y],[128+Math.cos(a)*(r+18+rnd()*44),128+Math.sin(a)*(r+15+rnd()*41)]],
              rgba(i%3?'#ffc19a':'#ffe3a9',.22+rnd()*.37),i%4===0?1.75:.72);
          }
          arc(ctx,128,128,74,1,0,.14,2.76,rgba('#ffe0a6',.58),1.3);
          arc(ctx,128,128,85,.90,.40,3.4,5.95,rgba('#ffab79',.49),1.0);
          specks(ctx,rnd,'#ffe4ab',57,108,.57);
          break;
      }
    } finally { ctx.restore(); }
  }
  global.FrontiersDadosEspeciais = { skins: skins, paint: paint };
})(typeof window !== 'undefined' ? window : globalThis);
