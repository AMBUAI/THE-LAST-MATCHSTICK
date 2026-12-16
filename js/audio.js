/* ============================================================
   audio.js — fully synthesized original audio (Web Audio API).
   No external files, no licensing concerns.
   ============================================================ */
(function (global) {
  'use strict';
  var TLM = global.TLM, U = TLM.Utils;

  var Audio = TLM.Audio = {
    ctx: null,
    ready: false,
    musicOn: true,
    sfxOn: true,
    _paused: false
  };

  var ctx, master, musicBus, sfxBus, noiseBuffer;
  var droneA, droneB, droneFilter, droneGain, droneLfo, droneLfoGain;
  var windGain, windFilter, rainGain, rainFilter;
  var lastUi = 0, lastCrackle = 0;

  function makeNoiseBuffer(c) {
    var len = Math.floor(c.sampleRate * 2);
    var buf = c.createBuffer(1, len, c.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function loopNoise(gainNode, filter) {
    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer; src.loop = true;
    src.connect(filter); filter.connect(gainNode);
    src.start();
    return src;
  }

  Audio.init = function (musicOn, sfxOn) {
    Audio.musicOn = musicOn !== false;
    Audio.sfxOn = sfxOn !== false;
  };

  // Must be called from a user gesture (autoplay policy).
  Audio.unlock = function () {
    if (Audio.ready) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch (e) { return; }
    Audio.ctx = ctx;
    master = ctx.createGain(); master.gain.value = Audio._paused ? 0.0 : 1.0;
    master.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = Audio.musicOn ? 0.9 : 0;
    sfxBus = ctx.createGain(); sfxBus.gain.value = Audio.sfxOn ? 0.95 : 0;
    musicBus.connect(master); sfxBus.connect(master);

    noiseBuffer = makeNoiseBuffer(ctx);

    // --- Warm ambient drone ---
    droneGain = ctx.createGain(); droneGain.gain.value = 0.0;
    droneFilter = ctx.createBiquadFilter(); droneFilter.type = 'lowpass'; droneFilter.frequency.value = 320; droneFilter.Q.value = 0.7;
    droneGain.connect(musicBus); droneFilter.connect(droneGain);
    droneA = ctx.createOscillator(); droneA.type = 'sine'; droneA.frequency.value = 55;
    droneB = ctx.createOscillator(); droneB.type = 'triangle'; droneB.frequency.value = 82.4;
    var aG = ctx.createGain(); aG.gain.value = 0.5;
    var bG = ctx.createGain(); bG.gain.value = 0.18;
    droneA.connect(aG); aG.connect(droneFilter);
    droneB.connect(bG); bG.connect(droneFilter);
    droneA.start(); droneB.start();
    // Slow breathing of the drone
    droneLfo = ctx.createOscillator(); droneLfo.type = 'sine'; droneLfo.frequency.value = 0.08;
    droneLfoGain = ctx.createGain(); droneLfoGain.gain.value = 0.05;
    droneLfo.connect(droneLfoGain); droneLfoGain.connect(droneGain.gain); droneLfo.start();
    droneGain.gain.setTargetAtTime(0.11, ctx.currentTime, 1.5);

    // --- Wind bed ---
    windFilter = ctx.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 420; windFilter.Q.value = 0.55;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    loopNoise(windGain, windFilter); windGain.connect(musicBus);

    // --- Rain bed ---
    rainFilter = ctx.createBiquadFilter(); rainFilter.type = 'highpass'; rainFilter.frequency.value = 1400; rainFilter.Q.value = 0.4;
    rainGain = ctx.createGain(); rainGain.gain.value = 0;
    loopNoise(rainGain, rainFilter); rainGain.connect(musicBus);

    Audio.ready = true;
    if (ctx.state === 'suspended') ctx.resume();
  };

  function now() { return ctx ? ctx.currentTime : 0; }
  function ramp(node, value, tau) {
    if (!ctx) return;
    try { node.gain.setTargetAtTime(value, now(), tau || 0.25); } catch (e) { /* ignore */ }
  }

  Audio.setMusic = function (on) {
    Audio.musicOn = !!on;
    if (Audio.ready) ramp(musicBus, on ? 0.9 : 0, 0.3);
  };
  Audio.setSfx = function (on) {
    Audio.sfxOn = !!on;
    if (Audio.ready) ramp(sfxBus, on ? 0.95 : 0, 0.1);
  };
  Audio.setPaused = function (paused) {
    Audio._paused = !!paused;
    if (Audio.ready) ramp(master, paused ? 0.0 : 1.0, 0.18);
  };

  // Continuous world audio: wind, rain, cold colour, intensity (0..1).
  Audio.update = function (wind, rain, cold, intensity) {
    if (!Audio.ready) return;
    ramp(windGain, U.clamp(wind, 0, 1) * 0.16, 0.3);
    ramp(rainGain, U.clamp(rain, 0, 1) * 0.11, 0.35);
    var cutoff = 320 - U.clamp(cold, 0, 1) * 170 + U.clamp(intensity, 0, 1) * 120;
    try { droneFilter.frequency.setTargetAtTime(cutoff, now(), 0.6); } catch (e) { /* ignore */ }
  };

  // One-shot helpers -------------------------------------------------
  function env(gain, t, peak, attack, decay) {
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  function tone(freq, type, peak, attack, decay, bus, slideTo) {
    if (!Audio.ready) return;
    var t = now(), o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + attack + decay);
    o.connect(g); g.connect(bus || sfxBus);
    env(g, t, peak, attack, decay);
    o.start(t); o.stop(t + attack + decay + 0.05);
  }

  function noiseBurst(peak, attack, decay, filterType, freq, bus) {
    if (!Audio.ready) return;
    var t = now(), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuffer;
    f.type = filterType || 'bandpass'; f.frequency.value = freq || 900; f.Q.value = 0.9;
    s.connect(f); f.connect(g); g.connect(bus || sfxBus);
    env(g, t, peak, attack, decay);
    s.start(t, Math.random()); s.stop(t + attack + decay + 0.05);
  }

  Audio.strike = function () {
    if (!Audio.ready) return;
    noiseBurst(0.5, 0.005, 0.16, 'bandpass', 2400);
    tone(180, 'sawtooth', 0.12, 0.01, 0.3, sfxBus, 520);
  };
  Audio.crackle = function () {
    if (!Audio.ready || !Audio.sfxOn) return;
    var t = (new Date()).getTime();
    if (t - lastCrackle < 90) return;
    lastCrackle = t;
    noiseBurst(0.06 + Math.random() * 0.05, 0.004, 0.05 + Math.random() * 0.07, 'bandpass', 1600 + Math.random() * 1600);
  };
  Audio.block = function () {
    noiseBurst(0.22, 0.004, 0.11, 'bandpass', 1100);
    tone(520, 'sine', 0.09, 0.005, 0.12, sfxBus, 300);
  };
  Audio.hit = function () {
    noiseBurst(0.32, 0.006, 0.22, 'lowpass', 600);
    tone(140, 'triangle', 0.18, 0.008, 0.25, sfxBus, 70);
  };
  Audio.drip = function () {
    tone(900, 'sine', 0.1, 0.005, 0.16, sfxBus, 420);
  };
  Audio.cold = function () {
    tone(240, 'sine', 0.07, 0.4, 0.9, musicBus, 180);
  };
  Audio.milestone = function () {
    if (!Audio.ready) return;
    var notes = [392, 523.25, 659.25, 783.99];
    for (var i = 0; i < notes.length; i++) {
      (function (f, idx) {
        var t = now() + idx * 0.13, o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        o.connect(g); g.connect(sfxBus);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
        o.start(t); o.stop(t + 1.2);
      })(notes[i], i);
    }
  };
  Audio.gameOver = function () {
    if (!Audio.ready) return;
    tone(220, 'sine', 0.16, 0.05, 1.3, sfxBus, 55);
    noiseBurst(0.14, 0.02, 1.0, 'lowpass', 300);
  };
  Audio.ui = function () {
    if (!Audio.ready || !Audio.sfxOn) return;
    var t = (new Date()).getTime();
    if (t - lastUi < 45) return;
    lastUi = t;
    tone(660, 'sine', 0.05, 0.004, 0.06, sfxBus, 520);
  };

})(window);
