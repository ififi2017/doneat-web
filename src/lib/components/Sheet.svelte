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
    width: min(100% - 1.5rem, 26rem);
    max-height: calc(100dvh - 1.5rem);
    margin: auto;
    padding: 0;
    border: 0;
    border-radius: 28px;
    background: var(--ground);
    color: var(--ink);
    box-shadow: 0 20px 60px rgb(0 0 0 / 0.25);
  }

  dialog::backdrop {
    background: rgb(22 13 28 / 0.4);
  }

  /* Phones: a sheet from the bottom edge. */
  @media (max-width: 40rem) {
    dialog {
      width: calc(100% - 1rem);
      max-width: none;
      margin: auto auto max(0.5rem, env(safe-area-inset-bottom));
    }

    dialog[open] {
      animation: rise 260ms cubic-bezier(0.2, 0, 0, 1);
    }
  }

  @keyframes rise {
    from {
      transform: translateY(24px);
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    dialog[open] {
      animation: none;
    }
  }

  .body {
    padding: var(--space-5) var(--space-5) var(--space-4);
  }

  h2 {
    margin: 0 0 var(--space-4);
    font-size: 1.25rem;
  }

  .sr,
  dialog :global(.sr) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  /* Pieces both drawers use. */
  dialog :global(.segmented) {
    display: grid;
    grid-auto-columns: 1fr;
    grid-auto-flow: column;
    padding: 2px;
    border: 1px solid var(--divider);
    border-radius: 999px;
  }

  dialog :global(.segmented button) {
    min-height: 36px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  dialog :global(.segmented button[aria-checked="true"]),
  dialog :global(.segmented button[aria-selected="true"]),
  dialog :global(.segmented button[aria-pressed="true"]) {
    background: var(--water);
    color: var(--ink-on-water);
    font-weight: 600;
  }

  dialog :global(.hint) {
    margin: var(--space-2) 0;
    font-size: 0.8125rem;
    line-height: 1.5;
    color: var(--muted);
  }

  dialog :global(.actions) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    margin-top: var(--space-5);
  }

  dialog :global(.spacer) {
    flex: 1;
  }

  dialog :global(.primary),
  dialog :global(.secondary) {
    min-height: 44px;
    padding: 0 var(--space-4);
    border-radius: 999px;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  dialog :global(.primary) {
    border: 0;
    background: var(--ink);
    color: var(--ground);
  }

  dialog :global(.primary:disabled) {
    opacity: 0.4;
    cursor: default;
  }

  dialog :global(.secondary) {
    border: 1.5px solid var(--ink);
    background: transparent;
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
