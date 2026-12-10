<script lang="ts">
  import { OVERTIME_PAY_PRESETS } from "@/lib/overtime-sheet-plan";
  import { languageNames } from "@/i18n-config";
  import { goto } from "$app/navigation";
  import { scheduledWorkdaysThisMonth } from "$lib/countdown-view";
  import { format, type Strings } from "$lib/i18n";
  import { locales } from "$lib/locale";
  import { requestNotificationPermission } from "$lib/notify";
  import { settings } from "$lib/settings.svelte";
  import type { Theme } from "$lib/settings";
  import Toggle from "./Toggle.svelte";

  /**
   * The settings page's other sections — reminders and pay, appearance,
   * language — matching the classic form item for item. Kept apart from the
   * shift form so the Now page doesn't load them.
   */
  let { strings, lang }: { strings: Strings; lang: string } = $props();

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
    goto(`/${next}/settings/`);
  }
</script>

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

<style>
  section {
    margin-top: 22px;
  }

  h2 {
    margin: 0 0 8px;
    padding-inline: 4px;
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--muted);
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

  .row + .row,
  .list > .hint + .row,
  .row + .hint {
    border-top: 1.5px solid color-mix(in srgb, var(--ink) 18%, transparent);
  }

  .row > :global(:first-child:not(fieldset):not(label)) {
    min-width: 0;
  }

  .row > :global(label) {
    flex: 1;
  }

  .hint {
    margin: 0;
    padding: 10px 0;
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
  .segmented button:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
    border-radius: 6px;
  }

  /* A choice of two or three: capsules, the chosen one filled with ink. */

  .segmented {
    display: inline-flex;
    flex: none;
    gap: 6px;
  }

  .segmented button {
    min-height: 36px;
    padding: 0 14px;
    border: 2px solid var(--ink);
    border-radius: 14px;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color 0.18s ease,
      color 0.18s ease;
  }

  .segmented button[aria-checked="true"] {
    background: var(--ink);
    color: var(--ground);
    font-weight: 700;
  }
</style>
