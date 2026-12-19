import { locales } from "$lib/locale";
import { SITE_URL } from "$lib/site-links";

export const prerender = true;

/** The Now page in each language, with its alternates, for search engines. */
export function GET() {
  const alternates = [
    ...locales.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${SITE_URL}/${l}/"/>`),
    `<xhtml:link rel="alternate" hreflang="x-default" href="${SITE_URL}/"/>`,
  ].join("");
  const urls = locales.map((l) => `<url><loc>${SITE_URL}/${l}/</loc>${alternates}</url>`).join("\n");
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`;
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
