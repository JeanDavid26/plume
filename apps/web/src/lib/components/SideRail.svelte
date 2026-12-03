<script lang="ts" module>
  export type SidePanel = 'notes' | 'hints';
</script>

<script lang="ts">
  import { Lightbulb, StickyNote } from '@lucide/svelte';

  let {
    open,
    notesCount,
    hintsCount,
    ontoggle,
  }: {
    /** Panneau de droite ouvert (null : aucun). */
    open: SidePanel | null;
    notesCount: number;
    hintsCount: number;
    ontoggle: (panel: SidePanel) => void;
  } = $props();

  const buttons = $derived([
    {
      id: 'notes' as const,
      label: 'Notes',
      title: 'Notes (Alt+Maj+N pour une nouvelle note)',
      icon: StickyNote,
      count: notesCount,
    },
    {
      id: 'hints' as const,
      label: 'Indices',
      title: 'Indices de relecture',
      icon: Lightbulb,
      count: hintsCount,
    },
  ]);
</script>

<nav class="flex w-11 shrink-0 flex-col items-center gap-1 pt-3" aria-label="Panneaux">
  {#each buttons as button (button.id)}
    <button
      type="button"
      aria-label={button.label}
      aria-pressed={open === button.id}
      title={button.title}
      onclick={() => ontoggle(button.id)}
      class={[
        'relative grid size-8 place-items-center rounded-md border transition-colors',
        open === button.id
          ? 'border-accent/50 bg-accent-soft text-accent'
          : 'border-transparent text-ink-muted hover:bg-surface-hover hover:text-ink',
      ]}
    >
      <button.icon size={17} />
      {#if button.count > 0}
        <span
          class={[
            'absolute -top-1 -right-1 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] leading-none',
            button.id === 'hints' ? 'bg-amber-400 text-amber-950' : 'bg-accent text-white',
          ]}
        >
          {button.count}
        </span>
      {/if}
    </button>
  {/each}
</nav>
