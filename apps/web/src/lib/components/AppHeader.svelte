<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { Compass, NotebookPen } from '@lucide/svelte';
  import type { Snippet } from 'svelte';
  import Logo from './Logo.svelte';
  import ThemeToggle from './ThemeToggle.svelte';
  import UserMenu from './UserMenu.svelte';

  let {
    breadcrumb,
    actions,
    showLinks = true,
  }: {
    breadcrumb?: Snippet;
    actions?: Snippet;
    /** Liens Carnet et Guide (inutiles quand la barre latérale est affichée). */
    showLinks?: boolean;
  } = $props();

  const links = [
    { href: resolve('/carnet'), label: 'Carnet', title: 'Carnet d’erreurs', icon: NotebookPen },
    { href: resolve('/guide'), label: 'Guide', title: 'Guide d’écriture', icon: Compass },
  ];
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
    {#if showLinks}
      {#each links as link (link.href)}
        {@const current = page.url.pathname === link.href}
        <a
          href={link.href}
          aria-current={current ? 'page' : undefined}
          title={link.title}
          class={[
            'flex items-center gap-1.5 rounded-md px-2 py-1 text-xs',
            current
              ? 'bg-accent-soft text-accent'
              : 'text-ink-muted hover:bg-surface-hover hover:text-ink',
          ]}
        >
          <link.icon size={14} />
          {link.label}
        </a>
      {/each}
    {/if}
    <ThemeToggle />
    <UserMenu />
  </div>
</header>
