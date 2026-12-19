import { describe, expect, it } from "vitest";
import { isTrackedEvent, trackedEvents } from "../src/lib/analytics-events";
import worker from "./index";
import { eventDay, type EventsDatabase } from "./events";

const assets = { fetch: async () => new Response("asset") };

/** A stand-in for D1: the table appears once its schema runs; failing makes every write throw. */
function fakeD1({ failing = false } = {}) {
  let table: Map<string, number> | null = null;
  const db: EventsDatabase = {
    prepare(sql: string) {
      let args: unknown[] = [];
      const statement = {
        bind(...values: unknown[]) {
          args = values;
          return statement;
        },
        async run() {
          if (failing) throw new Error("D1_ERROR: unavailable");
          if (sql.startsWith("CREATE TABLE")) table ??= new Map();
          else if (!table) throw new Error("D1_ERROR: no such table: event_counts: SQLITE_ERROR");
          else {
            const key = `${args[0]}|${args[1]}`;
            table.set(key, (table.get(key) ?? 0) + 1);
          }
          return {};
        },
      };
      return statement;
    },
  };
  return { db, rows: () => Object.fromEntries(table ?? []) };
}

function post(body: string, { host = "web.doneat.app", headers = {} as Record<string, string> } = {}) {
  return new Request(`https://${host}/api/e`, { method: "POST", body, headers });
}

async function send(request: Request, db?: EventsDatabase) {
  const pending: Promise<unknown>[] = [];
  const res = await worker.fetch(request, { ASSETS: assets, EVENTS: db }, { waitUntil: (p) => pending.push(p) });
  await Promise.all(pending);
  return res;
}

describe("event allowlist", () => {
  it("keeps names short, key-safe and unique", () => {
    for (const e of trackedEvents) {
      expect(e).toMatch(/^[a-z_]+$/);
      expect(e.length).toBeLessThanOrEqual(32);
    }
    expect(new Set(trackedEvents).size).toBe(trackedEvents.length);
  });

  it("rejects anything not on the list", () => {
    for (const bad of ["", " ", "share_open ", "SHARE_OPEN", "2026-12-20|x", "__proto__", "a".repeat(200)]) {
      expect(isTrackedEvent(bad)).toBe(false);
    }
  });
});

describe("POST /api/e", () => {
  it("adds one to the event's day, creating the table on first use", async () => {
    const d1 = fakeD1();
    expect((await send(post("share_open"), d1.db)).status).toBe(204);
    expect((await send(post("share_open"), d1.db)).status).toBe(204);
    await send(post("now_open"), d1.db);
    const day = eventDay();
    expect(d1.rows()).toEqual({ [`${day}|share_open`]: 2, [`${day}|now_open`]: 1 });
  });

  it("splits days at Beijing midnight", () => {
    expect(eventDay(new Date("2026-12-20T15:59:59Z"))).toBe("2026-12-20");
    expect(eventDay(new Date("2026-12-20T16:00:00Z"))).toBe("2026-12-21");
  });

  it("answers 204 and counts nothing for unknown names, long bodies, opt-outs or previews", async () => {
    const d1 = fakeD1();
    for (const req of [
      post("not_an_event"),
      post("share_open".repeat(10)),
      post("share_open", { headers: { "Sec-GPC": "1" } }),
      post("share_open", { headers: { DNT: "1" } }),
      post("share_open", { host: "feat-x-doneat-web.example.workers.dev" }),
    ]) {
      expect((await send(req, d1.db)).status).toBe(204);
    }
    expect(d1.rows()).toEqual({});
  });

  it("answers 204 without a database, and when the database fails", async () => {
    expect((await send(post("share_open"))).status).toBe(204);
    expect((await send(post("share_open"), fakeD1({ failing: true }).db)).status).toBe(204);
  });

  it("counts local development", async () => {
    const d1 = fakeD1();
    await send(post("setup_start", { host: "127.0.0.1:8788" }), d1.db);
    expect(Object.values(d1.rows())).toEqual([1]);
  });

  it("only takes POST", async () => {
    expect((await send(new Request("https://web.doneat.app/api/e"))).status).toBe(405);
  });
});
