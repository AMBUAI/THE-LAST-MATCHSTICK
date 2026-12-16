/* ============================================================
   sw.js — service worker for THE LAST MATCHSTICK
   Bump CACHE_VERSION whenever game files change.
   ============================================================ */
'use strict';

var CACHE_VERSION = 'tlm-pwa-v2';
var CACHE_NAME = CACHE_VERSION + '-shell';
var BASE = self.registration ? self.registration.scope : './';

// Files needed for the first offline launch. Every path is relative to the
// service worker scope, which keeps the app working from a subdirectory.
var PRECACHE = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './js/utils.js',
  './js/audio.js',
  './js/input.js',
  './js/renderer.js',
  './js/flame.js',
  './js/entities.js',
  './js/ui.js',
  './js/game.js',
  './js/main.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

// Extra asset types are cached on first request. The game currently synthesizes
// its audio and paints its textures procedurally, but these patterns keep it
// ready for later additions such as .glb models, textures or audio files.
var EXTRA_ASSET = /\.(?:mp3|ogg|oga|wav|m4a|aac|flac|glb|gltf|bin|png|jpe?g|gif|webp|avif|svg|ktx2|basis|woff2?|ttf|otf|wasm|json|css|js)(?:[?#].*)?$/i;

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      // addAll fails as a group; fall back to individual adds so a single
      // missing optional file can never break the whole install.
      return Promise.all(PRECACHE.map(function (url) {
        return cache.add(new Request(url, { cache: 'reload' })).catch(function () { return null; });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key.indexOf(CACHE_VERSION + '-') !== 0) return caches.delete(key);
        return null;
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navigations: prefer the network so updates arrive quickly, but always
  // fall back to the cached shell when offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(function (response) {
        // An offline or proxy error can surface as a non-OK response rather
        // than a rejection. Never serve those — use the cached shell instead.
        if (!response || !response.ok) throw new Error('navigation unavailable');
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) { cache.put('./index.html', copy); });
        return response;
      }).catch(function () {
        return caches.match('./index.html').then(function (cached) {
          return cached || caches.match('./');
        });
      })
    );
    return;
  }

  // Static assets: cache-first for instant, offline-ready loads.
  if (EXTRA_ASSET.test(url.pathname) || PRECACHE.indexOf(req.url.replace(BASE, './')) >= 0) {
    event.respondWith(
      caches.match(req).then(function (cached) {
        if (cached) return cached;
        return fetch(req).then(function (response) {
          if (response && response.ok && response.type === 'basic') {
            var copy = response.clone();
            caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
          }
          return response;
        });
      })
    );
  }
});
