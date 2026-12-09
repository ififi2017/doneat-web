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

  const start = $derived(overtimeStartMs(shift.plannedEndAtMs, draft.restMinutes));
  const end = $derived(overtimeCandidateEnd(shift, draft, nowMs));
  const durations = $derived(overtimeDurationChoices(shift.plannedEndAtMs, draft.restMinutes, nowMs));
  const multiplier = $derived(overtimePayChoiceMultiplier(draft.payChoice, draft.payCustom));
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

    <div class="list">
      {#if draft.entry === "until"}
        <label class="row">
          <span>{strings.overtimeEndTime}</span>
          <input type="time" required value={draft.endTime} onchange={(e) => e.currentTarget.value && (draft = { ...draft, endTime: e.currentTarget.value })} />
        </label>
      {:else}
        <label class="row">
          <span>{strings.overtimeModeDuration}</span>
          <select value={String(draft.durationMinutes)} onchange={(e) => (draft = { ...draft, durationMinutes: Number(e.currentTarget.value) })}>
            {#each durations as minutes (minutes)}
              <option value={String(minutes)}>{length(minutes * 60_000)}</option>
            {/each}
          </select>
        </label>
      {/if}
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
      <button type="submit" class="primary" disabled={end === null}>
        {draft.adjusts ? strings.saveAction : strings.confirmOvertime}
      </button>
    </div>
  </form>
</Sheet>

<style>
  .list {
    margin-top: var(--space-3);
    border-top: 1px solid var(--divider);
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    min-height: 48px;
    border-bottom: 1px solid var(--divider);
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
    margin: var(--space-3) 0 0;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
</style>
