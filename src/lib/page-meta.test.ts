import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { locales } from "./locale";
import { PREVIEW_IMAGE, pageMeta, webAppJsonLd } from "./page-meta";

const jsonLdIn = (html: string) => /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)![1];

describe("language page metadata", () => {
  it("declares the preview image at its real size", () => {
    const png = readFileSync(new URL(`../../static${PREVIEW_IMAGE.path}`, import.meta.url));
    expect(png.toString("latin1", 1, 4)).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([PREVIEW_IMAGE.width, PREVIEW_IMAGE.height]);
  });

  it.each([...locales])("describes the %s page as a free web app", (lang) => {
    const [app, organization] = JSON.parse(jsonLdIn(pageMeta(lang, "About it")))["@graph"];
    expect(app).toMatchObject({
      "@type": "WebApplication",
      url: `https://web.doneat.app/${lang}/`,
      inLanguage: lang,
      description: "About it",
      offers: { price: "0", priceCurrency: "USD" },
    });
    expect(app.publisher["@id"]).toBe(organization["@id"]);
  });

  it("claims no rating", () => {
    expect(JSON.stringify(webAppJsonLd("en", ""))).not.toMatch(/"(aggregateRating|review)"/);
  });

  it("keeps text from closing the script element", () => {
    const html = pageMeta("en", 'a </script><b> & "c"');
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(JSON.parse(jsonLdIn(html))["@graph"][0].description).toBe('a </script><b> & "c"');
  });
});
