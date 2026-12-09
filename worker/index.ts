import { pickLocale } from "../src/lib/locale";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

/**
 * The only code that runs on the server. It is stateless: it keeps no logs
 * and stores nothing. It answers "/" with a redirect to the visitor's
 * language, keeping the query string, and hands everything else to the
 * static files.
 */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/") {
      const lang = pickLocale(request.headers.get("Accept-Language"));
      return new Response(null, {
        status: 302,
        headers: {
          Location: `/${lang}/${url.search}`,
          Vary: "Accept-Language",
          "Cache-Control": "private, no-store",
        },
      });
    }
    return env.ASSETS.fetch(request);
  },
};
