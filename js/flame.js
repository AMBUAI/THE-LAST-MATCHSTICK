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
    this.smokeClock = 0;
    this.extinguishTime = 0;
  }

  Flame.prototype.reset = function (x, y) {
    this.x = x; this.y = y;
    this.health = 100;
    this.flicker = 0; this.hurtFlash = 0; this.bob = 0;
    this.smoke.length = 0; this.smokeClock = 0; this.extinguishTime = 0;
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
  };

  Flame.prototype.drawSmoke = function (c) {
    for (var i = 0; i < this.smoke.length; i++) {
      var s = this.smoke[i], p = s.life / s.max;
      c.globalAlpha = (1 - p) * 0.22;
      c.fillStyle = '#aab3c0';
      c.beginPath();
      c.arc(s.x, s.y, s.r + p * 9, 0, U.TAU);
      c.fill();
    }
    c.globalAlpha = 1;
  };

  // Draw the flame + matchstick. Called with the world transform already set.
  Flame.prototype.draw = function (c, time, reduced) {
    var st = this.state();
    var h = this.health / 100;
    var x = this.x, y = this.y + this.bob;
    var f = Math.sin(this.flicker) * 0.5 + Math.sin(this.flicker * 2.3) * 0.28 + U.noise1(time * 3) * 0.22;

    this.drawSmoke(c);

    if (st !== 'extinguished') {
      // halo
      var haloR = (34 + h * 58) * (1 + f * 0.06);
      c.fillStyle = radial(c, x, y - 12, haloR, [
        [0, 'rgba(255,180,80,' + (0.16 + h * 0.16) + ')'],
        [0.4, 'rgba(255,130,45,' + (0.06 + h * 0.07) + ')'],
        [1, 'rgba(255,110,40,0)']
      ]);
      c.beginPath(); c.arc(x, y - 12, haloR, 0, U.TAU); c.fill();
    }

    // matchstick body
    var lean = f * 1.3;
    c.save();
    c.translate(x, y);
    c.rotate(lean * 0.02);
    var wood = c.createLinearGradient(-4, 0, 5, 0);
    wood.addColorStop(0, '#6b4425'); wood.addColorStop(0.45, '#c69760'); wood.addColorStop(1, '#5c3a20');
    c.fillStyle = wood;
    c.beginPath();
    c.moveTo(-3.2, -2); c.lineTo(3.2, -2); c.lineTo(2.4, 46); c.lineTo(-2, 46); c.closePath(); c.fill();
    // burnt tip
    var tipColor = st === 'extinguished' ? '#241712' : '#7a2b12';
    c.fillStyle = tipColor;
    c.beginPath(); c.moveTo(-3.2, -2); c.lineTo(3.2, -2); c.lineTo(2.8, 6); c.lineTo(-2.9, 6); c.closePath(); c.fill();
    c.restore();

    if (st === 'extinguished') return;

    // flame size by health
    var baseH = 16 + h * 26;
    var baseW = 6 + h * 7;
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

    // outer
    var outer = st === 'critical' ? 'rgba(230,70,35,0.85)' : 'rgba(255,120,36,0.9)';
    flamePath(1, 1, 0, 0); c.fillStyle = outer; c.fill();
    // mid
    var mid = st === 'critical' ? 'rgba(255,130,50,0.9)' : 'rgba(255,190,70,0.95)';
    flamePath(0.68, 0.72, 0, baseH * 0.06); c.fillStyle = mid; c.fill();
    // core
    flamePath(0.36, 0.44, 0, baseH * 0.16);
    c.fillStyle = st === 'critical' ? 'rgba(255,190,110,0.95)' : 'rgba(255,246,196,0.96)'; c.fill();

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
      c.fillStyle = 'rgba(255,255,255,0.8)';
      c.beginPath(); c.arc(x - 3.5, eyeY - 0.6, 0.45, 0, U.TAU); c.arc(x + 2.9, eyeY - 0.6, 0.45, 0, U.TAU); c.fill();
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
  };

  TLM.Flame = Flame;

})(window);
