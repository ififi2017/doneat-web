<!--
  The DoneAt mark: an orange ring open at the lower right, the hands in the
  current ink, the dot in the gap. On a new full day the hands spin twice
  (1.8 s, ease-out), ending where they began.

  On the water the mark takes the water's colours, never orange on orange:
  ring and hands in the ink on water, the dot cream (on orange) or orange
  (on overtime), each dot outlined in the ring's colour so it keeps 3:1
  against the water. The Now page's layered copies set those colours per
  layer (--mark-ring, --mark-dot); where the mark sits over water that is
  not layered, `cut` is how many pixels from its top the water starts, and a
  second, water-coloured mark shows below that line.
-->
<script lang="ts">
  let { cut = null }: { cut?: number | null } = $props();
</script>

{#snippet mark(wet: boolean)}
  <svg class="mark" class:wet viewBox="0 0 28 28" aria-hidden="true" style:clip-path={wet ? `inset(${cut}px 0 0 0)` : undefined}>
    <circle class="ring" cx="13" cy="14" r="10" transform="rotate(85 13 14)" />
    <path class="hands" d="M13 14V7.6M13 14l-3.6 4.2" />
    <circle class="dot" cx="20.3" cy="21.3" r="2.6" />
  </svg>
{/snippet}

{#if cut === null}
  {@render mark(false)}
{:else}
  <span class="split">{@render mark(false)}{@render mark(true)}</span>
{/if}

<style>
  .mark {
    flex: none;
    width: 28px;
    height: 28px;
    overflow: visible;
  }

  .split {
    position: relative;
    display: inline-flex;
    flex: none;
  }

  .wet {
    position: absolute;
    inset: 0;
    color: var(--ink-on-water);
    --mark-ring: var(--ink-on-water);
    --mark-dot: var(--cream);
  }

  .ring {
    fill: none;
    stroke: var(--mark-ring, var(--orange));
    stroke-width: 3.4;
    stroke-dasharray: 48.8 14;
    stroke-linecap: round;
  }

  .dot {
    fill: var(--mark-dot, var(--orange));
    stroke: var(--mark-ring, var(--orange));
    stroke-width: 1.4;
  }

  .hands {
    fill: none;
    stroke: currentColor;
    stroke-width: 2.6;
    stroke-linecap: round;
    stroke-linejoin: round;
    transform-origin: 13px 14px;
  }

  :global(.spin-hands) .hands {
    animation: spin 1.8s cubic-bezier(0, 0, 0.58, 1) both;
  }

  @keyframes spin {
    from {
      transform: rotate(-720deg);
    }
  }
</style>
