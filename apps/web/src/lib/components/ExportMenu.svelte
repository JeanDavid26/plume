<script lang="ts" module>
  export type ExportFormat = 'md' | 'docx' | 'pdf';
</script>

<script lang="ts">
  import { ChevronDown, Download } from '@lucide/svelte';

  let { busy = false, onexport }: { busy?: boolean; onexport: (format: ExportFormat) => void } =
    $props();

  let open = $state(false);
  let root: HTMLElement;

  function choose(format: ExportFormat) {
    open = false;
    onexport(format);
  }

  function onWindowClick(event: MouseEvent) {
    if (open && !root.contains(event.target as Node)) open = false;
  }
</script>

<svelte:window onclick={onWindowClick} onkeydown={(e) => e.key === 'Escape' && (open = false)} />

<div class="relative" bind:this={root}>
  <button
    type="button"
    aria-haspopup="menu"
    aria-expanded={open}
    disabled={busy}
    onclick={() => (open = !open)}
    class="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-ink-muted hover:bg-surface-hover hover:text-ink disabled:opacity-50"
  >
    <Download size={14} />
    {busy ? 'Export…' : 'Exporter'}
    <ChevronDown size={12} />
  </button>
  {#if open}
    <div
      role="menu"
      aria-label="Formats d’export"
      class="absolute right-0 z-30 mt-1 w-48 rounded-md border border-line bg-surface-raised py-1 shadow-xl"
    >
      <button
        type="button"
        role="menuitem"
        onclick={() => choose('md')}
        class="block w-full px-3 py-1.5 text-left text-sm text-ink hover:bg-surface-hover"
      >
        Markdown <span class="text-ink-faint">(.md)</span>
      </button>
      <button
        type="button"
        role="menuitem"
        onclick={() => choose('docx')}
        class="block w-full px-3 py-1.5 text-left text-sm text-ink hover:bg-surface-hover"
      >
        Word <span class="text-ink-faint">(.docx)</span>
      </button>
      <button
        type="button"
        role="menuitem"
        onclick={() => choose('pdf')}
        class="block w-full px-3 py-1.5 text-left text-sm text-ink hover:bg-surface-hover"
      >
        PDF <span class="text-ink-faint">(.pdf)</span>
      </button>
    </div>
  {/if}
</div>
