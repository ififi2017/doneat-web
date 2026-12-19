import { afterEach, describe, expect, it, vi } from "vitest";
import { isTrackedEvent, trackedEvents } from "../src/lib/analytics-events";
import worker from "./index";
import { eventKey } from "./events";

const assets = { fetch: async () => new Response("asset") };
const env = { ASSETS: assets, UPSTASH_REDIS_REST_URL: "https://redis.test/", UPSTASH_REDIS_REST_TOKEN: "t" };

function post(body: string, headers: Record<string, string> = {}) {
  return new Request("https://web.doneat.app/api/e", { method: "POST", body, headers });
}

async function send(request: Request, withEnv: Parameters<typeof worker.fetch>[1] = env) {
  const pending: Promise<unknown>[] = [];
  const res = await worker.fetch(request, withEnv, { waitUntil: (p) => pending.push(p) });
  await Promise.all(pending);
  return res;
}

afterEach(() => vi.unstubAllGlobals());

describe("event allowlist", () => {
  it("keeps names short, key-safe and unique", () => {
    for (const e of trackedEvents) {
      expect(e).toMatch(/^[a-z_]+$/);
      expect(e.length).toBeLessThanOrEqual(32);
    }
    expect(new Set(trackedEvents).size).toBe(trackedEvents.length);
  });

  it("rejects anything not on the list", () => {
    for (const bad of ["", " ", "share_open ", "SHARE_OPEN", "w:2026-12-20:x", "__proto__", "a".repeat(200)]) {
      expect(isTrackedEvent(bad)).toBe(false);
    }
  });
});

describe("POST /api/e", () => {
  it("adds one to the event's day, bucketed in Beijing time", async () => {
    const fetch = vi.fn(async () => new Response("1"));
    vi.stubGlobal("fetch", fetch);
    const res = await send(post("share_open"));
    expect(res.status).toBe(204);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://redis.test/incr/${encodeURIComponent(eventKey("share_open"))}`);
    expect(init.headers).toEqual({ Authorization: "Bearer t" });
  });

  it("splits days at Beijing midnight", () => {
    expect(eventKey("now_open", new Date("2026-12-20T15:59:59Z"))).toBe("w:2026-12-20:now_open");
    expect(eventKey("now_open", new Date("2026-12-20T16:00:00Z"))).toBe("w:2026-12-21:now_open");
  });

  it("answers 204 and counts nothing for unknown names, long bodies, opt-outs or no storage", async () => {
    const fetch = vi.fn(async () => new Response("1"));
    vi.stubGlobal("fetch", fetch);
    for (const req of [
      post("not_an_event"),
      post("share_open".repeat(10)),
      post("share_open", { "Sec-GPC": "1" }),
      post("share_open", { DNT: "1" }),
    ]) {
      expect((await send(req)).status).toBe(204);
    }
    expect((await send(post("share_open"), { ASSETS: assets })).status).toBe(204);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("still answers 204 when storage fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
    expect((await send(post("share_open"))).status).toBe(204);
  });

  it("only takes POST", async () => {
    const res = await send(new Request("https://web.doneat.app/api/e"));
    expect(res.status).toBe(405);
  });
});
