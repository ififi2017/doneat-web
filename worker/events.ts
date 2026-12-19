import { isTrackedEvent } from "../src/lib/analytics-events";

export const EVENTS_PATH = "/api/e";

export interface EventsEnv {
  /** Upstash Redis REST endpoint and token, set as Worker secrets. Absent: counting is off. */
  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;
}

/** Beijing time, like the other sites' counters: the report's "yesterday" is the reader's. */
const CST_OFFSET_MS = 8 * 60 * 60 * 1000;

/** Daily bucket key: w:2026-12-20:share_open. */
export function eventKey(event: string, at = new Date()): string {
  const day = new Date(at.getTime() + CST_OFFSET_MS).toISOString().slice(0, 10);
  return `w:${day}:${event}`;
}

/**
 * POST /api/e with an event name as the body adds one to that day's count.
 * Nothing about the request is kept: not its IP, headers, cookies or time
 * beyond the day. Always 204, whatever happened, so a caller learns nothing
 * about the setup. Requests sent under Global Privacy Control or Do Not
 * Track are not counted.
 */
export async function countEvent(
  request: Request,
  env: EventsEnv,
  waitUntil: (promise: Promise<unknown>) => void,
): Promise<Response> {
  const noContent = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  if (request.headers.get("Sec-GPC") === "1" || request.headers.get("DNT") === "1") return noContent;
  const url = env.UPSTASH_REDIS_REST_URL?.replace(/\/$/, "");
  const token = env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return noContent;
  try {
    const body = await request.text();
    if (body.length > 64) return noContent;
    const event = body.trim();
    if (!isTrackedEvent(event)) return noContent;
    waitUntil(
      fetch(`${url}/incr/${encodeURIComponent(eventKey(event))}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined),
    );
  } catch {
    // Ignored: counting never fails a request.
  }
  return noContent;
}
