<script lang="ts" module>
  import type { NowView } from "$lib/countdown-view";

  export type NowState =
    | { kind: "before"; startAtMs: number; untilMs: number }
    | { kind: "running" | "done"; view: NowView };
</script>

<script lang="ts">
  import { format, type Strings } from "$lib/i18n";
  import { clock, durationClock, HIDDEN, hoursWorked, money, periodRow, timeOfDay, today } from "$lib/format";
  import BrandMark from "./BrandMark.svelte";
  import Digits from "./Digits.svelte";

  /**
   * The Now screen, laid out as DoneAt 4.0 on iPhone. The page draws it once
   * per layer — ink on the empty part, plum on the water, cream on overtime
   * — each clipped to its layer, so a line the water crosses splits along
   * the level. Only the surface copy is read and clicked.
   */
  let {
    state,
    strings,
    lang,
    nowMs,
    hideEarnings,
    headerPill = null,
    plannedEndAtMs = 0,
    onToggleEarnings,
    onOvertime,
    onShare,
    onReplay = () => {},
    copy = false,
  }: {
    state: NowState;
    strings: Strings;
    lang: string;
    nowMs: number;
    hideEarnings: boolean;
    /** Time and percent once the water reaches the bar, or a full day's. */
    headerPill?: string[] | null;
    plannedEndAtMs?: number;
    onToggleEarnings: () => void;
    onOvertime: () => void;
    onShare: () => void;
    /** Tapping the word plays the full day again, as on iPhone. */
    onReplay?: () => void;
    copy?: boolean;
  } = $props();

  const view = $derived(state.kind === "before" ? null : state.view);
  const inOvertime = $derived(!!view?.overtime && view.overtime.elapsedMs > 0 && !view.done);
  const tab = $derived(copy ? -1 : undefined);

  const numberFormat = (options: Intl.NumberFormatOptions) => {
    try {
      return new Intl.NumberFormat(lang, options);
    } catch {
      return new Intl.NumberFormat(undefined, options);
    }
  };
  const wholePercent = (p: number) => numberFormat({ style: "percent", maximumFractionDigits: 0 }).format(Math.floor(p) / 100);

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

  /** The statement word's width in ems, to fit it on one line. */
  const fullWidth = $derived(
    [...strings.widgetFillFull].reduce((sum, ch) => sum + (ch > "\u2e7f" ? 1 : 0.62), 0),
  );
</script>

<header class="top" data-reveal>
  <p class="brand">
    <BrandMark />
    <span class="date">{today(lang, nowMs, !headerPill)}</span>
  </p>
  <div class="tools">
    {#if headerPill}<span class="pill"><span>{headerPill[0]}</span><span>{headerPill[1]}</span></span>{/if}
    {#if view && view.earned !== null}
      <button
        type="button"
        class="round"
        aria-label={hideEarnings ? strings.showEarnings : strings.hideEarnings}
        title={hideEarnings ? strings.showEarnings : strings.hideEarnings}
        tabindex={tab}
        onclick={onToggleEarnings}
      >
        <!-- The icon shows what a click does. -->
        {#if hideEarnings}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
        {:else}
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a15 15 0 0 1-2.4 3M6.6 6.6C4.2 8.2 3 12 3 12s4 6 9 6c1.6 0 3-.4 4.3-1.1" /></svg>
        {/if}
      </button>
    {/if}
    <a class="round" href="./settings/" aria-label={strings.settings} title={strings.settings} tabindex={tab}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></svg>
    </a>
  </div>
</header>

{#if state.kind === "before"}
  <section class="hero" data-reveal>
    <p class="caption">{format(strings.shareTileBefore, { time: timeOfDay(lang, state.startAtMs) })}</p>
    <!-- +999: whole seconds rounded up, like the running countdown. -->
    <p class="big" data-countdown style:--chars={durationClock(state.untilMs).length}>
      <Digits text={durationClock(state.untilMs + 999)} still={copy} />
    </p>
  </section>
{:else if view && state.kind === "done"}
  <section class="full" style:--em={fullWidth}>
    <h1 class="word" data-arrive="word">
      <button type="button" tabindex={tab} onclick={onReplay}>{strings.widgetFillFull}<span class="stop"></span></button>
    </h1>
    <p class="subtitle" data-arrive="word">{strings.offWorkToday}</p>
  </section>
  <div class="grow"></div>
  <section class="figures" data-arrive="rows">
    <dl class="rows">
      <div class="row large"><dt>{strings.worked}</dt><dd>{hoursWorked(lang, view.workedMs)}</dd></div>
      {#if view.earned !== null}
        <div class="row large">
          <dt>{strings.moneyEarned}</dt>
          <dd>{hideEarnings ? HIDDEN : money(lang, view.earned)}</dd>
        </div>
      {/if}
      <div class="row"><dt>{strings.summaryThisWeek}</dt><dd>{periodRow(lang, view.week, hideEarnings)}</dd></div>
      <div class="row"><dt>{strings.summaryThisYear}</dt><dd>{periodRow(lang, view.year, hideEarnings)}</dd></div>
    </dl>
    <p class="note">{strings.summaryEstimateNote}</p>
  </section>
{:else if view}
  <section class="hero" data-reveal>
    <p class="caption">
      {#if inOvertime}
        {format(strings.widgetFillOvertimeFrom, { time: timeOfDay(lang, plannedEndAtMs) })}
      {:else}
        {format(strings.widgetFillUntilOffAt, { time: timeOfDay(lang, view.endAtMs) })}
      {/if}
    </p>
    <p class="big" role="timer" aria-live="off" data-countdown style:--chars={clock(view.hoursText, 0, 0).length}>
      <Digits text={clock(view.hoursText, view.minutes, view.seconds)} still={copy} />
    </p>
  </section>
  <section class="figures">
    {#if view.earned !== null}
      <p class="label" data-reveal>{strings.moneyEarned}</p>
      <p class="figure" data-reveal>
        {#if hideEarnings}{HIDDEN}{:else}<Digits text={money(lang, view.earned)} still={copy} up />{/if}
      </p>
    {/if}
    <p class="label" data-reveal>
      {strings.worked}
      {hoursWorked(lang, view.workedMs)} ·
      {#if inOvertime && view.overtime}
        {format(strings.webOvertimeElapsed, { time: durationClock(view.overtime.elapsedMs) })}
      {:else}
        {wholePercent(view.progress)}
      {/if}
    </p>
    <dl class="rows" data-reveal>
      <div class="row"><dt>{strings.summaryThisWeek}</dt><dd>{periodRow(lang, view.week, hideEarnings)}</dd></div>
      <div class="row"><dt>{strings.summaryThisYear}</dt><dd>{periodRow(lang, view.year, hideEarnings)}</dd></div>
    </dl>
    <p class="note" data-reveal>{strings.summaryEstimateNote}</p>
    {#if overtimeNote}<p class="note" data-reveal>{overtimeNote}</p>{/if}
  </section>
  <div class="grow"></div>
{/if}

{#if view}
  <div class="actions" data-actions data-reveal data-arrive="rows">
    <button type="button" class="action primary" tabindex={tab} onclick={onShare}>{strings.webShareToday}</button>
    <button type="button" class="action secondary" tabindex={tab} onclick={onOvertime}>
      {view.overtime ? strings.adjustOvertime : strings.overtime}
    </button>
  </div>
{/if}

<style>
  /* ── Bar ─────────────────────────────────────────────── */
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 44px;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    min-width: 0;
    font-size: 0.9375rem;
    font-weight: 600;
  }

  .date {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tools {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: none;
  }

  .round {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
    border-radius: 50%;
    background: color-mix(in srgb, currentColor 10%, transparent);
    color: inherit;
    cursor: pointer;
    transition: scale 0.14s ease-out;
  }

  .round:active {
    scale: 0.97;
  }

  .round svg {
    width: 20px;
    height: 20px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
  }

  .pill {
    display: inline-flex;
    align-items: center;
    height: 30px;
    padding: 0 12px;
    border-radius: 15px;
    background: var(--pill-bg, var(--ink));
    color: var(--pill-fg, var(--ground));
    font-size: 0.8125rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    gap: 8px;
  }

  .round:focus-visible,
  .action:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 3px;
  }

  /* ── Countdown ───────────────────────────────────────── */
  .hero {
    margin-top: 12px;
  }

  .caption {
    margin: 0;
    color: var(--muted);
    font-size: 0.9375rem;
  }

  /*
   * 88 px on a 390 px phone (iOS), shrunk to fit the width on one line;
   * on a wide window 16.5% of the width, 120–200 px. A character of the
   * digit face is about 0.72 em wide after the −3.4% tracking.
   */
  .big {
    margin: 2px 0 0;
    font-size: min(88px, calc(100cqi / (var(--chars) * 0.73)));
    letter-spacing: -0.034em;
    line-height: 1.04;
    white-space: nowrap;
  }

  @media (min-width: 768px) {
    .big {
      font-size: min(clamp(120px, 16.5cqi, 200px), calc(100cqi / (var(--chars) * 0.73)));
    }
  }

  /* ── Figures ─────────────────────────────────────────── */
  .figures {
    margin-top: 28px;
    max-width: 520px;
  }

  .label {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  .figure {
    margin: 2px 0 4px;
    font-family: var(--font-digits);
    font-size: min(56px, calc(100cqi / 7.5));
    letter-spacing: -0.034em;
    line-height: 1.1;
    white-space: nowrap;
  }

  .rows {
    margin: 16px 0 0;
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    min-height: 44px;
    border-top: 1.5px solid var(--divider);
    font-size: 0.9375rem;
  }

  .row dt {
    font-weight: 500;
  }

  .row.large {
    min-height: 50px;
  }

  .row.large dd {
    font-family: var(--font-digits);
    font-size: 1.5rem;
    letter-spacing: -0.02em;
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
    margin: 8px 0 0;
    font-size: 0.8125rem;
    line-height: 1.5;
    color: var(--muted);
  }

  .grow {
    flex: 1;
    min-height: 16px;
  }

  /* ── 滿格 ────────────────────────────────────────────── */
  .full {
    margin-top: 12px;
  }

  .word {
    display: flex;
    align-items: baseline;
    margin: 0;
    font-size: min(148px, calc(100cqi / (var(--em) + 0.4)));
    font-weight: 900;
    letter-spacing: -0.03em;
    line-height: 1.05;
    white-space: nowrap;
  }

  .word button {
    display: inherit;
    align-items: inherit;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    cursor: pointer;
  }

  /* The full stop: a cream ball with a plum ring, 20% of the word. */
  .stop {
    flex: none;
    width: max(16px, 0.2em);
    height: max(16px, 0.2em);
    margin-inline-start: 0.04em;
    border: max(2.5px, 0.026em) solid var(--plum);
    border-radius: 50%;
    background: var(--cream);
    translate: 0 -0.08em;
  }

  .subtitle {
    margin: 4px 0 0;
    font-size: 1.25rem;
    font-weight: 600;
  }

  /* ── Actions ─────────────────────────────────────────── */
  .actions {
    display: flex;
    gap: 8px;
    margin-top: 16px;
    margin-bottom: 14px;
    max-width: 480px;
  }

  .action {
    min-height: 52px;
    min-width: 52px;
    padding: 0 18px;
    border-radius: 26px;
    font: inherit;
    font-size: 1.0625rem;
    cursor: pointer;
    transition: scale 0.14s ease-out;
  }

  .action:active {
    scale: 0.97;
  }

  .primary {
    flex: 1;
    border: 0;
    background: var(--action-bg, var(--ink));
    color: var(--action-fg, var(--ground));
    font-weight: 700;
  }

  .secondary {
    border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
    background: color-mix(in srgb, currentColor 10%, transparent);
    color: inherit;
    font-weight: 600;
  }

  /* ── Arrivals (the page sets the delays) ─────────────── */
  :global(.entering) [data-reveal] {
    animation: reveal 0.36s cubic-bezier(0.23, 1, 0.32, 1) backwards;
    animation-delay: var(--reveal-delay, 0s);
  }

  @keyframes reveal {
    from {
      opacity: 0;
      translate: 0 6px;
    }
  }

  /* A full day: rows at 0.4 s, the word at 0.7 s (iOS fillRowsDelay / fillWordDelay). */
  :global(.celebrate) [data-arrive="rows"] {
    animation: rise8 0.5s cubic-bezier(0.23, 1, 0.32, 1) 0.4s backwards;
  }

  :global(.celebrate) [data-arrive="word"] {
    animation: rise10 0.5s cubic-bezier(0.23, 1, 0.32, 1) 0.7s backwards;
  }

  :global(.celebrate.fresh) .stop {
    animation: bump 0.81s linear 0.95s;
  }

  :global(.celebrate.drop) .stop {
    animation: drop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) 1.05s backwards;
  }

  /* Overtime begins: the word and its dot lift away before the plum arrives. */
  :global(.word-exit) [data-arrive="word"] {
    opacity: 0;
    translate: 0 -8px;
    transition:
      opacity 0.18s cubic-bezier(0.23, 1, 0.32, 1),
      translate 0.18s cubic-bezier(0.23, 1, 0.32, 1);
  }

  @keyframes rise8 {
    from {
      opacity: 0;
      translate: 0 8px;
    }
  }

  @keyframes rise10 {
    from {
      opacity: 0;
      translate: 0 10px;
    }
  }

  /* Bump to 1.25 (0.25 s spring), hold 0.16 s, settle (0.4 s spring). */
  @keyframes bump {
    0% {
      scale: 1;
      animation-timing-function: cubic-bezier(0.2, 0, 0.2, 1.4);
    }
    31% {
      scale: 1.25;
    }
    51% {
      scale: 1.25;
      animation-timing-function: cubic-bezier(0.3, 0, 0.3, 1.25);
    }
    100% {
      scale: 1;
    }
  }

  @keyframes drop {
    from {
      opacity: 0;
      translate: 0 calc(-0.08em - 60vh);
    }
    10% {
      opacity: 1;
    }
  }
</style>
