import { decodeShift } from "../vendor/off-work-countdown/lib/share";
import { isEntryPath, localizedEntry } from "../src/lib/entry";
import { isLocale } from "../src/lib/locale";
import { AASA_PATH, aasaResponse } from "./aasa";
import { EVENTS_PATH, countEvent, type EventsEnv } from "./events";
import { sharePreviewPng } from "./og";
import { withShareMeta } from "./share-meta";

interface Env extends EventsEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

interface Context {
  waitUntil(promise: Promise<unknown>): void;
}

/**
 * The only code that runs on the server. It keeps no logs and stores
 * nothing but anonymous daily event counts. It does five things, and hands
 * everything else to the static files:
 *
 * - "/" and "/share" redirect to the visitor's language, keeping the query;
 *   a share link that lands on "/" goes to the share page.
 * - "/{lang}/share/" with a valid `s` gets that shift's link preview.
 * - "/og/share.png?s=…" draws the preview image. It reads only `s`.
 * - "/.well-known/apple-app-site-association" lets the iPhone app open
 *   share links (see aasa.ts).
 * - "POST /api/e" adds one to a fixed event's daily count (see events.ts).
 */
export default {
  async fetch(request: Request, env: Env, ctx?: Context): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === AASA_PATH) return aasaResponse();
    if (url.pathname === EVENTS_PATH) return countEvent(request, env, (p) => ctx?.waitUntil(p));
    if (isEntryPath(url.pathname)) {
      return new Response(null, {
        status: 302,
        headers: {
          Location: localizedEntry(url, request.headers.get("Accept-Language")),
          Vary: "Accept-Language",
          "Cache-Control": "private, no-store",
        },
      });
    }
    if (url.pathname === "/og/share.png") return previewImage(url);

    const page = /^\/([^/]+)\/share\/?$/.exec(url.pathname);
    const shift = page && isLocale(page[1]) ? decodeShift(url.searchParams.get("s")) : null;
    const response = await env.ASSETS.fetch(request);
    if (!page || !shift || !response.ok || !response.headers.get("Content-Type")?.includes("text/html")) return response;
    const headers = new Headers(response.headers);
    headers.delete("Content-Length");
    headers.delete("ETag");
    // Previews need an absolute https address, whatever the request came in as.
    return new Response(withShareMeta(await response.text(), page[1], shift, `https://${url.host}`), { status: 200, headers });
  },
};

/** One image per clock-out time: drawn once, then served from the edge cache. */
async function previewImage(url: URL): Promise<Response> {
  const shift = decodeShift(url.searchParams.get("s"));
  if (!shift) return new Response("Not found", { status: 404 });
  const key = new Request(`${url.origin}/og/share.png?end=${shift.end.replace(":", "")}`);
  const cache = typeof caches === "undefined" ? null : (caches as unknown as { default: Cache }).default;
  const hit = await cache?.match(key);
  if (hit) return hit;
  const response = new Response(await sharePreviewPng(shift.end), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable",
    },
  });
  await cache?.put(key, response.clone());
  return response;
}
