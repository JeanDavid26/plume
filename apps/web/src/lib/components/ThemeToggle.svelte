<script lang="ts">
  import { Monitor, Moon, Sun } from '@lucide/svelte';
  import { theme, type ThemeChoice } from '#lib/theme/theme.svelte.js';

  const labels: Record<ThemeChoice, string> = {
    system: 'Thème : système',
    light: 'Thème : clair',
    dark: 'Thème : sombre',
  };
</script>

<button
  type="button"
  onclick={() => theme.cycle()}
  aria-label={labels[theme.choice]}
  title={`${labels[theme.choice]} (cliquer pour changer)`}
  class="grid size-8 place-items-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink"
>
  {#if theme.choice === 'light'}
    <Sun size={16} />
  {:else if theme.choice === 'dark'}
    <Moon size={16} />
  {:else}
    <Monitor size={16} />
  {/if}
</button>
