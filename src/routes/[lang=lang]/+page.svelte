<script lang="ts">
  let { data } = $props();
</script>

<svelte:head>
  <title>DoneAt · {data.strings.tagline}</title>
  <meta name="description" content={data.strings.tagline} />
</svelte:head>

<main class="now">
  <header class="title">
    <h1 class="brand">DoneAt</h1>
    <p class="line">{data.strings.tagline}</p>
  </header>
  <p class="digits" aria-hidden="true">9:00</p>
</main>

<style>
  .now {
    min-height: 100dvh;
    display: grid;
    grid-template-rows: auto 1fr;
    padding: max(env(safe-area-inset-top), var(--space-5)) var(--space-5) var(--space-5);
  }

  .title {
    min-width: 0;
  }

  .brand,
  .line {
    margin: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .brand {
    font-size: var(--text-title);
    font-weight: 700;
  }

  .line {
    font-size: var(--text-body);
    opacity: 0.7;
  }

  .digits {
    align-self: center;
    justify-self: center;
    margin: 0;
    font-family: var(--font-digits);
    font-size: clamp(5rem, 28vw, 14rem);
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }
</style>
