<script lang="ts">
  import type { ShiftTimeline } from "@/lib/countdown";
  import { OVERTIME_PAY_PRESETS, OVERTIME_REST_MINUTES, overtimeDurationChoices, overtimePayChoiceMultiplier, overtimeStartMs } from "@/lib/overtime-sheet-plan";
  import { format, type Strings } from "$lib/i18n";
  import { overtimeCandidateEnd, switchEntry, type OvertimeDraft } from "$lib/overtime";
  import Sheet from "./Sheet.svelte";

  /**
   * The overtime drawer: classic's overtime dialog item for item — until a
   * clock time or for a length, an optional break first, and this
   * overtime's pay.
   */
  let {
    open = $bindable(false),
    shift,
    draft = $bindable(),
    strings,
    lang,
    onConfirm,
    onRemove,
  }: {
    open?: boolean;
    shift: ShiftTimeline;
    draft: OvertimeDraft;
    strings: Strings;
    lang: string;
    onConfirm: () => void;
    onRemove: () => void;
  } = $props();

  // Re-evaluated while open, so a choice that the clock overtakes turns invalid.
  let nowMs = $state(Date.now());

  $effect(() => {
    if (!open) return;
    nowMs = Date.now();
    const timer = setInterval(() => (nowMs = Date.now()), 15_000);
    return () => clearInterval(timer);
  });

  const numberFormat = (options: Intl.NumberFormatOptions) => {
    try {
      return new Intl.NumberFormat(lang, options);
    } catch {
      return new Intl.NumberFormat(undefined, options);
    }
  };
  const percent = $derived(numberFormat({ maximumFractionDigits: 1 }));

  /** Classic `formatOvertimeLength`: "1 hr 15 min". */
  function length(ms: number): string {
    const total = Math.max(0, Math.round(ms / 60_000));
    const hours = Math.floor(total / 60);
    const minutes = total % 60;
    const unit = (value: number, kind: "hour" | "minute") =>
      numberFormat({ style: "unit", unit: kind, unitDisplay: "short" }).format(value);
    if (hours === 0) return unit(minutes, "minute");
    return minutes === 0 ? unit(hours, "hour") : `${unit(hours, "hour")} ${unit(minutes, "minute")}`;
  }

  function clock(ms: number): string {
    try {
      return new Intl.DateTimeFormat(lang, { hour: "2-digit", minute: "2-digit" }).format(ms);
    } catch {
      return new Date(ms).toTimeString().slice(0, 5);
    }
  }

  /** The large end time: 24-hour digits, as on iPhone. */
  const clock24 = (ms: number) => {
    const d = new Date(ms);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };

  const start = $derived(overtimeStartMs(shift.plannedEndAtMs, draft.restMinutes));
  const end = $derived(overtimeCandidateEnd(shift, draft, nowMs));
  const durations = $derived(overtimeDurationChoices(shift.plannedEndAtMs, draft.restMinutes, nowMs));
  const multiplier = $derived(overtimePayChoiceMultiplier(draft.payChoice, draft.payCustom));
  /** iOS quick adjust: move the end by a quarter or a whole hour. */
  const CHIPS = [-15, 15, 30, 60];
  const signed = $derived(numberFormat({ style: "unit", unit: "minute", unitDisplay: "long", signDisplay: "always" }));
  function nudge(delta: number) {
    const [h, m] = draft.endTime.split(":").map(Number);
    const total = (((h * 60 + m + delta) % 1440) + 1440) % 1440;
    draft = { ...draft, endTime: `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}` };
  }

  const payNote = $derived(
    draft.payChoice === "unpaid"
      ? strings.overtimeUnpaidSheetNote
      : multiplier === 1
        ? strings.overtimeNoMultiplier
        : format(strings.overtimeMultiplierNote, { multiplier: percent.format(multiplier) }),
  );
</script>

<Sheet bind:open title={draft.adjusts ? strings.adjustOvertime : strings.overtimeTitle} description={strings.overtimeDescription}>
  <form onsubmit={(e) => { e.preventDefault(); if (end !== null) onConfirm(); }}>
    <div class="segmented" role="radiogroup" aria-label={strings.overtimeEndTime}>
      {#each ["until", "duration"] as const as entry (entry)}
        <button
          type="button"
          role="radio"
          aria-checked={draft.entry === entry}
          onclick={() => (draft = switchEntry(shift, draft, entry, Date.now()))}
        >
          {entry === "until" ? strings.overtimeModeEnd : strings.overtimeModeDuration}
        </button>
      {/each}
    </div>

    <!-- The end, large; how much it adds at the trailing edge. -->
    <div class="end">
      <p class="end-time">
        <span class="end-label">{strings.overtimeEndTime}</span>
        <span class="end-value" dir="ltr">{end !== null ? clock24(end) : "--:--"}</span>
      </p>
      {#if end !== null}<p class="end-adds">+{length(end - start)}</p>{/if}
    </div>

    {#if draft.entry === "until"}
      <div class="chips">
        {#each CHIPS as delta (delta)}
          <button type="button" aria-label={signed.format(delta)} onclick={() => nudge(delta)}>{delta > 0 ? "+" : "−"}{Math.abs(delta)}</button>
        {/each}
        <label class="chip-time">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
          <input
            type="time"
            required
            aria-label={strings.overtimeEndTime}
            value={draft.endTime}
            onclick={(e) => e.currentTarget.showPicker?.()}
            onchange={(e) => e.currentTarget.value && (draft = { ...draft, endTime: e.currentTarget.value })}
          />
        </label>
      </div>
    {:else}
      <div class="card list">
        <label class="row">
          <span>{strings.overtimeModeDuration}</span>
          <select value={String(draft.durationMinutes)} onchange={(e) => (draft = { ...draft, durationMinutes: Number(e.currentTarget.value) })}>
            {#each durations as minutes (minutes)}
              <option value={String(minutes)}>{length(minutes * 60_000)}</option>
            {/each}
          </select>
        </label>
      </div>
    {/if}

    <div class="card list">
      <label class="row">
        <span>{strings.overtimeRestRow}</span>
        <select value={String(draft.restMinutes)} onchange={(e) => (draft = { ...draft, restMinutes: Number(e.currentTarget.value) })}>
          {#each OVERTIME_REST_MINUTES as minutes (minutes)}
            <option value={String(minutes)}>{minutes === 0 ? strings.overtimeRestNone : length(minutes * 60_000)}</option>
          {/each}
        </select>
      </label>
      <p class="hint">{strings.overtimeRestFootnote}</p>
      <label class="row">
        <span>{strings.overtimePayRow}</span>
        <select value={draft.payChoice} onchange={(e) => (draft = { ...draft, payChoice: e.currentTarget.value })}>
          {#each OVERTIME_PAY_PRESETS as preset (preset)}
            <option value={String(preset)}>{percent.format(preset)}×</option>
          {/each}
          <option value="custom">{strings.overtimeMultiplierCustom}</option>
          <option value="unpaid">{strings.overtimePayUnpaid}</option>
        </select>
      </label>
      {#if draft.payChoice === "custom"}
        <label class="row">
          <span>{strings.overtimeMultiplierRow}</span>
          <input
            class="num"
            type="number"
            min="0.5"
            max="5"
            step="0.1"
            inputmode="decimal"
            value={draft.payCustom}
            oninput={(e) => (draft = { ...draft, payCustom: e.currentTarget.value })}
          />
        </label>
      {/if}
      <p class="hint">{payNote}</p>
    </div>

    {#if end !== null}
      <p class="summary">
        {format(strings.overtimePeriodSummary, { start: clock(start), end: clock(end), duration: length(end - start) })}
      </p>
    {/if}

    <div class="actions">
      {#if draft.adjusts}
        <button type="button" class="text" onclick={onRemove}>{strings.removeOvertime}</button>
      {/if}
      <span class="spacer"></span>
      <button type="button" class="secondary" onclick={() => (open = false)}>{strings.notNow}</button>
      <button type="submit" class="primary wide" disabled={end === null}>
        {draft.adjusts ? strings.saveAction : strings.confirmOvertime}
      </button>
    </div>
  </form>
</Sheet>

<style>
  .end {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px;
    margin-top: 18px;
  }

  .end-time {
    margin: 0;
    min-width: 0;
  }

  .end-label {
    display: block;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--muted);
  }

  .end-value {
    display: block;
    font-family: var(--font-digits);
    font-size: min(46px, 12vw);
    letter-spacing: -0.034em;
    line-height: 1.1;
    white-space: nowrap;
  }

  .end-adds {
    margin: 0 0 6px;
    font-size: 0.9375rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  /* −15, +15, +30, +60 and a picker: equal capsules, 6 px apart. */
  .chips {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 6px;
    margin-top: 14px;
  }

  .chips button,
  .chip-time {
    position: relative;
    display: grid;
    place-items: center;
    min-height: 40px;
    padding: 0 4px;
    border: 1.5px solid color-mix(in srgb, var(--ink) 35%, transparent);
    border-radius: 20px;
    background: var(--card);
    color: inherit;
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
    cursor: pointer;
    transition: scale 0.14s ease-out;
  }

  .chips button:active {
    scale: 0.97;
  }

  .chip-time svg {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
  }

  .chip-time input {
    position: absolute;
    inset: 0;
    width: 100%;
    opacity: 0;
    cursor: pointer;
  }

  .chip-time:has(input:focus-visible) {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }

  .list {
    margin-top: 16px;
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    min-height: 52px;
  }

  .row + .row,
  .hint + .row {
    border-top: 1.5px solid color-mix(in srgb, var(--ink) 18%, transparent);
  }

  .list .hint {
    margin: 0 0 10px;
  }

  input,
  select {
    font: inherit;
    color: inherit;
    background: transparent;
    border: 0;
    text-align: end;
    min-height: 40px;
    min-width: 0;
    max-width: 60%;
    cursor: pointer;
  }

  .num {
    width: 6rem;
  }

  .summary {
    margin: 12px 0 0;
    font-size: 0.8125rem;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .wide {
    min-width: 40%;
  }
</style>
