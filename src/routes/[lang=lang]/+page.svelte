<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { startSecondTick } from "@/lib/second-tick";
  import { getShiftStartAtMs } from "@/lib/countdown";
  import type { ShiftTimeline } from "@/lib/countdown";
  import NowContent, { type NowState } from "$lib/components/NowContent.svelte";
  import SettingsForm from "$lib/components/SettingsForm.svelte";
  import Water from "$lib/components/Water.svelte";
  import { nowView, reminderDue, startShift } from "$lib/countdown-view";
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

  onMount(() => {
    settings.load();
    const stopVisibility = trackTabVisibility();
    const stopTick = startSecondTick(() => (nowMs = Date.now()));
    return () => {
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
      if (!shift || getShiftStartAtMs(shift) !== getShiftStartAtMs(result.shift)) {
        reminderFired = result.reminderAlreadyDue;
      }
      shift = result.shift;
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

  const view = $derived(shift ? nowView(settings.value, shift, nowMs) : null);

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
  const level = $derived(nowState?.kind === "before" ? 0 : view ? view.progress / 100 : 0);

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
  </main>
{:else if nowState}
  <Water {level} />
  {#each [false, true] as copy (copy)}
    <main
      class="now"
      class:on-water={copy}
      aria-hidden={copy ? "true" : undefined}
      inert={copy}
      style:clip-path={copy ? `inset(${(1 - level) * 100}% 0 0 0)` : `inset(0 0 ${level * 100}% 0)`}
    >
      <NowContent
        state={nowState}
        {strings}
        lang={data.lang}
        {nowMs}
        {copy}
        hideEarnings={settings.value.hideEarnings}
        onToggleEarnings={() => settings.set("hideEarnings", !settings.value.hideEarnings)}
      />
    </main>
  {/each}
{/if}

<style>
  .setup {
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

  .now.on-water {
    z-index: 2;
    color: var(--ink-on-water);
    --muted: var(--muted-on-water);
    --divider: var(--divider-on-water);
  }

  @media (prefers-reduced-motion: reduce) {
    .now {
      transition: none;
    }
  }
</style>
