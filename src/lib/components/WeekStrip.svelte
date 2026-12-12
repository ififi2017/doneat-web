<script lang="ts">
  let { lang, anchor, workdays, fill, working }: {
    lang: string;
    anchor: number;
    workdays: number[];
    fill: number;
    working: boolean;
  } = $props();

  const days = [1, 2, 3, 4, 5, 6, 0];
  const dayName = $derived(new Intl.DateTimeFormat(lang, { weekday: "narrow" }));
  const current = $derived(days.indexOf(new Date(anchor).getDay()));
</script>

<div class="days">
  {#each days as day, i}
    {@const work = workdays.includes(day) || (i === current && working)}
    <div class:today={current === i} aria-current={current === i ? "date" : undefined}>
      <div class="block" class:off={!work}>
        {#if work}<i style:height={(i < current ? 100 : i === current ? 100 * fill : 0) + "%"}></i>{/if}
      </div>
      {dayName.format(new Date(2024, 0, 7 + day))}
    </div>
  {/each}
</div>

<style>
  .days { display: grid; grid-template-columns: repeat(7,minmax(0, 1fr)); gap: var(--bar-gap, 5px); text-align: center; font-size: .75rem; }
  .today { font-weight: 800; }
  .block { height: var(--bar-height, 32px); border-radius: 6px; overflow: hidden; margin-bottom: 6px; background: color-mix(in srgb, var(--ink) 11%, transparent); display: flex; align-items: end; }
  .today .block { outline: 2px solid var(--ink); }
  .off { background: repeating-linear-gradient(125deg, transparent 0 4px, var(--divider) 4px 5px); }
  i { width: 100%; background: var(--water); }

</style>
