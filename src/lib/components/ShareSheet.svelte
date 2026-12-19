<script lang="ts">
  import { untrack } from "svelte";
  import { siFacebook, siLine, siReddit, siSinaweibo, siTelegram, siWhatsapp, siX } from "simple-icons";
  import { getMood, moods } from "@/lib/moods";
  import {
    SHARE_IMAGE_FILENAME,
    buildShareText,
    buildShareUrl,
    canNativeShare,
    canNativeShareFiles,
    formatShareDisplayUrl,
    platformShareUrl,
    type SharePlatform,
    type Shift,
  } from "@/lib/share";
  import { format as fmt, type Strings } from "$lib/i18n";
  import { drawCompareCard, drawShareCard, type ShareFormat, type ShareImage } from "$lib/share/image";
  import type { ReplyContent } from "$lib/share/landing";
  import { SHARE_BASE_URL } from "$lib/share/site";
  import { track } from "$lib/track";
  import Sheet from "./Sheet.svelte";

  /**
   * The share drawer, as classic's share dialog: an image or a text, a mood,
   * square or portrait, the system share sheet, download, copy and seven
   * platforms. The link carries the shift only (`s`), never pay. Loaded
   * only when first opened, so the QR encoder stays out of the first load.
   */
  let {
    open = $bindable(false),
    strings,
    rtl = false,
    shift,
    done,
    paused = false,
    countdown,
    fill,
    reply = null,
    title,
  }: {
    open?: boolean;
    strings: Strings;
    rtl?: boolean;
    shift: Shift;
    done: boolean;
    paused?: boolean;
    /** "1:23:45" while running. */
    countdown: string;
    /** 0–1 */
    fill: number;
    /**
     * Replying from a share landing: the card shows both shifts and the
     * link sends the other person's shift back as `vs`.
     */
    reply?: ReplyContent | null;
    title?: string;
  } = $props();

  const MOOD_KEY = "shareMood";
  const PLATFORMS: { id: SharePlatform; label: string; path: string }[] = [
    { id: "x", label: "X", path: siX.path },
    { id: "facebook", label: "Facebook", path: siFacebook.path },
    { id: "whatsapp", label: "WhatsApp", path: siWhatsapp.path },
    { id: "telegram", label: "Telegram", path: siTelegram.path },
    { id: "line", label: "LINE", path: siLine.path },
    { id: "reddit", label: "Reddit", path: siReddit.path },
    { id: "weibo", label: "Weibo", path: siSinaweibo.path },
  ];

  let tab = $state<"image" | "text">("image");
  let cardFormat = $state<ShareFormat>("square");
  // A reply starts from a mood that fits its result.
  let moodId = $state(untrack(() => (reply ? getMood(reply.moodId).id : readMood())));
  let image = $state<ShareImage | null>(null);
  let failed = $state(false);
  let copied = $state<"image" | "text" | null>(null);

  function readMood(): string {
    try {
      return getMood(localStorage.getItem(MOOD_KEY)).id;
    } catch {
      return moods[0].id;
    }
  }

  const mood = $derived(getMood(moodId));
  const message = $derived(
    reply ? reply.message : done ? strings.shareOffWorkText : fmt(paused ? strings.lunchCountdown : strings.shareText, { time: countdown }),
  );
  const linkOptions = $derived(reply ? { vs: reply.vs } : {});
  const textUrl = $derived(buildShareUrl(SHARE_BASE_URL, "text", shift, linkOptions));
  const fullText = $derived(buildShareText({ emoji: mood.emoji, message, url: textUrl }));
  const nativeShare = canNativeShare();
  const canCopyImage = typeof ClipboardItem !== "undefined" && Boolean(navigator.clipboard?.write);

  // The card is a snapshot: redrawn when what it shows is chosen, not every
  // second. Deriveds only pass on a real change, so the ticking props that
  // feed them don't redraw it.
  const shiftKey = $derived(`${shift.start}-${shift.end}`);
  const isDone = $derived(done);
  const emoji = $derived(mood.emoji);
  const replyKey = $derived(reply ? `${reply.headline}|${reply.vs.start}-${reply.vs.end}` : "");
  $effect(() => {
    if (!open || tab !== "image") return;
    const inputs = { cardFormat, emoji, paused, done: isDone, shiftKey, replyKey };
    let cancelled = false;
    untrack(() => {
      failed = false;
      const drawing = reply
        ? drawCompareCard({
            headline: reply.headline,
            tiles: reply.tiles,
            footer: reply.footer,
            emoji: inputs.emoji,
            url: buildShareUrl(SHARE_BASE_URL, "image", shift, { vs: reply.vs }),
            brand: "DoneAt",
            rtl,
          })
        : drawShareCard({
        format: inputs.cardFormat,
        headline: inputs.done ? "" : inputs.paused ? strings.lunchInProgress : strings.shareImageHeadline,
        paused: inputs.paused,
        big: inputs.done ? strings.offWorkTime : countdown,
        bigIsDigits: !inputs.done,
        emoji: inputs.emoji,
        fill: inputs.done ? 1 : fill,
        url: buildShareUrl(SHARE_BASE_URL, "image", shift),
        brand: "DoneAt",
        rtl,
      });
      drawing
        .then((next) => {
          if (cancelled) return URL.revokeObjectURL(next.objectUrl);
          if (image) URL.revokeObjectURL(image.objectUrl);
          image = next;
        })
        .catch(() => !cancelled && (failed = true));
    });
    return () => (cancelled = true);
  });

  function chooseMood(id: string) {
    moodId = id;
    try {
      localStorage.setItem(MOOD_KEY, id);
    } catch {
      // Private mode: the mood just isn't remembered.
    }
  }

  function flash(which: "image" | "text") {
    copied = which;
    setTimeout(() => (copied = null), 1600);
  }

  function download() {
    if (!image) return;
    const a = document.createElement("a");
    a.href = image.objectUrl;
    a.download = SHARE_IMAGE_FILENAME;
    a.click();
    track("share_image_download");
  }

  async function shareImage() {
    if (!image) return;
    const file = new File([image.blob], SHARE_IMAGE_FILENAME, { type: "image/png" });
    if (!canNativeShareFiles([file])) return download();
    try {
      await navigator.share({ files: [file], text: fullText, title: "DoneAt" });
      track("share_image_native");
    } catch {
      // Cancelled.
    }
  }

  async function copyImage() {
    if (!image) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ [image.blob.type]: image.blob })]);
      flash("image");
      track("share_image_copy");
    } catch {
      // Not allowed here; the other ways still work.
    }
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(fullText);
      flash("text");
      track("share_text_copy");
    } catch {
      // Not allowed here.
    }
  }

  async function shareText() {
    try {
      await navigator.share({ text: fullText, title: "DoneAt" });
      track("share_text_native");
    } catch {
      // Cancelled.
    }
  }

  function openPlatform(id: SharePlatform) {
    window.open(platformShareUrl[id](`${mood.emoji} ${message}`, textUrl), "_blank", "noopener,noreferrer");
    track("share_platform");
  }
</script>

<Sheet bind:open title={title ?? strings.shareTitle}>
  <div class="segmented" role="tablist">
    <button type="button" role="tab" aria-selected={tab === "image"} onclick={() => (tab = "image")}>{strings.shareTabImage}</button>
    <button type="button" role="tab" aria-selected={tab === "text"} onclick={() => (tab = "text")}>{strings.shareTabText}</button>
  </div>

  <div class="stage" role="tabpanel">
    {#if tab === "image"}
      {#if image}
        <img src={image.objectUrl} alt={strings.shareTitle} class:story={cardFormat === "story"} />
      {:else if failed}
        <p class="hint">{strings.shareTitle}</p>
      {/if}
      {#if !reply}<div class="segmented formats">
        {#each ["square", "story"] as const as f (f)}
          <button type="button" aria-pressed={cardFormat === f} onclick={() => (cardFormat = f)}>
            {f === "square" ? strings.shareFormatSquare : strings.shareFormatStory}
          </button>
        {/each}
      </div>{/if}
    {:else}
      <p class="bubble">{mood.emoji} {message} <span class="link">{formatShareDisplayUrl(textUrl)}</span></p>
    {/if}
  </div>

  <p class="label">{strings.shareMoodLabel}</p>
  <div class="moods">
    {#each moods as m (m.id)}
      <button
        type="button"
        aria-pressed={m.id === moodId}
        aria-label={strings[m.labelKey]}
        title={strings[m.labelKey]}
        onclick={() => chooseMood(m.id)}>{m.emoji}</button
      >
    {/each}
  </div>

  <div class="actions">
    {#if tab === "image"}
      <button type="button" class="primary grow" disabled={!image} onclick={nativeShare ? shareImage : download}>
        {nativeShare ? strings.shareNative : strings.shareDownload}
      </button>
      {#if nativeShare}
        <button type="button" class="secondary" disabled={!image} onclick={download}>{strings.shareDownload}</button>
      {/if}
      {#if canCopyImage}
        <button type="button" class="secondary" disabled={!image} onclick={copyImage}>
          {copied === "image" ? strings.shareCopied : strings.shareCopyImage}
        </button>
      {/if}
    {:else}
      <button type="button" class="primary grow" onclick={copyText}>
        {copied === "text" ? strings.shareCopied : strings.shareCopyText}
      </button>
      {#if nativeShare}
        <button type="button" class="secondary" onclick={shareText}>{strings.shareNative}</button>
      {/if}
    {/if}
  </div>

  <div class="platforms">
    {#each PLATFORMS as p (p.id)}
      <button type="button" aria-label={p.label} title={p.label} onclick={() => openPlatform(p.id)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={p.path} /></svg>
      </button>
    {/each}
  </div>

  <p class="hint">{strings.sharePrivacyNote}</p>
  <span aria-live="polite" class="sr">{copied ? strings.shareCopied : ""}</span>
</Sheet>

<style>
  .stage {
    display: grid;
    justify-items: center;
    gap: var(--space-3);
    margin-top: var(--space-3);
    padding: var(--space-3);
    border-radius: 20px;
    background: color-mix(in srgb, var(--ink) 6%, transparent);
    min-height: 16rem;
    align-content: center;
  }

  img {
    display: block;
    width: auto;
    max-width: 100%;
    height: min(15rem, 32dvh);
    border-radius: 12px;
    box-shadow: 0 6px 20px rgb(0 0 0 / 0.15);
  }

  img.story {
    height: min(19rem, 40dvh);
  }

  .formats {
    width: 12rem;
  }

  .bubble {
    margin: 0;
    padding: var(--space-3) var(--space-4);
    border-radius: 18px;
    background: var(--ground);
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .link {
    color: var(--muted);
  }

  .label {
    margin: var(--space-4) 0 var(--space-2);
    font-size: 0.8125rem;
    color: var(--muted);
  }

  /* One row at any width: eight moods, seven platforms. */
  .moods {
    display: grid;
    grid-template-columns: repeat(8, 1fr);
  }

  .moods button {
    justify-self: center;
    width: min(40px, 100%);
    aspect-ratio: 1;
    border: 0;
    border-radius: 999px;
    background: transparent;
    font-size: 1.375rem;
    cursor: pointer;
    opacity: 0.55;
  }

  .moods button[aria-pressed="true"] {
    opacity: 1;
    background: color-mix(in srgb, var(--water) 30%, transparent);
  }

  .grow {
    flex: 1;
  }

  .platforms {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    margin-top: var(--space-4);
  }

  .platforms button {
    display: grid;
    place-items: center;
    justify-self: center;
    width: min(44px, 100%);
    aspect-ratio: 1;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }

  .platforms button:hover {
    background: color-mix(in srgb, var(--ink) 8%, transparent);
  }

  .platforms svg {
    width: 20px;
    height: 20px;
    fill: currentColor;
  }

  .hint {
    text-align: center;
  }
</style>
