<script lang="ts">
  /**
   * What rides the water's level, as on iPhone:
   * - the swell: one sine 1.5 px high, a crest every ~239 px, travelling a
   *   wavelength every 4 s; in the shift's last minute it builds to 1.6×.
   *   It runs only while the day is rising and the water has landed.
   * - the "time · percent" tag, centred on the line at the trailing edge;
   * - in overtime, the cream tag riding the plum's edge.
   * Each layer follows `--line` / `--over` with the page's level motion, so
   * it moves with the water on the same curve. Still under reduced motion
   * and while the tab is hidden.
   */
  let {
    moving,
    final = false,
    paused = false,
    tag = null,
    overflowTag = null,
    landed = false,
    onStats,
  }: {
    moving: boolean;
    final?: boolean;
    paused?: boolean;
    tag?: string[] | null;
    overflowTag?: string[] | null;
    landed?: boolean;
    onStats?: () => void;
  } = $props();

  const AMPLITUDE = 1.5;
  const RADIUS = 38; // px per radian: wavelength 2π·38 ≈ 238.8 px
  const WAVELENGTH = 2 * Math.PI * RADIUS;
  const PERIOD = 4;

  // Wide enough for any window, plus the wavelength it travels.
  const width = 3840;
  // Every surface keeps one phase, taken from the clock rather than page load.
  const phase = (Date.now() / 1000) % PERIOD;

  const points = Array.from({ length: width / 4 + 1 }, (_, i) => `L${i * 4} ${(6 - AMPLITUDE * Math.sin((i * 4) / RADIUS)).toFixed(2)}`);
  const path = `M0 12${points.join("")}L${width} 12Z`;
</script>

<div class="layer under" aria-hidden="true">
  <div class="stripe" class:paused></div>
  {#if moving}
    <div class="swell" class:final style:--wavelength={`${WAVELENGTH}px`} style:animation-delay={`-${phase.toFixed(3)}s`}>
      <svg {width} height="12" viewBox={`0 0 ${width} 12`}><path d={path} /></svg>
    </div>
  {/if}
</div>

{#each [tag, overflowTag] as label, i}
  <div class="layer" class:over={i === 0} class:edge={i === 1} aria-hidden={!onStats || !landed}>
    {#if label}
      {#if onStats}
        <button class="tag" class:shown={landed} class:cream={i === 1} aria-haspopup="dialog" onclick={onStats} type="button" disabled={!landed}>
          <span>{label[0]}</span><span>{label[1]}</span>
        </button>
      {:else}
        <span class="tag" class:cream={i === 1} class:shown={landed}><span>{label[0]}</span><span>{label[1]}</span></span>
      {/if}
    {/if}
  </div>
{/each}

<style>
  .layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
    transform: translateY(var(--line));
    transition: transform var(--fill-motion);
  }

  .under {
    z-index: 0;
  }

  .over {
    z-index: 4;
  }

  .edge {
    z-index: 4;
    transform: translateY(var(--over));
    transition: transform var(--over-motion);
  }

  .swell {
    position: absolute;
    left: 0;
    top: -6px;
    height: 12px;
    transform-origin: 0 6px;
    transition: scale 1s linear;
    animation: travel 4s linear infinite;
  }

  /* The last minute: the swell builds to 1.6× (iOS fillFinalSwell). */
  .swell.final {
    scale: 1 1.6;
    transition-duration: 60s;
  }

  svg {
    display: block;
    fill: var(--water);
  }

  @keyframes travel {
    to {
      transform: translateX(calc(-1 * var(--wavelength)));
    }
  }

  /* Marks arrive once the water lands: 0.28 s, the tag a beat later. */
  .tag {
    position: absolute;
    top: 0;
    opacity: 0;
    transition: opacity 0.28s cubic-bezier(0.23, 1, 0.32, 1);
  }

  .shown {
    opacity: 1;
  }

  .tag.shown {
    transition-delay: 0.04s;
  }

  .stripe {
    position: absolute;
    inset: -22px 0 auto;
    height: 22px;
    background: repeating-linear-gradient(120deg, var(--water) 0 4px, transparent 4px 11px);
    opacity: 0;
    transform: translateY(-6px);
    transition: transform .1s, opacity .1s;
  }
  .stripe.paused {
    opacity: .52;
    transform: none;
    transition-duration: .18s;
  }

  .tag {
    inset-inline-end: var(--inset);
    display: inline-flex;
    align-items: center;
    height: 30px;
    margin-top: -15px;
    padding: 0 12px;
    border-radius: 15px;
    background: var(--ink);
    color: var(--ground);
    font-size: 0.8125rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    gap: 8px;
  }

  button.tag { font-family: inherit; border: 0; pointer-events: auto; cursor: pointer; }
  button.tag::before { content: ""; position: absolute; inset: -7px 0; }
  button.tag:active { scale: .97; }
  .tag.cream {
    background: var(--cream);
    color: var(--overflow);
  }

  :global(html.hidden-tab) .swell {
    animation-play-state: paused;
  }

  @media (prefers-reduced-motion: reduce) {
    .swell {
      display: none;
    }

    /* The level lands at once: the global 0.16 s is for fades, not rises. */
    .layer {
      transition-property: none !important;
    }

    .stripe { transform: none; }
  }
</style>
