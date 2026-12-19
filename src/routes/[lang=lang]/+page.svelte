<script module lang="ts">
  // Kept only during client navigation, so returning from settings resumes the water.
  let lastLevel: { fill: number; overflow: number } | null = null;
  // Counted once per page load, not again when coming back from settings.
  let counted = false;
</script>

<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import { startSecondTick } from "@/lib/second-tick";
  import { getShiftEndAtMs, getShiftStartAtMs, getPlannedShiftDurationMs, extendShiftWithOvertime } from "@/lib/countdown";
  import type { ShiftTimeline } from "@/lib/countdown";
  import NowContent, { type NowState } from "$lib/components/NowContent.svelte";
  import Footer from "$lib/components/Footer.svelte";
  import SettingsForm from "$lib/components/SettingsForm.svelte";
  import BrandMark from "$lib/components/BrandMark.svelte";
  import Water from "$lib/components/Water.svelte";
  import { startDevClock } from "$lib/dev-clock";
  import { clockValue, nextWorkday, previewAt, scheduleAt } from "$lib/day";
  import WaterBall from "$lib/components/WaterBall.svelte";
  import { nowView, reminderDue } from "$lib/countdown-view";
  import Digits from "$lib/components/Digits.svelte";
  import { durationClock, timeOfDay, today } from "$lib/format";
  import { format } from "$lib/i18n";
  import { locales } from "$lib/locale";
  import { SITE_URL as SITE } from "$lib/site-links";
  import type { OvertimeDraft } from "$lib/overtime";
  import { withoutOvertime } from "@/lib/overtime-sheet-plan";
  import { isWithinWebReminderLead } from "@/lib/web-reminder";
  import {
    WEB_OVERTIME_STORAGE_KEY,
    clearWebOvertimeSession,
    readWebOvertimeSession,
    writeWebOvertimeSession,
  } from "@/lib/web-overtime-session";
  import { requestNotificationPermission, showNotification } from "$lib/notify";
  import { settings } from "$lib/settings.svelte";
  import { trackTabVisibility } from "$lib/tab-visibility";
  import { track } from "$lib/track";
  import {
    EASE_IN_OUT,
    EASE_OUT,
    HANDOFF,
    LEAD_IN,
    PHASE,
    POUR,
    ROW_STEP,
    SMOOTH,
    STILL,
    SURGE,
    SURGE_LEAD_IN,
    TICK,
    pourDuration,
    pourTimeAt,
    prefersReducedMotion,
    type LevelMotion,
  } from "$lib/motion";

  // `?at=HH:MM[:SS]` moves the clock in `vite dev` only; builds drop it.
  if (import.meta.env.DEV && typeof location !== "undefined") startDevClock(location.search);

  let { data } = $props();
  const strings = $derived(data.strings);

  let nowMs = $state(Date.now());
  let shift = $state<ShiftTimeline | null>(null);
  let rest = $state(false);
  let manual = $state(false);
  let plan = $state<ShiftTimeline | null>(null);
  let mode = $state<"now" | "focus">("now");
  let OverviewSheet = $state<typeof import("$lib/components/OverviewSheet.svelte").default | null>(null);
  let overviewOpen = $state(false);
  let panel = $state<"day" | "stats">("day");
  let focusHint = $state(false);
  let mini = $state<typeof import("$lib/mini-timer.svelte").miniTimer | null>(null);
  let Desktop = $state<typeof import("$lib/components/Desktop.svelte").default | null>(null);
  let previewTime = $state<number | null>(null);
  let rebounding = $state(false);
  const preview = $derived(shift && previewTime !== null ? previewAt(shift, settings.value, previewTime) : null);
  const schedule = $derived(settings.value);
  const calendarDay = $derived(new Date(nowMs).toDateString());
  let day = "";
  let startAtMs = $state<number | null>(null);
  let sameTime = $state(false);
  let reminderFired = false;
  /** This overtime's own pay multiple; null uses the default. */
  let sessionMultiplier = $state<number | null>(null);
  let overtimeOpen = $state(false);
  let overtimeDraft = $state<OvertimeDraft | null>(null);
  // The overtime drawer and its rules load on first use, like the share drawer.
  let OvertimeSheet = $state<typeof import("$lib/components/OvertimeSheet.svelte").default | null>(null);
  let overtimeRules: typeof import("$lib/overtime") | null = null;
  const overtimeStorage = () => localStorage;
  // The share drawer (and its QR encoder) loads on first use.
  let ShareSheet = $state<typeof import("$lib/components/ShareSheet.svelte").default | null>(null);
  let shareOpen = $state(false);
  async function openShare() {
    ShareSheet ??= (await import("$lib/components/ShareSheet.svelte")).default;
    shareOpen = true;
    track("share_open");
  }

  // A shift brought from the classic site opens its drawer; the drawer and
  // the link's parser load only for such a link.
  let BridgeSheet = $state<typeof import("$lib/components/BridgeSheet.svelte").default | null>(null);
  let bridgeShift = $state<{ start: string; end: string } | null>(null);
  let bridgeOpen = $state(false);
  async function openBridge() {
    const [{ classicShift }, sheet] = await Promise.all([
      import("$lib/bridge"),
      import("$lib/components/BridgeSheet.svelte"),
    ]);
    bridgeShift = classicShift(location.search);
    if (!bridgeShift) return forgetBridgeLink();
    track("bridge_land");
    BridgeSheet = sheet.default;
    bridgeOpen = true;
  }
  /** Drop the link's query, so a reload or a bookmark doesn't ask again. */
  function forgetBridgeLink() {
    history.replaceState(history.state, "", location.pathname);
  }
  function useBridgeShift(start: boolean) {
    if (!bridgeShift) return;
    settings.set("startTime", bridgeShift.start);
    settings.set("endTime", bridgeShift.end);
    settings.set("setupComplete", start && bridgeShift.start !== bridgeShift.end);
    bridgeOpen = false;
    track(start ? "bridge_start" : "bridge_edit");
  }
  $effect(() => {
    if (BridgeSheet && !bridgeOpen) untrack(forgetBridgeLink);
  });

  onMount(() => {
    settings.load();
    if (!counted && settings.value.setupComplete) track("now_open");
    counted = true;
    if (new URLSearchParams(location.search).get("from") === "classic") openBridge();
    const stopVisibility = trackTabVisibility();
    const stopTick = startSecondTick(() => (nowMs = Date.now()));
    // Overtime added in another tab shows here too.
    const onStorage = (event: StorageEvent) => {
      if (event.key === WEB_OVERTIME_STORAGE_KEY && settings.value.setupComplete) restart(Date.now());
    };
    window.addEventListener("storage", onStorage);
    return () => {
      if (entered) lastLevel = { ...shown };
      window.removeEventListener("storage", onStorage);
      stopTick();
      stopVisibility();
    };
  });

  /**
   * Classic's Start, run whenever the hours change or a new shift is due.
   * Untracked: it reads the current shift only to replace it.
   */
  function restart(at: number) {
    untrack(() => applyStart(at));
  }

  function applyStart(at: number) {
    day = new Date(at).toDateString();
    const s = settings.value;
    sameTime = s.startTime === s.endTime;
    previewTime = null;
    const session = readWebOvertimeSession(overtimeStorage, WEB_OVERTIME_STORAGE_KEY, at, {
      start: s.startTime, end: s.endTime,
    });
    const resolved = scheduleAt(s, at);
    plan = resolved.shift;
    manual = resolved.manual;
    rest = resolved.rest;
    let next = plan;
    const saved = session?.shift;
    if (saved?.overtimeEndAtMs && getShiftStartAtMs(saved) === getShiftStartAtMs(plan) &&
        saved.plannedEndAtMs === plan.plannedEndAtMs) {
      // Reapply overtime to the current break schedule, not yesterday's settings.
      const last = saved.segments[saved.segments.length - 1];
      next = extendShiftWithOvertime(plan, saved.overtimeEndAtMs, last.startAtMs);
    } else if (saved?.overtimeEndAtMs && at < saved.overtimeEndAtMs && at >= saved.plannedEndAtMs &&
               clockValue(getShiftStartAtMs(saved)) === s.startTime) {
      next = saved;
      rest = false;
    }
    const start = getShiftStartAtMs(next);
    if (sameTime || rest || start > at) {
      shift = null;
      startAtMs = sameTime || rest ? null : start;
      mode = "now";
      return;
    }
    if (!shift || getShiftStartAtMs(shift) !== start || shift.overtimeEndAtMs !== next.overtimeEndAtMs) {
      reminderFired = isWithinWebReminderLead(getShiftEndAtMs(next), at);
    }
    shift = next;
    sessionMultiplier = next.overtimeEndAtMs ? session?.payMultiplier ?? null : null;
  }

  const hours = $derived(settings.loaded && schedule.setupComplete ? [
    schedule.startTime, schedule.endTime, schedule.workdays, schedule.manualStart,
    schedule.lunch, schedule.lunchStart, schedule.lunchMinutes,
  ].join("/") : null);
  $effect(() => {
    if (hours !== null) restart(Date.now());
  });

  const view = $derived(shift ? nowView(settings.value, shift, nowMs, sessionMultiplier) : null);

  async function openOvertime() {
    if (!shift || !view) return;
    [overtimeRules, OvertimeSheet] = await Promise.all([
      overtimeRules ?? import("$lib/overtime"),
      OvertimeSheet ?? import("$lib/components/OvertimeSheet.svelte").then((m) => m.default),
    ]);
    if (!shift || !view) return;
    overtimeDraft = overtimeRules.openOvertimeDraft(shift, Date.now(), view.overtimeMultiplier);
    overtimeOpen = true;
  }


  function saveOvertime() {
    if (!shift || !overtimeDraft || !overtimeRules) return;
    const now = Date.now();
    const result = overtimeRules.confirmOvertime(shift, overtimeDraft, now);
    if (!result) return;
    shift = result.shift;
    sessionMultiplier = result.multiplier;
    reminderFired = isWithinWebReminderLead(getShiftEndAtMs(result.shift), now);
    writeWebOvertimeSession(overtimeStorage, WEB_OVERTIME_STORAGE_KEY, {
      startTime: settings.value.startTime,
      endTime: settings.value.endTime,
      shift: result.shift,
      payMultiplier: result.multiplier,
    });
    overtimeOpen = false;
    track("overtime_save");
  }

  function dropOvertime() {
    if (!shift) return;
    shift = withoutOvertime(shift);
    sessionMultiplier = null;
    reminderFired = isWithinWebReminderLead(getShiftEndAtMs(shift), Date.now());
    clearWebOvertimeSession(overtimeStorage, WEB_OVERTIME_STORAGE_KEY);
    overtimeOpen = false;
    track("overtime_remove");
  }

  // A shift counts as complete only when it ends while the page is open:
  // a page opened after the end has seen it run, but not finish.
  let sawRunning = false;
  $effect(() => {
    const done = view?.done;
    if (done === false) sawRunning = true;
    else if (done && sawRunning) {
      sawRunning = false;
      track("shift_complete");
    }
  });

  // Each second: a waiting shift begins on time, a finished one rolls over to
  // the next day's once that is the current shift, and the reminder fires.
  $effect(() => {
    const at = nowMs;
    if (!settings.loaded || !settings.value.setupComplete) return;
    if (calendarDay !== day || (startAtMs !== null && at >= startAtMs)) restart(at);
    else if (view?.done || rest) {
      const next = scheduleAt(settings.value, at);
      if (next.rest !== rest || next.manual !== manual || !plan ||
          getShiftStartAtMs(next.shift) !== getShiftStartAtMs(plan)) restart(at);
    } else if (shift && reminderDue(settings.value, shift, at, reminderFired)) {
      reminderFired = true;
      void showNotification(strings.offWorkReminder, strings.fifteenMinutesLeft);
    }
  });

  const nowState = $derived<NowState | null>(
    rest ? { kind: "rest", next: nextWorkday(settings.value, nowMs) }
    : view
      ? { kind: view.done ? "done" : "running", view }
      : startAtMs !== null
        ? { kind: "before", startAtMs, untilMs: startAtMs - nowMs }
        : null,
  );
  const paused = $derived(view?.breakEnd && shift && nowMs < shift.plannedEndAtMs ? view.breakEnd : null);
  const timer = $derived(view?.done ? strings.widgetFillFull : rest ? strings.restDay
    : paused ? durationClock(paused - nowMs + 999)
    : view ? durationClock(view.remainingMs + 999)
    : startAtMs ? durationClock(startAtMs - nowMs + 999) : "");
  async function openOverview(which: typeof panel) {
    OverviewSheet ??= (await import("$lib/components/OverviewSheet.svelte")).default;
    if (wide || mode !== "now" || (which === "stats" && !view)) return;
    panel = which;
    overviewOpen = true;
  }

  $effect(() => {
    if (wide || (!view && panel === "stats")) overviewOpen = false;
  });

  // Expand the mobile focus icon once, after the entry motion has landed.
  let offeredFocus = false;
  $effect(() => {
    if (offeredFocus || !stage.landed || !view || !viewport.width || wide || mode !== "now") return;
    offeredFocus = true;
    try {
      if (localStorage.getItem("doneatFocusHint")) return;
      localStorage.setItem("doneatFocusHint", "1");
    } catch {
      // The hint is still shown once in memory.
    }
    focusHint = true;
    later(5, () => focusHint = false);
  });

  async function setMode(next: typeof mode) {
    focusHint = false;
    previewTime = null;
    const target = mode === next ? "now" : next;
    if (mode === target) return;
    if (target === "focus") track("focus_open");
    const before = surfaceCopy()?.querySelector(".big .digits, .word button")?.getBoundingClientRect();
    mode = target;
    if (!before || prefersReducedMotion()) return;
    await tick();
    const after = surfaceCopy()?.querySelector(".big .digits, .word button")?.getBoundingClientRect();
    if (!after || !after.width) return;
    // All three clipped ink layers follow the very same path.
    const x = before.left - after.left + (before.width - after.width) / 2;
    const y = before.top - after.top + (before.height - after.height) / 2;
    for (const el of document.querySelectorAll("main.now .clock, main.now .word button")) {
      el.animate([
        { transform: "translate(" + x + "px, " + y + "px) scale(" + before.width / after.width + ")" },
        { transform: "none" },
      ], { duration: 340, easing: EASE_OUT });
    }
  }
  function shortcut(event: KeyboardEvent) {
    if (!entered || event.ctrlKey || event.metaKey || event.altKey || shareOpen || overtimeOpen || bridgeOpen || overviewOpen) return;
    if (event.key === "Escape" && previewTime === null && mode !== "now") void setMode("now");
    if (!view || event.repeat) return;
    if (event.key === "f") setMode("focus");
    if (event.key === "m" && mini?.enabled) void mini.toggle();
  }
  $effect(() => {
    if (plan && !mini && ("documentPictureInPicture" in window || document.pictureInPictureEnabled)) {
      void import("$lib/mini-timer.svelte").then(m => mini = m.miniTimer);
    }
  });
  $effect(() => {
    if (mini && plan) mini.sync(shift, strings);
  });
  $effect(() => {
    if (viewport.width >= 960 && !Desktop && kind) {
      void import("$lib/components/Desktop.svelte").then(m => Desktop = m.default);
    }
  });
  // ── The water ──────────────────────────────────────────────────────────
  // What the page shows lags the rules by design: each change of level is
  // animated with the iOS motion for that kind of change.
  const kind = $derived(nowState?.kind ?? null);
  const targetFill = $derived(view ? view.fill : 0);
  const targetOverflow = $derived(view ? view.overflow : 0);
  const inOvertime = $derived(!!view && !view.done && view.overflow > 0);

  let shown = $state({ fill: 0, overflow: 0 });
  let fillMotion = $state<LevelMotion>(STILL);
  let overflowMotion = $state<LevelMotion>(STILL);
  let stage = $state({ entering: false, landed: false, fadeIn: false, celebrate: "", spin: false, wordExit: false });
  /** A full day held on screen for the moment its word lifts away. */
  let held = $state<NowState | null>(null);
  const shownState = $derived(held ?? nowState);
  const surfaceCopy = () => document.querySelector<HTMLElement>("main.now.surface");
  let lastKind: string | null = null;
  let lastOvertime = false;
  let entered = false;
  let timers: number[] = [];
  /** The launch screen's water line: every first pour starts here. */
  const LAUNCH_LINE = 22;
  const launchFill = (fill: number) => Math.min(LAUNCH_LINE / window.innerHeight, fill);
  const CELEBRATED_KEY = "doneatCelebrated";

  const later = (seconds: number, run: () => void) => timers.push(window.setTimeout(run, seconds * 1000));
  const nextFrame = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
  function celebrated() {
    try {
      return view !== null && localStorage.getItem(CELEBRATED_KEY) === String(view.endAtMs);
    } catch {
      return false;
    }
  }

  $effect(() => {
    const fill = targetFill;
    const overflow = targetOverflow;
    const k = kind;
    const overtime = inOvertime;
    if (k === null) return;
    untrack(() => moveLevel(fill, overflow, k, overtime));
  });
  $effect(() => () => timers.forEach(clearTimeout));

  function moveLevel(fill: number, overflow: number, k: string, overtime: boolean) {
    const prev = lastKind;
    const wasOvertime = lastOvertime;
    lastKind = k;
    lastOvertime = overtime;
    if (!entered) {
      entered = true;
      void enter(fill, overflow, k);
      return;
    }
    // While the first pour runs, a second's creep would restart it; it lands on the next one.
    if (!stage.landed && prev === k && overtime === wasOvertime) return;
    if (prefersReducedMotion()) {
      fillMotion = overflowMotion = STILL;
      shown = { fill, overflow };
      return;
    }
    if (prev === "running" && k === "done" && !wasOvertime) {
      void celebrate(shown.fill, !celebrated(), false);
      return;
    }
    if (overtime !== wasOvertime) {
      // Overtime pours in from the top, or retreats the same way (0.45 s).
      if (overtime && prev === "done" && nowState) {
        // The word and its dot lift away first (0.18 s), then the plum drops.
        held = { ...nowState, kind: "done" } as NowState;
        stage.wordExit = true;
        later(0.18, () => {
          held = null;
          stage.wordExit = false;
          overflowMotion = { duration: HANDOFF, ease: EASE_IN_OUT, delay: 0 };
          shown = { fill: targetFill, overflow: targetOverflow };
        });
        return;
      }
      overflowMotion = { duration: HANDOFF, ease: EASE_IN_OUT, delay: 0 };
      fillMotion = { duration: PHASE, ease: SMOOTH, delay: 0 };
      shown = { fill, overflow };
      if (!overtime && k === "done") {
        stage.celebrate = "";
        later(0.05, () => (stage.celebrate = celebrated() ? "drop" : "fresh"));
        if (!celebrated()) markCelebrated();
      }
      return;
    }
    // A second's creep is linear and short; anything bigger is a new phase.
    const tick = prev === k && Math.abs(fill - shown.fill) < 0.02 && Math.abs(overflow - shown.overflow) < 0.02;
    fillMotion = overflowMotion = tick ? { duration: TICK, ease: "linear", delay: 0 } : { duration: PHASE, ease: SMOOTH, delay: 0 };
    shown = { fill, overflow };
  }

  function markCelebrated() {
    try {
      if (view) localStorage.setItem(CELEBRATED_KEY, String(view.endAtMs));
    } catch {
      // The animation can still finish when storage is disabled.
    }
  }

  /** The first view: water pours from the launch line to now; the page arrives by position. */
  async function enter(fill: number, overflow: number, k: string) {
    const resume = lastLevel;
    lastLevel = null;
    if (resume && !prefersReducedMotion()) {
      shown = resume;
      stage.landed = true;
      await nextFrame();
      fillMotion = overflowMotion = { duration: PHASE, ease: SMOOTH, delay: 0 };
      shown = { fill: targetFill, overflow: targetOverflow };
      return;
    }
    if (prefersReducedMotion()) {
      shown = { fill, overflow };
      stage.fadeIn = !resume;
      stage.landed = true;
      return;
    }
    const start = launchFill(fill);
    fillMotion = overflowMotion = STILL;
    shown = { fill: start, overflow: 0 };
    if (k === "done") return celebrate(start, !celebrated(), true);
    const duration = overflow > 0 ? 0.75 : pourDuration(fill - start);
    // Set the arrivals once the page is in the DOM but before it paints, so nothing flashes.
    await tick();
    reveal(start, fill, duration);
    await nextFrame();
    fillMotion = { duration, ease: POUR, delay: LEAD_IN };
    // Overtime: the plum presses down from 0.40 s while the orange fills.
    overflowMotion = { duration: 0.55, ease: EASE_OUT, delay: LEAD_IN + 0.4 };
    shown = { fill, overflow };
    later(LEAD_IN + duration, () => (stage.landed = true));
  }

  // Only a deliberate replay starts over. The live last second stays at the waterline.
  function replay() {
    if (stage.landed) void celebrate(launchFill(1), true, true);
  }

  /** The day fills to the top in one go; rows, the word and the dot follow. */
  async function celebrate(start: number, fresh: boolean, cold: boolean) {
    if (prefersReducedMotion()) return;
    stage.celebrate = "";
    stage.landed = false;
    stage.spin = false;
    fillMotion = overflowMotion = STILL;
    shown = { fill: start, overflow: 0 };
    const lead = cold ? LEAD_IN : SURGE_LEAD_IN;
    const duration = fresh || !cold ? SURGE : pourDuration(1 - start);
    await tick();
    const stop = surfaceCopy()?.querySelector(".stop")?.getBoundingClientRect();
    if (stop) {
      const root = surfaceCopy()!.parentElement!;
      const x = document.dir === "rtl" ? viewport.width - ballX : ballX;
      root.style.setProperty("--fly-x", (x - stop.left - stop.width / 2) + "px");
      root.style.setProperty("--fly-y", (-stop.top - stop.height / 2 + 10) + "px");
    }
    if (cold) reveal(start, 1, duration);
    await nextFrame();
    fillMotion = { duration, ease: POUR, delay: lead };
    shown = { fill: 1, overflow: 0 };
    later(lead, () => (stage.celebrate = fresh ? "fresh" : "drop"));
    later(lead + duration, () => (stage.landed = true));
    if (fresh) {
      markCelebrated();
      later(lead + SURGE + 0.5, () => (stage.spin = true));
    }
  }

  /**
   * Arrival by position (iOS fillReveal): in the water, an element starts when
   * the surface passes its middle; above it, at once, one 44 px row every
   * 0.045 s from the top, so the page is there while the water pours.
   * (iOS waits until the water is 40% up; on the web that read as a blank wait.)
   */
  function reveal(start: number, fill: number, duration: number) {
    const surface = surfaceCopy();
    if (!surface) return;
    const height = window.innerHeight;
    const rise = fill - start;
    const delays = [...surface.querySelectorAll<HTMLElement>("[data-reveal]")].map((el) => {
      const box = el.getBoundingClientRect();
      const middle = 1 - (box.top + box.height / 2) / height;
      if (rise > 0 && middle <= fill) return LEAD_IN + duration * pourTimeAt((middle - start) / rise);
      return ROW_STEP * Math.floor(Math.max(0, box.top) / 44);
    });
    for (const root of document.querySelectorAll<HTMLElement>("main.now")) {
      root.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el, i) => {
        el.style.setProperty("--reveal-delay", `${(delays[i] ?? 0).toFixed(3)}s`);
      });
    }
    stage.entering = true;
    later(LEAD_IN + duration + 1, () => (stage.entering = false));
  }

  // ── Marks on the water: the ball and the "time · percent" tag ────────────
  let viewport = $state({ width: 0, height: 0 });
  /** Text boxes in inline terms: `start`/`end` from the leading edge, so RTL needs no branch. */
  type Box = { top: number; bottom: number; start: number; end: number };
  let layout = $state({ barBottom: 0, barMid: 0, countdownBottom: 0, actionsTop: 0, text: [] as Box[] });
  function measure() {
    viewport = { width: window.innerWidth, height: window.innerHeight };
    const surface = surfaceCopy();
    if (!surface) return;
    const box = (selector: string) => surface.querySelector(selector)?.getBoundingClientRect();
    const bar = box(".top");
    const digits = box("[data-countdown] .digits");
    const actions = box("[data-actions]");
    layout = {
      barBottom: bar?.bottom ?? 0,
      barMid: bar ? (bar.top + bar.bottom) / 2 : 0,
      countdownBottom: digits?.bottom ?? 0,
      actionsTop: actions?.top ?? viewport.height,
      text: [...surface.querySelectorAll(".big .digits, .figure, .label, .caption, .row, .note")].map((el) => {
        const { top, bottom, left, right } = el.getBoundingClientRect();
        const rtl = document.dir === "rtl";
        return { top, bottom, start: rtl ? viewport.width - right : left, end: rtl ? viewport.width - left : right };
      }),
    };
  }
  $effect(() => {
    void shownState?.kind;
    void mode;
    void paused;
    void focusHint;
    void nearClock;
    requestAnimationFrame(measure);
  });
  onMount(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  });

  const inset = $derived(viewport.width >= 768 ? 48 : 20);
  const wide = $derived(viewport.width >= 960 && mode === "now");
  const lineY = $derived((1 - targetFill) * viewport.height);
  /**
   * Late in the day the water reaches the bar. iOS stops it under the status
   * bar; the web has no status bar, so it deliberately rises all the way to
   * the top (owner, 2026-12-10). The bar's text splits like any other, and the
   * tag moves into the bar as a pill.
   */
  const late = $derived(kind === "running" && !inOvertime && targetFill > 0 && lineY < layout.barBottom + 22);
  // Keep the drag handle clear of both the clock and its focus control.
  const nearClock = $derived(kind === "running" && !inOvertime && !wide && lineY < layout.countdownBottom + 23);
  const percentText = $derived(view ? `${Math.floor(Math.min(view.progress, 100))}%` : "");
  const headerPill = $derived(
    !view || preview || mode !== "now"
      ? null
      : kind === "done"
        ? [timeOfDay(data.lang, view.endAtMs), "100%"]
        : late && !wide
          ? [timeOfDay(data.lang, nowMs), percentText]
          : null,
  );
  /** A tag rides its edge only where it clears the text beside it and the actions. */
  const TAG_WIDTH = 132;
  const tagFits = (y: number) =>
    y + 15 < layout.actionsTop - 8 &&
    !layout.text.some((box) => box.bottom > y - 15 && box.top < y + 15 && box.end > viewport.width - inset - TAG_WIDTH);
  const tag = $derived(
    kind === "running" && !inOvertime && !preview && mode === "now" && targetFill > 0 && (wide ? lineY > 90 && lineY < viewport.height * .4 - 18 : !late && lineY - 15 > layout.countdownBottom + 4 && tagFits(lineY))
      ? [timeOfDay(data.lang, nowMs), percentText]
      : null,
  );
  /** In overtime: past full, as a share of the planned day. */
  const overflowTag = $derived.by(() => {
    if (!inOvertime || !view || !shift) return null;
    const planned = getPlannedShiftDurationMs(shift);
    const past = planned > 0 ? Math.floor((view.workedMs / planned) * 100) : 100;
    return tagFits(targetOverflow * viewport.height) ? [timeOfDay(data.lang, nowMs), `${past}%`] : null;
  });
  /** Where the line crosses text at the leading edge, the ball steps past it (from the inline start). */
  const ballX = $derived.by(() => {
    if (wide) return Math.round(viewport.width * .65);
    if (layout.actionsTop && lineY > layout.actionsTop - 26 && mode !== "focus") return viewport.width - inset - 11;
    if (mode === "focus") return 23;
    if (nearClock || late) return viewport.width - 23;
    const crossing = layout.text.filter(box => box.top < lineY + 14 && box.bottom > lineY - 14 && box.start < inset + 30);
    const x = crossing.length ? Math.max(...crossing.map(box => box.end)) + 22 : inset + 11;
    return Math.min(x, viewport.width - (tag ? TAG_WIDTH + 36 : 23));
  });
  const ball = $derived(kind === "running" && !inOvertime && !view?.overtime && stage.landed);
  const swell = $derived(kind === "running" && !inOvertime && stage.landed && !paused && !preview);
  const finalMinute = $derived(!!view && !view.done && !inOvertime && view.remainingMs <= 60_000);
  const motionVars = (m: LevelMotion) => `${m.duration}s ${m.ease} ${m.delay}s`;

  // ── Setup: the water previews today with the hours being set ─────────────
  /** How full today would be now, with these hours (iOS onboarding's live preview). */
  // Keep the build machine's workday and water level out of the static HTML.
  const setupDay = $derived(
    settings.loaded && (!schedule.setupComplete || sameTime) && schedule.startTime !== schedule.endTime
      ? scheduleAt(schedule, nowMs)
      : null,
  );
  const setupPreview = $derived(setupDay && !setupDay.rest ? previewAt(setupDay.shift, schedule, nowMs) : null);
  const setupLevel = $derived(setupPreview?.fill ?? 0);
  /** The launch screen's band stays even when nothing has started. */
  const setupLine = $derived.by(() => {
    const band = viewport.height ? LAUNCH_LINE / viewport.height : 0.03;
    return 1 - (band + (1 - band) * setupLevel);
  });
  const setupTag = $derived(
    !settings.loaded ? null
      : setupDay?.rest ? strings.restDay
      : `${format(strings.widgetFillNow, { time: timeOfDay(data.lang, nowMs) })} · ${Math.floor(setupLevel * 100)}%`,
  );
  let setupFoot = $state<HTMLElement>();
  let setupBrand = $state<HTMLElement>();
  let footOnWater = $state(false);
  let setupTitle = $state<HTMLElement>();
  let setupLead = $state<HTMLElement>();
  /** Header lines the water has reached (past their middle): they take its ink. */
  let headWet = $state({ brand: false, title: false, lead: false });
  /** Where the preview's water crosses the mark, from its top (null: above it). */
  let brandCut = $state<number | null>(null);
  $effect(() => {
    void setupLine;
    if (!setupFoot) return;
    const check = () => {
      const line = setupLine * window.innerHeight;
      if (setupFoot) footOnWater = setupFoot.getBoundingClientRect().top + 26 > line;
      const mark = setupBrand?.querySelector("svg")?.getBoundingClientRect();
      brandCut = mark && line < mark.bottom ? Math.max(0, line - mark.top) : null;
      const wet = (el?: HTMLElement) => {
        const r = el?.getBoundingClientRect();
        return !!r && line < (r.top + r.bottom) / 2;
      };
      headWet = { brand: wet(setupBrand), title: wet(setupTitle), lead: wet(setupLead) };
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  });

  async function begin() {
    lastLevel = { fill: 1 - setupLine, overflow: 0 };
    stage.fadeIn = true;
    settings.set("setupComplete", true);
    track("setup_start");
    if (settings.value.reminder) await requestNotificationPermission();
  }
</script>

<svelte:window onkeydown={shortcut} />
<svelte:head>
  <title>{timer ? timer + " · DoneAt" : data.strings.seoTitle}</title>
  <meta name="description" content={data.strings.seoDescription} />
  <link rel="canonical" href={`${SITE}/${data.lang}/`} />
  {#each locales as l (l)}<link rel="alternate" hreflang={l} href={`${SITE}/${l}/`} />{/each}
  <link rel="alternate" hreflang="x-default" href={`${SITE}/`} />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="DoneAt" />
  <meta property="og:url" content={`${SITE}/${data.lang}/`} />
  <meta property="og:title" content={data.strings.seoTitle} />
  <meta property="og:description" content={data.strings.seoDescription} />
</svelte:head>

{#if !settings.loaded || !settings.value.setupComplete || sameTime}
  <!-- Prerendered with the defaults, so a first visit paints the form at once. -->
  <div class="setup-water" aria-hidden="true" style:--line={`${setupLine * 100}%`} style:--fill-motion="0.5s cubic-bezier(0.25, 0.1, 0.25, 1) 0.18s" style:--inset="20px">
    <div class="setup-body"></div>
    <Water moving={setupLevel > 0 && setupLevel < 1 && !setupPreview?.breakEnd} paused={!!setupPreview?.breakEnd} landed />
  </div>
  <main class="setup" class:prerendered={!settings.loaded}>
    {#if settings.loaded && viewport.width >= 960 && setupDay}
      <div class="sample" aria-hidden="true">
        <p>{strings.webPreview} · {today(data.lang, nowMs)}</p>
        {#if setupDay.rest}
          {@const next = nextWorkday(schedule, nowMs)}
          <strong>{strings.restDay}</strong>
          {#if next}<p>{format(strings.widgetFillNextStart, { day: today(data.lang, next), time: clockValue(next) })}</p>{/if}
        {:else if setupPreview}
          {@const start = getShiftStartAtMs(setupDay.shift)}
          {#if setupLevel === 1}
            <strong>{strings.widgetFillFull}。</strong>
          {:else}
            <strong class="sample-clock"><Digits text={durationClock((setupPreview.breakEnd ? setupPreview.breakEnd - nowMs
              : nowMs < start ? start - nowMs : setupPreview.remaining) + 999)} /></strong>
          {/if}
          <p>{setupPreview.breakEnd ? strings.lunchInProgress : nowMs < start
            ? format(strings.shareTileBefore, { time: schedule.startTime })
            : format(strings.widgetFillUntilOffAt, { time: schedule.endTime })}</p>
        {/if}
      </div>
    {/if}
    <p class="setup-brand" class:on-water={headWet.brand} bind:this={setupBrand}>
      <BrandMark cut={brandCut} />
      DoneAt
    </p>
    <h1 class:on-water={headWet.title} bind:this={setupTitle}>{strings.setupTitle}</h1>
    <p class="lead" class:on-water={headWet.lead} bind:this={setupLead}>{strings.setupNote}</p>
    <SettingsForm {strings} lang={data.lang} mode="setup" />
    {#if sameTime && settings.value.setupComplete}<p class="error" role="alert">{strings.sameTimeError}</p>{/if}
    <div class="setup-foot" class:on-water={footOnWater} bind:this={setupFoot}>
      {#if setupTag}<p class="setup-tag"><span class="tag-dot"></span>{setupTag}</p>{/if}
      <button class="primary" type="button" disabled={settings.value.startTime === settings.value.endTime} onclick={begin}>
        {strings.startCountdown}
      </button>
      {#if settings.value.startTime === settings.value.endTime && !settings.value.setupComplete}
        <p class="error" role="alert">{strings.sameTimeError}</p>
      {/if}
      <div class="grow"></div>
      <Footer {strings} lang={data.lang} promo />
    </div>
  </main>
{:else if shownState}
  <div
    class="screen"
    class:with-sidebar={!!Desktop && wide}
    class:immersive={mode === "focus"}
    class:previewing={!!preview}
    class:entering={stage.entering}
    class:fade-in={stage.fadeIn}
    class:waiting={kind === "done" && !stage.landed && !stage.celebrate}
    class:celebrate={stage.celebrate !== ""}
    class:fresh={stage.celebrate === "fresh"}
    class:drop={stage.celebrate === "drop"}
    class:spin-hands={stage.spin}
    class:word-exit={stage.wordExit}
    class:late
    class:near-clock={nearClock}
    class:pill-wet={lineY < layout.barMid}
    style:--line={`${(1 - (preview?.fill ?? shown.fill)) * 100}%`}
    style:--over={`${shown.overflow * 100}%`}
    style:--fill-motion={preview ? "0s" : rebounding ? ".56s cubic-bezier(.2,1.32,.32,1)" : motionVars(fillMotion)}
    style:--over-motion={motionVars(overflowMotion)}
    style:--inset={`${inset}px`}
  >
    {#each ["surface", "fill", "overflow"] as region (region)}
      {@const copy = region !== "surface"}
      <!-- The water's copies are seen, never read or clicked. -->
      <main class="now {region}" aria-hidden={copy || undefined} inert={copy}>
        <NowContent
          state={shownState}
          {strings}
          lang={data.lang}
          {nowMs}
          {headerPill}
          {manual}
          {focusHint}
          onOverview={viewport.width < 960 ? openOverview : undefined}
          {preview}
          {paused}
          immersive={mode === "focus"}
          onManual={() => settings.set("manualStart", manual ? 0 : Date.now())}
          onFocus={() => setMode("focus")}
          {mini}
          {copy}
          plannedEndAtMs={shift?.plannedEndAtMs ?? 0}
          hideEarnings={settings.value.hideEarnings}
          onToggleEarnings={() => settings.set("hideEarnings", !settings.value.hideEarnings)}
          onOvertime={openOvertime}
          onShare={openShare}
          onReplay={prefersReducedMotion() ? undefined : replay}
        />
      </main>
    {/each}
    <Water moving={swell} final={finalMinute} {tag}
      onStats={!wide && view && mode === "now" ? () => openOverview("stats") : undefined} overflowTag={wide ? null : overflowTag} landed={stage.landed} paused={preview ? !!preview.breakEnd : !!paused} />
    {#if Desktop && wide}
      <Desktop {strings} lang={data.lang} {nowMs} shift={rest ? null : shift ?? plan}
        workdays={schedule.workdays} {view} hideEarnings={schedule.hideEarnings} fill={targetFill} {preview} {setMode} {mini} />
    {/if}
    {#if mini?.unavailable}
      <p class="pip-notice" role="status">{strings.webMiniUnavailable}</p>
    {/if}
    {#if ball && shift}
      <WaterBall {strings} {shift} {preview} {ballX} fill={targetFill} bind:previewTime bind:rebounding />
    {/if}
  </div>
  {#if OverviewSheet}
    <OverviewSheet bind:open={overviewOpen} {panel} {strings} lang={data.lang} {nowMs}
      shift={rest ? null : shift ?? plan} next={nowState?.kind === "rest" ? nowState.next : null}
      {view} workdays={schedule.workdays} hideEarnings={schedule.hideEarnings} />
  {/if}
  {#if ShareSheet && view}
    <ShareSheet
      bind:open={shareOpen}
      {strings}
      rtl={document.documentElement.dir === "rtl"}
      shift={{ start: shift ? clockValue(getShiftStartAtMs(shift)) : schedule.startTime, end: clockValue(view.endAtMs) }}
      done={view.done}
      paused={!!paused}
      countdown={timer}
      fill={view.fill}
    />
  {/if}
  {#if shift && overtimeDraft && OvertimeSheet}
    <OvertimeSheet
      bind:open={overtimeOpen}
      bind:draft={overtimeDraft}
      {shift}
      {strings}
      lang={data.lang}
      onConfirm={saveOvertime}
      onRemove={dropOvertime}
    />
  {/if}
{/if}

{#if BridgeSheet && bridgeShift}
  <BridgeSheet
    bind:open={bridgeOpen}
    shift={bridgeShift}
    {strings}
    lang={data.lang}
    workdays={settings.value.workdays}
    paySet={settings.value.salaryAmount.trim() !== ""}
    onStart={() => useBridgeShift(true)}
    onEdit={() => useBridgeShift(false)}
  />
{/if}

<style>
  /* Keeps the footer at the bottom of a short page, a gap above it on a long one. */
  .grow {
    flex: 1;
    min-height: var(--space-5);
  }

  .setup {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
    box-sizing: border-box;
    max-width: 560px;
    margin: 0 auto;
    padding: max(env(safe-area-inset-top), 12px) 20px max(env(safe-area-inset-bottom), 16px);
  }

  @media (min-width: 960px) {
    .setup { margin-inline-start: max(5vw, calc((100vw - 1280px) / 2)); width: min(46vw, 560px); }
    .sample {
      position: fixed;
      top: 45%;
      inset-inline-start: 54%;
      width: min(42vw, 720px);
      translate: 0 -50%;
      font-weight: 600;
      color: var(--plum);
      background: color-mix(in srgb, var(--cream) 82%, transparent);
      padding: clamp(24px, 3vw, 58px);
      border: 1px solid #2b19352a;
      border-radius: 32px;
      backdrop-filter: blur(18px);
    }
    .sample p { margin: 0; }
    .sample strong { display: block; font-size: min(5vw, 84px); margin: 24px 0 16px; line-height: 1.1; }
    .sample .sample-clock { font-size: min(5.7vw, 98px); letter-spacing: -.034em; }
    .setup .setup-tag { margin-top: 14px; }
    .setup .primary { margin-top: 8px; }
    .setup h1 { margin-top: 6px; font-size: 1.75rem; }
    .setup .lead { margin-block: 6px 14px; }
  }

  /* The water behind setup: today, with the hours as they are set. */
  .setup-water {
    position: fixed;
    inset: 0;
    z-index: 0;
    pointer-events: none;
  }

  .setup-body {
    position: absolute;
    inset: 0;
    background: var(--water);
    clip-path: inset(var(--line) 0 0 0);
    transition: clip-path var(--fill-motion);
  }

  .setup-brand {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    margin: 0;
    font-weight: 700;
  }

  /* theme.js marks returning visitors before paint: their saved shift shows instead. */
  :global(html[data-returning]) .setup.prerendered {
    visibility: hidden;
  }

  h1 {
    margin: 20px 0 0;
    font-size: 2rem;
    font-weight: 900;
    line-height: 1.2;
    letter-spacing: -0.01em;
  }

  .lead {
    margin: 8px 0 20px;
    color: var(--muted);
    font-size: 0.9375rem;
    line-height: 1.5;
  }

  .setup-foot {
    display: flex;
    flex: 1;
    flex-direction: column;
  }

  /* On the water, the header and foot take the water's ink (plum in both themes). */
  .setup-brand.on-water,
  .setup h1.on-water,
  .setup .lead.on-water {
    color: var(--ink-on-water);
    --muted: var(--muted-on-water);
  }

  .setup .lead.on-water {
    color: var(--muted-on-water);
  }

  .setup-foot.on-water {
    color: var(--ink-on-water);
    --studio-accent: var(--ink-on-water);
    --ink: var(--plum);
    --ground: var(--cream);
    --muted: var(--muted-on-water);
    --divider: var(--divider-on-water);
  }

  /* Where today would be now: the onboarding pill, docked above the button. */
  .setup-tag {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    align-self: flex-start;
    height: 28px;
    margin: 22px 0 0;
    padding: 0 12px;
    border-radius: 14px;
    background: var(--ink);
    color: var(--ground);
    font-size: 0.75rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .tag-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--orange);
  }

  .primary {
    width: 100%;
    min-height: 52px;
    margin-top: 12px;
    border: 0;
    border-radius: 26px;
    background: var(--ink);
    color: var(--ground);
    font: inherit;
    font-size: 1.0625rem;
    font-weight: 700;
    cursor: pointer;
    transition: scale 0.14s ease-out;
  }

  .primary:active {
    scale: 0.97;
  }

  .primary:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .primary:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 3px;
  }

  .error {
    margin: 12px 0 0;
    font-size: 0.875rem;
    line-height: 1.5;
  }

  /* ── Now: one screen, three copies of the page ───────────────── */
  .screen {
    position: fixed;
    inset: 0;
    overflow: clip;
  }

  .screen { --side: clamp(196px, 17vw, 252px); }
  @media (min-width: 960px) {
    .screen:not(.immersive) .now {
      padding-inline-start: calc(var(--side) + 12px + clamp(32px, 4vw, 84px));
    }
  }


  .pip-notice {
    position: absolute;
    z-index: 7;
    inset-inline-end: var(--inset);
    bottom: 3vh;
    max-width: min(82vw, 360px);
    background: var(--ink);
    color: var(--ground);
    border-radius: 16px;
    padding: 12px 18px;
    font-size: .9375rem;
    pointer-events: none;
    animation: fade .16s ease-out;
  }

  .waiting :global([data-arrive]) { visibility: hidden; }
  .screen.fade-in {
    animation: fade 0.16s ease-out both;
  }

  @keyframes fade {
    from {
      opacity: 0;
    }
  }

  .now {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    container-type: inline-size;
    padding: max(env(safe-area-inset-top), 8px) var(--inset) env(safe-area-inset-bottom);
    overflow: clip;
  }

  .now.surface {
    z-index: 1;
  }

  /*
   * The water's copy carries the water itself: its background is the body,
   * clipped at the level. The level moves by the clip, on the motion the
   * page picked for this change.
   */
  .now.fill {
    z-index: 2;
    pointer-events: none;
    background: var(--water);
    /* Whole pixels: an edge mid-pixel blends the water into the row above it,
       a faint line through whatever the level crosses. */
    clip-path: inset(round(var(--line), 1px) 0 0 0);
    transition: clip-path var(--fill-motion);
    color: var(--ink-on-water);
    --muted: var(--muted-on-water);
    --divider: var(--divider-on-water);
    --action-bg: var(--plum);
    --action-fg: var(--cream);
    --pill-bg: var(--plum);
    --pill-fg: var(--cream);
    --mark-ring: var(--ink-on-water);
    --mark-dot: var(--cream);
  }

  /*
   * The bar's pill is one piece: split at the level, its edge drew a line
   * through the time. It takes the water's colours once its middle is under
   * the water, and the ground's until then, in both copies.
   */
  .screen.pill-wet .now.surface {
    --pill-bg: var(--plum);
    --pill-fg: var(--cream);
  }

  .screen:not(.pill-wet) .now.fill {
    --pill-bg: var(--ink);
    --pill-fg: var(--ground);
  }

  /* Overtime: a hard-edged block pressing down from the top. */
  .now.overflow {
    z-index: 3;
    pointer-events: none;
    background: var(--overflow);
    clip-path: inset(0 0 round(calc(100% - var(--over)), 1px) 0);
    transition: clip-path var(--over-motion);
    color: var(--ink-on-overflow);
    --muted: var(--muted-on-overflow);
    --divider: var(--divider-on-overflow);
    --action-bg: var(--cream);
    --action-fg: var(--plum);
    --pill-bg: var(--cream);
    --pill-fg: var(--plum);
    /* On overtime: a cream ring and hands, the dot in the water's orange. */
    --mark-ring: var(--ink-on-overflow);
    --mark-dot: var(--water);
  }

  /* Reduced motion: the water's edge lands at once, as in Water.svelte. */
  @media (prefers-reduced-motion: reduce) {
    .now.fill,
    .now.overflow {
      transition-property: none !important;
    }
  }
</style>
