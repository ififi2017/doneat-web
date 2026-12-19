import { isTrackedEvent } from "../src/lib/analytics-events";

export const EVENTS_PATH = "/api/e";

/** The part of a D1 binding this file uses. */
interface Statement {
  bind(...values: unknown[]): Statement;
  run(): Promise<unknown>;
}
export interface EventsDatabase {
  prepare(sql: string): Statement;
}

export interface EventsEnv {
  /** D1 database `doneat-web-events`. Absent: counting is off. */
  EVENTS?: EventsDatabase;
}

/** Only the real site and local development count; Preview deployments share the database. */
const COUNTED_HOSTS = new Set(["web.doneat.app", "localhost", "127.0.0.1"]);

/** Beijing time, like the other sites' counters: the report's "yesterday" is the reader's. */
const CST_OFFSET_MS = 8 * 60 * 60 * 1000;

/** The day an event falls on, YYYY-MM-DD in Beijing time. */
export function eventDay(at = new Date()): string {
  return new Date(at.getTime() + CST_OFFSET_MS).toISOString().slice(0, 10);
}

export const SCHEMA = `CREATE TABLE IF NOT EXISTS event_counts (
  day TEXT NOT NULL,
  event TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (day, event)
) WITHOUT ROWID`;

const UPSERT =
  "INSERT INTO event_counts (day, event, n) VALUES (?1, ?2, 1) " +
  "ON CONFLICT (day, event) DO UPDATE SET n = n + 1";

/** One row per day and event. The table is created on first use, so a deploy needs no migration step. */
async function increment(db: EventsDatabase, day: string, event: string): Promise<void> {
  const add = () => db.prepare(UPSERT).bind(day, event).run();
  try {
    await add();
  } catch (error) {
    if (!String(error).includes("no such table")) throw error;
    await db.prepare(SCHEMA).run();
    await add();
  }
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
  const db = env.EVENTS;
  if (!db || !COUNTED_HOSTS.has(new URL(request.url).hostname)) return noContent;
  try {
    const body = await request.text();
    if (body.length > 64) return noContent;
    const event = body.trim();
    if (!isTrackedEvent(event)) return noContent;
    waitUntil(increment(db, eventDay(), event).catch(() => undefined));
  } catch {
    // Ignored: counting never fails a request.
  }
  return noContent;
}
