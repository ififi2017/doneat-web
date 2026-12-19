/** Links to DoneAt's other places. Nothing here carries pay or settings. */

/** This site's own origin, for canonical and language links in the page head. */
export const SITE_URL = "https://web.doneat.app";
export const APP_STORE_URL = "https://apps.apple.com/app/id6802803318";
/**
 * Safari's Smart App Banner, on the share landing only: the app (App Store
 * id) and its App Clip, which Safari shows as a card once the Clip is live.
 */
export const APPLE_ITUNES_APP = "app-id=6802803318, app-clip-bundle-id=com.rainif.offworkcountdown.macappstore.Clip, app-clip-display=card";
export const GOOGLE_PLAY_URL = "https://play.google.com/store/apps/details?id=com.rainif.doneat";

export type AppStoreCampaign = "web4" | "share-landing" | "share-reply" | "share-plan" | "share-group";

/**
 * App Store link with a campaign token. The counts stay in App Store
 * Connect; the page itself tracks no one.
 */
export function appStoreUrl(campaign: AppStoreCampaign): string {
  const url = new URL(APP_STORE_URL);
  url.searchParams.set("ct", campaign);
  url.searchParams.set("mt", "8");
  return url.toString();
}

/** The classic web app, in the same language. */
export const classicUrl = (lang: string) => `https://off.rainif.com/${lang}`;
/** doneat.app serves About and Privacy in all 19 languages. */
export const aboutUrl = (lang: string) => `https://doneat.app/${lang}/about/`;
export const privacyUrl = (lang: string) => `https://doneat.app/${lang}/privacy/`;
