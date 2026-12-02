<script lang="ts" module>
  export type Mode = 'outline' | 'produce' | 'rewrite' | 'reorder';
</script>

<script lang="ts">
  import { FileText, LayoutGrid, ListTree, PenLine } from '@lucide/svelte';

  let {
    active,
    onselect,
  }: {
    /** Mode dont le panneau est ouvert (null : aucun). */
    active: Mode | null;
    onselect: (mode: Mode) => void;
  } = $props();

  const modes = [
    { id: 'outline', label: 'Plan', icon: ListTree, ready: true },
    { id: 'produce', label: 'Rédaction plein écran (Ctrl+Alt+P)', icon: FileText, ready: true },
    { id: 'rewrite', label: 'Réécriture (Ctrl+Alt+W)', icon: PenLine, ready: true },
    { id: 'reorder', label: 'Réorganisation (Ctrl+Alt+R)', icon: LayoutGrid, ready: true },
  ] as const;
</script>

<nav class="flex w-11 shrink-0 flex-col items-center gap-1 pt-3" aria-label="Modes">
  {#each modes as mode (mode.id)}
    {@const Icon = mode.icon}
    <button
      type="button"
      aria-label={mode.label}
      aria-pressed={active === mode.id}
      title={mode.ready ? mode.label : `${mode.label} (bientôt)`}
      disabled={!mode.ready}
      onclick={() => onselect(mode.id)}
      class={[
        'grid size-8 place-items-center rounded-md border transition-colors',
        active === mode.id
          ? 'border-accent/50 bg-accent-soft text-accent'
          : 'border-transparent text-ink-muted hover:bg-surface-hover hover:text-ink',
        'disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent',
      ]}
    >
      <Icon size={17} />
    </button>
  {/each}
</nav>
