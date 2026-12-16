/* ============================================================
   input.js — unified pointer (touch/mouse) + keyboard input
   ============================================================ */
(function (global) {
  'use strict';
  var TLM = global.TLM;

  var Input = TLM.Input = {
    pointer: { x: 0, y: 0, down: false, active: false, source: 'none' },
    keys: Object.create(null),
    actions: []
  };

  var canvas, toWorld;

  var KEY_ACTION = {
    Escape: 'pause', KeyP: 'pause',
    KeyR: 'restart',
    Enter: 'confirm', Space: 'confirm'
  };

  function pushAction(a) {
    if (Input.actions.length < 6 && Input.actions[Input.actions.length - 1] !== a) Input.actions.push(a);
  }

  function updatePoint(e) {
    if (!toWorld) return;
    var p = toWorld(e.clientX, e.clientY);
    Input.pointer.x = p.x;
    Input.pointer.y = p.y;
    Input.pointer.active = true;
    Input.pointer.source = (e.pointerType === 'touch') ? 'touch' : 'mouse';
  }

  Input.init = function (canvasEl, toWorldFn) {
    canvas = canvasEl;
    toWorld = toWorldFn;

    // Pointer events cover mouse, touch and pen. Listen on window so a drag
    // that leaves the canvas still tracks the shield.
    global.addEventListener('pointerdown', function (e) {
      updatePoint(e);
      Input.pointer.down = true;
      if (canvas && e.target === canvas && e.pointerType === 'touch') e.preventDefault();
    }, { passive: false });

    global.addEventListener('pointermove', function (e) {
      updatePoint(e);
    }, { passive: true });

    global.addEventListener('pointerup', function (e) {
      updatePoint(e);
      Input.pointer.down = false;
    }, { passive: true });

    global.addEventListener('pointercancel', function () {
      Input.pointer.down = false;
    }, { passive: true });

    // Keyboard
    global.addEventListener('keydown', function (e) {
      if (KEY_ACTION[e.code] && !e.repeat) pushAction(KEY_ACTION[e.code]);
      Input.keys[e.code] = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
    });
    global.addEventListener('keyup', function (e) {
      Input.keys[e.code] = false;
    });
    global.addEventListener('blur', function () {
      Input.keys = Object.create(null);
      Input.pointer.down = false;
    });
  };

  Input.consumeAction = function () {
    return Input.actions.length ? Input.actions.shift() : null;
  };
  Input.clearActions = function () { Input.actions.length = 0; };
  Input.isDown = function (code) { return !!Input.keys[code]; };

  // rot: -1..1 (rotate shield counter/clockwise). radial: -1..1 (in/out).
  Input.getAxes = function () {
    var left = Input.keys.ArrowLeft || Input.keys.KeyA;
    var right = Input.keys.ArrowRight || Input.keys.KeyD;
    var up = Input.keys.ArrowUp || Input.keys.KeyW;
    var down = Input.keys.ArrowDown || Input.keys.KeyS;
    return {
      rot: (right ? 1 : 0) - (left ? 1 : 0),
      radial: (down ? 1 : 0) - (up ? 1 : 0)
    };
  };

  Input.reset = function () {
    Input.keys = Object.create(null);
    Input.actions.length = 0;
    Input.pointer.down = false;
    Input.pointer.active = false;
  };

})(window);
