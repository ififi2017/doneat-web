<script lang="ts">
  import { onMount } from "svelte";
  import Footer from "$lib/components/Footer.svelte";
  import SettingsForm from "$lib/components/SettingsForm.svelte";
  import SettingsMore from "$lib/components/SettingsMore.svelte";
  import { settings } from "$lib/settings.svelte";

  let { data } = $props();

  onMount(() => settings.load());
</script>

<svelte:head>
  <title>{data.strings.settings} · DoneAt</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<main>
  <header>
    <a class="back" href="../" aria-label={data.strings.return} title={data.strings.return}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
    </a>
    <h1>{data.strings.settings}</h1>
    <span></span>
  </header>
  {#if settings.loaded}
    <SettingsForm strings={data.strings} lang={data.lang} mode="full" />
    <SettingsMore strings={data.strings} lang={data.lang} />
  {/if}
  <p class="note">{data.strings.storedLocally}</p>
  <div class="foot"><Footer strings={data.strings} lang={data.lang} /></div>
</main>

<style>
  main {
    max-width: 560px;
    margin: 0 auto;
    padding: max(env(safe-area-inset-top), 8px) 20px max(env(safe-area-inset-bottom), 20px);
  }

  /* iOS navigation row: a round back button, the title centred. */
  header {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    min-height: 52px;
    margin-bottom: 18px;
  }

  .back {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 1px solid color-mix(in srgb, var(--ink) 14%, transparent);
    border-radius: 50%;
    background: var(--card);
    color: inherit;
    transition: scale 0.14s ease-out;
  }

  .back:active {
    scale: 0.97;
  }

  .back:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }

  .back svg {
    width: 20px;
    height: 20px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  :global([dir="rtl"]) .back svg {
    transform: scaleX(-1);
  }

  h1 {
    margin: 0;
    font-size: 1.0625rem;
    font-weight: 600;
  }

  .foot {
    margin-top: 22px;
  }

  .note {
    margin: 22px 0 0;
    text-align: center;
    font-size: 0.8125rem;
    color: var(--muted);
  }
</style>
