<script lang="ts">
  import type { ShiftTimeline } from "@/lib/countdown";
  import type { Strings } from "$lib/i18n";
  import { clockValue } from "$lib/day";

  let { strings, shift, at }: {
    strings: Strings;
    shift: ShiftTimeline;
    at: number;
  } = $props();

  const rows = $derived.by(() => {
    const [first, second] = shift.segments;
    const events = [{ at: first.startAtMs, label: strings.startTime }];
    if (second && first.endAtMs < shift.plannedEndAtMs) {
      events.push({ at: first.endAtMs, label: strings.lunchBreak }, { at: second.startAtMs, label: strings.lunchBackAt });
    }
    events.push({ at: shift.plannedEndAtMs, label: strings.endTime });
    if (shift.overtimeEndAtMs) events.push({ at: shift.overtimeEndAtMs, label: strings.overtimeEndTime });
    return events;
  });
</script>

<dl>
  {#each rows as row, i}
    <div class:past={at >= row.at} class:next={at < row.at && (i === 0 || at >= rows[i - 1].at)}>
      <dt>{row.label}
        {#if at < row.at && (i === 0 || at >= rows[i - 1].at)}
          <small>{strings.webNext}</small>
        {/if}
      </dt>
      <dd dir="ltr">{clockValue(row.at)}</dd>
    </div>
  {/each}
</dl>

<style>
  small { font-size: .78rem; font-weight: 500; }
  dt small { border-radius: 20px; padding: 3px 8px; background: color-mix(in srgb, var(--ink) 9%, transparent); }
  @media (min-width: 960px) and (max-width: 1179px) { dt small { display: none; } }

  dl, dd { margin: 0; }
  dl div { display: flex; justify-content: space-between; align-items: center; gap: 8px; min-height: clamp(44px, 6vh, 58px); font-size: .9375rem; }
  dl div + div { border-top: 1px solid color-mix(in srgb, var(--ink) 16%, transparent); }
  dt { display: flex; overflow-wrap: anywhere; align-items: center; gap: 10px; }
  dt::before { content: ""; flex: none; width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px currentColor; }
  .past dt::before { background: currentColor; }
  .next dt::before { background: var(--water); box-shadow: 0 0 0 4px color-mix(in srgb,var(--water) 22%,transparent); }
  .next { font-weight: 750; }
  dd { flex: none; font-size: 1.12em; font-variant-numeric: tabular-nums; }

  @media (min-width: 960px) and (max-height: 630px) { dl div { min-height: 34px; } }
</style>
