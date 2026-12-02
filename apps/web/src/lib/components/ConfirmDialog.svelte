<script lang="ts">
  let {
    open = $bindable(false),
    title,
    message,
    confirmLabel = 'Confirmer',
    cancelLabel = 'Annuler',
    danger = false,
    onconfirm,
  }: {
    open?: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
    onconfirm: () => void;
  } = $props();

  let dialog: HTMLDialogElement;

  $effect(() => {
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  });

  function confirm() {
    open = false;
    onconfirm();
  }
</script>

<dialog
  bind:this={dialog}
  onclose={() => (open = false)}
  class="m-auto w-full max-w-sm rounded-lg border border-line bg-surface-raised p-5 text-ink shadow-2xl backdrop:bg-black/60"
>
  <h2 class="text-base font-medium">{title}</h2>
  <p class="mt-2 text-sm text-ink-muted">{message}</p>
  <div class="mt-5 flex justify-end gap-2">
    <button
      type="button"
      class="rounded-md px-3 py-1.5 text-sm text-ink-muted hover:bg-surface-hover hover:text-ink"
      onclick={() => (open = false)}
    >
      {cancelLabel}
    </button>
    <button
      type="button"
      class={[
        'rounded-md px-3 py-1.5 text-sm font-medium text-white',
        danger ? 'bg-danger hover:brightness-110' : 'bg-accent hover:bg-accent-hover',
      ]}
      onclick={confirm}
    >
      {confirmLabel}
    </button>
  </div>
</dialog>
