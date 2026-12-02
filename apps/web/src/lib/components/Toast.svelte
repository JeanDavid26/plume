<script lang="ts">
  import { X } from '@lucide/svelte';

  let {
    message,
    action,
    duration = 4000,
    ondismiss,
  }: {
    message: string;
    action?: { label: string; run: () => void };
    duration?: number;
    ondismiss: () => void;
  } = $props();

  // Relancé à chaque nouveau message
  $effect(() => {
    void message;
    const timer = setTimeout(ondismiss, duration);
    return () => clearTimeout(timer);
  });
</script>

<div
  aria-live="polite"
  data-toast
  class="fixed bottom-6 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-md border border-line bg-surface-raised px-3 py-2 text-sm text-ink shadow-xl"
>
  <span>{message}</span>
  {#if action}
    <button
      type="button"
      class="text-accent hover:text-accent-hover"
      onclick={() => {
        action.run();
        ondismiss();
      }}
    >
      {action.label}
    </button>
  {/if}
  <button
    type="button"
    aria-label="Fermer"
    class="text-ink-faint hover:text-ink"
    onclick={ondismiss}
  >
    <X size={14} />
  </button>
</div>
