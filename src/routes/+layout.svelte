<script lang="ts">
  import { onNavigate } from "$app/navigation";
  import { tick } from "svelte";
  import { prefersReducedMotion } from "$lib/motion";
  import "../styles/tokens.css";
  import "../styles/base.css";

  let { children } = $props();
  let current: ViewTransition | undefined;

  onNavigate(({ from, to, complete }) => {
    const a = from?.route.id;
    const b = to?.route.id;
    if (!a || !b || prefersReducedMotion()) return;
    const entering = b === a + "/settings";
    if (!entering && a !== b + "/settings") return;

    const root = document.documentElement;
    if (!document.startViewTransition) {
      return () => {
        const side = (entering ? 1 : -1) * (root.dir === "rtl" ? -1 : 1);
        document.querySelector(".screen, main")?.animate(
          [{ opacity: .2, transform: "translateX(" + side * 26 + "px)" }, { opacity: 1, transform: "none" }],
          { duration: 240, easing: "cubic-bezier(.22,.8,.25,1)" },
        );
      };
    }

    // Let Kit swap routes only after the old page has been captured.
    return new Promise<void>((resume) => {
      root.dataset.settingsMotion = entering ? "in" : "out";
      const transition = document.startViewTransition(async () => {
        resume();
        await complete;
        await tick();
      });
      current = transition;
      const clean = () => {
        resume();
        if (transition === current) {
          delete root.dataset.settingsMotion;
          current = undefined;
        }
      };
      transition.finished.then(clean, clean);
    });
  });
</script>

{@render children()}

<style>
  @media (prefers-reduced-motion: no-preference) {
    :global(html[data-settings-motion]) { --push: min(7vw, 56px); }
    :global(html[data-settings-motion="out"]), :global(html[dir="rtl"][data-settings-motion="in"]) {
      --push: max(-7vw, -56px);
    }
    :global(html[dir="rtl"][data-settings-motion="out"]) { --push: min(7vw, 56px); }
    :global(html[data-settings-motion]::view-transition-old(root)) {
      animation: leave .23s cubic-bezier(.35,0,.38,1) both;
      mix-blend-mode: normal;
    }
    :global(html[data-settings-motion]::view-transition-new(root)) {
      animation: arrive .29s cubic-bezier(.22,.78,.22,1) both;
      mix-blend-mode: normal;
    }
    @keyframes leave {
      to { opacity: 0; transform: translateX(calc(-.58 * var(--push))) scale(.987); }
    }
    @keyframes arrive {
      from { opacity: 0; transform: translateX(var(--push)); }
    }
  }
</style>
