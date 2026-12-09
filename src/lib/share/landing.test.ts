import { describe, expect, it } from "vitest";
import { compareShifts } from "@/lib/share-compare";
import { detectDevice, durationText, groupOrder, replyContent, replyResultLine, resultLine, subLine } from "./landing";

const s: Record<string, string> = {
  shareDurationMinutes: "{{m}} min",
  shareDurationHours: "{{h}} hr",
  shareDurationHoursMinutes: "{{h}} hr {{m}} min",
  shareResultLater: "You're off {{duration}} after them",
  shareResultEarlier: "You're off {{duration}} before them",
  shareResultSame: "same",
  shareReplyResultLater: "They're off {{duration}} after you",
  shareReplyResultEarlier: "They're off {{duration}} before you",
  shareSubDone: "done",
  shareSubLater: "later {{time}}",
  shareSubEarlier: "earlier {{time}}",
  shareSubSame: "same {{time}}",
  shareCardOffAt: "Off at {{time}}",
  shareReplyTextLater: "I'm off at {{time}}, {{duration}} after you",
  shareReplyTextEarlier: "I'm off at {{time}}, {{duration}} before you",
  shareReplyTextSame: "I'm off at {{time}} too",
  shareCardLater: "I'm off {{duration}} after you",
  shareCardEarlier: "I'm off {{duration}} before you",
  shareCardSame: "same time",
  shareYouLabel: "You",
  shareCardMe: "Me",
  shareCardFooter: "Who's off first?",
};

// Wednesday 15:00, Asia/Taipei.
const NOW = new Date("2026-12-09T15:00:00+08:00").getTime();
const theirs = { start: "09:00", end: "18:00" };

describe("durations", () => {
  it("as classic writes them", () => {
    expect([durationText(s, 30), durationText(s, 60), durationText(s, 90)]).toEqual(["30 min", "1 hr", "1 hr 30 min"]);
  });
});

describe("a visitor who leaves 30 minutes later", () => {
  const c = compareShifts({ start: "09:00", end: "18:30" }, theirs, NOW);

  it("reads the result and the time left", () => {
    expect(resultLine(s, c)).toBe("You're off 30 min after them");
    expect(subLine(s, c)).toBe("later 3:30:00");
  });

  it("replies as I to you, sending their shift back as vs", () => {
    const r = replyContent(s, c);
    expect(r.vs).toEqual(theirs);
    expect(r.message).toBe("I'm off at 18:30, 30 min after you");
    expect(r.headline).toBe("I'm off 30 min after you");
    expect(r.tiles.map((t) => [t.label, t.time, t.caption])).toEqual([
      ["You", "3:00", "Off at 18:00"],
      ["Me", "3:30", "Off at 18:30"],
    ]);
    expect(r.tiles[0].fill).toBeCloseTo(6 / 9, 9);
    expect(r.moodId).toBe("tired");
  });
});

describe("a reply", () => {
  it("is read from the visitor's side", () => {
    // s = the replier (18:30), vs = the visitor (18:00): they leave later.
    const c = compareShifts(theirs, { start: "09:00", end: "18:30" }, NOW);
    expect(replyResultLine(s, c)).toBe("They're off 30 min after you");
  });
});

describe("a group", () => {
  // At 15:00 the night shift is the one that ended at 06:00, so it is off first.
  it("orders shifts by who is off first, keeping ties in link order", () => {
    const order = groupOrder(
      [
        { start: "10:00", end: "19:00" },
        { start: "09:00", end: "18:00" },
        { start: "08:30", end: "18:00" },
        { start: "22:00", end: "06:00" },
      ],
      NOW,
    );
    expect(order.map((t) => `${t.shift.start}-${t.shift.end}`)).toEqual(["22:00-06:00", "09:00-18:00", "08:30-18:00", "10:00-19:00"]);
    expect(order[0].phase).toBe("done");
  });
});

describe("devices", () => {
  it("only shape the store buttons", () => {
    expect(detectDevice("Mozilla/5.0 (Linux; Android 15)", 5)).toBe("android");
    expect(detectDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 26_0)", 5)).toBe("ios");
    expect(detectDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X)", 5)).toBe("ios");
    expect(detectDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X)", 0)).toBe("desktop");
  });
});
