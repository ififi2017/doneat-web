/**
 * The only names the event counter accepts. The endpoint is public, so it
 * counts nothing outside this list: no free-form strings reach storage, and
 * the set of keys stays small and fixed.
 *
 * Each event is a bare daily count. Nothing else is sent or kept: no cookie,
 * identifier, IP, User-Agent, hours, pay or query string.
 */
export const trackedEvents = [
  // Now page
  /** First setup: Start pressed on the form. */
  "setup_start",
  /** The page opened on hours already set up (a returning visit). */
  "now_open",
  /** A shift reached its end while the page was open. */
  "shift_complete",
  /** Overtime saved from its drawer. */
  "overtime_save",
  /** Overtime removed from its drawer. */
  "overtime_remove",
  /** Focus mode switched on. */
  "focus_open",
  /** The floating mini timer opened. */
  "mini_open",

  // Arriving from the classic site (off.rainif.com, ?from=classic)
  /** A link from the classic site carried valid hours. */
  "bridge_land",
  /** Its drawer: start with those hours. */
  "bridge_start",
  /** Its drawer: edit those hours first. */
  "bridge_edit",

  // Sharing. The share_* actions below together count one finished share each.
  /** The share drawer opened on the Now page. */
  "share_open",
  /** Image: system share sheet. */
  "share_image_native",
  /** Image: copied to the clipboard. */
  "share_image_copy",
  /** Image: downloaded (also a native share that falls back to download). */
  "share_image_download",
  /** Text: copied to the clipboard. */
  "share_text_copy",
  /** Text: system share sheet. */
  "share_text_native",
  /** A platform link (X, LINE, Weibo…). */
  "share_platform",

  // Share page (/{lang}/share/)
  /** Landed on someone's shared hours. */
  "share_land",
  /** Landed on a reply (their hours beside yours). */
  "share_reply_land",
  /** Landed on a group of two or more people. */
  "share_group_land",
  /** Landed on a shared leave plan. */
  "share_plan_land",
  /** Picked an end time to compare with theirs. */
  "share_compare",
  /** Opened the drawer to send a reply. */
  "share_reply_open",
  /** Tapped an app store link on the share page. */
  "share_app_open",

  // Footer
  /** The footer's iPhone app line was tapped. */
  "app_line_open",
  /** The footer link to the classic site was tapped. */
  "classic_open",
] as const;

export type TrackedEvent = (typeof trackedEvents)[number];

export function isTrackedEvent(value: string): value is TrackedEvent {
  return (trackedEvents as readonly string[]).includes(value);
}
