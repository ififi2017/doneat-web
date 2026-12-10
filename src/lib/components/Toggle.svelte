<script lang="ts">
  let {
    checked = $bindable(false),
    label,
    disabled = false,
  }: { checked?: boolean; label: string; disabled?: boolean } = $props();
</script>

<label class="row">
  <span>{label}</span>
  <input type="checkbox" role="switch" bind:checked {disabled} />
</label>

<style>
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    min-height: 48px;
    cursor: pointer;
  }

  input {
    appearance: none;
    flex: none;
    width: 46px;
    height: 28px;
    margin: 0;
    border-radius: 999px;
    background: var(--divider);
    position: relative;
    cursor: inherit;
    transition: background-color 160ms ease;
  }

  input::after {
    content: "";
    position: absolute;
    top: 3px;
    inset-inline-start: 3px;
    width: 22px;
    height: 22px;
    border-radius: 999px;
    background: var(--ground);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
    transition: transform 160ms ease;
  }

  input:checked {
    background: var(--control);
  }

  input:checked::after {
    transform: translateX(18px);
  }

  :global([dir="rtl"]) input:checked::after {
    transform: translateX(-18px);
  }

  input:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }
</style>
