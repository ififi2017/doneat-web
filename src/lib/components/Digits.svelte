<script lang="ts">
  import { fly } from "svelte/transition";

  /**
   * Wide digits that roll one character at a time when they change. Under
   * reduced motion they simply switch.
   */
  let { text, still = false }: { text: string; still?: boolean } = $props();

  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const chars = $derived([...text]);
  const roll = (node: Element) => (still || reduce ? { duration: 0 } : fly(node, { y: "-0.35em", duration: 260, opacity: 0 }));
</script>

<span class="digits" dir="ltr">
  <span class="sr">{text}</span>
  {#each chars as ch, i (i)}
    <span class="cell" aria-hidden="true">
      {#key ch}
        <span class="ch" in:roll>{ch}</span>
      {/key}
    </span>
  {/each}
</span>

<style>
  .digits {
    display: inline-flex;
    font-family: var(--font-digits);
    font-variant-numeric: tabular-nums;
    line-height: 1;
    white-space: nowrap;
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .cell {
    display: inline-grid;
    overflow: hidden;
  }

  .ch {
    grid-area: 1 / 1;
  }
</style>
