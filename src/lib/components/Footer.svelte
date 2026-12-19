<script lang="ts">
  import { onMount } from "svelte";
  import type { Strings } from "$lib/i18n";
  import { aboutUrl, appStoreUrl, classicUrl, privacyUrl } from "$lib/site-links";
  import { track } from "$lib/track";

  /**
   * The page foot: the classic site, About and Privacy, always; and, where
   * `promo` is set, one line on what the iPhone app adds. That line never
   * shows during a countdown or in the installed app, and once closed it
   * stays closed (remembered in this browser only).
   */
  let { strings, lang, promo = false }: { strings: Strings; lang: string; promo?: boolean } = $props();

  const DISMISSED = "doneatAppLineDismissed";
  let showPromo = $state(false);

  onMount(() => {
    if (!promo) return;
    const installed = matchMedia("(display-mode: standalone)").matches;
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(DISMISSED) === "1";
    } catch {
      // Storage blocked: show it; closing still hides it for this visit.
    }
    showPromo = !installed && !dismissed;
  });

  function dismiss() {
    showPromo = false;
    try {
      localStorage.setItem(DISMISSED, "1");
    } catch {
      // Nothing to remember it in; it stays hidden for this visit.
    }
  }
</script>

<footer>
  {#if showPromo}
    <p class="app">
      <span>
        {strings.webAppLine}
        <a href={appStoreUrl("web4")} target="_blank" rel="noopener" onclick={() => track("app_line_open")}>{strings.webAppLineLink}</a>
      </span>
      <button type="button" aria-label={strings.close} onclick={dismiss}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"
          ><path d="M18 6 6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg
        >
      </button>
    </p>
  {/if}
  <nav aria-label="DoneAt">
    <a href={classicUrl(lang)} class="classic" onclick={() => track("classic_open")}>{strings.webClassic}<span aria-hidden="true"> ↗</span></a>
    <span aria-hidden="true">·</span>
    <a href={aboutUrl(lang)}>{strings.aboutSection}</a>
    <span aria-hidden="true">·</span>
    <a href={privacyUrl(lang)}>{strings.privacyPolicy}</a>
    <!-- fi_niaR Studio mark, as on Classic, finiar.app and the studio's product sites. -->
    <a class="studio" href="https://finiar.app" target="_blank" rel="noopener" dir="ltr" aria-label="fi_niaR Studio"
      ><span class="accent" aria-hidden="true">&gt;</span>fi_niaR Studio<span class="cursor" aria-hidden="true"></span></a
    >
  </nav>
</footer>

<style>
  footer {
    padding-top: var(--space-3);
    border-top: 1px solid var(--divider);
    font-size: 0.8125rem;
    color: var(--muted);
  }

  .app {
    display: flex;
    align-items: flex-start;
    gap: var(--space-2);
    margin: 0 0 var(--space-3);
    line-height: 1.5;
    color: var(--ink);
  }

  .app span {
    flex: 1;
  }

  .app a {
    color: inherit;
    font-weight: 600;
    white-space: nowrap;
  }

  .app button {
    flex-shrink: 0;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    margin: -6px -8px 0 0;
    border: 0;
    border-radius: 999px;
    background: none;
    color: var(--muted);
    cursor: pointer;
  }

  nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 var(--space-2);
  }

  nav a {
    display: inline-flex;
    align-items: center;
    min-height: 32px;
    color: inherit;
    text-decoration: none;
  }

  nav a:hover {
    text-decoration: underline;
  }

  .classic {
    color: var(--ink);
    font-weight: 600;
  }

  a:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--water);
    outline-offset: 2px;
    border-radius: 4px;
  }

  .studio {
    display: inline-flex;
    align-items: center;
    margin-inline-start: auto;
    font-family: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
    font-weight: 700;
    letter-spacing: -0.01em;
    white-space: nowrap;
    text-decoration: none;
  }

  .studio .accent {
    margin-right: 0.4em;
    color: var(--studio-accent);
  }

  /* The blinking cursor, on Classic's 1.1 s step. */
  .studio .cursor {
    display: inline-block;
    width: 0.55em;
    height: 0.95em;
    margin-left: 0.15em;
    background: var(--studio-accent);
    opacity: 0.85;
    animation: studio-blink 1.1s step-end infinite;
  }

  @keyframes studio-blink {
    0%,
    49% {
      opacity: 0.85;
    }
    50%,
    100% {
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .studio .cursor {
      animation: none;
    }
  }

  :global(html.hidden-tab) .studio .cursor {
    animation-play-state: paused;
  }
</style>
