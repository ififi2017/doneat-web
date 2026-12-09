<script lang="ts">
  /**
   * The full-page water. `level` (0–1) fills from the bottom; `overflow`
   * (0–1) is overtime pouring in from the top. Only transform moves: each
   * layer is the full viewport tall and slides, so the once-a-second change
   * never relayouts. The waves drift with a CSS animation that pauses while
   * the tab is hidden and is still under reduced motion.
   */
  let { level, overflow = 0 }: { level: number; overflow?: number } = $props();
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const fill = $derived(clamp(level));
  const top = $derived(clamp(overflow));
  const path =
    "M0 12 C120 0 240 0 360 12 S600 24 720 12 S960 0 1080 12 S1320 24 1440 12 S1680 0 1800 12 S2040 24 2160 12 S2400 0 2520 12 S2760 24 2880 12 V24 H0Z";
</script>

<div class="layer water" aria-hidden="true" style:transform={`translateY(${(1 - fill) * 100}%)`}>
  <svg class="wave" viewBox="0 0 2880 24" preserveAspectRatio="none"><path d={path} /></svg>
</div>
<div class="layer overflow" aria-hidden="true" style:transform={top > 0 ? `translateY(${-(1 - top) * 100}%)` : "translateY(calc(-100% - 24px))"}>
  <svg class="wave" viewBox="0 0 2880 24" preserveAspectRatio="none"><path d={path} /></svg>
</div>

<style>
  .layer {
    position: fixed;
    inset: 0;
    transition: transform 900ms cubic-bezier(0.2, 0, 0, 1);
    will-change: transform;
    pointer-events: none;
    z-index: 0;
  }

  .water {
    background: var(--water);
    --wave: var(--water);
  }

  .overflow {
    background: var(--overflow);
    --wave: var(--overflow);
  }

  .wave {
    position: absolute;
    left: 0;
    top: -23px;
    width: 200%;
    height: 24px;
    fill: var(--wave);
    animation: drift 9s linear infinite;
  }

  /* The overtime's edge hangs below it, upside down. */
  .overflow .wave {
    top: auto;
    bottom: -23px;
    transform: scaleY(-1);
    animation-name: drift-flipped;
    animation-duration: 11s;
  }

  :global(html.hidden-tab) .wave {
    animation-play-state: paused;
  }

  @keyframes drift {
    to {
      transform: translateX(-50%);
    }
  }

  @keyframes drift-flipped {
    from {
      transform: scaleY(-1);
    }
    to {
      transform: scaleY(-1) translateX(-50%);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .layer {
      transition: none;
    }
    .wave {
      animation: none;
    }
  }
</style>
