<script lang="ts">
  import { OVERTIME_PAY_PRESETS } from "@/lib/overtime-sheet-plan";
  import { languageNames } from "@/i18n-config";
  import { goto } from "$app/navigation";
  import { isRestDayToday, scheduledWorkdaysThisMonth } from "$lib/countdown-view";
  import { format, type Strings } from "$lib/i18n";
  import { locales } from "$lib/locale";
  import { requestNotificationPermission } from "$lib/notify";
  import { settings } from "$lib/settings.svelte";
  import type { Theme } from "$lib/settings";
  import Toggle from "./Toggle.svelte";
  import Weekdays from "./Weekdays.svelte";

  /**
   * The settings, one item per row, matching the classic form item for
   * item. `setup` shows the first-run subset; pay opens the full page.
   */
  let { strings, lang, mode }: { strings: Strings; lang: string; mode: "setup" | "full" } = $props();

  const s = $derived(settings.value);
  const nowMs = Date.now();

  // Classic masks the amount while the field is not focused.
  let amountFocused = $state(false);

  const multiplierFormat = $derived(new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }));
  const overtimeChoice = $derived(
    s.overtimePayMultiplier === 0
      ? "unpaid"
      : (OVERTIME_PAY_PRESETS as readonly number[]).includes(s.overtimePayMultiplier)
        ? String(s.overtimePayMultiplier)
        : "custom",
  );
  let customOpen = $state(false);
  let customText = $state("1.2");

  async function setReminder(on: boolean) {
    settings.set("reminder", on);
    // Ask while the tap is still fresh; the countdown may start without one.
    if (on) await requestNotificationPermission();
  }

  function chooseOvertime(value: string) {
    if (value === "custom") {
      customOpen = true;
      const n = Number(customText);
      settings.set("overtimePayMultiplier", Number.isFinite(n) && n >= 0.5 && n <= 5 ? Math.round(n * 10) / 10 : 1.2);
      return;
    }
    customOpen = false;
    settings.set("overtimePayMultiplier", value === "unpaid" ? 0 : Number(value));
  }

  function commitCustom() {
    const n = Number(customText.replace(",", "."));
    // Classic: 0.5–5 in 0.1 steps; anything else falls back to the usual rate.
    const valid = Number.isFinite(n) && n >= 0.5 && n <= 5 ? Math.round(n * 10) / 10 : 1;
    settings.set("overtimePayMultiplier", valid);
    customText = String(valid);
  }

  function chooseTheme(theme: Theme) {
    settings.set("theme", theme);
    if (theme === "auto") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
  }

  function chooseLanguage(next: string) {
    try {
      localStorage.setItem("i18nextLng", next);
    } catch {}
    goto(`/${next}/${mode === "full" ? "settings/" : ""}`);
  }
</script>

<section>
  {#if mode === "full"}<h2>{strings.todaysShift}</h2>{/if}
  <div class="list">
    <label class="row">
      <span>{strings.startTime}</span>
      <input type="time" required value={s.startTime} onchange={(e) => e.currentTarget.value && settings.set("startTime", e.currentTarget.value)} />
    </label>
    <label class="row">
      <span>{strings.endTime}</span>
      <input type="time" required value={s.endTime} onchange={(e) => e.currentTarget.value && settings.set("endTime", e.currentTarget.value)} />
    </label>
    <div class="row block">
      <Weekdays label={strings.workdaysLabel} {lang} bind:days={() => s.workdays, (d) => settings.set("workdays", d)} />
      {#if settings.loaded && isRestDayToday(s, nowMs)}<p class="hint">{strings.restDay}</p>{/if}
    </div>
    {#if mode === "setup"}
      <div class="row"><Toggle label={strings.reminder} bind:checked={() => s.reminder, setReminder} /></div>
      <a class="row link" href="./settings/">
        <span>{strings.salarySettings}</span>
        <span class="value">{settings.loaded && s.showSalary ? "✓" : strings.optional} ›</span>
      </a>
    {/if}
  </div>
</section>

{#if mode === "full"}
  <section>
    <h2>{strings.reminderAndPay}</h2>
    <div class="list">
      <div class="row"><Toggle label={strings.reminder} bind:checked={() => s.reminder, setReminder} /></div>
      <div class="row"><Toggle label={strings.salarySettings} bind:checked={() => s.showSalary, (v) => settings.set("showSalary", v)} /></div>
      {#if s.showSalary}
        <div class="row">
          <span id="salary-type">{strings.salaryType}</span>
          <div class="segmented" role="radiogroup" aria-labelledby="salary-type">
            {#each ["monthly", "daily"] as const as type (type)}
              <button type="button" role="radio" aria-checked={s.salaryType === type} onclick={() => settings.set("salaryType", type)}>
                {strings[type]}
              </button>
            {/each}
          </div>
        </div>
        <label class="row">
          <span>{strings.amount}</span>
          <input
            class="num"
            type="text"
            inputmode="decimal"
            autocomplete="off"
            placeholder={amountFocused ? "0.00" : "****"}
            value={amountFocused ? s.salaryAmount : ""}
            onfocus={() => (amountFocused = true)}
            onblur={() => (amountFocused = false)}
            oninput={(e) => settings.set("salaryAmount", e.currentTarget.value)}
          />
        </label>
        {#if s.salaryType === "monthly"}
          <div class="row">
            <Toggle
              label={strings.dailySalaryBasisScheduledMonth}
              bind:checked={() => s.dailySalaryBasis === "scheduledMonth", (v) => settings.set("dailySalaryBasis", v ? "scheduledMonth" : "fixed")}
            />
          </div>
          {#if s.dailySalaryBasis === "scheduledMonth"}
            <p class="hint">
              {format(strings.scheduledMonthWorkdays, { count: scheduledWorkdaysThisMonth(s, nowMs) })} · {strings.dailySalaryBasisScheduledMonthNote}
            </p>
          {:else}
            <label class="row">
              <span>{strings.monthlyWorkingDays}</span>
              <input
                class="num"
                type="number"
                min="1"
                max="31"
                step="0.25"
                placeholder="21.75"
                value={s.monthlyWorkingDays}
                oninput={(e) => settings.set("monthlyWorkingDays", e.currentTarget.value)}
              />
            </label>
          {/if}
        {/if}
        <label class="row">
          <span>{strings.overtimeDefaultRow}</span>
          <select value={customOpen ? "custom" : overtimeChoice} onchange={(e) => chooseOvertime(e.currentTarget.value)}>
            <option value="1">{strings.overtimeDefaultUsual}</option>
            <option value="unpaid">{strings.overtimePayUnpaid}</option>
            {#each OVERTIME_PAY_PRESETS.filter((p) => p !== 1) as preset (preset)}
              <option value={String(preset)}>{multiplierFormat.format(preset)}×</option>
            {/each}
            <option value="custom">{strings.overtimeMultiplierCustom}</option>
          </select>
        </label>
        {#if customOpen || overtimeChoice === "custom"}
          <label class="row">
            <span>{strings.overtimeMultiplierRow}</span>
            <input
              class="num"
              type="number"
              min="0.5"
              max="5"
              step="0.1"
              bind:value={customText}
              onblur={commitCustom}
            />
          </label>
        {/if}
        <p class="hint">{strings.overtimeDefaultNote}</p>
      {/if}
    </div>
  </section>

  <section>
    <h2>{strings.appearanceSection}</h2>
    <div class="list">
      <div class="row">
        <span id="theme-label">{strings.theme}</span>
        <div class="segmented" role="radiogroup" aria-labelledby="theme-label">
          {#each ["light", "dark", "auto"] as const as theme (theme)}
            <button type="button" role="radio" aria-checked={s.theme === theme} onclick={() => chooseTheme(theme)}>
              {strings[theme]}
            </button>
          {/each}
        </div>
      </div>
      <label class="row">
        <span>{strings.languageRow}</span>
        <select value={lang} onchange={(e) => chooseLanguage(e.currentTarget.value)}>
          {#each locales as code (code)}
            <option value={code}>{languageNames[code]}</option>
          {/each}
        </select>
      </label>
    </div>
  </section>
{/if}

<style>
  section + section {
    margin-top: var(--space-5);
  }

  h2 {
    margin: 0 0 var(--space-1);
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--muted);
  }

  .list {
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
    margin: var(--space-2) 0;
    font-size: 0.8125rem;
    line-height: 1.5;
    color: var(--muted);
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
  }

  select {
    max-width: 55%;
    cursor: pointer;
  }

  .num {
    width: 9rem;
    font-variant-numeric: tabular-nums;
  }

  input:focus-visible,
  select:focus-visible,
  .link:focus-visible,
  .segmented button:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
    border-radius: 6px;
  }

  .segmented {
    display: inline-flex;
    flex: none;
    padding: 2px;
    border-radius: 999px;
    border: 1px solid var(--divider);
  }

  .segmented button {
    min-height: 32px;
    padding: 0 var(--space-3);
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 0.875rem;
    cursor: pointer;
  }

  .segmented button[aria-checked="true"] {
    background: var(--water);
    color: var(--ink-on-water);
    font-weight: 600;
  }
</style>
