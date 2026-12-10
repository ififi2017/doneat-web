<script lang="ts">
  /**
   * Wide tabular digits. When the text changes, only the characters that
   * changed roll: counting down, the new one drops in from above while the
   * old one leaves through the bottom (0.32 s on (0.23, 1, 0.32, 1), iOS
   * heroDigitRoll); counting up, the other way. Slots are numbered from the
   * right, so gaining or losing a leading digit leaves the minutes and
   * seconds alone. Each slot clips to its own box. `still` (the water's
   * copies) and reduced motion switch characters in place.
   *
   * Web Animations rather than Svelte transitions: same motion, and the
   * first load doesn't carry the transition runtime.
   */
  let { text, still = false, up = false }: { text: string; still?: boolean; up?: boolean } = $props();

  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const slots = $derived([...text].map((ch, i, all) => ({ key: all.length - 1 - i, ch })));
  const ROLL: KeyframeAnimationOptions = { duration: 320, easing: "cubic-bezier(0.23, 1, 0.32, 1)" };

  function roll(cell: HTMLElement, ch: string) {
    let last = ch;
    return {
      update(next: string) {
        const previous = last;
        last = next;
        const current = cell.firstElementChild as HTMLElement | null;
        if (next === previous || still || reduce || !current) return;
        const shift = up ? -100 : 100;
        const ghost = current.cloneNode() as HTMLElement;
        ghost.textContent = previous;
        cell.append(ghost);
        current.animate([{ transform: `translateY(${-shift}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], ROLL);
        ghost.animate([{ transform: "none", opacity: 1 }, { transform: `translateY(${shift}%)`, opacity: 0 }], ROLL).onfinish =
          () => ghost.remove();
      },
    };
  }
</script>

<span class="digits" dir="ltr">
  <span class="sr">{text}</span>
  {#each slots as slot (slot.key)}
    <span class="cell" aria-hidden="true" use:roll={slot.ch}><span class="ch">{slot.ch}</span></span>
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

  /* Each slot hugs the figures' height, so a roll clips close to the glyph. */
  .cell {
    display: inline-grid;
    overflow: hidden;
    line-height: 0.86;
    padding-block: 0.04em;
  }

  .ch {
    grid-area: 1 / 1;
  }
</style>
