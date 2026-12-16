/* ============================================================
   renderer.js — Canvas rendering: original hand-painted-style
   environments, atmosphere, and the protective hand shield.
   All art is drawn procedurally (no external assets).
   ============================================================ */
(function (global) {
  'use strict';
  var TLM = global.TLM, U = TLM.Utils;

  var R = TLM.Renderer = {
    canvas: null, ctx: null,
    w: 0, h: 0, dpr: 1,
    envIndex: 0
  };

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  R.environments = [
    { key: 'grove', name: 'Ember Grove', desc: 'Where the last trees remember fire.', unlockAt: 0,
      swatch: 'linear-gradient(160deg,#123036,#0a1216 60%,#3a2410)' },
    { key: 'roofs', name: 'Rain Rooftops', desc: 'A sleeping city under falling water.', unlockAt: 20,
      swatch: 'linear-gradient(160deg,#1b2c3e,#0a1018 60%,#2b2018)' },
    { key: 'hollow', name: 'Frozen Hollow', desc: 'The cold keeps its own silence.', unlockAt: 45,
      swatch: 'linear-gradient(160deg,#173451,#081429 65%,#4b6f86)' },
    { key: 'ash', name: 'Ashen Waste', desc: 'Nothing grows. Something still burns.', unlockAt: 90,
      swatch: 'linear-gradient(160deg,#2a1610,#0a0707 60%,#5a1e10)' },
    { key: 'aurora', name: 'Aurora Shore', desc: 'The sky still dreams in colour.', unlockAt: 150,
      swatch: 'linear-gradient(160deg,#0b2a30,#060914 65%,#1c5a4a)' }
  ];

  var decor = {};
  function buildDecor() {
    var r = mulberry32(9137);
    decor.trees = [];
    for (var i = 0; i < 16; i++) decor.trees.push({ x: r(), s: 0.55 + r() * 0.9, lean: (r() - 0.5) * 0.14, seed: r() * 100 });
    decor.buildings = [];
    for (var j = 0; j < 22; j++) {
      var wins = [];
      for (var k = 0; k < 8; k++) wins.push(r() > 0.55 ? r() : 0);
      decor.buildings.push({ x: j / 22 + (r() - 0.5) * 0.01, w: 0.03 + r() * 0.045, h: 0.18 + r() * 0.3, wins: wins, seed: r() * 100 });
    }
    decor.stars = [];
    for (var s = 0; s < 90; s++) decor.stars.push({ x: r(), y: r() * 0.62, s: 0.4 + r() * 1.4, p: r() * 6.28 });
    decor.embers = [];
    for (var e = 0; e < 34; e++) decor.embers.push({ x: r(), y: r(), s: 0.6 + r() * 1.8, p: r() * 6.28, sp: 0.2 + r() * 0.6 });
    decor.snow = [];
    for (var n = 0; n < 46; n++) decor.snow.push({ x: r(), y: r(), s: 0.6 + r() * 1.8, p: r() * 6.28, sp: 0.15 + r() * 0.5 });
    decor.spires = [];
    for (var q = 0; q < 12; q++) decor.spires.push({ x: r(), w: 0.02 + r() * 0.06, h: 0.1 + r() * 0.28 });
  }
  buildDecor();

  R.init = function (canvasEl) {
    R.canvas = canvasEl;
    R.ctx = canvasEl.getContext('2d', { alpha: false });
  };

  R.resize = function (cssW, cssH, dpr) {
    R.w = Math.max(1, cssW); R.h = Math.max(1, cssH);
    R.dpr = Math.min(dpr || 1, 2);
    R.canvas.width = Math.round(R.w * R.dpr);
    R.canvas.height = Math.round(R.h * R.dpr);
    R.canvas.style.width = '100%';
    R.canvas.style.height = '100%';
    R.ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  };

  R.clear = function () {
    var c = R.ctx;
    c.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    c.clearRect(0, 0, R.w, R.h);
  };

  function grad(c, x0, y0, x1, y1, stops) {
    var g = c.createLinearGradient(x0, y0, x1, y1);
    for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }
  function radial(c, x, y, r, stops) {
    var g = c.createRadialGradient(x, y, 0, x, y, r);
    for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }
  function ellipse(c, x, y, rx, ry, fill) {
    c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, U.TAU); c.fillStyle = fill; c.fill();
  }

  // ------------------------- Environment painters -------------------------
  function stars(c, t, alpha) {
    for (var i = 0; i < decor.stars.length; i++) {
      var s = decor.stars[i];
      var tw = 0.55 + 0.45 * Math.sin(t * 1.4 + s.p);
      c.globalAlpha = alpha * tw;
      c.fillStyle = '#dfe9ff';
      c.fillRect(s.x * R.w, s.y * R.h, s.s, s.s);
    }
    c.globalAlpha = 1;
  }

  function horizonGlow(c, x, y, rx, ry, rgb, a) {
    c.fillStyle = radial(c, x, y, ry, [[0, 'rgba(' + rgb + ',' + a + ')'], [1, 'rgba(' + rgb + ',0)']]);
    c.save(); c.translate(x, y); c.scale(1, ry / rx); c.translate(-x, -y);
    c.beginPath(); c.arc(x, y, rx, 0, U.TAU); c.fill(); c.restore();
  }

  function paintGrove(c, w, h, t, calm) {
    c.fillStyle = grad(c, 0, 0, 0, h, [[0, '#0c2024'], [0.55, '#081218'], [1, '#05080c']]);
    c.fillRect(0, 0, w, h);
    horizonGlow(c, w * 0.5, h * 0.72, w * 0.8, h * 0.45, '120,72,26', 0.22);
    stars(c, t, 0.16);
    // layered distant hills & nocturnal mist
    c.fillStyle = 'rgba(10,20,22,0.82)';
    c.beginPath(); c.moveTo(0, h * 0.72);
    for (var x = 0; x <= w; x += 36) c.lineTo(x, h * (0.66 + 0.055 * U.noise1(x * 0.006)));
    c.lineTo(w, h); c.lineTo(0, h); c.fill();

    // subtle drifting forest mist band
    if (!calm) {
      c.fillStyle = radial(c, w * 0.5 + Math.sin(t * 0.15) * 30, h * 0.8, w * 0.65, [
        [0, 'rgba(32,58,64,0.16)'], [1, 'rgba(12,24,28,0)']
      ]);
      c.fillRect(0, h * 0.56, w, h * 0.34);
    }

    // trees from both edges, leaving a clearing in the middle
    for (var i = 0; i < decor.trees.length; i++) {
      var tr = decor.trees[i];
      var side = i % 2 === 0 ? -1 : 1;
      var tx = side < 0 ? tr.x * w * 0.46 : w - tr.x * w * 0.46;
      var ty = h * (0.96 + tr.s * 0.02);
      var th = h * (0.32 + tr.s * 0.35);
      var sway = Math.sin(t * 0.5 + tr.seed) * (calm ? 0.4 : 1.2);
      c.save(); c.translate(tx, ty); c.rotate(tr.lean + sway * 0.002);
      c.fillStyle = '#050a0c';
      c.fillRect(-2 - tr.s * 2, -th, 5 + tr.s * 4, th);
      for (var b = 0; b < 4; b++) {
        var by = -th * (0.38 + b * 0.19), br = w * (0.052 + tr.s * 0.022) * (1 - b * 0.16);
        ellipse(c, 0, by, br, br * 0.48, '#04090b');
      }
      // warm rim light facing the center clearing
      c.strokeStyle = 'rgba(255,155,65,' + (0.06 + 0.045 * tr.s) + ')';
      c.lineWidth = 1.5;
      var rimX = side < 0 ? 2 + tr.s * 1.5 : -2 - tr.s * 1.5;
      c.beginPath(); c.moveTo(rimX, -th * 0.82); c.lineTo(rimX, -th * 0.08); c.stroke();
      c.restore();
    }
    // fireflies with soft bokeh glow
    for (var f = 0; f < 16; f++) {
      var d = decor.embers[f];
      var fx = (d.x * w + Math.sin(t * 0.4 + d.p) * 18) % w;
      var fy = h * (0.35 + d.y * 0.52) + Math.cos(t * 0.6 + d.p) * 12;
      var fa = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2 + d.p));
      if (!calm) {
        c.globalAlpha = fa * 0.28;
        ellipse(c, fx, fy, d.s * 3.4, d.s * 3.4, '#ffae4d');
      }
      c.globalAlpha = fa;
      ellipse(c, fx, fy, d.s, d.s, '#ffdf96');
    }
    c.globalAlpha = 1;
    // mossy ground
    c.fillStyle = grad(c, 0, h * 0.85, 0, h, [[0, '#0c1210'], [0.4, '#080b0a'], [1, '#040506']]);
    c.fillRect(0, h * 0.85, w, h * 0.15);
    c.strokeStyle = 'rgba(90,120,90,0.08)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(0, h * 0.855); c.lineTo(w, h * 0.855); c.stroke();
  }

  function paintRoofs(c, w, h, t, calm) {
    c.fillStyle = grad(c, 0, 0, 0, h, [[0, '#162537'], [0.6, '#0a111c'], [1, '#05080e']]);
    c.fillRect(0, 0, w, h);
    horizonGlow(c, w * 0.62, h * 0.62, w * 0.7, h * 0.4, '60,90,130', 0.22);
    stars(c, t, 0.1);
    // distant hazy skyline layer
    c.fillStyle = 'rgba(11,18,28,0.85)';
    for (var i2 = 0; i2 < decor.buildings.length; i2 += 2) {
      var b2 = decor.buildings[i2];
      c.fillRect(b2.x * w - 12, h * 0.74 - b2.h * h * 1.15, b2.w * w * 1.25, b2.h * h * 1.15);
    }
    // foreground buildings & lit windows
    for (var i = 0; i < decor.buildings.length; i++) {
      var b = decor.buildings[i];
      var bx = b.x * w, bw = b.w * w, bh = b.h * h;
      c.fillStyle = '#060b13';
      c.fillRect(bx, h * 0.8 - bh, bw, bh);
      c.fillStyle = 'rgba(130,170,210,0.05)';
      c.fillRect(bx, h * 0.8 - bh, bw, 2);
      for (var k = 0; k < b.wins.length; k++) {
        if (!b.wins[k]) continue;
        var flick = 0.4 + 0.35 * Math.sin(t * 0.7 + b.seed + k);
        c.fillStyle = 'rgba(255,186,96,' + (0.14 + flick * 0.24) + ')';
        c.fillRect(bx + bw * 0.18 + (k % 2) * bw * 0.35, h * 0.8 - bh + 8 + Math.floor(k / 2) * 12, bw * 0.18, 4);
      }
    }
    // background rain
    c.strokeStyle = 'rgba(170,200,225,0.1)'; c.lineWidth = 1;
    for (var r = 0; r < 40; r++) {
      var rx = ((r * 137.5 + t * 60) % (w + 40)) - 20;
      var ry = ((r * 79.3 + t * 420) % (h + 60)) - 30;
      c.beginPath(); c.moveTo(rx, ry); c.lineTo(rx - 4, ry + 16); c.stroke();
    }
    // wet rooftop + puddle ripples
    c.fillStyle = grad(c, 0, h * 0.82, 0, h, [[0, '#0e1824'], [1, '#04070c']]);
    c.fillRect(0, h * 0.82, w, h * 0.18);
    c.fillStyle = 'rgba(160,200,235,0.08)'; c.fillRect(0, h * 0.82, w, 2);
    if (!calm) {
      for (var rp = 0; rp < 5; rp++) {
        var phase = (t * 0.8 + rp * 0.37) % 1;
        var rpx = ((rp * 0.21 + 0.11) * w) % w;
        var rpy = h * (0.86 + (rp % 3) * 0.035);
        c.strokeStyle = 'rgba(175,215,245,' + ((1 - phase) * 0.14) + ')';
        c.lineWidth = 1;
        c.beginPath(); c.ellipse(rpx, rpy, 4 + phase * 18, 1.5 + phase * 4.5, 0, 0, U.TAU); c.stroke();
      }
    }
    // reflection of the flame
    horizonGlow(c, w * 0.5, h * 0.93, w * 0.18, h * 0.12, '255,150,60', 0.12);
  }

  function paintHollow(c, w, h, t, calm) {
    c.fillStyle = grad(c, 0, 0, 0, h, [[0, '#122a44'], [0.55, '#0a1729'], [1, '#050c17']]);
    c.fillRect(0, 0, w, h);
    horizonGlow(c, w * 0.5, h * 0.7, w * 0.85, h * 0.4, '70,140,200', 0.22);
    stars(c, t, 0.22);
    // ice cliffs
    c.fillStyle = 'rgba(20,44,68,0.85)';
    c.beginPath(); c.moveTo(0, h);
    var pts = 9;
    for (var i = 0; i <= pts; i++) {
      var px = (i / pts) * w;
      var py = h * (0.62 + 0.14 * Math.abs(Math.sin(i * 1.7)) + 0.05 * U.noise1(i * 2.1));
      c.lineTo(px, py);
      if (i < pts) c.lineTo(px + w / pts / 2, py + h * 0.08);
    }
    c.lineTo(w, h); c.fill();
    // snow
    for (var s = 0; s < decor.snow.length; s++) {
      var d = decor.snow[s];
      var sx = (d.x * w + Math.sin(t * 0.3 + d.p) * 24) % w;
      var sy = ((d.y * h + t * d.sp * 22) % (h + 20)) - 10;
      c.globalAlpha = 0.25 + 0.3 * (0.5 + 0.5 * Math.sin(t + d.p));
      ellipse(c, sx, sy, d.s, d.s, '#dcefff');
    }
    c.globalAlpha = 1;
    // snow ground
    c.fillStyle = grad(c, 0, h * 0.84, 0, h, [[0, '#26435c'], [0.3, '#16293c'], [1, '#0a1422']]);
    c.fillRect(0, h * 0.84, w, h * 0.16);
    c.strokeStyle = 'rgba(190,225,255,0.12)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(0, h * 0.845); c.lineTo(w, h * 0.845); c.stroke();
    for (var g = 0; g < 12; g++) {
      c.globalAlpha = 0.08 + 0.1 * Math.sin(t + g);
      c.fillRect((g * 0.087 * w) % w, h * (0.88 + (g % 3) * 0.03), 2, 2);
    }
    c.globalAlpha = 1;
  }

  function paintAsh(c, w, h, t, calm) {
    c.fillStyle = grad(c, 0, 0, 0, h, [[0, '#1a0e0b'], [0.55, '#0c0707'], [1, '#060404']]);
    c.fillRect(0, 0, w, h);
    horizonGlow(c, w * 0.5, h * 0.72, w * 0.9, h * 0.42, '190,45,18', 0.25);
    // ash clouds
    for (var i = 0; i < 9; i++) {
      var d = decor.embers[i];
      var cx = ((d.x * w + t * 7) % (w + 200)) - 100;
      var cy = h * (0.12 + d.y * 0.4);
      c.globalAlpha = 0.05 + 0.04 * d.s;
      ellipse(c, cx, cy, w * 0.16 * d.s, h * 0.07 * d.s, '#7a4a3a');
    }
    c.globalAlpha = 1;
    // spires
    c.fillStyle = '#070505';
    for (var q = 0; q < decor.spires.length; q++) {
      var sp = decor.spires[q], sx = sp.x * w, sw = sp.w * w, sh = sp.h * h;
      c.beginPath(); c.moveTo(sx, h * 0.86); c.lineTo(sx + sw * 0.5, h * 0.86 - sh); c.lineTo(sx + sw, h * 0.86); c.fill();
    }
    // rising embers
    for (var e = 0; e < decor.embers.length; e++) {
      var em = decor.embers[e];
      var ex = (em.x * w + Math.sin(t * em.sp + em.p) * 22) % w;
      var ey = h - ((t * em.sp * 30 + em.y * h) % h);
      c.globalAlpha = 0.3 + 0.4 * (0.5 + 0.5 * Math.sin(t * 2 + em.p));
      ellipse(c, ex, ey, em.s, em.s, '#ff8a3c');
    }
    c.globalAlpha = 1;
    // burnt ground with glowing cracks
    c.fillStyle = grad(c, 0, h * 0.84, 0, h, [[0, '#120a08'], [1, '#050303']]);
    c.fillRect(0, h * 0.84, w, h * 0.16);
    c.strokeStyle = 'rgba(255,90,30,0.18)'; c.lineWidth = 1;
    for (var cr = 0; cr < 6; cr++) {
      var cxp = (cr * 0.17 * w + 30) % w;
      c.beginPath(); c.moveTo(cxp, h); c.lineTo(cxp + 14, h * 0.9); c.lineTo(cxp + 8, h * 0.85); c.stroke();
    }
  }

  function paintAurora(c, w, h, t, calm) {
    c.fillStyle = grad(c, 0, 0, 0, h, [[0, '#061225'], [0.55, '#060c18'], [1, '#04070f']]);
    c.fillRect(0, 0, w, h);
    stars(c, t, 0.4);
    // aurora ribbons
    c.save(); c.globalCompositeOperation = 'screen';
    for (var band = 0; band < 3; band++) {
      var hue = ['rgba(80,220,170,', 'rgba(90,160,220,', 'rgba(170,110,220,'][band];
      c.beginPath();
      for (var x = 0; x <= w; x += 16) {
        var y = h * (0.12 + band * 0.05) + Math.sin(x * 0.006 + t * 0.35 + band) * h * 0.07 + Math.sin(x * 0.013 - t * 0.2) * h * 0.02;
        if (x === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
      for (var x2 = w; x2 >= 0; x2 -= 16) {
        var y2 = h * (0.34 + band * 0.05) + Math.sin(x2 * 0.006 + t * 0.35 + band) * h * 0.09;
        c.lineTo(x2, y2);
      }
      c.closePath();
      c.fillStyle = grad(c, 0, h * 0.1, 0, h * 0.45, [[0, hue + '0)'], [0.5, hue + (0.1 - band * 0.02) + ')'], [1, hue + '0)']]);
      c.fill();
    }
    c.restore();
    // mountains
    c.fillStyle = 'rgba(6,14,22,0.92)';
    c.beginPath(); c.moveTo(0, h * 0.72);
    for (var m = 0; m <= 8; m++) c.lineTo((m / 8) * w, h * (0.6 + 0.1 * Math.abs(Math.sin(m * 2.3))));
    c.lineTo(w, h); c.lineTo(0, h); c.fill();
    // water
    c.fillStyle = grad(c, 0, h * 0.74, 0, h, [[0, '#0a2030'], [1, '#040a14']]);
    c.fillRect(0, h * 0.74, w, h * 0.26);
    c.strokeStyle = 'rgba(120,220,190,0.08)'; c.lineWidth = 1;
    for (var s = 0; s < 22; s++) {
      var sy = h * 0.76 + (s / 22) * h * 0.24;
      var sx = ((s * 97 + t * 12) % (w + 80)) - 40;
      c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + 30 + s, sy); c.stroke();
    }
    horizonGlow(c, w * 0.5, h * 0.9, w * 0.13, h * 0.12, '255,150,60', 0.09);
  }

  var painters = [paintGrove, paintRoofs, paintHollow, paintAsh, paintAurora];

  R.drawBackground = function (envIndex, time, calm) {
    var c = R.ctx, w = R.w, h = R.h;
    R.envIndex = envIndex;
    R.clear();
    (painters[envIndex] || painters[0])(c, w, h, time, calm);
  };

  // Dynamic warm light pool cast by the burning matchstick onto the world.
  R.drawFlameLight = function (flame, time, reduced) {
    if (!flame || flame.health <= 0) return;
    var c = R.ctx, w = R.w, h = R.h;
    var hp = U.clamp(flame.health / 100, 0, 1);
    var pulse = reduced ? 0 : Math.sin(time * 5.5) * 0.04 + U.noise1(time * 3.1) * 0.03;
    var radius = Math.min(w, h) * (0.28 + hp * 0.24) * (1 + pulse);

    c.save();
    c.globalCompositeOperation = 'screen';
    c.fillStyle = radial(c, flame.x, flame.y - 12, radius, [
      [0, 'rgba(255,165,70,' + (0.14 + hp * 0.14) + ')'],
      [0.45, 'rgba(255,115,38,' + (0.05 + hp * 0.06) + ')'],
      [1, 'rgba(255,90,25,0)']
    ]);
    c.beginPath();
    c.arc(flame.x, flame.y - 12, radius, 0, U.TAU);
    c.fill();

    // subtle warm pool reflected on the ground below the matchstick
    c.translate(flame.x, flame.y + 48);
    c.scale(1.6, 0.42);
    var groundR = 46 + hp * 58;
    c.fillStyle = radial(c, 0, 0, groundR, [
      [0, 'rgba(255,160,70,' + (0.16 + hp * 0.14) + ')'],
      [1, 'rgba(255,110,35,0)']
    ]);
    c.beginPath(); c.arc(0, 0, groundR, 0, U.TAU); c.fill();
    c.restore();
  };

  // Mysterious shadow that passes behind the matchstick.
  R.drawShadow = function (shadow) {
    if (!shadow || shadow.alpha <= 0.001) return;
    var c = R.ctx, w = R.w, h = R.h;
    var x = shadow.x * w, y = h * 0.74;
    var sc = 1 + shadow.progress * 0.32;
    c.save();
    c.globalAlpha = shadow.alpha * 0.56;
    c.fillStyle = '#010308';
    c.beginPath();
    c.moveTo(x - 66 * sc, h);
    c.bezierCurveTo(x - 58 * sc, y - 62 * sc, x - 26 * sc, y - 122 * sc, x, y - 130 * sc);
    c.bezierCurveTo(x + 26 * sc, y - 122 * sc, x + 58 * sc, y - 62 * sc, x + 66 * sc, h);
    c.fill();
    // faint eerie eyes
    c.globalAlpha = shadow.alpha * 0.45; c.fillStyle = 'rgba(255,170,90,0.65)';
    c.beginPath(); c.arc(x - 10 * sc, y - 106 * sc, 2.1, 0, U.TAU); c.arc(x + 10 * sc, y - 106 * sc, 2.1, 0, U.TAU); c.fill();
    c.restore();
  };

  // Blue cold wash + frost rim + wind streaks in front of the world.
  R.drawWeather = function (weather, time, reduced) {
    var c = R.ctx, w = R.w, h = R.h;
    if (weather.cold > 0.001) {
      c.save();
      c.fillStyle = 'rgba(80,150,210,' + (weather.cold * 0.16) + ')';
      c.fillRect(0, 0, w, h);
      // icy edge frost glow
      var frost = c.createRadialGradient(w * 0.5, h * 0.55, Math.min(w, h) * 0.25, w * 0.5, h * 0.55, Math.max(w, h) * 0.72);
      frost.addColorStop(0, 'rgba(130,205,255,0)');
      frost.addColorStop(1, 'rgba(130,205,255,' + (weather.cold * 0.22) + ')');
      c.fillStyle = frost;
      c.fillRect(0, 0, w, h);

      c.globalAlpha = weather.cold * 0.5;
      for (var b = 0; b < 4; b++) {
        var by = ((time * 14 + b * h / 4) % (h + 120)) - 60;
        c.fillStyle = radial(c, w * 0.5, by, w * 0.7, [[0, 'rgba(150,210,255,0.12)'], [1, 'rgba(150,210,255,0)']]);
        c.fillRect(0, by - 60, w, 120);
      }
      c.restore();
    }
    if (weather.wind > 0.05 && !reduced) {
      c.save(); c.strokeStyle = 'rgba(220,235,248,' + (weather.wind * 0.085) + ')'; c.lineWidth = 1.1;
      for (var i = 0; i < 12; i++) {
        var yy = (i / 12) * h + Math.sin(time * 1.4 + i) * 9;
        var xx = ((time * 140 * weather.windDir + i * 130) % (w + 220)) - 110;
        c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx + 68 * weather.windDir, yy + 3); c.stroke();
      }
      c.restore();
    }
  };

  R.drawVignette = function (danger) {
    var c = R.ctx, w = R.w, h = R.h;
    var g = c.createRadialGradient(w * 0.5, h * 0.62, Math.min(w, h) * 0.18, w * 0.5, h * 0.6, Math.max(w, h) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,' + (0.55 + (danger || 0) * 0.15) + ')');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  };

  // The cupped hand shield. Local +x points away from the flame.
  R.drawShield = function (shield) {
    if (!shield || shield.alpha <= 0.01) return;
    var c = R.ctx;
    var size = shield.size || 1;
    c.save();
    c.translate(shield.x, shield.y);
    c.rotate(shield.angle);
    c.scale(size, size);
    c.globalAlpha = shield.alpha;

    // soft warm bounce light on the palm
    c.fillStyle = radial(c, -6, 0, 36, [[0, 'rgba(255,175,85,0.22)'], [1, 'rgba(255,175,85,0)']]);
    c.beginPath(); c.arc(-6, 0, 36, 0, U.TAU); c.fill();

    // subtle outer protective crescent aura
    c.strokeStyle = 'rgba(255,215,155,' + (0.14 + (shield.blockFlash || 0) * 0.35) + ')';
    c.lineWidth = 1.2;
    c.beginPath(); c.arc(-2, 0, 29, -1.05, 1.05); c.stroke();

    // palm — a crescent cupped toward the flame (-x)
    var skin = grad(c, -10, -20, 22, 20, [[0, '#f4cba3'], [0.55, '#d99e72'], [1, '#7f4c30']]);
    c.beginPath();
    c.moveTo(-6, -21);
    c.bezierCurveTo(14, -25, 23, -13, 21, 0);
    c.bezierCurveTo(23, 13, 14, 25, -6, 21);
    c.bezierCurveTo(5, 12, 5, -12, -6, -21);
    c.closePath();
    c.fillStyle = skin; c.fill();
    c.strokeStyle = 'rgba(55,28,16,0.6)'; c.lineWidth = 1.4; c.stroke();

    // fingers along the outer edge with warm/shadow depth
    c.lineCap = 'round';
    var fingers = [[8, -16, 22, -20], [12, -6, 26, -8], [12, 6, 26, 8], [8, 16, 21, 20]];
    for (var i = 0; i < fingers.length; i++) {
      var f = fingers[i];
      c.strokeStyle = 'rgba(70,36,20,0.45)'; c.lineWidth = 8.4;
      c.beginPath(); c.moveTo(f[0], f[1]); c.lineTo(f[2], f[3]); c.stroke();
      c.strokeStyle = '#e4af86'; c.lineWidth = 6.6;
      c.beginPath(); c.moveTo(f[0], f[1]); c.lineTo(f[2], f[3]); c.stroke();
    }
    // thumb
    c.strokeStyle = 'rgba(70,36,20,0.45)'; c.lineWidth = 9.4;
    c.beginPath(); c.moveTo(-3, 17); c.lineTo(9, 26); c.stroke();
    c.strokeStyle = '#e7b58e'; c.lineWidth = 7.4;
    c.beginPath(); c.moveTo(-3, 17); c.lineTo(9, 26); c.stroke();
    c.lineCap = 'butt';

    // inner rim glow from the flame
    c.strokeStyle = 'rgba(255,215,150,' + (0.4 + (shield.blockFlash || 0) * 0.58) + ')';
    c.lineWidth = 2 + (shield.blockFlash || 0) * 3;
    c.beginPath(); c.moveTo(-6, -18); c.bezierCurveTo(3, -9, 3, 9, -6, 18); c.stroke();

    if (shield.blockFlash > 0.01) {
      c.globalAlpha = shield.alpha * shield.blockFlash;
      c.strokeStyle = '#fff0c8'; c.lineWidth = 2.2;
      c.beginPath(); c.arc(0, 0, 28 + shield.blockFlash * 9, -1.2, 1.2); c.stroke();
    }
    c.restore();
  };

})(window);
