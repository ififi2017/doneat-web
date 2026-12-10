<script lang="ts">
  /**
   * What rides the water's level, as on iPhone:
   * - the swell: one sine 1.5 px high, a crest every ~239 px, travelling a
   *   wavelength every 4 s; in the shift's last minute it builds to 1.6×.
   *   It runs only while the day is rising and the water has landed.
   * - the ball (22 px, orange with an ink ring) bobbing on the line;
   * - the "time · percent" tag, centred on the line at the trailing edge;
   * - in overtime, the cream tag riding the plum's edge.
   * Each layer follows `--line` / `--over` with the page's level motion, so
   * it moves with the water on the same curve. Still under reduced motion
   * and while the tab is hidden.
   */
  let {
    moving,
    final = false,
    ball = false,
    ballX = 20,
    tag = null,
    overflowTag = null,
    landed = false,
  }: {
    moving: boolean;
    final?: boolean;
    ball?: boolean;
    ballX?: number;
    tag?: string[] | null;
    overflowTag?: string[] | null;
    landed?: boolean;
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
  /** The ball sits on the sine where it is. */
  const ballPhase = $derived(-(phase + (PERIOD * (ballX + 11)) / WAVELENGTH) % PERIOD);
</script>

<div class="layer under" aria-hidden="true">
  {#if moving}
    <div class="swell" class:final style:--wavelength={`${WAVELENGTH}px`} style:animation-delay={`-${phase.toFixed(3)}s`}>
      <svg {width} height="12" viewBox={`0 0 ${width} 12`}><path d={path} /></svg>
    </div>
  {/if}
</div>

<div class="layer over" aria-hidden="true">
  {#if ball}
    <span class="ball" class:shown={landed} class:bob={moving} style:inset-inline-start={`${ballX}px`} style:animation-delay={`${ballPhase.toFixed(3)}s`}></span>
  {/if}
  {#if tag}<span class="tag" class:shown={landed}><span>{tag[0]}</span><span>{tag[1]}</span></span>{/if}
</div>

<div class="layer edge" aria-hidden="true">
  {#if overflowTag}<span class="tag cream" class:shown={landed}><span>{overflowTag[0]}</span><span>{overflowTag[1]}</span></span>{/if}
</div>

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
  .ball,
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

  .ball {
    width: 22px;
    height: 22px;
    margin-top: -11px;
    border: 3px solid var(--ink);
    border-radius: 50%;
    background: var(--water);
    box-sizing: border-box;
  }

  .ball.bob {
    animation: bob 4s ease-in-out infinite;
  }

  /* One period of the swell, sampled: the ball rides the same sine. */
  @keyframes bob {
    0%,
    100% {
      translate: 0 0;
    }
    25% {
      translate: 0 -1.5px;
    }
    75% {
      translate: 0 1.5px;
    }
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

  .tag.cream {
    background: var(--cream);
    color: var(--overflow);
  }

  :global(html.hidden-tab) .swell,
  :global(html.hidden-tab) .ball {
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

    .ball {
      animation: none;
    }
  }
</style>
