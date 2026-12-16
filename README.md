# THE LAST MATCHSTICK

*One little flame. One endless darkness.*

An atmospheric, endless survival arcade game built with vanilla JavaScript, Canvas 2D and the Web Audio API. No build step, no dependencies, no external assets — all artwork is drawn procedurally and all sound is synthesized at runtime.

## Run

Open `index.html` directly in a modern desktop or mobile browser, or serve this folder with any static web server. Classic `<script>` tags are used instead of ES modules so `file://` works without CORS errors.

## Controls

- **Mouse:** move the pointer to place the cupped hand around the flame.
- **Touch:** drag anywhere on the game field to place the hand.
- **Keyboard:** Arrow keys / WASD steer the hand (left/right orbit, up/down distance), **Esc** or **P** pauses, **R** restarts, **Enter/Space** confirms.
- The HUD pause button works with mouse and touch.

## How it plays

- Flame health runs from 0–100 across healthy, weak, critical and extinguished states.
- Real physics drive rain droplets, falling debris and drifting leaves; swept circle collision detection prevents fast droplets from tunnelling through the shield or flame.
- Wind gusts are telegraphed by stirring leaves before they arrive, and are blocked only when the hand shelters the upwind side. Cold waves are ambient and cannot be blocked.
- The flame slowly recovers during calm moments, so survival depends on anticipating hazards and creating lulls.
- Surviving 20 / 45 / 90 / 150 seconds unlocks new environments. Settings, best survival time and an interrupted run are saved locally and restored on refresh.

## Architecture

| File | Responsibility |
| --- | --- |
| `js/utils.js` | Shared namespace, math, noise, formatting, safe localStorage wrapper |
| `js/audio.js` | Synthesized ambient beds and one-shot effects (Web Audio) |
| `js/input.js` | Unified pointer/touch/mouse and keyboard input with action queue |
| `js/renderer.js` | Five original procedurally painted environments, weather, vignette, hand shield |
| `js/flame.js` | Health states, dynamic flame, tiny expression, smoke |
| `js/entities.js` | Hazards, physics integration and the difficulty director |
| `js/ui.js` | Screens, HUD, menus, settings and debounced button wiring |
| `js/game.js` | State machine, game loop, collision resolution, progression, persistence |
| `js/main.js` | Bootstrap |

Global state transitions are guarded in `Game`, button handlers are debounced, and the frame delta is capped so tab switches or slow frames cannot cause invalid scoring or tunnelling.

## Progressive Web App

- `manifest.json` provides the standalone app identity, theme colours and 192/512 px icons (regular and maskable).
- `sw.js` pre-caches the HTML, CSS, JavaScript, manifest and icons, then cache-first caches any same-origin audio, model (`.glb`, `.gltf`), texture or font assets added later. Navigations are network-first with a cached-shell fallback.
- `index.html` links the manifest and icons, sets the mobile viewport, and registers the service worker only in secure contexts (`https` or `localhost`). Opening the file via `file://` still runs the game, but browsers do not allow service workers there.

To install the PWA, serve the folder over HTTPS (or `localhost`), open it in Chrome/Edge, and choose **Install app** from the browser menu. After changing game files, bump `CACHE_VERSION` in `sw.js` so returning visitors receive the new version.
