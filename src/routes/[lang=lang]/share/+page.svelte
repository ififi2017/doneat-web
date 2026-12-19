<script lang="ts">
  import { onMount } from "svelte";
  import { startSecondTick } from "@/lib/second-tick";
  import { decodeShift, encodeShift, parseShareLanding, parseShareParams, type Shift } from "@/lib/share";
  import { compareShifts, compareTile, formatHm, formatHms, shareEndChoices, type CompareTile } from "@/lib/share-compare";
  import BrandMark from "$lib/components/BrandMark.svelte";
  import Footer from "$lib/components/Footer.svelte";
  import { format, type Strings } from "$lib/i18n";
  import {
    GOOGLE_PLAY_URL,
    appStoreUrl,
    detectDevice,
    groupOrder,
    replyContent,
    replyResultLine,
    resultLine,
    subLine,
    type Device,
  } from "$lib/share/landing";
  import { APPLE_ITUNES_APP } from "$lib/site-links";
  import { track } from "$lib/track";
  import type { TrackedEvent } from "$lib/analytics-events";

  /**
   * The one landing page every share link opens (plan: `/share`, reading
   * `s`, `vs`, `g` and `share-plan`). Classic links reach it too, so it
   * reads them by the same shared rules. The query is read in the browser
   * only: nothing here is sent anywhere or saved, and a time picked to
   * compare never touches the visitor's own settings.
   */
  let { data } = $props();
  const s: Strings = $derived({ ...data.strings, ...data.landingStrings });

  type View =
    | { kind: "share"; theirs: Shift }
    | { kind: "reply"; theirs: Shift; mine: Shift }
    | { kind: "group"; shifts: Shift[] }
    | { kind: "plan" }
    | { kind: "none" };
  const LANDED = {
    share: "share_land",
    reply: "share_reply_land",
    group: "share_group_land",
    plan: "share_plan_land",
  } as const satisfies Record<Exclude<View["kind"], "none">, TrackedEvent>;

  let view = $state<View | null>(null);
  let nowMs = $state(Date.now());
  let device = $state<Device>("desktop");
  let choices = $state<string[]>([]);
  let myStart = $state("09:00");
  let myEnd = $state<string | null>(null);
  let editing = $state(false);
  let ShareSheet = $state<typeof import("$lib/components/ShareSheet.svelte").default | null>(null);
  let replyOpen = $state(false);

  function read(search: string): View {
    const params = parseShareParams(search);
    if (params.from === "share-plan") return { kind: "plan" };
    // Two or more people: `g` lists every shift.
    if (params.group && params.group.length > 1) return { kind: "group", shifts: params.group };
    // A group of one with no `s` is that one person's share.
    if (params.group?.length === 1 && !params.shift && params.from === "share") return { kind: "share", theirs: params.group[0] };
    const landing = parseShareLanding(search);
    if (!landing || landing.source === "share-plan") return { kind: "none" };
    return landing.source === "reply"
      ? { kind: "reply", theirs: landing.shift, mine: landing.vs }
      : { kind: "share", theirs: landing.shift };
  }

  onMount(() => {
    device = detectDevice(navigator.userAgent, navigator.maxTouchPoints);
    view = read(location.search);
    if (view.kind !== "none") track(LANDED[view.kind]);
    if (view.kind === "share") {
      const now = Date.now();
      myStart = view.theirs.start;
      // Fixed on open, so the chips don't move while the countdown runs.
      choices = shareEndChoices(view.theirs, view.theirs.start, now, compareTile(view.theirs, now).phase === "done");
    }
    return startSecondTick(() => (nowMs = Date.now()));
  });

  const theirs = $derived(view && (view.kind === "share" || view.kind === "reply") ? view.theirs : null);
  const theirTile = $derived(theirs ? compareTile(theirs, nowMs) : null);
  const mine = $derived.by<Shift | null>(() => {
    if (view?.kind === "reply") return view.mine;
    return myEnd ? decodeShift(encodeShift({ start: myStart, end: myEnd })) : null;
  });
  const comparison = $derived(theirs && mine ? compareShifts(mine, theirs, nowMs) : null);
  const group = $derived(view?.kind === "group" ? groupOrder(view.shifts, nowMs) : []);

  function tileCaption(tile: CompareTile): string {
    if (tile.phase === "done") return format(s.shareTileTheyAreOff, { time: tile.shift.end });
    if (tile.phase === "before") return format(s.shareTileBefore, { time: tile.shift.start });
    return s.shareTileUntilOff;
  }

  async function openReply() {
    ShareSheet ??= (await import("$lib/components/ShareSheet.svelte")).default;
    replyOpen = true;
    track("share_reply_open");
  }

  const store = $derived.by(() => {
    const campaign = view?.kind === "reply" ? "share-reply" : view?.kind === "plan" ? "share-plan" : view?.kind === "group" ? "share-group" : "share-landing";
    const apple = { href: appStoreUrl(campaign), label: s.shareDownloadAppStore };
    const play = { href: GOOGLE_PLAY_URL, label: s.shareDownloadPlayStore };
    return device === "android" ? [play, apple] : [apple, play];
  });
</script>

<svelte:head>
  <title>DoneAt</title>
  <meta name="robots" content="noindex" />
  <!-- Safari's banner for the iPhone app and its App Clip card, on share links only. -->
  <meta name="apple-itunes-app" content={APPLE_ITUNES_APP} />
</svelte:head>

{#snippet tileBox(label: string, tile: CompareTile, size: "big" | "small")}
  <div
    class="tile {size}"
    style:--h={`${tile.phase === "done" ? 100 : Math.max(0, Math.min(100, tile.progress))}%`}
    role="img"
    aria-label={size === "small"
      ? `${label}. ${formatHm(tile.remainingMs)}. ${format(s.shareCardOffAt, { time: tile.shift.end })}`
      : `${label}. ${tile.phase === "done" ? tileCaption(tile) : `${formatHms(tile.remainingMs)} ${tileCaption(tile)}`}`}
  >
    <span class="label">{label}</span>
    <span class="time" dir="ltr">
      {#if tile.phase === "done" && size === "big"}{s.shareTileFull}{:else if size === "big"}{formatHms(tile.remainingMs)}{:else}{formatHm(tile.remainingMs)}{/if}
    </span>
    <span class="caption">{size === "small" ? format(s.shareCardOffAt, { time: tile.shift.end }) : tileCaption(tile)}</span>
  </div>
{/snippet}

{#snippet download()}
  <section class="download">
    {#if device !== "desktop"}
      <h2>{device === "android" ? s.shareDownloadTitleAndroid : s.shareDownloadTitle}</h2>
    {/if}
    <a class="primary" href={store[0].href} target="_blank" rel="noopener noreferrer" onclick={() => track("share_app_open")}>{store[0].label}</a>
    <a class="quiet" href={store[1].href} target="_blank" rel="noopener noreferrer" onclick={() => track("share_app_open")}>{store[1].label}</a>
  </section>
{/snippet}

<main>
  <header>
    <a class="brand" href="../">
      <BrandMark />
      DoneAt
    </a>
  </header>

  {#if view?.kind === "share" && theirs && theirTile}
    <p class="from">{s.shareLandingFrom}</p>
    {@render tileBox(format(s.shareTileShift, { who: s.shareTheyLabel, start: theirs.start, end: theirs.end }), theirTile, "big")}

    <h1>{theirTile.phase === "done" ? s.shareAskRemaining : s.shareAskEnd}</h1>
    <div class="chips" role="group" aria-label={s.shareChipsLabel}>
      {#each choices as end (end)}
        <button type="button" aria-pressed={myEnd === end} dir="ltr" onclick={() => { if (myEnd === null) track("share_compare"); myEnd = end; }}>{end}</button>
      {/each}
    </div>
    <p class="start">
      {format(s.shareStartLine, { time: myStart })} ·
      <button type="button" class="link" aria-expanded={editing} onclick={() => (editing = !editing)}>{s.shareChangeTime}</button>
    </p>
    {#if editing}
      <div class="times">
        <label>{s.startTime}<input type="time" value={myStart} onchange={(e) => e.currentTarget.value && (myStart = e.currentTarget.value)} /></label>
        <label>{s.endTime}<input type="time" value={myEnd ?? theirs.end} onchange={(e) => e.currentTarget.value && (myEnd = e.currentTarget.value)} /></label>
      </div>
    {/if}

    {#if comparison}
      <section class="result" aria-live="polite">
        <h2>{resultLine(s, comparison)}</h2>
        <p class="sub">{subLine(s, comparison)}</p>
        <div class="pair">
          {@render tileBox(s.shareTheyLabel, comparison.theirs, "small")}
          {@render tileBox(s.shareYouLabel, comparison.mine, "small")}
        </div>
        <button type="button" class="primary" onclick={openReply}>{s.shareReplyButton}</button>
        <a class="quiet" href="../">{s.shareOnlyMine}</a>
      </section>
    {/if}
    {@render download()}
  {:else if view?.kind === "reply" && comparison}
    <p class="from">{s.shareLandingReplyFrom}</p>
    <h1>{replyResultLine(s, comparison)}</h1>
    <div class="pair">
      {@render tileBox(s.shareYouLabel, comparison.mine, "small")}
      {@render tileBox(s.shareTheyLabel, comparison.theirs, "small")}
    </div>
    <button type="button" class="primary" onclick={openReply}>{s.shareReplyAgain}</button>
    <a class="quiet" href="../">{s.shareOnlyMine}</a>
    {@render download()}
  {:else if view?.kind === "group"}
    <p class="from">{s.shareGroupFrom}</p>
    <h1>{s.shareCardFooter}</h1>
    <ol class="group">
      {#each group as tile, i (i)}
        <li>
          <span class="bar" aria-hidden="true"><span style:width={`${tile.phase === "done" ? 100 : tile.progress}%`}></span></span>
          <span class="who" dir="ltr">{tile.shift.start}–{tile.shift.end}</span>
          <span class="left">
            {#if tile.phase === "running"}<span dir="ltr">{formatHms(tile.remainingMs)}</span> {s.shareTileUntilOff}{:else}{tileCaption(tile)}{/if}
          </span>
        </li>
      {/each}
    </ol>
    <a class="quiet" href="../">{s.shareOnlyMine}</a>
    {@render download()}
  {:else if view?.kind === "plan"}
    <p class="from">{s.sharePlanFrom}</p>
    <h1>{s.sharePlanTitle}</h1>
    <p class="body">{s.sharePlanBody}</p>
    <div class="days" aria-hidden="true">
      {#each [0, 0, 1, 1, 1, 1, 0, 0, 0] as leave, i (i)}<span class:leave></span>{/each}
    </div>
    <p class="sub">{s.sharePlanExample}</p>
    <p class="sub">{s.sharePlanFree}</p>
    {@render download()}
    <a class="quiet" href="../">{s.shareOnlyMine}</a>
  {:else if view?.kind === "none"}
    <a class="primary" href="../">{s.shareOnlyMine}</a>
    {@render download()}
  {/if}
  <div class="foot"><Footer strings={s} lang={data.lang} /></div>
</main>

{#if ShareSheet && comparison}
  <ShareSheet
    bind:open={replyOpen}
    strings={s}
    rtl={document.documentElement.dir === "rtl"}
    shift={comparison.mine.shift}
    done={comparison.mine.phase === "done"}
    countdown={formatHms(comparison.mine.remainingMs)}
    fill={comparison.mine.progress / 100}
    reply={replyContent(s, comparison)}
    title={s.shareReplyButton}
  />
{/if}

<style>
  main {
    max-width: 560px;
    margin: 0 auto;
    padding: max(env(safe-area-inset-top), 12px) 20px max(env(safe-area-inset-bottom), 20px);
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  header {
    margin-bottom: var(--space-3);
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    font-weight: 700;
    color: inherit;
    text-decoration: none;
  }

  .from {
    margin: 0;
    color: var(--muted);
    font-size: 0.9375rem;
  }

  h1 {
    margin: var(--space-4) 0 0;
    font-size: 2rem;
    font-weight: 900;
    letter-spacing: -0.01em;
    line-height: 1.2;
    text-wrap: balance;
  }

  h2 {
    margin: 0;
    font-size: 1.375rem;
    line-height: 1.25;
    text-wrap: balance;
  }

  .tile {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    overflow: hidden;
    border: 2.5px solid var(--ink);
    border-radius: 28px;
    padding: var(--space-4) var(--space-5);
    isolation: isolate;
    /*
     * The tile's text is painted by its background, split at the water's
     * height: ink above, plum on the water, moving with the water itself.
     * The water pours in on arrival (0.95 s), then follows the clock (0.16 s).
     */
    background:
      linear-gradient(to top, var(--ink-on-water) var(--h), var(--ink) var(--h)),
      linear-gradient(to top, var(--water) var(--h), transparent var(--h));
    -webkit-background-clip: text, border-box;
    background-clip: text, border-box;
    color: transparent;
    transition: --h 0.16s linear;
    animation: pour 0.95s cubic-bezier(0.4, 0, 0.2, 1) 0.18s backwards;
  }

  @keyframes pour {
    from {
      --h: 0%;
    }
  }

  .tile.big {
    min-height: 13rem;
  }

  .tile.small {
    min-height: 9rem;
    padding: var(--space-3) var(--space-4);
    border-radius: 22px;
  }

  .label,
  .caption {
    font-size: 0.875rem;
    font-weight: 600;
  }

  .time {
    font-family: var(--font-digits);
    font-size: min(4.5rem, calc((100vw - 5rem) / 5.8));
    letter-spacing: -0.034em;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  .small .time {
    font-size: 2.25rem;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .chips button {
    min-height: 44px;
    min-width: 4.5rem;
    padding: 0 var(--space-4);
    border: 2px solid var(--ink);
    border-radius: 14px;
    background: transparent;
    color: inherit;
    font: inherit;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    transition:
      background-color 0.18s ease,
      color 0.18s ease,
      scale 0.14s ease-out;
  }

  .chips button:active,
  .primary:active {
    scale: 0.97;
  }

  .chips button[aria-pressed="true"] {
    background: var(--ink);
    color: var(--ground);
  }

  .start {
    margin: 0;
    font-size: 0.875rem;
    color: var(--muted);
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }

  .times {
    display: flex;
    gap: var(--space-4);
  }

  .times label {
    display: grid;
    gap: var(--space-1);
    font-size: 0.875rem;
  }

  .times input {
    font: inherit;
    color: inherit;
    background: transparent;
    border: 1.5px solid var(--divider);
    border-radius: 12px;
    padding: var(--space-2);
  }

  .result {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin-top: var(--space-4);
    padding-top: var(--space-4);
    border-top: 1.5px solid var(--divider);
  }

  .sub,
  .body {
    margin: 0;
    color: var(--muted);
    line-height: 1.5;
  }

  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-3);
  }

  .primary,
  .quiet {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 52px;
    padding: 0 var(--space-5);
    border-radius: 999px;
    font: inherit;
    font-weight: 700;
    text-align: center;
    text-decoration: none;
    cursor: pointer;
  }

  .primary {
    border: 0;
    background: var(--ink);
    color: var(--ground);
    transition: scale 0.14s ease-out;
  }

  .quiet {
    min-height: 44px;
    border: 0;
    background: none;
    color: inherit;
    font-weight: 600;
  }

  .quiet:hover {
    text-decoration: underline;
  }

  .foot {
    margin-top: var(--space-5);
  }

  .download {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin-top: var(--space-5);
    padding-top: var(--space-4);
    border-top: 1.5px solid var(--divider);
  }

  .download h2 {
    font-size: 1.125rem;
    margin-bottom: var(--space-2);
  }

  .group {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .group li {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: var(--space-1) var(--space-3);
    padding: var(--space-3) 0;
    border-bottom: 1.5px solid var(--divider);
  }

  .group .bar {
    grid-column: 1 / -1;
    height: 14px;
    border: 2px solid var(--ink);
    border-radius: 999px;
    overflow: hidden;
  }

  .group .bar span {
    display: block;
    height: 100%;
    background: var(--water);
  }

  .who {
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .left {
    justify-self: end;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .days {
    display: grid;
    grid-template-columns: repeat(9, 1fr);
    gap: 6px;
  }

  /* As the iOS leave-plan card: leave days filled with ink, the rest dashed. */
  .days span {
    aspect-ratio: 3 / 4;
    border-radius: 10px;
    border: 2px dashed color-mix(in srgb, var(--ink) 45%, transparent);
  }

  .days span.leave {
    background: var(--ink);
    border: 2px solid var(--ink);
  }

  :is(a, button, input):focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }

  @media (min-width: 900px) {
    main {
      padding-top: var(--space-5);
    }
  }
</style>
