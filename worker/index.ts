import { decodeShift, parseShareParams } from "../vendor/off-work-countdown/lib/share";
import { isLocale, pickLocale } from "../src/lib/locale";
import { AASA_PATH, aasaResponse } from "./aasa";
import { sharePreviewPng } from "./og";
import { withShareMeta } from "./share-meta";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

/**
 * The only code that runs on the server. It is stateless: it keeps no logs
 * and stores nothing. It does four things, and hands everything else to
 * the static files:
 *
 * - "/" and "/share" redirect to the visitor's language, keeping the query;
 *   a share link that lands on "/" goes to the share page.
 * - "/{lang}/share/" with a valid `s` gets that shift's link preview.
 * - "/og/share.png?s=…" draws the preview image. It reads only `s`.
 * - "/.well-known/apple-app-site-association" lets the iPhone app open
 *   share links (see aasa.ts).
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === AASA_PATH) return aasaResponse();
    const share = url.pathname === "/share" || url.pathname === "/share/";
    if (url.pathname === "/" || share) {
      const lang = pickLocale(request.headers.get("Accept-Language"));
      const toShare = share || isShareLink(url.search);
      return new Response(null, {
        status: 302,
        headers: {
          Location: `/${lang}/${toShare ? "share/" : ""}${url.search}`,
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

/** A query a share landing can read: a valid shift, group or a plan share. */
function isShareLink(search: string): boolean {
  const p = parseShareParams(search);
  return p.from === "share-plan" || ((p.from === "share" || p.from === "reply") && (p.shift !== null || p.group !== null));
}
