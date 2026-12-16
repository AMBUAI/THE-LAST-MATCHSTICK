/* ============================================================
   game.js — core controller: state machine, fixed-step-safe loop,
   collision resolution, health rules, scoring and persistence.
   ============================================================ */
(function (global) {
  'use strict';
  var TLM = global.TLM, U = TLM.Utils;

  var SETTINGS_KEY = 'settings';
  var PROGRESS_KEY = 'progress';
  var RUN_KEY = 'run';

  var DEFAULT_SETTINGS = { music: true, sfx: true, reduced: false, difficulty: 'normal', environment: 0 };
  var DEFAULT_PROGRESS = { best: 0, unlocked: [0], seenIntro: false };

  function Game() {
    this.state = 'loading';
    this.time = 0;            // visual clock (always advances)
    this.elapsed = 0;         // survival time in current run
    this.score = 0;
    this.lastFrame = 0;
    this.shake = 0;
    this.lastSave = 0;
    this.lastRestart = 0;
    this.wasCold = false;
    this.reason = '';
    this.shield = {
      angle: -Math.PI / 2, targetAngle: -Math.PI / 2,
      radius: 58, targetRadius: 58,
      x: 0, y: 0, size: 1, alpha: 1, blockFlash: 0
    };
    this.settings = null;
    this.progress = null;
    this.flame = null;
    this.entities = null;
    this.pendingVictory = null;
  }

  // ----------------------------- Boot -------------------------------
  Game.prototype.boot = function () {
    var canvas = document.getElementById('game');
    TLM.Renderer.init(canvas);
    TLM.UI.init(this);
    TLM.Input.init(canvas, function (cx, cy) {
      var r = canvas.getBoundingClientRect();
      return { x: cx - r.left, y: cy - r.top };
    });

    this.settings = loadSettings();
    this.progress = loadProgress();
    TLM.Audio.init(this.settings.music, this.settings.sfx);
    TLM.UI.refreshSettings(this.settings);
    TLM.UI.setBest(this.progress.best);
    TLM.UI.setContinueVisible(hasSavedRun());

    this.flame = new TLM.Flame(0, 0);
    this.entities = new TLM.Entities();
    this.applySettings();
    this.resize();

    var self = this;
    global.addEventListener('resize', function () { self.resize(); });
    global.addEventListener('orientationchange', function () { setTimeout(function () { self.resize(); }, 120); });
    // Mobile browsers change the visual viewport as toolbars show/hide.
    if (global.visualViewport) global.visualViewport.addEventListener('resize', function () { self.resize(); });
    global.addEventListener('blur', function () { if (self.state === 'playing') self.pause(true); });

    // Audio must be unlocked by a gesture.
    function unlock() {
      TLM.Audio.unlock();
      global.removeEventListener('pointerdown', unlock);
      global.removeEventListener('keydown', unlock);
    }
    global.addEventListener('pointerdown', unlock);
    global.addEventListener('keydown', unlock);

    // Loading sequence (brief, but a real state with feedback).
    TLM.UI.setLoading(8, 'Gathering the last embers…');
    setTimeout(function () { TLM.UI.setLoading(42, 'Painting the darkness…'); }, 140);
    setTimeout(function () { TLM.UI.setLoading(78, 'Listening for the wind…'); }, 300);
    setTimeout(function () { TLM.UI.setLoading(100, 'Ready'); }, 460);
    setTimeout(function () {
      if (self.progress.seenIntro) self.toMenu();
      else {
        self.state = 'intro';
        TLM.UI.show('intro');
        TLM.UI.playIntro(function () {
          self.progress.seenIntro = true;
          saveProgress(self.progress);
          self.toMenu();
        });
      }
      self.lastFrame = performance.now();
      requestAnimationFrame(function (ts) { self.loop(ts); });
    }, 650);

    this.lastFrame = performance.now();
  };

  Game.prototype.applySettings = function () {
    TLM.Audio.setMusic(this.settings.music);
    TLM.Audio.setSfx(this.settings.sfx);
    this.entities.setDifficulty(this.settings.difficulty);
    this.entities.setReduced(this.settings.reduced);
    var env = U.clamp(this.settings.environment | 0, 0, TLM.Renderer.environments.length - 1);
    if (this.progress.unlocked.indexOf(env) < 0) env = 0;
    this.settings.environment = env;
  };

  Game.prototype.setSetting = function (key, value) {
    if (!(key in this.settings)) return;
    this.settings[key] = value;
    if (key === 'environment') {
      if (this.progress.unlocked.indexOf(value) < 0) return;
    }
    saveSettings(this.settings);
    this.applySettings();
    TLM.UI.refreshSettings(this.settings);
  };

  Game.prototype.resize = function () {
    var rect = TLM.Renderer.canvas ? TLM.Renderer.canvas.getBoundingClientRect() : null;
    var w = Math.max(1, Math.round((rect && rect.width) || global.innerWidth || 320));
    var h = Math.max(1, Math.round((rect && rect.height) || global.innerHeight || 480));
    var dpr = global.devicePixelRatio || 1;
    TLM.Renderer.resize(w, h, dpr);
    this.flame.x = w * 0.5;
    this.flame.y = Math.min(h * 0.8, h - Math.max(58, h * 0.09));
    this.shield.size = U.clamp(Math.min(w, h) / 620, 0.62, 1.1);
    this.shield.radius = U.clamp(this.shield.radius, this.minRadius(), this.maxRadius());
    this.shield.targetRadius = U.clamp(this.shield.targetRadius, this.minRadius(), this.maxRadius());
    this.updateShieldPosition();
  };

  Game.prototype.minRadius = function () { return 34 * this.shield.size; };
  Game.prototype.maxRadius = function () { return Math.min(112, Math.min(TLM.Renderer.w, TLM.Renderer.h) * 0.3); };

  // --------------------------- State changes ------------------------
  Game.prototype.toMenu = function () {
    this.state = 'menu';
    TLM.Audio.setPaused(false);
    TLM.Audio.update(0, 0, 0, 0);
    TLM.UI.setBest(this.progress.best);
    TLM.UI.setContinueVisible(hasSavedRun());
    TLM.UI.show('menu');
  };

  Game.prototype.newRun = function () {
    U.store.remove(RUN_KEY);
    this.startRun(null);
  };

  Game.prototype.continueRun = function () {
    var run = U.store.get(RUN_KEY, null);
    if (!run || !validRun(run)) { U.store.remove(RUN_KEY); this.startRun(null); return; }
    this.startRun(run);
  };

  Game.prototype.startRun = function (restored) {
    if (restored) {
      this.settings.difficulty = DIFF_OK(restored.difficulty) ? restored.difficulty : this.settings.difficulty;
      if (this.progress.unlocked.indexOf(restored.environment) >= 0) this.settings.environment = restored.environment;
      saveSettings(this.settings);
    }
    this.applySettings();
    this.elapsed = restored ? Math.max(0, +restored.elapsed || 0) : 0;
    this.score = Math.floor(this.elapsed * 10);
    this.shake = 0;
    this.pendingVictory = null;
    this.wasCold = false;
    this.reason = '';
    this.entities.reset();
    this.flame.reset(this.flame.x, this.flame.y);
    if (restored) this.flame.health = U.clamp(+restored.health || 100, 1, 100);
    this.shield.angle = this.shield.targetAngle = -Math.PI / 2;
    this.shield.radius = this.shield.targetRadius = 58 * this.shield.size;
    this.shield.blockFlash = 0;
    this.updateShieldPosition();
    this.state = 'playing';
    TLM.UI.show('none');
    TLM.UI.setHint('Point the hand toward the coming danger', true);
    TLM.Input.reset();
    TLM.Audio.unlock();
    TLM.Audio.setPaused(false);
    this.lastFrame = performance.now();
    TLM.UI.toast(restored ? 'Session restored' : 'Stay alive', 1500);
  };

  Game.prototype.pause = function (auto) {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.saveRun();
    TLM.Audio.setPaused(true);
    TLM.Input.clearActions();
    TLM.UI.show('pause');
    if (auto) TLM.UI.toast('Paused while away', 1400);
  };

  Game.prototype.resume = function () {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    TLM.UI.show('none');
    TLM.Input.clearActions();
    TLM.Audio.setPaused(false);
    this.lastFrame = performance.now();
  };

  Game.prototype.restart = function () {
    var now = performance.now();
    if (now - this.lastRestart < 450) return;
    this.lastRestart = now;
    U.store.remove(RUN_KEY);
    this.startRun(null);
  };

  Game.prototype.quitToMenu = function () {
    if (this.state === 'playing' || this.state === 'paused') this.saveRun();
    this.toMenu();
  };

  Game.prototype.gameOver = function (reason) {
    if (this.state !== 'playing') return;
    this.state = 'gameover';
    this.reason = reason || 'Darkness found the last light.';
    var newBest = this.elapsed > this.progress.best + 0.01;
    if (newBest) this.progress.best = this.elapsed;
    saveProgress(this.progress);
    U.store.remove(RUN_KEY);
    TLM.UI.setBest(this.progress.best);
    TLM.Audio.gameOver();
    TLM.Audio.update(0, 0, 0, 0);
    TLM.UI.showGameOver({
      time: this.elapsed, score: this.score, best: this.progress.best,
      newBest: newBest, reason: this.reason
    });
  };

  Game.prototype.dismissVictory = function () {
    if (this.state !== 'victory') return;
    this.state = 'playing';
    TLM.UI.show('none');
    TLM.Input.clearActions();
    TLM.Audio.setPaused(false);
    this.lastFrame = performance.now();
  };

  Game.prototype.triggerVictory = function (envIndex) {
    if (this.state !== 'playing') return;
    this.state = 'victory';
    var env = TLM.Renderer.environments[envIndex];
    this.pendingVictory = envIndex;
    TLM.Audio.milestone();
    TLM.Audio.setPaused(true);
    TLM.UI.showVictory({
      title: 'You kept the light alive',
      text: 'A new place opens to your flame: ' + env.name + '.',
      badge: 'NEW ENVIRONMENT'
    });
  };

  // ---------------------------- Main loop ---------------------------
  Game.prototype.loop = function (ts) {
    var self = this;
    var dt = (ts - this.lastFrame) / 1000;
    this.lastFrame = ts;
    if (!isFinite(dt) || dt < 0) dt = 0;
    dt = Math.min(dt, 0.05); // prevent tunnelling / huge jumps after tab switches
    this.time += dt;

    this.handleActions();

    if (this.state === 'playing') this.update(dt);
    else this.shake = Math.max(0, this.shake - dt * 24);

    this.render();
    requestAnimationFrame(function (t) { self.loop(t); });
  };

  Game.prototype.handleActions = function () {
    var a;
    while ((a = TLM.Input.consumeAction())) {
      if (a === 'pause') {
        if (this.state === 'playing') this.pause();
        else if (this.state === 'paused') this.resume();
      } else if (a === 'restart') {
        if (['playing', 'paused', 'gameover', 'victory'].indexOf(this.state) >= 0) this.restart();
      } else if (a === 'confirm') {
        if (this.state === 'intro') TLM.UI.finishIntro();
        else if (this.state === 'menu') this.newRun();
        else if (this.state === 'gameover') this.restart();
        else if (this.state === 'victory') this.dismissVictory();
      }
    }
  };

  // ---------------------------- Simulation --------------------------
  Game.prototype.updateShieldPosition = function () {
    var s = this.shield, f = this.flame;
    s.x = f.x + Math.cos(s.angle) * s.radius;
    s.y = f.y + Math.sin(s.angle) * s.radius;
  };

  Game.prototype.updateShield = function (dt) {
    var s = this.shield, p = TLM.Input.pointer, f = this.flame;
    var axes = TLM.Input.getAxes();
    // Keyboard has priority: otherwise a resting mouse cursor would reset the
    // target every frame and cancel arrow-key steering.
    if (p.active && !axes.rot && !axes.radial) {
      var dx = p.x - f.x, dy = p.y - f.y;
      if (dx * dx + dy * dy > 36) {
        s.targetAngle = Math.atan2(dy, dx);
        s.targetRadius = U.clamp(Math.sqrt(dx * dx + dy * dy), this.minRadius(), this.maxRadius());
      }
    }
    if (axes.rot) s.targetAngle += axes.rot * dt * 2.8;
    if (axes.radial) s.targetRadius = U.clamp(s.targetRadius + axes.radial * dt * 70, this.minRadius(), this.maxRadius());

    var t = 1 - Math.exp(-dt * 15);
    s.angle = U.angleLerp(s.angle, s.targetAngle, t);
    s.radius = U.lerp(s.radius, s.targetRadius, 1 - Math.exp(-dt * 13));
    s.blockFlash = Math.max(0, s.blockFlash - dt * 3.2);
    this.updateShieldPosition();
  };

  Game.prototype.update = function (dt) {
    this.elapsed += dt;
    this.score = Math.floor(this.elapsed * 10);
    this.updateShield(dt);

    var world = { w: TLM.Renderer.w, h: TLM.Renderer.h, flame: this.flame };
    this.entities.update(dt, world);
    this.resolveCollisions(dt);

    var threat = U.clamp((1 - this.flame.health / 100) * 0.6 + this.entities.wind * 0.5 + this.entities.cold * 0.4, 0, 1);
    this.flame.update(dt, this.time, threat, this.settings.reduced);
    this.shake = Math.max(0, this.shake - dt * 26);

    // Ambient world audio follows the actual hazards.
    var rainLevel = U.clamp(this.entities.droplets.length / 12, 0, 1) * 0.8 + U.clamp(this.entities.intensity, 0, 1) * 0.2;
    TLM.Audio.update(this.entities.wind, rainLevel, this.entities.cold, threat);
    if (this.entities.droplets.length && Math.random() < dt * 2) TLM.Audio.crackle();

    this.updateFeedback();

    if (this.flame.health <= 0) {
      this.gameOver(this.deathReason());
      return;
    }

    this.checkMilestones();

    this.lastSave += dt;
    if (this.lastSave > 1.5) { this.lastSave = 0; this.saveRun(); }
  };

  // Segment-vs-circle distance, used to stop fast droplets tunnelling.
  function segmentHitsCircle(x0, y0, x1, y1, cx, cy, r) {
    var dx = x1 - x0, dy = y1 - y0;
    var l2 = dx * dx + dy * dy;
    var t = l2 ? U.clamp(((cx - x0) * dx + (cy - y0) * dy) / l2, 0, 1) : 0;
    var px = x0 + dx * t, py = y0 + dy * t;
    return U.dist2(px, py, cx, cy) <= r * r;
  }

  Game.prototype.resolveCollisions = function (dt) {
    var e = this.entities, s = this.shield, f = this.flame;
    var dmgFactor = TLM.DIFFICULTY[e.difficulty].damage;
    var regenFactor = TLM.DIFFICULTY[e.difficulty].regen;
    var sBlockR = 25 * s.size;
    var fCenterY = f.y - 12;
    var tookDirect = false;

    // Droplets: shield first, then flame.
    for (var i = e.droplets.length - 1; i >= 0; i--) {
      var d = e.droplets[i];
      var px = d.px !== undefined ? d.px : d.x, py = d.py !== undefined ? d.py : d.y;
      if (segmentHitsCircle(px, py, d.x, d.y, s.x, s.y, sBlockR + d.r)) {
        e.spawnSplash(d.x, d.y, '#bfe6ff', d.heavy ? 9 : 5, d.heavy ? 1.2 : 0.8);
        s.blockFlash = 1; TLM.Audio.block();
        this.shake = Math.max(this.shake, 1.2);
        e.droplets.splice(i, 1);
      } else if (segmentHitsCircle(px, py, d.x, d.y, f.x, fCenterY, 11 + d.r)) {
        f.damage((d.heavy ? 9 : 5) * dmgFactor);
        e.spawnSplash(d.x, d.y, '#ffcf8a', 8, 1);
        TLM.Audio.hit(); TLM.Audio.drip();
        this.shake = Math.max(this.shake, d.heavy ? 7 : 4);
        tookDirect = true;
        e.droplets.splice(i, 1);
      }
    }

    // Debris: leaves sting, dust is harmless but can be blocked.
    for (var j = e.debris.length - 1; j >= 0; j--) {
      var o = e.debris[j];
      var opx = o.px !== undefined ? o.px : o.x, opy = o.py !== undefined ? o.py : o.y;
      if (segmentHitsCircle(opx, opy, o.x, o.y, s.x, s.y, sBlockR + o.r)) {
        if (o.leaf) { e.spawnSplash(o.x, o.y, '#c8a36a', 4, 0.6); s.blockFlash = Math.max(s.blockFlash, 0.6); TLM.Audio.block(); }
        e.debris.splice(j, 1);
      } else if (o.leaf && segmentHitsCircle(opx, opy, o.x, o.y, f.x, fCenterY, 11 + o.r)) {
        f.damage(2.5 * dmgFactor);
        e.spawnSplash(o.x, o.y, '#d4a76a', 5, 0.7);
        TLM.Audio.hit(); this.shake = Math.max(this.shake, 3);
        tookDirect = true;
        e.debris.splice(j, 1);
      }
    }

    // Wind gust: directional blocking. Wind travelling +x comes from the
    // left, so the hand must be on the left (angle ~PI) to shelter the flame.
    var windDamage = 0;
    if (e.gust && e.gust.phase === 'active' && e.wind > 0.05) {
      var desired = e.windDir > 0 ? Math.PI : 0;
      var delta = Math.abs(U.angleDelta(s.angle, desired));
      var block = delta < 0.95 ? (1 - delta / 0.95) : 0;
      // Being very close to the flame also shelters more effectively.
      block = U.clamp(block, 0, 1);
      windDamage = e.wind * 15 * dmgFactor * (1 - block);
      if (block > 0.05) s.blockFlash = Math.max(s.blockFlash, block * 0.4);
      if (windDamage > 0.5) {
        f.damage(windDamage * dt);
        this.shake = Math.max(this.shake, e.wind * 2);
      }
    }

    // Cold is ambient: no shield can stop it.
    if (e.cold > 0.15) {
      f.damage(e.cold * 5.5 * dmgFactor * dt);
      if (!this.wasCold) TLM.Audio.cold();
    }
    this.wasCold = e.cold > 0.15;

    // Calm moments let the flame gather strength again.
    if (!tookDirect && windDamage < 1 && e.cold < 0.25 && f.health > 0 && f.health < 100) {
      f.heal(dt * 2.0 * regenFactor);
    }
  };

  Game.prototype.deathReason = function () {
    if (this.entities.cold > 0.4) return 'The cold took the last of its warmth.';
    if (this.entities.gust && this.entities.gust.phase === 'active') return 'The wind tore the flame away.';
    if (this.entities.droplets.length > 4) return 'The rain would not stop.';
    return 'Darkness found the last light.';
  };

  Game.prototype.updateFeedback = function () {
    var warn = this.entities.warning();
    var label = '', tone = '';
    if (warn === 'wind') { label = 'Wind rising'; tone = 'wind'; }
    else if (warn === 'cold') { label = 'Cold wave'; tone = 'cold'; }
    else if (warn === 'rain') { label = 'Heavy rain'; tone = 'rain'; }
    if (this.flame.health < 25) { label = 'Flame critical'; tone = 'wind'; }
    TLM.UI.setDanger(label, tone);

    if (this.elapsed > 7) TLM.UI.setHint('', false);
    else if (this.flame.health < 40) TLM.UI.setHint('Shelter the flame, then let it recover', true);

    TLM.UI.updateHUD(this.flame.health, this.elapsed, this.score);
  };

  Game.prototype.checkMilestones = function () {
    var envs = TLM.Renderer.environments;
    for (var i = 1; i < envs.length; i++) {
      if (this.elapsed >= envs[i].unlockAt && this.progress.unlocked.indexOf(i) < 0) {
        this.progress.unlocked.push(i);
        saveProgress(this.progress);
        this.triggerVictory(i);
        return;
      }
    }
  };

  // ----------------------------- Render -----------------------------
  Game.prototype.render = function () {
    TLM.Renderer.drawBackground(this.settings.environment, this.time, this.settings.reduced);
    var c = TLM.Renderer.ctx;
    c.save();
    if (this.shake > 0.05) c.translate(U.rand(-this.shake, this.shake), U.rand(-this.shake, this.shake));
    TLM.Renderer.drawFlameLight(this.flame, this.time, this.settings.reduced);
    TLM.Renderer.drawShadow(this.entities.shadow);
    this.entities.draw(c, this.time);
    this.flame.draw(c, this.time, this.settings.reduced);
    if (this.state === 'playing' || this.state === 'paused' || this.state === 'victory') {
      TLM.Renderer.drawShield(this.shield);
    }
    TLM.Renderer.drawWeather({ cold: this.entities.cold, wind: this.entities.wind, windDir: this.entities.windDir }, this.time, this.settings.reduced);
    c.restore();
    TLM.Renderer.drawVignette(1 - this.flame.health / 100);
  };

  // --------------------------- Persistence --------------------------
  Game.prototype.saveRun = function () {
    U.store.set(RUN_KEY, {
      health: Math.round(this.flame.health * 10) / 10,
      elapsed: Math.round(this.elapsed * 10) / 10,
      environment: this.settings.environment,
      difficulty: this.settings.difficulty,
      savedAt: Date.now()
    });
    TLM.UI.setContinueVisible(true);
  };

  function loadSettings() {
    var s = U.store.get(SETTINGS_KEY, null) || {};
    return {
      music: s.music !== false,
      sfx: s.sfx !== false,
      reduced: !!s.reduced,
      difficulty: DIFF_OK(s.difficulty) ? s.difficulty : 'normal',
      environment: Number.isFinite(s.environment) ? s.environment : 0
    };
  }
  function saveSettings(s) { U.store.set(SETTINGS_KEY, s); }

  function loadProgress() {
    var p = U.store.get(PROGRESS_KEY, null) || {};
    var unlocked = Array.isArray(p.unlocked) ? p.unlocked.slice() : [0];
    unlocked = unlocked.filter(function (n) { return Number.isInteger(n) && n >= 0 && n < TLM.Renderer.environments.length; });
    if (unlocked.indexOf(0) < 0) unlocked.unshift(0);
    return { best: Number.isFinite(p.best) ? Math.max(0, p.best) : 0, unlocked: unlocked, seenIntro: !!p.seenIntro };
  }
  function saveProgress(p) { U.store.set(PROGRESS_KEY, p); }

  function DIFF_OK(d) { return d === 'gentle' || d === 'normal' || d === 'intense'; }
  function hasSavedRun() { return !!U.store.get(RUN_KEY, null); }
  function validRun(r) {
    return r && Number.isFinite(r.elapsed) && r.elapsed >= 0 && Number.isFinite(r.health) &&
      r.health > 0 && r.health <= 100 && DIFF_OK(r.difficulty) &&
      Number.isInteger(r.environment) && r.environment >= 0 && r.environment < TLM.Renderer.environments.length;
  }

  TLM.Game = Game;

})(window);
