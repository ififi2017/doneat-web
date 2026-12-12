<script lang="ts" module>
  import type { NowView } from "$lib/countdown-view";

  export type NowState =
    | { kind: "rest"; next: number | null }
    | { kind: "before"; startAtMs: number; untilMs: number }
    | { kind: "running" | "done"; view: NowView };
</script>

<script lang="ts">
  import { format, type Strings } from "$lib/i18n";
  import { clock, durationClock, HIDDEN, hoursWorked, money, periodRow, timeOfDay, today } from "$lib/format";
  import type { TimePreview } from "$lib/day";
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
    preview, paused, immersive, manual, onManual, onFocus, mini, onOverview, focusHint,
    headerPill = null,
    plannedEndAtMs = 0,
    onToggleEarnings,
    onOvertime,
    onShare,
    onReplay,
    copy = false,
  }: {
    state: NowState;
    strings: Strings;
    lang: string;
    nowMs: number;
    hideEarnings: boolean;
    preview: TimePreview | null;
    paused: number | null;
    manual: boolean;
    immersive: boolean;
    onManual: () => void;
    onFocus: () => void;
    onOverview?: (panel: "day" | "stats") => void;
    focusHint: boolean;
    mini: typeof import("$lib/mini-timer.svelte").miniTimer | null;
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

  const view = $derived("view" in state ? state.view : null);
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

{#snippet mobileFocus()}
  {#if onOverview && !immersive && !preview}
    <button class="focus-trigger" class:explain={focusHint} type="button" tabindex={tab}
      aria-label={strings.webFocus} title={strings.webFocus} onclick={onFocus}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3H3v6m12-6h6v6M9 21H3v-6m12 6h6v-6"/><circle cx="12" cy="12" r="2"/></svg>
      <span><span>{strings.webFocus}</span></span>
    </button>
  {/if}
{/snippet}

<header class="top" data-reveal>
  {#snippet dateLabel()}
    <BrandMark />
    <span class="date">{today(lang, nowMs, !headerPill)}</span>
  {/snippet}
  {#if onOverview}
    <button type="button" class="brand disclosure" aria-haspopup="dialog" tabindex={tab} onclick={() => onOverview?.("day")}>
      {@render dateLabel()}
    </button>
  {:else}
    <p class="brand">{@render dateLabel()}</p>
  {/if}
  <div class="tools">
    {#if headerPill}
      {#if onOverview}
        <button type="button" class="pill" tabindex={tab} aria-haspopup="dialog" onclick={() => onOverview?.("stats")}>
          <span>{headerPill[0]}</span><span>{headerPill[1]}</span>
        </button>
      {:else}
        <span class="pill"><span>{headerPill[0]}</span><span>{headerPill[1]}</span></span>
      {/if}
    {/if}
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
    {#if view && mini?.enabled}
      {@const miniLabel = mini.active ? strings.hideMiniTimer : strings.trayMiniTimer}
      <button type="button" class="round compact" aria-label={miniLabel} title={miniLabel}
        aria-pressed={mini.active} disabled={mini.pending} tabindex={tab} onclick={mini.toggle}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3"/><rect x="11" y="10" width="8" height="6" rx="1" fill="currentColor"/></svg>
      </button>
    {/if}
    <a class="round prefs" href="./settings/" aria-label={strings.settings} title={strings.settings} tabindex={tab}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></svg>
    </a>
  </div>
</header>

{#if immersive}
  <button class="exit round" type="button" aria-label={strings.backToTimer} tabindex={tab} onclick={onFocus}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M5 19 19 5"/></svg>
  </button>
{/if}
{#if state.kind === "rest"}
  <section class="hero rest-day" data-reveal>
    <p class="caption">{strings.widgetFillRestWell}</p>
    <h1>{strings.restDay}</h1>
    {#if state.next}
      <p>{format(strings.widgetFillNextStart, { day: today(lang, state.next), time: timeOfDay(lang, state.next) })}</p>
    {/if}
    <button type="button" class="action primary" title={strings.webStartHere} tabindex={tab} onclick={onManual}>{strings.scheduleManualTimer}</button>
  </section>
{:else if state.kind === "before"}
  <section class="hero" data-reveal>
    <p class="caption">{format(strings.shareTileBefore, { time: timeOfDay(lang, state.startAtMs) })}</p>
    <!-- +999: whole seconds rounded up, like the running countdown. -->
    <p class="big" data-countdown style:--chars={durationClock(state.untilMs + 999).length}>
      <Digits text={durationClock(state.untilMs + 999)} still={copy} />
    </p>
  </section>
{:else if view && state.kind === "done"}
  <section class="full" style:--em={fullWidth}>
    <h1 class="word" data-arrive="word">
      {#snippet fullLabel()}{strings.widgetFillFull}<span class="stop"></span>{/snippet}
      {#if onReplay}
        <button type="button" tabindex={tab} onclick={onReplay}>{@render fullLabel()}</button>
      {:else}
        {@render fullLabel()}
      {/if}
    </h1>
    <div class="headline" data-arrive="word">
      <p class="subtitle">{strings.offWorkToday}</p>
      {@render mobileFocus()}
    </div>
  </section>
  <div class="grow"></div>
  <section class="figures" data-arrive="rows">
    <dl class="rows">
      <div class="row large worked">
        <dt>
          {#if onOverview}
            <button class="disclosure" type="button" aria-haspopup="dialog" tabindex={tab} onclick={() => onOverview?.("stats")}>
              {strings.worked}
            </button>
          {:else}
            {strings.worked}
          {/if}
        </dt>
        <dd>{hoursWorked(lang, view.workedMs)}</dd>
      </div>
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
  {@const time = preview ? durationClock(preview.remaining)
    : paused ? durationClock(paused - nowMs + 999) : clock(view.hoursText, view.minutes, view.seconds)}
  <section class="hero" data-reveal>
    <div class="headline">
      <p class="caption">
        {#if preview}
          {strings.webPreview} · {timeOfDay(lang, preview.at)}
        {:else if paused}
          {strings.lunchInProgress} · {strings.lunchBackAt} {timeOfDay(lang, paused)}
        {:else if inOvertime}
          {format(strings.widgetFillOvertimeFrom, { time: timeOfDay(lang, plannedEndAtMs) })}
        {:else}
          {format(strings.widgetFillUntilOffAt, { time: timeOfDay(lang, view.endAtMs) })}
        {/if}
      </p>
      {@render mobileFocus()}
    </div>
    <div class="big" role="timer" aria-live="off" data-countdown style:--chars={time.length}>
      <button class="clock" type="button" title={immersive ? strings.backToTimer : strings.webFocus}
        aria-label={time + " · " + (immersive ? strings.backToTimer : strings.webFocus)} tabindex={tab} onclick={onFocus}>
        <Digits text={time} still={!!preview} />
      </button>
    </div>
    {#if paused && !preview}
      <p class="paused">{strings.widgetFillOffIn} <bdi dir="ltr">{durationClock(view.remainingMs)}</bdi></p>
    {/if}
  </section>
  <section class="figures">
    {#if view.earned !== null}
      <p class="label" data-reveal>{strings.moneyEarned}</p>
      <p class="figure" data-reveal>
        {#if hideEarnings}{HIDDEN}{:else}<Digits text={money(lang, preview?.earned ?? view.earned)} still={!!preview} up />{/if}
      </p>
    {/if}
    {#snippet workLabel(v: NowView)}
      {strings.worked} {hoursWorked(lang, preview?.elapsed ?? v.workedMs)} ·
      {#if inOvertime && v.overtime}
        {format(strings.webOvertimeElapsed, { time: durationClock(v.overtime.elapsedMs) })}
      {:else}
        {wholePercent(preview ? preview.fill * 100 : v.progress)}
      {/if}
    {/snippet}
    {#if onOverview}
      <button type="button" class="label progress disclosure" aria-haspopup="dialog" tabindex={tab} data-reveal onclick={() => onOverview?.("stats")}>
        <span>{@render workLabel(view)}</span>
      </button>
    {:else}
      <p class="label progress" data-reveal>{@render workLabel(view)}</p>
    {/if}
    <dl class="rows summary" data-reveal>
      <div class="row"><dt>{strings.summaryThisWeek}</dt><dd>{periodRow(lang, view.week, hideEarnings)}</dd></div>
      <div class="row"><dt>{strings.summaryThisYear}</dt><dd>{periodRow(lang, view.year, hideEarnings)}</dd></div>
    </dl>
    <p class="note summary" data-reveal>{strings.summaryEstimateNote}</p>
    {#if overtimeNote}<p class="note" data-reveal>{overtimeNote}</p>{/if}
  </section>
  <div class="grow"></div>
{/if}

{#if view}
  <div class="actions" data-actions data-reveal data-arrive="rows">
    {#if view.done}
      <button type="button" class="action primary" tabindex={tab} onclick={onShare}>{strings.webShareToday}</button>
    {:else}
      <button class="action secondary focus" type="button" tabindex={tab} onclick={onFocus}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3H3v6m12-6h6v6M9 21H3v-6m12 6h6v-6"/><circle cx="12" cy="12" r="2"/></svg>
        {strings.webFocus}
      </button>
    {/if}
    <button type="button" class="action secondary" tabindex={tab} onclick={onOvertime}>
      {view.overtime ? strings.adjustOvertime : strings.overtime}
    </button>
    {#if !view.done}
      <button type="button" class="round share" aria-label={strings.webShareToday} title={strings.webShareToday} tabindex={tab} onclick={onShare}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m-5 5 5-5 5 5M5 12H4v9h16v-9h-1"/></svg>
      </button>
    {/if}
    {#if manual}
      <button type="button" class="action secondary" tabindex={tab} onclick={onManual}>{strings.cancel}</button>
    {/if}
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

  button.brand, .disclosure, .focus-trigger {
    padding: 0;
    border: 0;
    font-family: inherit;
    color: inherit;
    background: transparent;
    text-align: start;
    cursor: pointer;
    transition: scale .14s;
  }
  .disclosure { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; }
  .disclosure::after {
    content: "";
    width: 7px;
    height: 7px;
    flex: none;
    border-bottom: 1.8px solid;
    border-inline-end: 1.8px solid;
    opacity: .75;
    transform: rotate(-45deg);
    margin-inline-end: 3px;
  }
  .disclosure:dir(rtl)::after { transform: rotate(45deg); }
  .brand.disclosure::after { transform: rotate(45deg); margin-bottom: 4px; }
  .brand.disclosure:dir(rtl)::after { transform: rotate(-45deg); }
  button.pill { position: relative; border: 0; cursor: pointer; font-family: inherit; }
  button.pill::before { content: ""; position: absolute; inset: -7px 0; }
  .worked { position: relative; }
  .worked .disclosure { min-height: 0; font: inherit; }
  .worked .disclosure:active { scale: none; }
  .worked .disclosure::before { position: absolute; content: ""; inset: 0; }
  .headline { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .focus-trigger {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0;
    margin-block: -8px;
    margin-inline-end: -8px;
    min-width: 44px;
    min-height: 44px;
    font-size: .8125rem;
    font-weight: 600;
  }
  .focus-trigger svg { flex: none; width: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linejoin: round; }
  .focus-trigger > span {
    display: flex;
    justify-content: flex-end;
    max-width: 0;
    overflow: hidden;
    opacity: 0;
    transition: max-width .28s ease, margin .28s ease, opacity .14s;
  }
  .focus-trigger.explain { flex: none; margin-inline-end: 0; }
  /* Wrap the text at its final width while the outer span slides open. */
  .focus-trigger span span { flex: none; width: max-content; max-width: 40vw; overflow-wrap: anywhere; }
  .explain > span { max-width: 40vw; margin-inline-start: 6px; opacity: 1; }
  :is(.focus-trigger, .disclosure, button.pill):active { scale: .97; }
  :is(.focus-trigger, .disclosure, button.pill):focus-visible { outline: 2px solid; outline-offset: 2px; border-radius: 8px; }
  :global(.immersive) .headline { justify-content: center; }
  :global(.immersive) .full { max-width: 100%; }
  :global(.immersive) .word { justify-content: center; font-size: min(34vh, calc(92cqi / (var(--em) + .4))); }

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
    font-size: min(88px, calc((100cqi - 22px) / (var(--chars) * 0.73)));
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

  .progress.disclosure { margin-block: -4px; max-width: calc(100% - 22px); }
  .progress.disclosure + .rows { margin-top: 8px; }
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
    animation: land .72s cubic-bezier(.22,.84,.32,1) .75s backwards;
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

  @keyframes land {
    from { transform: translate(var(--fly-x), var(--fly-y)) scale(.78); background: var(--water); }
    65% { transform: translateY(3px) scale(1.14,.88); }
    84% { transform: translateY(-7px) scale(.96,1.04); }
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

  .clock {
    display: inline-flex;
    border: 0;
    padding: 0;
    background: none;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    cursor: pointer;
  }
  .paused { margin: 8px 0 0; font-weight: 600; font-variant-numeric: tabular-nums; }
  .rest-day { margin-block: auto; padding-bottom: 12vh; }
  .rest-day h1 { margin: 12px 0; font-size: min(13cqi, 108px); font-weight: 900; line-height: 1.1; }
  .rest-day button { margin-top: 16px; padding-inline: 28px; }
  .actions { align-items: center; flex-wrap: wrap; }
  .share { height: 52px; width: 52px; }
  .focus { display: flex; align-items: center; justify-content: center; gap: 8px; }
  .focus svg { width: 18px; stroke: currentColor; fill: none; stroke-width: 2; stroke-linejoin: round; }
  .compact { display: none; }
  .compact[aria-pressed="true"] { background: var(--plum); color: var(--cream); }
  .exit { position: absolute; inset-inline-end: var(--inset); top: max(12px, env(safe-area-inset-top)); }
  .action:hover, .round:hover { scale: 1.035; }
  .action:active, .round:active { scale: .96; }
  .figures, .actions { transition: opacity .2s ease-out; }
  :global(.previewing) :is(.actions, .summary) { visibility: hidden; }
  :global(.immersive) :is(.top,.actions,.figures,.grow) { display: none; }
  :global(.screen.immersive) :is(.hero,.full) { margin: auto; width: 100%; text-align: center; }
  :global(.immersive) .big { font-size: min(38vh, calc((100cqi - 36px) / (var(--chars) * .72))); }
  :global(.immersive) .caption { font-size: clamp(1rem, 2.2vw, 2rem); }
  @media (min-width: 960px) {
    .top { margin-top: 14px; }
    :global(.with-sidebar) .brand :global(svg), :global(.with-sidebar) .prefs { display: none; }
    .date { font-size: 1rem; font-weight: 650; }
    .compact { display: grid; }
    .hero:not(.rest-day), .full { margin-top: clamp(16px, 4.6vh, 64px); }
    .caption { font-weight: 550; font-size: 1.125rem; }
    .big { font-size: min(18vh, calc(54cqi / (var(--chars) * .72)), 210px); margin-top: 6px; }
    .figures { margin-top: clamp(20px, 8vh, 102px); max-width: min(50cqi, 600px); }
    .figure { font-size: min(8vh, 7cqi); }
    .big :global(.digits) { scale: 1 1.12; }
    .word { font-size: min(18vh, calc(85cqi / (var(--em) + .4))); }
    .label { font-size: 1.0625rem; }
    .summary { display: none; }
    .actions { margin-bottom: clamp(18px, 5vh, 60px); gap: 12px; max-width: 58cqi; }
    .action { padding: 0 22px; font-size: 1rem; }
    .primary { flex: none; }
  }
  @media (max-width: 959px) {
    .actions { margin-inline-end: 40px; }
    :global(.late) .tools { margin-inline-end: 42px; }
    :global(.near-clock) .focus-trigger { margin-inline-end: max(0px, 50px - var(--inset)); }
    :global(.late) .brand :global(svg) { display: none; }
    :global(.late) .pill { padding-inline: 8px; font-size: .75rem; }
    .rows, .figure, .label { margin-inline-end: 22px; }
    :global(.previewing) .big { font-size: min(88px, calc(86cqi / (var(--chars) * .73))); }
    .top:has(.pill) .tools { gap: 6px; }
    .top:has(.pill) { gap: 6px; }
    .top:has(.pill) .pill { padding-inline: 9px; gap: 5px; font-size: .75rem; }
    .action { font-size: .94rem; padding-inline: 15px; min-height: 46px; }
    .share { width: 46px; height: 46px; }
    .focus { display: none; }
  }
  @media (max-width: 389px) {
    :global(.late) .top .pill span:first-child { display: none; }
    .top:has(.pill) .pill { min-width: 44px; justify-content: center; }
    .focus-trigger { font-size: .75rem; }
  }
  @media (max-width: 365px) {
    .top .pill span:first-child { display: none; }
  }
  @media (max-height: 675px) {
    .top { margin-top: 0; }
    .hero:not(.rest-day), .full, .figures, .actions { margin-block-start: 10px; }
    .word { font-size: min(16vh, calc(90cqi / (var(--em) + .4))); }
    .actions { margin-block-end: 8px; }
    .rows { margin-top: 8px; }
    .row, .row.large { min-height: 36px; }
    .summary { display: none; }
    .big { font-size: min(16vh, calc(82cqi / (var(--chars) * .726))); }
    .figure { font-size: min(8vh, 9cqi); }
    .grow { min-height: 0; }
  }
  @media (min-width: 960px) and (max-height: 675px) {
    .big { font-size: min(16vh, calc(54cqi / (var(--chars) * .72))); }
  }
  @media (max-height: 490px) {
    .figures .rows, .figures .note { display: none; }
    .subtitle { font-size: 1rem; }
    .progress.disclosure { margin-block: -6px; }
    .figures { margin-top: 6px; }
    .label { font-size: .84rem; }
    .actions { margin-top: 4px; }
    .action, .share { min-height: 42px; height: 42px; }
    .rest-day { padding-bottom: 0; }
    .rest-day h1 { font-size: 14vh; }
  }
</style>
