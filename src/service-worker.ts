/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
import { build, files, prerendered, version } from "$service-worker";
import { isEntryPath, localizedEntry } from "./lib/entry";
import { PREVIEW_IMAGE } from "./lib/page-meta";

// Cache the language pages, but not their redirects. cache.addAll follows a
// redirect and stores its final response under the original key. A navigation
// with redirect mode "manual" cannot accept that response from respondWith.
const sw = self as unknown as ServiceWorkerGlobalScope;
const CACHE = `doneat-web-${version}`;
// Read by hosts and link previews, never by the app.
const NOT_CACHED = ["/_headers", PREVIEW_IMAGE.path];
const ASSETS = [
  ...build,
  ...files.filter((f) => !NOT_CACHED.includes(f)),
  ...prerendered.filter((path) => !isEntryPath(path)),
];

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

  // Bypass even a previously cached redirect. Offline, redirect the browser
  // to a cached language page so its address and routing still agree.
  if (isEntryPath(url.pathname)) {
    if (request.mode === "navigate") {
      event.respondWith(fetch(request).catch(() => {
        const path = localizedEntry(url, sw.navigator.languages.join(","));
        return Response.redirect(new URL(path, url), 302);
      }));
    }
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // The precache contains only same-origin static files. Match the same URL
      // keys as addAll, even when a module request adds an Origin header.
      const cached = await cache.match(request.url, { ignoreSearch: true });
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
