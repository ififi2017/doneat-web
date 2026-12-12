<script lang="ts">
  import { isRestDayToday, plannedShift } from "$lib/countdown-view";
  import type { Strings } from "$lib/i18n";
  import { requestNotificationPermission } from "$lib/notify";
  import { settings } from "$lib/settings.svelte";
  import Digits from "./Digits.svelte";
  import Toggle from "./Toggle.svelte";
  import Weekdays from "./Weekdays.svelte";

  /**
   * The shift: two time cards and the workdays; in setup, the reminder and
   * a link to pay. The settings page adds the rest (SettingsMore).
   */
  let { strings, lang, mode }: { strings: Strings; lang: string; mode: "setup" | "full" } = $props();

  const s = $derived(settings.value);
  const nowMs = Date.now();
  let openingLunch = $state(false);
  function setLunch(enabled: boolean) {
    openingLunch = enabled;
    settings.set("lunch", enabled);
  }
  const validBreak = $derived(!s.lunch || plannedShift(s, nowMs).segments.length > 1);
  const length = $derived(new Intl.NumberFormat(lang, { style: "unit", unit: "minute" }));

  const times = $derived([
    { key: "startTime" as const, label: strings.startTime },
    { key: "endTime" as const, label: strings.endTime },
  ]);
  const minutes = $derived(new Intl.NumberFormat(lang, { style: "unit", unit: "minute", signDisplay: "always" }));

  /** A half-hour step, wrapping round midnight. */
  function step(key: "startTime" | "endTime", delta: number) {
    const [h, m] = s[key].split(":").map(Number);
    const total = (((h * 60 + m + delta) % 1440) + 1440) % 1440;
    settings.set(key, `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`);
  }

  async function setReminder(on: boolean) {
    settings.set("reminder", on);
    // Ask while the tap is still fresh; the countdown may start without one.
    if (on) await requestNotificationPermission();
  }

</script>

<section>
  {#if mode === "full"}<h2>{strings.todaysShift}</h2>{/if}
  <!-- Two time cards, as on iPhone: tap the time to pick it, or step by half an hour. -->
  <div class="times">
    {#each times as { key, label } (key)}
      <div class="time-card">
        <label class="time-pick">
          <span class="time-label">{label}</span>
          <span class="time-value" dir="ltr"><Digits text={s[key]} up /></span>
          <input
            type="time"
            required
            value={s[key]}
            onclick={(e) => e.currentTarget.showPicker?.()}
            onchange={(e) => e.currentTarget.value && settings.set(key, e.currentTarget.value)}
          />
        </label>
        <div class="stepper">
          <button type="button" aria-label={`${label} ${minutes.format(-30)}`} onclick={() => step(key, -30)}>−30</button>
          <button type="button" aria-label={`${label} ${minutes.format(30)}`} onclick={() => step(key, 30)}>+30</button>
        </div>
      </div>
    {/each}
  </div>
  <div class="list">
    <div class="row block">
      <Weekdays label={strings.workdaysLabel} {lang} bind:days={() => s.workdays, (d) => settings.set("workdays", d)} />
      {#if settings.loaded && isRestDayToday(s, nowMs)}<p class="hint">{strings.restDay}</p>{/if}
    </div>
    <div class="row"><Toggle label={strings.lunchBreak} bind:checked={() => s.lunch, setLunch} /></div>
    {#if s.lunch}
      <div class="break-fields" class:opening={openingLunch}>
        <label>{strings.lunchStartTime}
          <input type="time" value={s.lunchStart} onchange={(e) => e.currentTarget.value && settings.set("lunchStart", e.currentTarget.value)} />
        </label>
        <label>{strings.lunchDuration}
          <select value={s.lunchMinutes} onchange={(e) => settings.set("lunchMinutes", +e.currentTarget.value)}>
            {#each [15, 30, 45, 60, 90, 120] as n}<option value={n}>{length.format(n)}</option>{/each}
          </select>
        </label>
        <p class="hint" role="status">{validBreak ? (s.showSalary ? strings.lunchPauseNote : strings.lunchPauseNoteNoSalary) : strings.lunchOutsideShift}</p>
      </div>
    {/if}
    {#if mode === "setup"}
      <div class="row"><Toggle label={strings.reminder} bind:checked={() => s.reminder, setReminder} /></div>
      <a class="row link" href="./settings/">
        <span>{strings.salarySettings}</span>
        <span class="value">{settings.loaded && s.showSalary ? "✓" : strings.optional} ›</span>
      </a>
    {/if}
  </div>
</section>

<style>
  h2 {
    margin: 0 0 8px;
    padding-inline: 4px;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--muted);
  }

  /* ── Time cards ─────────────────────────────────────── */

  .times {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 12px;
  }

  .time-card {
    container-type: inline-size;
    padding: 14px;
    border: 1.5px solid color-mix(in srgb, var(--ink) 46%, transparent);
    border-radius: 22px;
    background: color-mix(in srgb, var(--card) 85%, transparent);
  }

  .time-pick {
    position: relative;
    display: block;
    cursor: pointer;
  }

  .time-label {
    display: block;
    font-size: 0.8125rem;
    font-weight: 600;
  }

  .time-value {
    display: block;
    margin-top: 2px;
    font-family: var(--font-digits);
    font-size: min(40px, 27cqi);
    letter-spacing: -0.034em;
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
  }

  /* The native picker sits over the time, unseen: a tap opens it. */

  .time-pick input {
    position: absolute;
    inset: 0;
    width: 100%;
    opacity: 0;
    cursor: pointer;
  }

  .time-pick:has(input:focus-visible) {
    outline: 2px solid var(--ink);
    outline-offset: 4px;
    border-radius: 8px;
  }

  .stepper {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-top: 10px;
  }

  .stepper button {
    height: 40px;
    border: 0;
    border-radius: 12px;
    background: color-mix(in srgb, var(--ink) 8%, transparent);
    color: inherit;
    font: inherit;
    font-size: .9375rem;
    font-weight: 600;
    cursor: pointer;
    transition: scale 0.14s ease-out;
  }

  .stepper button:active {
    scale: 0.97;
  }

  /* ── Grouped rows, on a card ───────────────────────── */

  .list {
    padding: 0 16px;
    border-radius: 22px;
    background: color-mix(in srgb, var(--card) 90%, transparent);
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    min-height: 52px;
  }

  @media (min-width: 960px) and (max-height: 820px) {
    .row { min-height: 46px; }
    .time-card { padding-block: 10px; }
    .hint { padding-block: 6px; }
  }

  .row + .row, .break-fields + .row {
    border-top: 1.5px solid color-mix(in srgb, var(--ink) 18%, transparent);
  }

  .row > :global(:first-child:not(fieldset):not(label)) {
    min-width: 0;
  }

  .row > :global(label) {
    flex: 1;
  }

  .row.block {
    display: block;
  }

  .link {
    color: inherit;
    text-decoration: none;
  }

  .value {
    color: var(--muted);
  }

  .hint {
    margin: 0;
    padding: 10px 0;
    font-size: 0.8125rem;
    line-height: 1.5;
    color: var(--muted);
  }

  .break-fields {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: .25rem .75rem;
    font-size: .875rem;
  }
  .opening { animation: unfold .2s ease-out; }
  @keyframes unfold { from { opacity: 0; translate: 0 -4px; } }
  .break-fields label { min-width: 0; display: grid; gap: .35rem; }
  .break-fields .hint { grid-column: 1 / -1; }
  .break-fields :is(input,select) {
    width: 100%;
    min-width: 0;
    padding: .4rem;
    border-radius: 12px;
    background: color-mix(in srgb, var(--ink) 8%, transparent);
    text-align: center;
    font-weight: 600;
  }

  input, select {
    font: inherit;
    color: inherit;
    background: transparent;
    border: 0;
    text-align: end;
    min-height: 40px;
    min-width: 0;
  }

  input:focus-visible,
  .link:focus-visible,
  .stepper button:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
    border-radius: 6px;
  }
</style>
