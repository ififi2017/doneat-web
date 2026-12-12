<script lang="ts">
  /** Monday-first weekday pills; values use JavaScript's 0 = Sunday. */
  let {
    days = $bindable([]),
    label,
    lang,
  }: { days?: number[]; label: string; lang: string } = $props();

  const order = [1, 2, 3, 4, 5, 6, 0];
  // 2024-01-07 was a Sunday, so day n is the (7 + n)th.
  const names = $derived(
    order.map((day) => ({
      day,
      short: new Intl.DateTimeFormat(lang, { weekday: "narrow" }).format(new Date(2024, 0, 7 + day)),
      long: new Intl.DateTimeFormat(lang, { weekday: "long" }).format(new Date(2024, 0, 7 + day)),
    })),
  );

  function toggle(day: number) {
    days = days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b);
  }
</script>

<fieldset>
  <legend>{label}</legend>
  <div class="pills">
    {#each names as { day, short, long } (day)}
      <button
        type="button"
        class:on={days.includes(day)}
        aria-pressed={days.includes(day)}
        aria-label={long}
        onclick={() => toggle(day)}>{short}</button
      >
    {/each}
  </div>
</fieldset>

<style>
  fieldset {
    border: 0;
    margin: 0;
    padding: var(--space-3) 0;
    min-width: 0;
  }

  /* Floated, so the legend sits in the card's flow rather than on its edge. */
  legend {
    float: inline-start;
    width: 100%;
    padding: 0;
    margin-bottom: 12px;
  }


  .pills {
    display: flex;
    clear: both;
    gap: 6px;
  }

  /* iOS day capsules: an ink outline; a workday is filled with ink. */
  button {
    flex: 1;
    min-width: 0;
    min-height: 44px;
    border-radius: 14px;
    border: 2px solid var(--ink);
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color 0.18s ease,
      color 0.18s ease,
      scale 0.22s cubic-bezier(.2,1.6,.35,1);
  }

  button:active {
    scale: 0.92;
  }

  button.on {
    background: var(--ink);
    color: var(--ground);
    font-weight: 700;
  }

  button:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }
</style>
