<script lang="ts" module>
  import type { NowView } from "$lib/countdown-view";

  export type NowState =
    | { kind: "before"; startAtMs: number; untilMs: number }
    | { kind: "running" | "done"; view: NowView };
</script>

<script lang="ts">
  import { format, type Strings } from "$lib/i18n";
  import { clock, durationClock, HIDDEN, hoursWorked, money, percent, periodRow, timeOfDay, today } from "$lib/format";
  import Digits from "./Digits.svelte";

  /**
   * The Now screen's text. The page draws it once per layer — ink on the
   * empty part, plum on the water, cream on overtime — each clipped to its
   * layer; only the surface copy is read and clicked.
   */
  let {
    state,
    strings,
    lang,
    nowMs,
    hideEarnings,
    onToggleEarnings,
    onOvertime,
    onShare,
    copy = false,
  }: {
    state: NowState;
    strings: Strings;
    lang: string;
    nowMs: number;
    hideEarnings: boolean;
    onToggleEarnings: () => void;
    onOvertime: () => void;
    onShare: () => void;
    copy?: boolean;
  } = $props();

  const view = $derived(state.kind === "before" ? null : state.view);

  const numberFormat = (options: Intl.NumberFormatOptions) => {
    try {
      return new Intl.NumberFormat(lang, options);
    } catch {
      return new Intl.NumberFormat(undefined, options);
    }
  };

  /** Classic's overtime note: how this overtime is paid. */
  const overtimeNote = $derived.by(() => {
    if (!view?.overtime) return null;
    const { unpaidHourlyRate: rate, unpaidRateDecreasePercent: pct } = view.overtime;
    const values =
      rate !== null && pct !== null
        ? {
            rate: numberFormat({ minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(rate),
            percent: numberFormat({ maximumFractionDigits: 1 }).format(pct),
          }
        : null;
    if (view.overtimeMultiplier === 0) {
      return values && view.earned !== null
        ? format(strings.overtimeUnpaidNote, { amount: view.earned.toFixed(2), ...values })
        : strings.overtimeUnpaidShort;
    }
    if (view.overtimeMultiplier === 1) return values ? format(strings.webOvertimeUnpaidRate, values) : null;
    return format(strings.overtimeMultiplierNote, {
      multiplier: numberFormat({ maximumFractionDigits: 1 }).format(view.overtimeMultiplier),
    });
  });
</script>

<header class="top">
  <p class="brand">DoneAt <span class="date">· {today(lang, nowMs)}</span></p>
  <a class="pill" href="./settings/" tabindex={copy ? -1 : undefined}>{strings.settings}</a>
</header>

{#if state.kind === "before"}
  <section class="hero">
    <p class="label">{format(strings.shareTileBefore, { time: timeOfDay(lang, state.startAtMs) })}</p>
    <p class="big"><Digits text={durationClock(state.untilMs)} still={copy} /></p>
  </section>
{:else if view && state.kind === "done"}
  <section class="hero done">
    <h1 class="done-title">{strings.offWorkToday}</h1>
    <p class="done-line">
      {#if view.earned !== null}
        {format(strings.doneHoursEarned, {
          hours: hoursWorked(lang, view.workedMs),
          amount: hideEarnings ? HIDDEN : money(lang, view.earned),
        })}
      {:else}
        {format(strings.doneHours, { hours: hoursWorked(lang, view.workedMs) })}
      {/if}
    </p>
  </section>
{:else if view}
  <section class="hero">
    <h1 class="label">{strings.shareImageHeadline}</h1>
    <p class="big" role="timer" aria-live="off"><Digits text={clock(view.hoursText, view.minutes, view.seconds)} still={copy} /></p>
    <p class="sub">
      {format(strings.shareCardOffAt, { time: timeOfDay(lang, view.endAtMs) })} ·
      {#if view.overtime && view.overtime.elapsedMs > 0}
        {format(strings.webOvertimeElapsed, { time: durationClock(view.overtime.elapsedMs) })}
      {:else}
        {format(strings.todayFull, { percent: percent(lang, view.progressText) })}
      {/if}
    </p>
  </section>
{/if}

{#if view}
  <section class="figures">
    {#if view.earned !== null && state.kind === "running"}
      <p class="label earned-label">
        {strings.moneyEarned}
        <button
          type="button"
          class="eye"
          aria-label={hideEarnings ? strings.showEarnings : strings.hideEarnings}
          title={hideEarnings ? strings.showEarnings : strings.hideEarnings}
          tabindex={copy ? -1 : undefined}
          onclick={onToggleEarnings}
        >
          <!-- The icon shows what a click does. -->
          {#if hideEarnings}
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
          {:else}
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a15 15 0 0 1-2.4 3M6.6 6.6C4.2 8.2 3 12 3 12s4 6 9 6c1.6 0 3-.4 4.3-1.1" /></svg>
          {/if}
        </button>
      </p>
      <p class="earned">
        {#if hideEarnings}{HIDDEN}{:else}<Digits text={money(lang, view.earned)} still={copy} />{/if}
      </p>
    {/if}
    <dl class="rows">
      <div class="row"><dt>{strings.summaryThisWeek}</dt><dd>{periodRow(lang, view.week, hideEarnings)}</dd></div>
      <div class="row"><dt>{strings.summaryThisYear}</dt><dd>{periodRow(lang, view.year, hideEarnings)}</dd></div>
    </dl>
    <p class="note">{strings.summaryEstimateNote}</p>
    {#if overtimeNote}<p class="note">{overtimeNote}</p>{/if}
    <div class="actions">
      <button type="button" class="action" tabindex={copy ? -1 : undefined} onclick={onOvertime}>
        {view.overtime ? strings.adjustOvertime : strings.overtime}
      </button>
      <button type="button" class="action" tabindex={copy ? -1 : undefined} onclick={onShare}>
        {strings.shareButton}
      </button>
    </div>
  </section>
{/if}

<style>
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
  }

  .brand {
    margin: 0;
    font-weight: 700;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .date {
    font-weight: 400;
    color: var(--muted);
  }

  .pill {
    flex: none;
    min-height: 36px;
    display: inline-flex;
    align-items: center;
    padding: 0 var(--space-4);
    border: 1px solid var(--divider);
    border-radius: 999px;
    color: inherit;
    text-decoration: none;
    font-size: 0.875rem;
  }

  .hero {
    margin-top: clamp(2rem, 8vh, 5rem);
  }

  .label {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
  }

  .big {
    margin: var(--space-1) 0 0;
    /* Eight wide characters (10:00:00) always fit the screen width. */
    font-size: min(10.5rem, calc((100vw - 3.5rem) / 6.4));
  }

  .sub {
    margin: var(--space-3) 0 0;
    color: var(--muted);
    font-size: 0.9375rem;
  }

  .done-title {
    margin: 0;
    font-size: clamp(3rem, 12vw, 6rem);
    line-height: 1.05;
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  .done-line {
    margin: var(--space-4) 0 0;
    font-size: 1.0625rem;
    line-height: 1.6;
  }

  .figures {
    margin-top: auto;
    max-width: 32rem;
  }

  .earned-label {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .eye {
    width: 32px;
    height: 32px;
    padding: 6px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }

  .eye svg {
    width: 100%;
    height: 100%;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
  }

  .eye:focus-visible,
  .pill:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 2px;
  }

  .earned {
    margin: 0 0 var(--space-4);
    font-size: clamp(2.75rem, 8vw, 4.5rem);
    font-family: var(--font-digits);
    line-height: 1.05;
  }

  .rows {
    margin: 0;
    border-top: 1px solid var(--divider);
  }

  .row {
    display: flex;
    justify-content: space-between;
    gap: var(--space-4);
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--divider);
  }

  dt,
  dd {
    margin: 0;
  }

  dd {
    text-align: end;
    font-variant-numeric: tabular-nums;
  }

  .note {
    margin: var(--space-2) 0 0;
    font-size: 0.8125rem;
    line-height: 1.5;
    color: var(--muted);
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-2);
    margin-top: var(--space-4);
  }

  .action {
    min-height: 48px;
    padding: 0 1.625rem;
    border: 0;
    border-radius: 999px;
    background: var(--action-bg, var(--ink));
    color: var(--action-fg, var(--ground));
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .action + .action {
    background: transparent;
    color: inherit;
    box-shadow: inset 0 0 0 1.5px currentColor;
  }

  .action:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 3px;
  }
</style>
