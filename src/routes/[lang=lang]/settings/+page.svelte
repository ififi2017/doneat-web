<script lang="ts">
  import { onMount } from "svelte";
  import Footer from "$lib/components/Footer.svelte";
  import SettingsForm from "$lib/components/SettingsForm.svelte";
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
    <a href="../">‹ {data.strings.return}</a>
    <h1>{data.strings.settings}</h1>
    <span></span>
  </header>
  {#if settings.loaded}
    <SettingsForm strings={data.strings} lang={data.lang} mode="full" />
  {/if}
  <p class="note">{data.strings.storedLocally}</p>
  <div class="foot"><Footer strings={data.strings} lang={data.lang} /></div>
</main>

<style>
  main {
    max-width: 34rem;
    margin: 0 auto;
    padding: max(env(safe-area-inset-top), var(--space-5)) var(--space-5) var(--space-5);
  }

  header {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    margin-bottom: var(--space-5);
  }

  header a {
    color: inherit;
    text-decoration: none;
    font-weight: 600;
    min-height: 44px;
    display: inline-flex;
    align-items: center;
  }

  h1 {
    margin: 0;
    font-size: 1rem;
  }

  .foot {
    margin-top: var(--space-5);
  }

  .note {
    margin: var(--space-5) 0 0;
    text-align: center;
    font-size: 0.8125rem;
    color: var(--muted);
  }
</style>
