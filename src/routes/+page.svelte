<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { pickLocale } from "$lib/locale";

  // In production the Worker answers "/" with a redirect before this page is
  // served. This page only covers local previews without the Worker.
  onMount(() => {
    const lang = pickLocale(navigator.languages.join(","));
    goto(`/${lang}/${location.search}`, { replaceState: true });
  });
</script>

<svelte:head>
  <title>DoneAt</title>
  <meta name="robots" content="noindex" />
</svelte:head>
