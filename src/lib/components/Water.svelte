<script lang="ts">
  /**
   * The full-page water level. `level` is 0–1. Only transform moves: the
   * layer is the full viewport tall and slides up, so a once-per-second
   * level change never relayouts. The wave drifts with a CSS animation that
   * pauses while the tab is hidden and is still under reduced motion.
   */
  let { level }: { level: number } = $props();
  const clamped = $derived(Math.min(1, Math.max(0, level)));
</script>

<div class="water" aria-hidden="true" style:transform={`translateY(${(1 - clamped) * 100}%)`}>
  <svg class="wave" viewBox="0 0 2880 24" preserveAspectRatio="none">
    <path d="M0 12 C120 0 240 0 360 12 S600 24 720 12 S960 0 1080 12 S1320 24 1440 12 S1680 0 1800 12 S2040 24 2160 12 S2400 0 2520 12 S2760 24 2880 12 V24 H0Z" />
  </svg>
</div>

<style>
  .water {
    position: fixed;
    inset: 0;
    background: var(--water);
    transition: transform 900ms cubic-bezier(0.2, 0, 0, 1);
    will-change: transform;
    pointer-events: none;
    z-index: 0;
  }

  .wave {
    position: absolute;
    left: 0;
    top: -23px;
    width: 200%;
    height: 24px;
    fill: var(--water);
    animation: drift 9s linear infinite;
  }

  :global(html.hidden-tab) .wave {
    animation-play-state: paused;
  }

  @keyframes drift {
    to {
      transform: translateX(-50%);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .water {
      transition: none;
    }
    .wave {
      animation: none;
    }
  }
</style>
