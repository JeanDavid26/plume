<script lang="ts">
  import { StickyNote } from '@lucide/svelte';

  let {
    notesOpen,
    notesCount,
    ontoggle,
  }: { notesOpen: boolean; notesCount: number; ontoggle: () => void } = $props();
</script>

<nav class="flex w-11 shrink-0 flex-col items-center gap-1 pt-3" aria-label="Panneaux">
  <button
    type="button"
    aria-label="Notes"
    aria-pressed={notesOpen}
    title="Notes (Alt+Maj+N pour une nouvelle note)"
    onclick={ontoggle}
    class={[
      'relative grid size-8 place-items-center rounded-md border transition-colors',
      notesOpen
        ? 'border-accent/50 bg-accent-soft text-accent'
        : 'text-ink-muted hover:bg-surface-hover hover:text-ink border-transparent',
    ]}
  >
    <StickyNote size={17} />
    {#if notesCount > 0}
      <span
        class="bg-accent absolute -top-1 -right-1 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] leading-none text-white"
      >
        {notesCount}
      </span>
    {/if}
  </button>
</nav>
