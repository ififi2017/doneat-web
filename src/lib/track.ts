import type { TrackedEvent } from "./analytics-events";

/**
 * Count one event. Only the event's name is sent, as the beacon's body:
 * no cookie, identifier or other data. sendBeacon runs in the background,
 * survives navigation and never blocks it. A browser asking not to be
 * tracked (Global Privacy Control or Do Not Track) sends nothing, and any
 * failure is ignored: counting must never get in the way.
 */
export function track(event: TrackedEvent): void {
  if (typeof navigator === "undefined" || !navigator.sendBeacon) return;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (nav.globalPrivacyControl || nav.doNotTrack === "1") return;
  try {
    navigator.sendBeacon("/api/e", event);
  } catch {
    // Ignored.
  }
}
