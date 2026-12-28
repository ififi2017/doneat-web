import { SITE_URL } from "./site-links";

/**
 * The language pages' preview image and structured data, written into the
 * HTML while it is prerendered (src/hooks.server.ts). They never change in
 * the browser, so they stay out of the page's JavaScript and its budget.
 */

/**
 * doneat.app's preview image (its assets/icons/og-1200x630.png). Chat apps
 * and social sites cache it by address: a new picture needs a new file name.
 */
export const PREVIEW_IMAGE = {
  path: "/og-1200x630.png",
  width: 1200,
  height: 630,
  alt: "DoneAt: Know when your time is yours",
};
const IMAGE_URL = SITE_URL + PREVIEW_IMAGE.path;

/** The publisher, under the same @id as on doneat.app so both sites name one entity. */
const ORGANIZATION = {
  "@type": "Organization",
  "@id": "https://doneat.app/#organization",
  name: "DoneAt",
  url: "https://doneat.app",
  logo: {
    "@type": "ImageObject",
    url: "https://doneat.app/icons/icon-512.png",
    width: 512,
    height: 512,
  },
  email: "hello@doneat.app",
  sameAs: ["https://github.com/ififi2017/Off-Work-Countdown", "https://x.com/doneatapp"],
};

/**
 * The web app as schema.org data, in the same shape doneat.app uses for the
 * classic timer. No aggregateRating: this site collects no ratings, and
 * Google does not allow ones copied from the app stores.
 */
export function webAppJsonLd(lang: string, description: string) {
  const url = `${SITE_URL}/${lang}/`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        "@id": `${url}#app`,
        name: "DoneAt",
        alternateName: "Off Work Countdown",
        url,
        description,
        image: IMAGE_URL,
        inLanguage: lang,
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Web",
        browserRequirements: "Requires a modern web browser",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        publisher: { "@id": ORGANIZATION["@id"] },
      },
      ORGANIZATION,
    ],
  };
}

/** Tags for the page's <head>; og:title, og:description and og:url are in the page itself. */
export function pageMeta(lang: string, description: string): string {
  const tags = [
    ["property", "og:image", IMAGE_URL],
    ["property", "og:image:type", "image/png"],
    ["property", "og:image:width", PREVIEW_IMAGE.width],
    ["property", "og:image:height", PREVIEW_IMAGE.height],
    ["property", "og:image:alt", PREVIEW_IMAGE.alt],
    // X reads the title, description and image from the og: tags.
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:site", "@doneatapp"],
    ["name", "twitter:image:alt", PREVIEW_IMAGE.alt],
  ]
    .map(([attr, key, value]) => `<meta ${attr}="${key}" content="${value}" />`)
    .join("");
  // "<" is escaped so no text can close the script element early.
  const json = JSON.stringify(webAppJsonLd(lang, description)).replace(/</g, "\\u003c");
  return `${tags}<script type="application/ld+json">${json}</script>`;
}
