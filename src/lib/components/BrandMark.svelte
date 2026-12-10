<!--
  The DoneAt mark: an orange ring open at the lower right, the hands in the
  current ink, the dot in the gap. On a new full day the hands spin twice
  (1.8 s, ease-out), ending where they began.
-->
<svg class="mark" viewBox="0 0 28 28" aria-hidden="true">
  <circle class="ring" cx="13" cy="14" r="10" transform="rotate(85 13 14)" />
  <path class="hands" d="M13 14V7.6M13 14l-3.6 4.2" />
  <circle class="dot" cx="20.3" cy="21.3" r="2.6" />
</svg>

<style>
  .mark {
    flex: none;
    width: 28px;
    height: 28px;
    overflow: visible;
  }

  .ring {
    fill: none;
    stroke: var(--orange);
    stroke-width: 3.4;
    stroke-dasharray: 48.8 14;
    stroke-linecap: round;
  }

  .dot {
    fill: var(--mark-dot, var(--orange));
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
