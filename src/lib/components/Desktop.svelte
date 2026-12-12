<script lang="ts">
  import { getShiftStartAtMs, type ShiftTimeline } from "@/lib/countdown";
  import type { Strings } from "$lib/i18n";
  import WeekStrip from "./WeekStrip.svelte";
  import TimelineRows from "./TimelineRows.svelte";
  import type { TimePreview } from "$lib/day";
  import { periodRow } from "$lib/format";
  import type { NowView } from "$lib/countdown-view";
  import BrandMark from "./BrandMark.svelte";

  let { strings, lang, shift, nowMs, workdays, fill, preview, view, hideEarnings, setMode, mini }: {
    strings: Strings;
    lang: string;
    shift: ShiftTimeline | null;
    nowMs: number;
    workdays: number[];
    view: NowView | null;
    hideEarnings: boolean;
    fill: number;
    preview: TimePreview | null;
    setMode: (mode: "now" | "focus") => void;
    mini: typeof import("$lib/mini-timer.svelte").miniTimer | null;
  } = $props();
</script>

<aside>
  <div class="brand"><BrandMark />DoneAt</div>
  <nav>
    <span aria-current="page"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg>{strings.webNow}</span>
    {#if shift && nowMs >= getShiftStartAtMs(shift)}
      <button onclick={() => setMode("focus")}><svg viewBox="0 0 24 24"><path d="M9 3H3v6m12-6h6v6M9 21H3v-6m12 6h6v-6"/><circle cx="12" cy="12" r="2"/></svg>{strings.webFocus}<kbd>F</kbd></button>
      {#if mini?.enabled}
        <button onclick={mini.toggle} disabled={mini.pending} aria-pressed={mini.active} aria-keyshortcuts="M"><svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="3"/><rect x="11" y="10" width="8" height="6" rx="1" fill="currentColor"/></svg>{mini.active ? strings.hideMiniTimer : strings.trayMiniTimer}<kbd>M</kbd></button>
      {/if}
    {/if}
    <a href="./settings/"><svg viewBox="0 0 24 24"><path d="M3 7h9m6 0h3M3 17h3m6 0h9"/><circle cx="15" cy="7" r="3"/><circle cx="9" cy="17" r="3"/></svg>{strings.settings}</a>
  </nav>
  <section class="week">
    {#if view}
      <details>
        <summary>{strings.summaryThisWeek}</summary>
        <p>{periodRow(lang, view.week, hideEarnings)}</p>
        <h2>{strings.summaryThisYear}</h2>
        <p>{periodRow(lang, view.year, hideEarnings)}</p>
        <small>{strings.summaryEstimateNote}</small>
      </details>
    {:else}
      <h2>{strings.summaryThisWeek}</h2>
    {/if}
    <WeekStrip {lang} anchor={shift ? getShiftStartAtMs(shift) : nowMs} {workdays} {fill} working={!!shift} />
  </section>
</aside>
{#if shift}
  <section class="timeline" aria-label={strings.widgetStyleTimelineName}>
    <h2>{strings.widgetStyleTimelineName}</h2>
    <TimelineRows {shift} {strings} at={preview?.at ?? nowMs} />
  </section>
{/if}

<style>
  aside, .timeline {
    position: absolute;
    z-index: 5;
    background: color-mix(in srgb, var(--ground) 77%, transparent);
    border: 1px solid color-mix(in srgb, var(--ink) 11%, transparent);
    border-radius: 22px;
    box-shadow: 0 4px 20px #34182808;
    backdrop-filter: blur(18px);
  }
  aside {
    inset-block: 12px;
    inset-inline-start: 12px;
    width: var(--side);
    padding: 22px 12px 18px;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
  }
  .brand { display: flex; align-items: center; gap: 8px; padding-inline: 10px; font-weight: 800; font-size: 1.3rem; letter-spacing: -.04em; }
  nav { display: grid; gap: 4px; margin: 30px 0; }
  nav > * {
    display: flex;
    align-items: center;
    gap: 11px;
    min-height: 44px;
    padding: 8px 13px;
    font: inherit;
    font-size: .9375rem;
    font-weight: 550;
    border-radius: 13px;
    text-decoration: none;
    text-align: start;
    border: 0;
    color: inherit;
    background: transparent;
    cursor: pointer;
    transition: background-color .18s, scale .18s;
  }
  nav > :is(button, a):hover { background: color-mix(in srgb, var(--ink) 8%, transparent); }
  nav > :active { scale: .98; }
  nav > span { background: var(--ink); color: var(--ground); cursor: default; }
  svg { width: 19px; flex: none; stroke-width: 1.9; stroke: currentColor; fill: none; stroke-linecap: round; stroke-linejoin: round; }
  kbd { margin-inline-start: auto; font: inherit; font-size: .8em; opacity: .68; }
  .week { margin-top: auto; padding: 8px; }
  h2 { margin: 0 0 12px; font-size: .85rem; font-weight: 650; }
  summary { cursor: pointer; font-size: .85rem; font-weight: 650; padding-block: 12px; }
  details { font-size: .8rem; }
  details[open] { padding-bottom: 16px; }
  details p { font-variant-numeric: tabular-nums; margin: 0 0 12px; }
  small { font-size: .78rem; font-weight: 500; }
  .timeline {
    inset-inline-end: var(--inset);
    width: min(29vw, 480px);
    top: 41%;
    padding: 22px 24px 10px;
    pointer-events: none;
    transition: opacity .16s;
  }
  @media (prefers-reduced-motion: no-preference) {
    :global(.entering) :is(aside, .timeline) { animation: arrive .24s ease-out backwards; }
    @keyframes arrive { from { opacity: 0; translate: 0 5px; } }
  }
  .timeline h2 { margin: 0 0 8px; }
  :global(.previewing) .timeline { opacity: .25; }
  @media (max-height: 630px) { .timeline { padding: 14px 16px 4px; top: 35%; } }
  @media (max-height: 455px) { .timeline, .week { display: none; } nav { margin: 12px 0; } }
</style>
