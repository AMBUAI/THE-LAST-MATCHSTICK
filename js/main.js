/* ============================================================
   main.js — bootstrap
   ============================================================ */
(function (global) {
  'use strict';
  function start() {
    if (!global.TLM || !global.TLM.Game) return;
    var game = new global.TLM.Game();
    global.TLM.game = game; // handy for debugging in the console
    game.boot();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(window);
