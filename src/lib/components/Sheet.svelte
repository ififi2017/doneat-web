<script lang="ts">
  import type { Snippet } from "svelte";

  /**
   * A drawer: a bottom sheet on phones, a centred dialog on wider screens.
   * Built on the native modal <dialog>, so focus, Escape and the backdrop
   * behave as the platform does. Shared by the overtime and share drawers.
   */
  let {
    open = $bindable(false),
    title,
    description,
    children,
  }: { open?: boolean; title: string; description?: string; children: Snippet } = $props();

  let dialog = $state<HTMLDialogElement>();
  const id = `sheet-${Math.random().toString(36).slice(2, 8)}`;

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  });
</script>

<dialog
  bind:this={dialog}
  onclose={() => (open = false)}
  onclick={(e) => e.target === dialog && (open = false)}
  aria-labelledby={`${id}-title`}
  aria-describedby={description ? `${id}-description` : undefined}
>
  <div class="body">
    <h2 id={`${id}-title`}>{title}</h2>
    {#if description}<p id={`${id}-description`} class="sr">{description}</p>{/if}
    {@render children()}
  </div>
</dialog>

<style>
  dialog {
    width: min(100% - 1.5rem, 28rem);
    max-height: calc(100dvh - 1.5rem);
    margin: auto;
    padding: 0;
    border: 0;
    border-radius: 28px;
    background: var(--ground);
    color: var(--ink);
    box-shadow: 0 20px 60px rgb(0 0 0 / 0.25);
  }

  dialog[open] {
    animation: appear 0.3s cubic-bezier(0.23, 1, 0.32, 1);
  }

  dialog::backdrop {
    background: rgb(22 13 28 / 0.4);
    animation: dim 0.3s ease-out;
  }

  @keyframes appear {
    from {
      opacity: 0;
      scale: 0.97;
    }
  }

  @keyframes dim {
    from {
      opacity: 0;
    }
  }

  /* Phones: a sheet up from the bottom edge, with a grabber (0.32 s). */
  @media (max-width: 40rem) {
    dialog {
      width: 100%;
      max-width: none;
      max-height: calc(100dvh - 2.5rem);
      margin: auto 0 0;
      border-radius: 28px 28px 0 0;
      padding-bottom: env(safe-area-inset-bottom);
    }

    dialog::before {
      content: "";
      display: block;
      width: 36px;
      height: 5px;
      margin: 8px auto 0;
      border-radius: 3px;
      background: color-mix(in srgb, var(--ink) 25%, transparent);
    }

    dialog[open] {
      animation: rise 0.32s cubic-bezier(0.23, 1, 0.32, 1);
    }
  }

  @keyframes rise {
    from {
      transform: translateY(100%);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    dialog[open] {
      animation: dim 0.16s ease-out;
    }
  }

  .body {
    padding: 12px 20px 16px;
  }

  h2 {
    margin: 4px 0 16px;
    font-size: 1.0625rem;
    font-weight: 600;
    text-align: center;
  }

  .sr,
  dialog :global(.sr) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  /* Pieces every drawer uses, in the iOS Fill style. */
  dialog :global(.segmented) {
    display: grid;
    grid-auto-columns: 1fr;
    grid-auto-flow: column;
    gap: 6px;
  }

  dialog :global(.segmented button) {
    min-height: 40px;
    border: 2px solid var(--ink);
    border-radius: 14px;
    background: transparent;
    color: inherit;
    font: inherit;
    font-size: 0.875rem;
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color 0.18s ease,
      color 0.18s ease,
      scale 0.14s ease-out;
  }

  dialog :global(.segmented button[aria-checked="true"]),
  dialog :global(.segmented button[aria-selected="true"]),
  dialog :global(.segmented button[aria-pressed="true"]) {
    background: var(--ink);
    color: var(--ground);
    font-weight: 700;
  }

  dialog :global(.card) {
    padding: 0 16px;
    border-radius: 22px;
    background: var(--card);
  }

  dialog :global(.hint) {
    margin: 8px 0;
    font-size: 0.8125rem;
    line-height: 1.5;
    color: var(--muted);
  }

  dialog :global(.actions) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-top: 20px;
  }

  dialog :global(.spacer) {
    flex: 1;
  }

  dialog :global(.primary),
  dialog :global(.secondary) {
    min-height: 52px;
    padding: 0 18px;
    border-radius: 26px;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
    transition: scale 0.14s ease-out;
  }

  dialog :global(:is(.primary, .secondary, .segmented button):active) {
    scale: 0.97;
  }

  dialog :global(.primary) {
    border: 0;
    background: var(--ink);
    color: var(--ground);
    font-weight: 700;
  }

  dialog :global(.primary:disabled) {
    opacity: 0.4;
    cursor: default;
  }

  dialog :global(.secondary) {
    border: 1px solid color-mix(in srgb, var(--ink) 18%, transparent);
    background: color-mix(in srgb, var(--ink) 10%, transparent);
    color: inherit;
  }

  dialog :global(.text) {
    border: 0;
    background: transparent;
    color: inherit;
    padding: 0;
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }

  dialog :global(:is(button, input, select, a):focus-visible) {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }
</style>
