<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { Compass } from '@lucide/svelte';
  import type { Snippet } from 'svelte';
  import Logo from './Logo.svelte';

  let { breadcrumb, actions }: { breadcrumb?: Snippet; actions?: Snippet } = $props();
</script>

<!-- Marque et fil d'Ariane dans la police des titres, comme les titres de page et de panneau -->
<header class="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-chrome px-3">
  <a
    href={resolve('/')}
    class="flex items-center gap-2.5 rounded"
    aria-label="Plume, liste des essais"
  >
    <Logo size={30} />
    <span class="font-title text-[17px] font-semibold tracking-tight text-ink">Plume</span>
  </a>
  <span class="text-lg text-ink-faint" aria-hidden="true">|</span>
  <nav
    class="flex min-w-0 flex-1 items-center gap-2 font-title text-sm text-ink-muted"
    aria-label="Fil d’Ariane"
  >
    {@render breadcrumb?.()}
  </nav>
  <div class="flex items-center gap-2">
    {@render actions?.()}
    <a
      href={resolve('/guide')}
      aria-current={page.url.pathname === resolve('/guide') ? 'page' : undefined}
      title="Guide d’écriture"
      class={[
        'flex items-center gap-1.5 rounded-md px-2 py-1 text-xs',
        page.url.pathname === resolve('/guide')
          ? 'bg-accent-soft text-accent'
          : 'text-ink-muted hover:bg-surface-hover hover:text-ink',
      ]}
    >
      <Compass size={14} /> Guide
    </a>
  </div>
</header>
