<script lang="ts">
  import { getShiftStartAtMs, type ShiftTimeline } from "@/lib/countdown";
  import type { NowView } from "$lib/countdown-view";
  import { periodParts, timeOfDay, today } from "$lib/format";
  import { format, type Strings } from "$lib/i18n";
  import Sheet from "./Sheet.svelte";
  import TimelineRows from "./TimelineRows.svelte";
  import WeekStrip from "./WeekStrip.svelte";

  let { open = $bindable(false), panel, strings, lang, nowMs, shift, next, view, workdays, hideEarnings }: {
    open: boolean;
    panel: "day" | "stats";
    strings: Strings;
    lang: string;
    nowMs: number;
    shift: ShiftTimeline | null;
    next: number | null;
    view: NowView | null;
    workdays: number[];
    hideEarnings: boolean;
  } = $props();

  const anchor = $derived(shift ? getShiftStartAtMs(shift) : nowMs);
  const labels = $derived([strings.desktopStatsWorked, strings.desktopStatsHours, strings.amount]);
</script>

<Sheet bind:open closeLabel={strings.close} title={panel === "day" ? today(lang, nowMs) : strings.widgetSuiteSummaryName}>
  {#if panel === "day"}
    <section class="card timeline">
      {#if shift}
        <h3>{strings.widgetStyleTimelineName}</h3>
        <TimelineRows {strings} {shift} at={nowMs} />
      {:else}
        <h3>{strings.restDay}</h3>
        <p>{next ? format(strings.widgetFillNextStart, { day: today(lang, next), time: timeOfDay(lang, next) }) : strings.widgetFillRestWell}</p>
      {/if}
    </section>
    <section class="card week">
      <h3>{strings.widgetSuiteWeekName}</h3>
      <WeekStrip {lang} {anchor} {workdays} fill={view?.fill ?? 0} working={!!shift} />
    </section>
  {:else if view}
    {#each [view.week, view.year] as period, i}
      <section class="card period">
        <h3>{i ? strings.summaryThisYear : strings.summaryThisWeek}</h3>
        <dl>
          {#each periodParts(lang, period, hideEarnings) as value, index}
            <div><dt>{labels[index]}</dt><dd>{value}</dd></div>
          {/each}
        </dl>
      </section>
    {/each}
    <p class="hint">{strings.summaryEstimateNote}</p>
  {/if}
</Sheet>

<style>
  section.card {
    padding: 16px 18px;
    border: 1px solid color-mix(in srgb, var(--ink) 9%, transparent);
  }
  section + section { margin-top: 12px; }
  section.timeline { padding-bottom: 8px; }
  h3 { margin: 0 0 6px; font-size: .875rem; font-weight: 650; }
  .week { --bar-height: 42px; --bar-gap: clamp(6px, 2vw, 10px); }
  .week h3 { margin-bottom: 16px; }
  .period h3 { display: flex; align-items: center; gap: 8px; }
  .period h3::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--water); }
  .period + .period h3::before { background: var(--ink); }
  dl, dd { margin: 0; }
  dl div { display: flex; justify-content: space-between; align-items: center; gap: 12px; min-height: 42px; }
  dl div + div { border-top: 1px solid color-mix(in srgb, var(--ink) 16%, transparent); }
  dt { font-size: .9375rem; color: var(--muted); overflow-wrap: anywhere; }
  dd { font-size: 1.125rem; font-weight: 650; font-variant-numeric: tabular-nums; text-align: end; overflow-wrap: anywhere; }
  .hint { text-align: center; }
</style>
