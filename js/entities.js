/* ============================================================
   entities.js — hazards and the difficulty director.
   Every hazard has real position, velocity and lifetime; the
   game resolves collisions against the shield and the flame.
   ============================================================ */
(function (global) {
  'use strict';
  var TLM = global.TLM, U = TLM.Utils;

  var DIFFICULTY = {
    gentle: { rate: 0.68, damage: 0.7, regen: 1.25 },
    normal: { rate: 1.0, damage: 1.0, regen: 1.0 },
    intense: { rate: 1.38, damage: 1.35, regen: 0.8 }
  };

  function Entities() {
    this.droplets = [];
    this.debris = [];
    this.sparks = [];
    this.gust = null;
    this.wind = 0;
    this.windDir = 1;
    this.cold = 0;
    this.coldTarget = 0;
    this.coldTimer = 0;
    this.shadow = { x: -0.2, alpha: 0, progress: 0, dir: 1, timer: 6, active: false };
    this.elapsed = 0;
    this.nextGust = 9;
    this.nextCold = 26;
    this.nextShadow = 18;
    this.rainClock = 0;
    this.heavyClock = 0;
    this.difficulty = 'normal';
    this.reduced = false;
    this.intensity = 0;
  }

  Entities.prototype.reset = function () {
    this.droplets.length = 0; this.debris.length = 0; this.sparks.length = 0;
    this.gust = null; this.wind = 0; this.cold = 0; this.coldTarget = 0; this.coldTimer = 0;
    this.shadow = { x: -0.2, alpha: 0, progress: 0, dir: 1, timer: U.rand(10, 18), active: false };
    this.elapsed = 0;
    this.nextGust = U.rand(8, 12);
    this.nextCold = U.rand(24, 32);
    this.nextShadow = U.rand(14, 22);
    this.rainClock = 0; this.heavyClock = 0;
    this.intensity = 0;
  };

  Entities.prototype.setDifficulty = function (name) { this.difficulty = DIFFICULTY[name] ? name : 'normal'; };
  Entities.prototype.setReduced = function (v) { this.reduced = !!v; };
  Entities.prototype.factor = function () { return DIFFICULTY[this.difficulty]; };

  // ---- Spawners ----------------------------------------------------
  Entities.prototype.spawnDroplet = function (world, heavy, forcedX) {
    var w = world.w, h = world.h;
    var x = forcedX !== undefined ? forcedX : (U.chance(0.55) ? world.flame.x + U.rand(-w * 0.32, w * 0.32) : U.rand(0, w));
    var speed = (heavy ? U.rand(330, 430) : U.rand(240, 340)) * (0.85 + this.intensity * 0.3);
    this.droplets.push({
      x: x, y: -12,
      vx: this.wind * this.windDir * U.rand(60, 150) + U.rand(-18, 18),
      vy: speed,
      r: heavy ? U.rand(3.4, 5) : U.rand(2, 3.3),
      heavy: heavy, trail: U.rand(8, 18), dead: false
    });
  };

  Entities.prototype.spawnDebris = function (world, dir, strong) {
    var w = world.w, h = world.h;
    var leaf = U.chance(0.6);
    var x = dir > 0 ? -20 : w + 20;
    var y = U.rand(h * 0.18, h * 0.8);
    this.debris.push({
      x: x, y: y,
      vx: dir * U.rand(strong ? 90 : 35, strong ? 230 : 90) * (0.8 + this.intensity * 0.5),
      vy: U.rand(-18, 22),
      r: leaf ? U.rand(3, 6) : U.rand(1.2, 2.6),
      leaf: leaf, rot: U.rand(0, U.TAU), vr: U.rand(-4, 4),
      life: 0, max: U.rand(4, 8), dead: false
    });
  };

  Entities.prototype.spawnSplash = function (x, y, color, count, power) {
    var n = this.reduced ? Math.ceil(count * 0.45) : count;
    for (var i = 0; i < n; i++) {
      var a = U.rand(0, U.TAU), sp = U.rand(20, 90) * (power || 1);
      this.sparks.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20,
        life: 0, max: U.rand(0.25, 0.6), r: U.rand(1, 2.4), color: color || '#9fd8ff'
      });
    }
  };

  // ---- Main update -------------------------------------------------
  Entities.prototype.update = function (dt, world) {
    this.elapsed += dt;
    var el = this.elapsed;
    var d = this.factor();
    this.intensity = U.clamp((el - 4) / 95, 0, 1) * d.rate;

    // --- Gusts: warning phase spawns stirring leaves before the gust ---
    if (!this.gust && el >= this.nextGust) {
      var dir = U.chance(0.5) ? 1 : -1;
      this.gust = {
        dir: dir,
        strength: U.clamp(0.45 + this.intensity * 0.5, 0.4, 1),
        phase: 'warn', time: U.rand(1.0, 1.7), spawn: 0,
        warned: false
      };
    }
    if (this.gust) {
      var g = this.gust;
      g.time -= dt;
      if (g.phase === 'warn') {
        g.spawn -= dt;
        if (g.spawn <= 0) { g.spawn = U.rand(0.16, 0.34); this.spawnDebris(world, g.dir, false); }
        this.wind = 0;
        if (g.time <= 0) {
          g.phase = 'active'; g.time = U.rand(2.2, 3.8); g.warned = true;
          this.windDir = g.dir;
        }
      } else {
        g.spawn -= dt;
        if (g.spawn <= 0) { g.spawn = U.rand(0.09, 0.2); this.spawnDebris(world, g.dir, true); }
        this.wind = U.lerp(this.wind, g.strength, U.clamp(dt * 3, 0, 1));
        this.windDir = g.dir;
        if (g.time <= 0) {
          this.gust = null;
          this.nextGust = el + U.rand(9, 15) / (0.7 + this.intensity * 0.6);
        }
      }
    } else {
      this.wind = U.lerp(this.wind, 0, U.clamp(dt * 2.2, 0, 1));
    }

    // --- Rain ---
    if (el > 7) {
      this.rainClock -= dt;
      var rainInterval = U.lerp(0.9, 0.22, U.clamp((el - 7) / 70, 0, 1)) / d.rate;
      if (this.rainClock <= 0) {
        this.rainClock = rainInterval * U.rand(0.7, 1.4);
        this.spawnDroplet(world, false);
      }
      if (el > 24) {
        this.heavyClock -= dt;
        if (this.heavyClock <= 0) {
          this.heavyClock = U.rand(7, 13) / (0.7 + this.intensity * 0.5);
          var count = this.reduced ? 3 : U.randInt(5, 9);
          var bias = world.flame.x + U.rand(-world.w * 0.18, world.w * 0.18);
          for (var i = 0; i < count; i++) this.spawnDroplet(world, true, bias + U.rand(-70, 70));
        }
      }
    }

    // --- Cold waves ---
    if (!this.coldTarget && el >= this.nextCold) {
      this.coldTimer = U.rand(4.5, 7.5);
      this.coldTarget = 1;
    }
    if (this.coldTarget > 0) {
      this.coldTimer -= dt;
      this.cold = U.lerp(this.cold, 1, U.clamp(dt * 0.9, 0, 1));
      if (this.coldTimer <= 0) {
        this.coldTarget = 0;
        this.nextCold = el + U.rand(18, 30) / (0.7 + this.intensity * 0.4);
      }
    } else {
      this.cold = U.lerp(this.cold, 0, U.clamp(dt * 0.7, 0, 1));
    }

    // --- Mysterious shadow ---
    var sh = this.shadow;
    if (!sh.active) {
      sh.timer -= dt;
      if (sh.timer <= 0 && el > 10) {
        sh.active = true; sh.progress = 0; sh.dir = U.chance(0.5) ? 1 : -1;
        sh.x = sh.dir > 0 ? -0.2 : 1.2;
      }
    } else {
      sh.progress += dt / 4.5;
      sh.x += sh.dir * dt * 0.32;
      sh.alpha = Math.sin(U.clamp(sh.progress, 0, 1) * Math.PI) * 0.9;
      if (sh.progress >= 1) {
        sh.active = false; sh.alpha = 0;
        sh.timer = U.rand(14, 26);
      }
    }

    // --- Integrate droplets ---
    var grav = 90;
    for (var k = this.droplets.length - 1; k >= 0; k--) {
      var p = this.droplets[k];
      p.px = p.x; p.py = p.y;
      p.vy += grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.y > world.h + 30 || p.x < -60 || p.x > world.w + 60) this.droplets.splice(k, 1);
    }

    // --- Integrate debris ---
    for (var m = this.debris.length - 1; m >= 0; m--) {
      var e = this.debris[m];
      e.px = e.x; e.py = e.y;
      e.life += dt;
      e.vy += (e.leaf ? 12 : 2) * dt;
      e.x += e.vx * dt; e.y += e.vy * dt;
      e.rot += e.vr * dt;
      if (e.life > e.max || e.x < -80 || e.x > world.w + 80 || e.y > world.h + 40) this.debris.splice(m, 1);
    }

    // --- Integrate sparks ---
    for (var s = this.sparks.length - 1; s >= 0; s--) {
      var sp = this.sparks[s];
      sp.life += dt;
      sp.vy += 140 * dt;
      sp.x += sp.vx * dt; sp.y += sp.vy * dt;
      if (sp.life >= sp.max) this.sparks.splice(s, 1);
    }
  };

  Entities.prototype.draw = function (c, time) {
    // debris behind droplets
    for (var i = 0; i < this.debris.length; i++) {
      var e = this.debris[i];
      var a = U.clamp(1 - e.life / e.max, 0, 1);
      c.save(); c.globalAlpha = a * (e.leaf ? 0.85 : 0.55); c.translate(e.x, e.y); c.rotate(e.rot);
      if (e.leaf) {
        var lr = e.r * 1.65, lw = e.r * 0.72;
        c.fillStyle = '#a87842';
        c.beginPath();
        c.moveTo(-lr, 0);
        c.quadraticCurveTo(0, -lw, lr, 0);
        c.quadraticCurveTo(0, lw, -lr, 0);
        c.closePath();
        c.fill();
        c.strokeStyle = 'rgba(65,40,18,0.75)'; c.lineWidth = 0.8;
        c.beginPath(); c.moveTo(-lr * 0.9, 0); c.lineTo(lr * 0.9, 0); c.stroke();
      } else {
        c.fillStyle = 'rgba(180,190,205,0.85)';
        c.beginPath(); c.arc(0, 0, e.r, 0, U.TAU); c.fill();
      }
      c.restore();
    }
    c.globalAlpha = 1;

    // rain droplets with motion trails and specular highlights
    c.lineCap = 'round';
    for (var k = 0; k < this.droplets.length; k++) {
      var p = this.droplets[k];
      var ang = Math.atan2(p.vy, p.vx);
      var trailLen = p.trail * U.clamp(p.vy / 380, 0.25, 1.15);
      var tx = p.x - Math.cos(ang) * trailLen;
      var ty = p.y - Math.sin(ang) * trailLen;
      c.strokeStyle = p.heavy ? 'rgba(180,225,255,0.36)' : 'rgba(170,210,240,0.22)';
      c.lineWidth = p.r * 0.85;
      c.beginPath(); c.moveTo(tx, ty); c.lineTo(p.x, p.y); c.stroke();

      c.fillStyle = p.heavy ? 'rgba(210,240,255,0.88)' : 'rgba(185,220,245,0.78)';
      c.beginPath(); c.ellipse(p.x, p.y, p.r * 0.72, p.r * 1.35, ang - Math.PI / 2, 0, U.TAU); c.fill();

      c.fillStyle = 'rgba(255,255,255,0.65)';
      c.beginPath(); c.arc(p.x - p.r * 0.18, p.y + p.r * 0.25, Math.max(0.6, p.r * 0.24), 0, U.TAU); c.fill();
    }
    c.lineCap = 'butt';

    // sparks / splashes
    for (var s = 0; s < this.sparks.length; s++) {
      var sp = this.sparks[s];
      c.globalAlpha = 1 - sp.life / sp.max;
      c.fillStyle = sp.color;
      c.beginPath(); c.arc(sp.x, sp.y, sp.r, 0, U.TAU); c.fill();
    }
    c.globalAlpha = 1;
  };

  Entities.prototype.warning = function () {
    if (this.gust && this.gust.phase === 'warn') return 'wind';
    if (this.cold > 0.35) return 'cold';
    if (this.heavyClock < 0.6 && this.elapsed > 24) return 'rain';
    return '';
  };

  TLM.Entities = Entities;
  TLM.DIFFICULTY = DIFFICULTY;

})(window);
