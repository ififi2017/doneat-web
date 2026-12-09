import { parseShareParams } from "../vendor/off-work-countdown/lib/share";
import { pickLocale } from "../src/lib/locale";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

/**
 * The only code that runs on the server. It is stateless: it keeps no logs
 * and stores nothing. It answers "/" and "/share" with a redirect to the
 * visitor's language, keeping the query string, and hands everything else
 * to the static files. A share link that lands on "/" goes to the share
 * page, so every share opens the same landing.
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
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
    return env.ASSETS.fetch(request);
  },
};

/** A query a share landing can read: a valid shift, group or a plan share. */
function isShareLink(search: string): boolean {
  const p = parseShareParams(search);
  return p.from === "share-plan" || ((p.from === "share" || p.from === "reply") && (p.shift !== null || p.group !== null));
}
