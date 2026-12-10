<script lang="ts">
  import type { Shift } from "@/lib/share";
  import { workdayList } from "$lib/bridge";
  import type { Strings } from "$lib/i18n";
  import Sheet from "./Sheet.svelte";

  /**
   * Opened by a link from the classic site that carries a shift. It shows
   * what came over (the hours) and what didn't (pay), then lets the visitor
   * start with it or adjust it first.
   */
  let {
    open = $bindable(false),
    shift,
    strings,
    lang,
    workdays,
    paySet,
    onStart,
    onEdit,
  }: {
    open?: boolean;
    shift: Shift;
    strings: Strings;
    lang: string;
    workdays: readonly number[];
    paySet: boolean;
    onStart: () => void;
    onEdit: () => void;
  } = $props();
</script>

<Sheet bind:open title={strings.webBridgeTitle}>
  <p class="hours"><span class="digits">{shift.start}</span> – <span class="digits">{shift.end}</span></p>
  <div class="list">
    <div class="row"><span>{strings.workdaysLabel}</span><span>{workdayList(lang, workdays)}</span></div>
    {#if !paySet}
      <div class="row"><span>{strings.moneyEarned}</span><span class="muted">{strings.webBridgeNotSet}</span></div>
    {/if}
  </div>
  <p class="hint">{paySet ? strings.webBridgeHoursOnly : strings.webBridgePayNote}</p>
  <div class="stack">
    <button type="button" class="primary" onclick={onStart}>{strings.webBridgeStart}</button>
    <button type="button" class="text" onclick={onEdit}>{strings.webBridgeEdit}</button>
  </div>
</Sheet>

<style>
  .hours {
    margin: var(--space-2) 0 0;
    /* One line even on a 320 px phone: the wide digits run about 0.85 em each. */
    font-size: min(2.25rem, 7.5vw);
    font-weight: 700;
    line-height: 1.1;
    white-space: nowrap;
  }

  .digits {
    font-family: var(--font-digits);
    font-variant-numeric: tabular-nums;
  }

  .list {
    margin-top: var(--space-4);
    border-top: 1px solid var(--divider);
  }

  .row {
    display: flex;
    justify-content: space-between;
    gap: var(--space-4);
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--divider);
  }

  .row span:first-child {
    flex-shrink: 0;
  }

  .row span:last-child {
    text-align: end;
  }

  .muted {
    color: var(--muted);
  }

  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin-top: var(--space-4);
  }

  .stack .primary {
    width: 100%;
  }
</style>
