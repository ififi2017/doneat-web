import { parseShareParams } from "@/lib/share";
import { pickLocale } from "./locale";

/** These URLs redirect to a language page. They are never cacheable documents. */
export function isEntryPath(pathname: string): boolean {
  return pathname === "/" || pathname === "/share" || pathname === "/share/";
}

/** The edge Worker and the offline launcher must agree on the destination. */
export function localizedEntry(url: URL, languages: string | null): string {
  const lang = pickLocale(languages);
  const share = url.pathname !== "/" || isShareLink(url.search);
  return `/${lang}/${share ? "share/" : ""}${url.search}`;
}

/** A query a share landing can read: a valid shift, group or a plan share. */
function isShareLink(search: string): boolean {
  const p = parseShareParams(search);
  return p.from === "share-plan" || ((p.from === "share" || p.from === "reply") && (p.shift !== null || p.group !== null));
}
