/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
import { build, files, prerendered, version } from "$service-worker";

// Offline-first shell: everything the build produced is cached on install,
// so an installed app keeps counting without a network. Nothing is sent
// anywhere; there is no server data to sync.
const sw = self as unknown as ServiceWorkerGlobalScope;
const CACHE = `doneat-web-${version}`;
const ASSETS = [...build, ...files.filter((f) => f !== "/_headers"), ...prerendered];

sw.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => sw.skipWaiting()),
  );
});

sw.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => sw.clients.claim()),
  );
});

sw.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== sw.location.origin) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(request, { ignoreSearch: url.pathname !== "/" });
      if (cached) return cached;
      try {
        return await fetch(request);
      } catch (err) {
        // Offline and not cached: a page request falls back to its language shell.
        if (request.mode === "navigate") {
          const lang = url.pathname.split("/")[1];
          const shell = (await cache.match(`/${lang}/`)) ?? (await cache.match("/en/"));
          if (shell) return shell;
        }
        throw err;
      }
    })(),
  );
});
