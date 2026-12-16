/* ============================================================
   ui.js — DOM screens, HUD, settings and menus.
   Buttons are debounced to prevent accidental double input.
   ============================================================ */
(function (global) {
  'use strict';
  var TLM = global.TLM, U = TLM.Utils;

  var UI = TLM.UI = {};
  var el = {};
  var game = null;
  var panelReturn = 'menu';
  var toastTimer = null;
  var introTimers = [];
  var introDone = false;
  var introCallback = null;

  function $(id) { return document.getElementById(id); }

  function debounce(fn, ms) {
    var last = 0;
    return function () {
      var t = (new Date()).getTime();
      if (t - last < (ms || 260)) return;
      last = t;
      return fn.apply(this, arguments);
    };
  }

  UI.init = function (gameRef) {
    game = gameRef;
    ['hud', 'meterFill', 'meterLabel', 'scoreValue', 'timeValue', 'dangerLabel', 'hint',
      'loaderFill', 'loaderText', 'matchStrike', 'story1', 'story2',
      'btnIntroContinue', 'btnIntroSkip', 'btnNewRun', 'btnContinue', 'btnEnvironments',
      'btnHowTo', 'btnSettings', 'btnFullscreen', 'btnPause', 'btnResume', 'btnPauseRestart',
      'btnPauseSettings', 'btnPauseQuit', 'btnRetry', 'btnGameOverMenu', 'btnVictoryContinue',
      'btnEnvBack', 'btnHowBack', 'btnSettingsBack', 'setMusic', 'setSfx', 'setMotion',
      'difficultyGroup', 'envList', 'toast', 'bestTimeMenu', 'finalTime', 'finalScore',
      'finalBest', 'newBest', 'deathReason', 'victoryTitle', 'victoryText', 'victoryBadge'
    ].forEach(function (id) { el[id] = $(id); });

    el.btnNewRun.addEventListener('click', debounce(function () { game.newRun(); }, 350));
    el.btnContinue.addEventListener('click', debounce(function () { game.continueRun(); }, 350));
    el.btnEnvironments.addEventListener('click', debounce(function () { UI.openEnvironments('menu'); }, 300));
    el.btnHowTo.addEventListener('click', debounce(function () { UI.openHowTo('menu'); }, 300));
    el.btnSettings.addEventListener('click', debounce(function () { UI.openSettings('menu'); }, 300));
    el.btnPause.addEventListener('click', debounce(function () { game.pause(); }, 300));
    el.btnResume.addEventListener('click', debounce(function () { game.resume(); }, 300));
    el.btnPauseRestart.addEventListener('click', debounce(function () { game.restart(); }, 350));
    el.btnPauseSettings.addEventListener('click', debounce(function () { UI.openSettings('pause'); }, 300));
    el.btnPauseQuit.addEventListener('click', debounce(function () { game.quitToMenu(); }, 350));
    el.btnRetry.addEventListener('click', debounce(function () { game.restart(); }, 350));
    el.btnGameOverMenu.addEventListener('click', debounce(function () { game.quitToMenu(); }, 350));
    el.btnVictoryContinue.addEventListener('click', debounce(function () { game.dismissVictory(); }, 350));
    el.btnEnvBack.addEventListener('click', debounce(function () { UI.show(panelReturn); }, 250));
    el.btnHowBack.addEventListener('click', debounce(function () { UI.show(panelReturn); }, 250));
    el.btnSettingsBack.addEventListener('click', debounce(function () { UI.show(panelReturn); }, 250));
    el.btnIntroContinue.addEventListener('click', debounce(function () { UI.finishIntro(); }, 400));
    el.btnIntroSkip.addEventListener('click', debounce(function () { UI.finishIntro(); }, 400));

    bindToggle(el.setMusic, 'music');
    bindToggle(el.setSfx, 'sfx');
    bindToggle(el.setMotion, 'reduced');

    Array.prototype.forEach.call(el.difficultyGroup.querySelectorAll('button'), function (b) {
      b.addEventListener('click', debounce(function () {
        game.setSetting('difficulty', b.getAttribute('data-difficulty'));
        UI.toast('Difficulty: ' + b.textContent);
      }, 250));
    });

    if (el.btnFullscreen) {
      el.btnFullscreen.addEventListener('click', debounce(function () { UI.toggleFullscreen(); }, 250));
      syncFullscreenButton();
      ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'].forEach(function (evt) {
        document.addEventListener(evt, function () {
          syncFullscreenButton();
          if (game && game.resize) {
            game.resize();
            setTimeout(function () { game.resize(); }, 90);
          }
        });
      });
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && game.state === 'playing') game.pause(true);
    });
  };

  function getFullscreenElement() {
    return document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement ||
      null;
  }

  function isFullscreenSupported() {
    var root = document.documentElement;
    var enabled = document.fullscreenEnabled !== undefined ? document.fullscreenEnabled :
      (document.webkitFullscreenEnabled !== undefined ? document.webkitFullscreenEnabled :
        (document.mozFullScreenEnabled !== undefined ? document.mozFullScreenEnabled : true));
    var hasReq = !!(root.requestFullscreen || root.webkitRequestFullscreen || root.mozRequestFullScreen || root.msRequestFullscreen);
    return !!(enabled && hasReq);
  }

  function syncFullscreenButton() {
    if (!el.btnFullscreen) return;
    var active = !!getFullscreenElement();
    var enterIcon = el.btnFullscreen.querySelector('.fs-enter');
    var exitIcon = el.btnFullscreen.querySelector('.fs-exit');
    if (enterIcon) enterIcon.classList.toggle('hidden', active);
    if (exitIcon) exitIcon.classList.toggle('hidden', !active);
    el.btnFullscreen.setAttribute('aria-pressed', active ? 'true' : 'false');
    el.btnFullscreen.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen');
    el.btnFullscreen.setAttribute('title', active ? 'Exit fullscreen' : 'Enter fullscreen');
  }

  UI.toggleFullscreen = function () {
    var active = !!getFullscreenElement();
    if (!active && !isFullscreenSupported()) {
      UI.toast('Fullscreen is not supported in this browser');
      return;
    }
    var target = document.documentElement;
    try {
      var res;
      if (active) {
        var exitFn = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen || document.msExitFullscreen;
        if (exitFn) res = exitFn.call(document);
      } else {
        var reqFn = target.requestFullscreen || target.webkitRequestFullscreen || target.mozRequestFullScreen || target.msRequestFullscreen;
        if (reqFn) res = reqFn.call(target);
      }
      if (res && typeof res.then === 'function') {
        res.then(syncFullscreenButton).catch(function () {
          syncFullscreenButton();
          UI.toast('Fullscreen blocked by browser');
        });
      } else {
        syncFullscreenButton();
      }
    } catch (e) {
      syncFullscreenButton();
      UI.toast('Fullscreen unavailable');
    }
  };

  function bindToggle(node, key) {
    node.addEventListener('click', debounce(function () {
      var on = node.getAttribute('aria-checked') !== 'true';
      game.setSetting(key, on);
    }, 200));
  }

  UI.screens = ['loading', 'intro', 'menu', 'pause', 'gameover', 'victory', 'environments', 'howto', 'settings'];

  UI.show = function (name) {
    UI.screens.forEach(function (s) {
      var node = $('screen-' + s);
      if (node) node.classList.toggle('hidden', s !== name);
    });
    el.hud.classList.toggle('hidden', !(name === 'none' || name === 'pause'));
  };

  UI.currentScreen = function () {
    for (var i = 0; i < UI.screens.length; i++) {
      if (!$('screen-' + UI.screens[i]).classList.contains('hidden')) return UI.screens[i];
    }
    return 'none';
  };

  UI.setLoading = function (pct, text) {
    el.loaderFill.style.width = U.clamp(pct, 0, 100) + '%';
    if (text) el.loaderText.textContent = text;
  };

  UI.updateHUD = function (health, time, score) {
    var pct = U.clamp(health, 0, 100);
    el.meterFill.style.width = pct + '%';
    el.meterFill.classList.toggle('weak', pct < 55 && pct >= 25);
    el.meterFill.classList.toggle('critical', pct < 25);
    var st = pct <= 0 ? 'OUT' : (pct < 25 ? 'CRITICAL' : (pct < 55 ? 'WEAK' : 'FLAME'));
    el.meterLabel.textContent = st;
    el.scoreValue.textContent = String(score);
    el.timeValue.textContent = U.formatTime(time);
    var bar = el.meterFill.parentNode.parentNode;
    if (bar && bar.setAttribute) bar.setAttribute('aria-valuenow', Math.round(pct));
  };

  UI.setDanger = function (text, tone) {
    if (el.dangerLabel.textContent !== text) el.dangerLabel.textContent = text || '';
    el.dangerLabel.style.color = tone === 'cold' ? '#8fd0f5' : (tone === 'rain' ? '#bcd9ef' : '#ffb45c');
  };

  UI.setHint = function (text, show) {
    el.hint.textContent = text || '';
    el.hint.style.opacity = show ? '0.85' : '0';
  };

  UI.toast = function (msg, ms) {
    if (!msg) return;
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.add('hidden'); }, ms || 1800);
  };

  UI.refreshSettings = function (settings) {
    el.setMusic.setAttribute('aria-checked', settings.music ? 'true' : 'false');
    el.setSfx.setAttribute('aria-checked', settings.sfx ? 'true' : 'false');
    el.setMotion.setAttribute('aria-checked', settings.reduced ? 'true' : 'false');
    Array.prototype.forEach.call(el.difficultyGroup.querySelectorAll('button'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-difficulty') === settings.difficulty);
    });
  };

  UI.setBest = function (time) { el.bestTimeMenu.textContent = U.formatTime(time); };

  UI.setContinueVisible = function (visible) { el.btnContinue.classList.toggle('hidden', !visible); };

  UI.renderEnvironments = function (unlocked, current, onSelect) {
    el.envList.innerHTML = '';
    TLM.Renderer.environments.forEach(function (env, i) {
      var isUnlocked = unlocked.indexOf(i) >= 0;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'env-card' + (i === current ? ' active' : '');
      btn.disabled = !isUnlocked;
      var sw = document.createElement('span'); sw.className = 'env-swatch'; sw.style.background = env.swatch;
      var info = document.createElement('span'); info.className = 'env-info';
      var name = document.createElement('span'); name.className = 'env-name'; name.textContent = env.name;
      var desc = document.createElement('span'); desc.className = 'env-desc'; desc.textContent = env.desc;
      info.appendChild(name); info.appendChild(desc);
      var state = document.createElement('span'); state.className = 'env-state';
      state.textContent = i === current ? 'ACTIVE' : (isUnlocked ? 'UNLOCKED' : 'SURVIVE ' + U.formatTime(env.unlockAt));
      btn.appendChild(sw); btn.appendChild(info); btn.appendChild(state);
      if (isUnlocked && i !== current) btn.addEventListener('click', debounce(function () { onSelect(i); }, 250));
      el.envList.appendChild(btn);
    });
  };

  UI.showGameOver = function (data) {
    el.finalTime.textContent = U.formatTime(data.time);
    el.finalScore.textContent = String(data.score);
    el.finalBest.textContent = U.formatTime(data.best);
    el.deathReason.textContent = data.reason || 'Darkness found the last light.';
    el.newBest.classList.toggle('hidden', !data.newBest);
    UI.show('gameover');
  };

  UI.showVictory = function (data) {
    el.victoryTitle.textContent = data.title || 'You kept the light alive';
    el.victoryText.textContent = data.text || 'A new place remembers your flame.';
    el.victoryBadge.textContent = data.badge || 'NEW ENVIRONMENT';
    UI.show('victory');
  };

  UI.openSettings = function (from) { panelReturn = from || 'menu'; UI.refreshSettings(game.settings); UI.show('settings'); };
  UI.openEnvironments = function (from) {
    panelReturn = from || 'menu';
    function onSelect(idx) {
      game.setSetting('environment', idx);
      UI.renderEnvironments(game.progress.unlocked, game.settings.environment, onSelect);
      UI.toast('Environment: ' + TLM.Renderer.environments[idx].name);
    }
    UI.renderEnvironments(game.progress.unlocked, game.settings.environment, onSelect);
    UI.show('environments');
  };
  UI.openHowTo = function (from) { panelReturn = from || 'menu'; UI.show('howto'); };
  UI.getPanelReturn = function () { return panelReturn; };

  // Story sequence ---------------------------------------------------
  UI.playIntro = function (callback) {
    introCallback = callback; introDone = false;
    el.story1.classList.remove('show'); el.story2.classList.remove('show');
    el.matchStrike.classList.remove('lit');
    el.btnIntroContinue.classList.add('hidden');
    introTimers.forEach(clearTimeout); introTimers = [];
    function later(fn, ms) { introTimers.push(setTimeout(fn, ms)); }
    later(function () { el.matchStrike.classList.add('lit'); TLM.Audio.strike(); }, 350);
    later(function () { el.story1.classList.add('show'); }, 1500);
    later(function () { el.story2.classList.add('show'); }, 3300);
    later(function () { el.btnIntroContinue.classList.remove('hidden'); }, 4700);
  };

  UI.finishIntro = function () {
    if (introDone) return;
    introDone = true;
    introTimers.forEach(clearTimeout); introTimers = [];
    var cb = introCallback; introCallback = null;
    if (cb) cb();
  };

})(window);
