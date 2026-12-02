<script lang="ts">
  import { resolve } from '$app/paths';
  import type { Snippet } from 'svelte';
  import Logo from './Logo.svelte';

  let { breadcrumb, actions }: { breadcrumb?: Snippet; actions?: Snippet } = $props();
</script>

<header class="flex h-11 shrink-0 items-center gap-3 border-b border-line bg-chrome px-3">
  <a
    href={resolve('/')}
    class="flex items-center gap-2 rounded"
    aria-label="Plume, liste des essais"
  >
    <Logo />
  </a>
  <nav
    class="flex min-w-0 flex-1 items-center gap-2 text-sm text-ink-muted"
    aria-label="Fil d’Ariane"
  >
    {@render breadcrumb?.()}
  </nav>
  <div class="flex items-center gap-2">
    {@render actions?.()}
  </div>
</header>
