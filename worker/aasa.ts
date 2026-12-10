/**
 * Apple's association file for web.doneat.app. The iPhone app (and its App
 * Clip) may open share links only: `/share` and `/{lang}/share`, with or
 * without the trailing slash the static pages use. Every other path stays
 * in the browser. Until an app build claims `applinks:web.doneat.app` and
 * `appclips:web.doneat.app`, this file changes nothing for anyone.
 */
export const TEAM_ID = "3GSK5B9S3T";
export const APP_ID = `${TEAM_ID}.com.rainif.offworkcountdown.macappstore`;
export const APP_CLIP_ID = `${APP_ID}.Clip`;

export const AASA_PATH = "/.well-known/apple-app-site-association";

export const AASA = {
  applinks: {
    details: [
      {
        appIDs: [APP_ID],
        components: [
          { "/": "/share", comment: "A share link, before the language redirect" },
          { "/": "/share/" },
          { "/": "/*/share", comment: "The share landing in one language" },
          { "/": "/*/share/" },
        ],
      },
    ],
  },
  appclips: { apps: [APP_CLIP_ID] },
};

/** Served as is: JSON, 200, never redirected (Apple treats a redirect as no file). */
export function aasaResponse(): Response {
  return new Response(JSON.stringify(AASA), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
