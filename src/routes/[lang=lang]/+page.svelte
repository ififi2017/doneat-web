<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { startSecondTick } from "@/lib/second-tick";
  import { getShiftEndAtMs, getShiftStartAtMs } from "@/lib/countdown";
  import type { ShiftTimeline } from "@/lib/countdown";
  import NowContent, { type NowState } from "$lib/components/NowContent.svelte";
  import Footer from "$lib/components/Footer.svelte";
  import SettingsForm from "$lib/components/SettingsForm.svelte";
  import Water from "$lib/components/Water.svelte";
  import { nowView, reminderDue, startShift } from "$lib/countdown-view";
  import { durationClock } from "$lib/format";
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

  let { data } = $props();
  const strings = $derived(data.strings);

  let nowMs = $state(Date.now());
  let shift = $state<ShiftTimeline | null>(null);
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
  }
  $effect(() => {
    if (BridgeSheet && !bridgeOpen) untrack(forgetBridgeLink);
  });

  onMount(() => {
    settings.load();
    if (new URLSearchParams(location.search).get("from") === "classic") openBridge();
    const stopVisibility = trackTabVisibility();
    const stopTick = startSecondTick(() => (nowMs = Date.now()));
    // Overtime added in another tab shows here too.
    const onStorage = (event: StorageEvent) => {
      if (event.key === WEB_OVERTIME_STORAGE_KEY && settings.value.setupComplete) restart(Date.now());
    };
    window.addEventListener("storage", onStorage);
    return () => {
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
    const result = startShift(settings.value, at);
    sameTime = result.kind === "sameTime";
    if (result.kind === "running") {
      // Classic restores today's overtime for the same hours until it expires.
      const session = readWebOvertimeSession(overtimeStorage, WEB_OVERTIME_STORAGE_KEY, at, {
        start: settings.value.startTime,
        end: settings.value.endTime,
      });
      const next = session?.shift ?? result.shift;
      if (!shift || getShiftStartAtMs(shift) !== getShiftStartAtMs(next) || shift.overtimeEndAtMs !== next.overtimeEndAtMs) {
        reminderFired = isWithinWebReminderLead(getShiftEndAtMs(next), at);
      }
      shift = next;
      sessionMultiplier = session ? (session.payMultiplier ?? null) : null;
      startAtMs = null;
    } else {
      shift = null;
      startAtMs = result.kind === "before" ? result.startAtMs : null;
    }
  }

  // Start (or restart) when settings load or the hours change, including from another tab.
  const hours = $derived(
    settings.loaded && settings.value.setupComplete ? `${settings.value.startTime}-${settings.value.endTime}` : null,
  );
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
  }

  function dropOvertime() {
    if (!shift) return;
    shift = withoutOvertime(shift);
    sessionMultiplier = null;
    reminderFired = isWithinWebReminderLead(getShiftEndAtMs(shift), Date.now());
    clearWebOvertimeSession(overtimeStorage, WEB_OVERTIME_STORAGE_KEY);
    overtimeOpen = false;
  }

  // Each second: a waiting shift begins on time, a finished one rolls over to
  // the next day's once that is the current shift, and the reminder fires.
  $effect(() => {
    const at = nowMs;
    if (!settings.loaded || !settings.value.setupComplete) return;
    if (startAtMs !== null && at >= startAtMs) restart(at);
    else if (view?.done) {
      const next = startShift(settings.value, at);
      if (next.kind !== "running" || getShiftStartAtMs(next.shift) !== getShiftStartAtMs(shift!)) restart(at);
    } else if (shift && reminderDue(settings.value, shift, at, reminderFired)) {
      reminderFired = true;
      void showNotification(strings.offWorkReminder, strings.fifteenMinutesLeft);
    }
  });

  const nowState = $derived<NowState | null>(
    view
      ? { kind: view.done ? "done" : "running", view }
      : startAtMs !== null
        ? { kind: "before", startAtMs, untilMs: startAtMs - nowMs }
        : null,
  );
  const fill = $derived(view ? view.fill : 0);
  const overflow = $derived(view ? view.overflow : 0);
  /**
   * The surface copy is masked, not clipped: a mask leaves hit-testing alone,
   * so its controls stay clickable where the water's copy is drawn over them.
   */
  const bandMask = (top: number, bottom: number) =>
    `linear-gradient(to bottom, transparent ${top * 100}%, #000 ${top * 100}%, #000 ${bottom * 100}%, transparent ${bottom * 100}%)`;
  /** Each layer's band, top and bottom, as fractions of the screen; overtime wins. */
  const regions = $derived([
    { name: "surface", top: overflow, bottom: Math.max(overflow, 1 - fill) },
    { name: "fill", top: Math.max(overflow, 1 - fill), bottom: 1 },
    { name: "overflow", top: 0, bottom: overflow },
  ]);

  async function begin() {
    settings.set("setupComplete", true);
    if (settings.value.reminder) await requestNotificationPermission();
  }
</script>

<svelte:head>
  <title>DoneAt · {data.strings.landingTagline}</title>
  <meta name="description" content={data.strings.landingTagline} />
</svelte:head>

{#if !settings.loaded || !settings.value.setupComplete || sameTime}
  <!-- Prerendered with the defaults, so a first visit paints the form at once. -->
  <main class="setup" class:prerendered={!settings.loaded}>
    <p class="brand">DoneAt</p>
    <h1>{strings.setupTitle}</h1>
    <p class="lead">{strings.setupNote}</p>
    <SettingsForm {strings} lang={data.lang} mode="setup" />
    {#if sameTime && settings.value.setupComplete}<p class="error" role="alert">{strings.sameTimeError}</p>{/if}
    <button class="primary" type="button" disabled={settings.value.startTime === settings.value.endTime} onclick={begin}>
      {strings.startCountdown}
    </button>
    {#if settings.value.startTime === settings.value.endTime && !settings.value.setupComplete}
      <p class="error" role="alert">{strings.sameTimeError}</p>
    {/if}
    <div class="grow"></div>
    <Footer {strings} lang={data.lang} promo />
  </main>
{:else if nowState}
  <Water level={fill} {overflow} />
  {#each regions as region (region.name)}
    {@const copy = region.name !== "surface"}
    <main
      class="now {region.name}"
      aria-hidden={copy ? "true" : undefined}
      inert={copy}
      style:clip-path={copy ? `inset(${region.top * 100}% 0 ${(1 - region.bottom) * 100}% 0)` : undefined}
      style:mask-image={copy ? undefined : bandMask(region.top, region.bottom)}
    >
      <NowContent
        state={nowState}
        {strings}
        lang={data.lang}
        {nowMs}
        {copy}
        hideEarnings={settings.value.hideEarnings}
        onToggleEarnings={() => settings.set("hideEarnings", !settings.value.hideEarnings)}
        onOvertime={openOvertime}
        onShare={openShare}
      />
    </main>
  {/each}
  {#if ShareSheet && view}
    <ShareSheet
      bind:open={shareOpen}
      {strings}
      rtl={document.documentElement.dir === "rtl"}
      shift={{ start: settings.value.startTime, end: settings.value.endTime }}
      done={view.done}
      countdown={durationClock(view.remainingMs)}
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
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
    box-sizing: border-box;
    max-width: 30rem;
    margin: 0 auto;
    padding: max(env(safe-area-inset-top), var(--space-5)) var(--space-5) var(--space-5);
  }

  .brand {
    margin: 0;
    font-weight: 700;
  }

  /* theme.js marks returning visitors before paint: their saved shift shows instead. */
  :global(html[data-returning]) .setup.prerendered {
    visibility: hidden;
  }

  h1 {
    margin: var(--space-5) 0 0;
    font-size: 1.625rem;
    line-height: 1.3;
  }

  .lead {
    margin: var(--space-2) 0 var(--space-4);
    color: var(--muted);
    font-size: 0.875rem;
  }

  .primary {
    width: 100%;
    min-height: 48px;
    margin-top: var(--space-5);
    border: 0;
    border-radius: 999px;
    background: var(--ink);
    color: var(--ground);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .primary:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .primary:focus-visible {
    outline: 2px solid var(--water);
    outline-offset: 3px;
  }

  .error {
    margin: var(--space-3) 0 0;
    font-size: 0.875rem;
    line-height: 1.5;
  }

  .now {
    position: fixed;
    inset: 0;
    z-index: 1;
    display: flex;
    flex-direction: column;
    padding: max(env(safe-area-inset-top), var(--space-5)) clamp(var(--space-5), 6vw, 6rem)
      max(env(safe-area-inset-bottom), var(--space-5));
    overflow: hidden;
    transition: clip-path 900ms cubic-bezier(0.2, 0, 0, 1);
  }

  /* Copies under the water and under overtime: seen, never clicked. */
  .now.fill,
  .now.overflow {
    z-index: 2;
    pointer-events: none;
  }

  .now.fill {
    color: var(--ink-on-water);
    --muted: var(--muted-on-water);
    --divider: var(--divider-on-water);
    --action-bg: var(--plum);
    --action-fg: var(--cream);
  }

  .now.overflow {
    color: var(--ink-on-overflow);
    --muted: var(--muted-on-overflow);
    --divider: var(--divider-on-overflow);
    --action-bg: var(--cream);
    --action-fg: var(--plum);
  }

  @media (prefers-reduced-motion: reduce) {
    .now {
      transition: none;
    }
  }
</style>
