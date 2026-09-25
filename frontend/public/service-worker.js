/**
 * Minimal service worker - exists mainly to satisfy Chrome/Android's
 * "installability" requirement (a registered SW with a fetch handler) so
 * "Add to Home Screen" gives a real standalone app icon instead of a
 * browser shortcut, per the PWA request.
 *
 * DELIBERATELY NOT doing aggressive asset caching or offline app-shell
 * precaching here. Two reasons, both specific to shipping this by
 * Saturday:
 *
 *   1. You're going to be iterating on the frontend right up to the demo.
 *      A caching SW that goes stale is the single most common way a demo
 *      breaks in a confusing way ("I changed the code, why is the phone
 *      still showing the old version") - RECORD_CACHE_VERSION below forces
 *      a clean cache on every deploy, but a network-first strategy avoids
 *      the whole class of bug rather than relying on remembering to bump
 *      a version string.
 *   2. API calls (POST /api/transcribe, /health, etc.) must never be
 *      served from a cache - a cached transcription result would be worse
 *      than no result. This SW only ever touches GET requests for static
 *      assets, and always tries the network first.
 *
 * If you want real offline support later (the app already has an
 * IndexedDB-based offline queue for recordings - see lib/offlineQueue.js /
 * lib/db.js - so this isn't a gap for the actual analyze flow), that's a
 * deliberate follow-up, not something to bolt on days before a panel demo.
 */

const CACHE_VERSION = "svara-shell-v1";

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Only ever handle same-origin GET requests for the static app shell.
  // Everything else (API calls to the backend tunnel, POSTs, cross-origin
  // requests) passes straight through untouched.
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
        return response;
      })
      .catch(() => caches.match(request))
  );
});
