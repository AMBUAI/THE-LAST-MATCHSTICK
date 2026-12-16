/* ============================================================
   flame.js — the last matchstick: health states, dynamic flame,
   tiny expression, and rising smoke when it weakens.
   ============================================================ */
(function (global) {
  'use strict';
  var TLM = global.TLM, U = TLM.Utils;

  function radial(c, x, y, r, stops) {
    var g = c.createRadialGradient(x, y, 0, x, y, r);
    for (var i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  }

  function Flame(x, y) {
    this.x = x; this.y = y;
    this.health = 100;
    this.flicker = 0;
    this.hurtFlash = 0;
    this.bob = 0;
    this.blink = 0;
    this.blinkTimer = U.rand(2, 5);
    this.smoke = [];
    this.embers = [];
    this.smokeClock = 0;
    this.emberClock = 0;
    this.extinguishTime = 0;
  }

  Flame.prototype.reset = function (x, y) {
    this.x = x; this.y = y;
    this.health = 100;
    this.flicker = 0; this.hurtFlash = 0; this.bob = 0;
    this.smoke.length = 0; this.embers.length = 0;
    this.smokeClock = 0; this.emberClock = 0; this.extinguishTime = 0;
  };

  Flame.prototype.state = function () {
    if (this.health <= 0) return 'extinguished';
    if (this.health < 25) return 'critical';
    if (this.health < 55) return 'weak';
    return 'healthy';
  };

  Flame.prototype.damage = function (amount) {
    this.health = U.clamp(this.health - amount, 0, 100);
    this.hurtFlash = Math.min(1, this.hurtFlash + 0.7);
    if (this.health <= 0) this.extinguishTime = 0.0001;
  };

  Flame.prototype.heal = function (amount) {
    this.health = U.clamp(this.health + amount, 0, 100);
  };

  Flame.prototype.update = function (dt, time, threat, reduced) {
    this.flicker += dt * (2.5 + threat * 4);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.2);
    this.bob = Math.sin(time * 1.7) * 0.7 + U.noise1(time * 2.3) * 0.6;

    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) { this.blink = 0.16; this.blinkTimer = U.rand(2.5, 6); }
    this.blink = Math.max(0, this.blink - dt);

    if (this.health <= 0) this.extinguishTime += dt;

    // smoke when weak or out
    var st = this.state();
    var rate = st === 'extinguished' ? 14 : (st === 'critical' ? 8 : (st === 'weak' ? 3.5 : 0));
    if (reduced) rate *= 0.5;
    this.smokeClock += dt * rate;
    while (this.smokeClock >= 1) {
      this.smokeClock -= 1;
      if (this.smoke.length > (reduced ? 12 : 26)) break;
      this.smoke.push({
        x: this.x + U.rand(-2, 2), y: this.y - 12 - U.rand(0, 6),
        vx: U.rand(-6, 6), vy: -U.rand(16, 30),
        life: 0, max: U.rand(1.1, 2.2), r: U.rand(2, 5), seed: U.rand(0, 10)
      });
    }
    for (var i = this.smoke.length - 1; i >= 0; i--) {
      var s = this.smoke[i];
      s.life += dt;
      s.x += (s.vx + Math.sin(time * 1.4 + s.seed) * 7) * dt;
      s.y += s.vy * dt;
      s.vy *= (1 - dt * 0.25);
      if (s.life >= s.max) this.smoke.splice(i, 1);
    }

    // subtle ascending golden ember sparks when burning
    var emberRate = st === 'extinguished' ? 0 : (st === 'healthy' ? 4.2 : 1.6);
    if (reduced) emberRate *= 0.4;
    this.emberClock += dt * emberRate;
    while (this.emberClock >= 1) {
      this.emberClock -= 1;
      if (this.embers.length > (reduced ? 6 : 16)) break;
      this.embers.push({
        x: this.x + U.rand(-4, 4), y: this.y - 18 - U.rand(0, 10),
        vx: U.rand(-9, 9), vy: -U.rand(26, 48),
        life: 0, max: U.rand(0.65, 1.35), r: U.rand(0.8, 1.8), seed: U.rand(0, 10)
      });
    }
    for (var j = this.embers.length - 1; j >= 0; j--) {
      var em = this.embers[j];
      em.life += dt;
      em.x += (em.vx + Math.sin(time * 3.1 + em.seed) * 10) * dt;
      em.y += em.vy * dt;
      em.vy *= (1 - dt * 0.35);
      if (em.life >= em.max) this.embers.splice(j, 1);
    }
  };

  Flame.prototype.drawSmoke = function (c) {
    for (var i = 0; i < this.smoke.length; i++) {
      var s = this.smoke[i], p = s.life / s.max;
      c.globalAlpha = (1 - p) * 0.24;
      c.fillStyle = '#aab3c0';
      c.beginPath();
      c.arc(s.x, s.y, s.r + p * 9, 0, U.TAU);
      c.fill();
    }
    c.globalAlpha = 1;
  };

  Flame.prototype.drawEmbers = function (c) {
    if (!this.embers.length) return;
    c.save();
    c.globalCompositeOperation = 'screen';
    for (var i = 0; i < this.embers.length; i++) {
      var em = this.embers[i], p = em.life / em.max;
      c.globalAlpha = (1 - p) * 0.78;
      c.fillStyle = p < 0.4 ? '#ffe8a3' : '#ff8c3a';
      c.beginPath();
      c.arc(em.x, em.y, em.r * (1 - p * 0.45), 0, U.TAU);
      c.fill();
    }
    c.restore();
  };

  // Draw the flame + matchstick. Called with the world transform already set.
  Flame.prototype.draw = function (c, time, reduced) {
    var st = this.state();
    var h = this.health / 100;
    var x = this.x, y = this.y + this.bob;
    var f = Math.sin(this.flicker) * 0.5 + Math.sin(this.flicker * 2.3) * 0.28 + U.noise1(time * 3) * 0.22;

    this.drawSmoke(c);

    if (st !== 'extinguished') {
      // soft warm atmospheric bloom around the flame
      c.save();
      c.globalCompositeOperation = 'screen';
      var haloR = (42 + h * 72) * (1 + f * 0.06);
      c.fillStyle = radial(c, x, y - 14, haloR, [
        [0, 'rgba(255,195,95,' + (0.24 + h * 0.2) + ')'],
        [0.38, 'rgba(255,130,45,' + (0.09 + h * 0.09) + ')'],
        [1, 'rgba(255,100,30,0)']
      ]);
      c.beginPath(); c.arc(x, y - 14, haloR, 0, U.TAU); c.fill();
      c.restore();
    }

    // matchstick body
    var lean = f * 1.3;
    c.save();
    c.translate(x, y);
    c.rotate(lean * 0.02);

    // soft cast shadow under the stick
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.beginPath(); c.ellipse(0, 47, 10, 3.2, 0, 0, U.TAU); c.fill();

    var wood = c.createLinearGradient(-4, 0, 5, 0);
    wood.addColorStop(0, '#5a381d');
    wood.addColorStop(0.32, '#a67643');
    wood.addColorStop(0.58, '#d5a870');
    wood.addColorStop(1, '#4c2f19');
    c.fillStyle = wood;
    c.beginPath();
    c.moveTo(-3.4, -2); c.lineTo(3.4, -2); c.lineTo(2.5, 46); c.lineTo(-2.1, 46); c.closePath(); c.fill();

    // subtle warm rim highlight on top of stick
    if (st !== 'extinguished') {
      c.strokeStyle = 'rgba(255,205,120,' + (0.2 + h * 0.35) + ')';
      c.lineWidth = 0.8;
      c.beginPath(); c.moveTo(-1.2, 5); c.lineTo(-1, 24); c.stroke();
    }

    // charred match head & sulfur tip
    var tipColor = st === 'extinguished' ? '#1c120f' : '#5e2110';
    c.fillStyle = tipColor;
    c.beginPath();
    c.ellipse(0, 1.8, 3.8, 4.8, 0, 0, U.TAU);
    c.fill();
    // glowing coal rim on match head
    var emberAlpha = st === 'extinguished' ? Math.max(0, 0.7 - this.extinguishTime * 0.25) : (0.35 + h * 0.45);
    if (emberAlpha > 0.02) {
      c.strokeStyle = 'rgba(255,110,40,' + emberAlpha + ')';
      c.lineWidth = 1.2;
      c.beginPath(); c.arc(0, 0.5, 3.2, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
    }
    c.restore();

    if (st === 'extinguished') return;

    // flame size by health
    var baseH = 17 + h * 28;
    var baseW = 6.5 + h * 7.5;
    var tipX = x + f * (5 + (1 - h) * 6);
    var tipY = y - baseH * (1 + f * 0.05);
    var wobble = reduced ? 0.35 : 1;

    function flamePath(scaleW, scaleH, ox, oy) {
      c.beginPath();
      c.moveTo(x, y + 2 + oy);
      c.bezierCurveTo(x - baseW * scaleW, y - baseH * 0.25 * scaleH + oy, x - baseW * 0.7 * scaleW + f * 3 * wobble, y - baseH * 0.72 * scaleH + oy, tipX + ox, tipY + oy);
      c.bezierCurveTo(x + baseW * 0.7 * scaleW + f * 3 * wobble, y - baseH * 0.72 * scaleH + oy, x + baseW * scaleW, y - baseH * 0.25 * scaleH + oy, x, y + 2 + oy);
      c.closePath();
    }

    // outer luminous tongue
    var outerGrad = c.createLinearGradient(x, tipY, x, y + 2);
    if (st === 'critical') {
      outerGrad.addColorStop(0, 'rgba(220,55,25,0.88)');
      outerGrad.addColorStop(1, 'rgba(170,35,18,0.92)');
    } else {
      outerGrad.addColorStop(0, 'rgba(255,110,32,0.9)');
      outerGrad.addColorStop(0.65, 'rgba(255,145,45,0.94)');
      outerGrad.addColorStop(1, 'rgba(220,75,28,0.92)');
    }
    flamePath(1, 1, 0, 0); c.fillStyle = outerGrad; c.fill();

    // mid golden body
    var midGrad = c.createLinearGradient(x, tipY + baseH * 0.22, x, y + 2);
    if (st === 'critical') {
      midGrad.addColorStop(0, 'rgba(255,140,55,0.94)');
      midGrad.addColorStop(1, 'rgba(235,85,30,0.9)');
    } else {
      midGrad.addColorStop(0, 'rgba(255,212,92,0.96)');
      midGrad.addColorStop(1, 'rgba(255,155,48,0.95)');
    }
    flamePath(0.68, 0.74, 0, baseH * 0.05); c.fillStyle = midGrad; c.fill();

    // incandescent core
    flamePath(0.38, 0.46, 0, baseH * 0.14);
    c.fillStyle = st === 'critical' ? 'rgba(255,205,130,0.95)' : 'rgba(255,250,215,0.98)'; c.fill();

    // subtle blue base combustion tint at the wick
    if (h > 0.35) {
      c.fillStyle = 'rgba(110,175,255,' + (0.22 * h) + ')';
      c.beginPath(); c.ellipse(x, y + 0.5, 2.8, 1.8, 0, 0, U.TAU); c.fill();
    }

    // expression: two tiny eyes
    var eyeY = y - baseH * 0.32;
    var worried = 1 - h;
    var eyeH = this.blink > 0 ? 0.6 : (this.hurtFlash > 0.25 ? 0.5 : 1);
    var eyeOpen = (2.1 - worried * 0.5) * eyeH;
    c.fillStyle = 'rgba(70,30,16,0.85)';
    if (this.blink > 0 || this.hurtFlash > 0.3) {
      c.strokeStyle = 'rgba(70,30,16,0.85)'; c.lineWidth = 1.3;
      c.beginPath(); c.moveTo(x - 4.5, eyeY); c.lineTo(x - 2, eyeY); c.moveTo(x + 2, eyeY); c.lineTo(x + 4.5, eyeY); c.stroke();
    } else {
      c.beginPath(); c.ellipse(x - 3.2, eyeY, 1.35, eyeOpen, 0, 0, U.TAU); c.ellipse(x + 3.2, eyeY, 1.35, eyeOpen, 0, 0, U.TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.85)';
      c.beginPath(); c.arc(x - 3.5, eyeY - 0.6, 0.48, 0, U.TAU); c.arc(x + 2.9, eyeY - 0.6, 0.48, 0, U.TAU); c.fill();
    }
    // worried brows
    if (worried > 0.45 && this.blink <= 0) {
      c.strokeStyle = 'rgba(120,45,20,0.7)'; c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x - 5, eyeY - 3.4); c.lineTo(x - 2, eyeY - 2.6);
      c.moveTo(x + 2, eyeY - 2.6); c.lineTo(x + 5, eyeY - 3.4);
      c.stroke();
    }

    // hurt flash
    if (this.hurtFlash > 0.01) {
      c.globalAlpha = this.hurtFlash * 0.5;
      c.fillStyle = '#ff4020';
      flamePath(1.06, 1.04, 0, 0); c.fill();
      c.globalAlpha = 1;
    }

    this.drawEmbers(c);
  };

  TLM.Flame = Flame;

})(window);
