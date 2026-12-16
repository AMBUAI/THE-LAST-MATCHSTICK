/* ============================================================
   utils.js — shared namespace, math, storage and formatting
   ============================================================ */
(function (global) {
  'use strict';
  var TLM = global.TLM = global.TLM || {};

  var U = TLM.Utils = {};

  U.TAU = Math.PI * 2;
  U.clamp = function (v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); };
  U.lerp = function (a, b, t) { return a + (b - a) * t; };
  U.inv = function (a, b, v) { return b === a ? 0 : U.clamp((v - a) / (b - a), 0, 1); };
  U.rand = function (a, b) {
    if (a === undefined) return Math.random();
    if (b === undefined) { b = a; a = 0; }
    return a + Math.random() * (b - a);
  };
  U.randInt = function (a, b) { return Math.floor(U.rand(a, b + 1)); };
  U.chance = function (p) { return Math.random() < p; };
  U.choice = function (arr) { return arr[Math.floor(Math.random() * arr.length)]; };
  U.sign = function (v) { return v < 0 ? -1 : 1; };

  U.dist2 = function (x1, y1, x2, y2) { var dx = x2 - x1, dy = y2 - y1; return dx * dx + dy * dy; };
  U.dist = function (x1, y1, x2, y2) { return Math.sqrt(U.dist2(x1, y1, x2, y2)); };

  // Shortest signed angular difference from a to b, in (-PI, PI].
  U.angleDelta = function (a, b) {
    var d = (b - a) % U.TAU;
    if (d > Math.PI) d -= U.TAU;
    if (d < -Math.PI) d += U.TAU;
    return d;
  };
  U.angleLerp = function (a, b, t) { return a + U.angleDelta(a, b) * U.clamp(t, 0, 1); };

  U.easeOut = function (t) { return 1 - Math.pow(1 - t, 3); };
  U.easeInOut = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  U.smooth = function (t) { return t * t * (3 - 2 * t); };

  U.formatTime = function (seconds) {
    seconds = Math.max(0, Math.floor(seconds || 0));
    var m = Math.floor(seconds / 60);
    var s = seconds % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  };

  // localStorage wrapper that is safe in restricted/private contexts.
  var PREFIX = 'tlm_v1_';
  var memoryFallback = {};
  U.store = {
    get: function (key, fallback) {
      try {
        var raw = global.localStorage.getItem(PREFIX + key);
        if (raw === null) return (key in memoryFallback) ? memoryFallback[key] : fallback;
        return JSON.parse(raw);
      } catch (e) {
        return (key in memoryFallback) ? memoryFallback[key] : fallback;
      }
    },
    set: function (key, value) {
      memoryFallback[key] = value;
      try { global.localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch (e) { /* ignore */ }
    },
    remove: function (key) {
      delete memoryFallback[key];
      try { global.localStorage.removeItem(PREFIX + key); } catch (e) { /* ignore */ }
    }
  };

  // Simple deterministic-ish value noise for gentle visual wobble.
  U.noise1 = function (x) {
    var i = Math.floor(x), f = x - i;
    var a = Math.sin(i * 127.1) * 43758.5453; a = a - Math.floor(a);
    var b = Math.sin((i + 1) * 127.1) * 43758.5453; b = b - Math.floor(b);
    return U.lerp(a, b, U.smooth(f)) * 2 - 1;
  };

  U.hexToRgba = function (hex, a) {
    hex = hex.replace('#', '');
    if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    var n = parseInt(hex, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  };

})(window);
