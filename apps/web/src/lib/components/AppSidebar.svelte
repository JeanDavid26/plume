<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { Compass, FileText, NotebookPen, Plus } from '@lucide/svelte';
  import { createApi } from '#lib/api/client.js';
  import { describeError } from '#lib/essays/essay-list.svelte.js';

  const links = [
    { href: resolve('/'), label: 'Essais', icon: FileText },
    { href: resolve('/carnet'), label: 'Carnet d’erreurs', icon: NotebookPen },
    { href: resolve('/guide'), label: 'Guide', icon: Compass },
  ];

  let creating = $state(false);
  let error = $state<string | null>(null);

  /** Crée un essai vide et l'ouvre, depuis n'importe quelle page. */
  async function createEssay() {
    creating = true;
    error = null;
    try {
      const essay = await createApi().createEssay({});
      await goto(resolve('/essays/[id]', { id: essay.id }));
    } catch (e) {
      error = describeError(e);
    } finally {
      creating = false;
    }
  }
</script>

<aside class="flex w-56 shrink-0 flex-col border-r border-line bg-chrome" aria-label="Navigation">
  <div class="p-4">
    <button
      type="button"
      onclick={createEssay}
      disabled={creating}
      class="flex w-full items-center justify-center gap-1.5 rounded-md bg-accent px-3 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-60"
    >
      <Plus size={16} /> Nouvel essai
    </button>
    {#if error}
      <p role="alert" class="mt-2 text-xs text-danger">{error}</p>
    {/if}
  </div>
  <nav aria-label="Sections">
    <ul>
      {#each links as link (link.href)}
        {@const current = page.url.pathname === link.href}
        <li>
          <a
            href={link.href}
            aria-current={current ? 'page' : undefined}
            class={[
              'flex items-center gap-2.5 border-r-2 px-5 py-2.5 text-sm transition-colors',
              current
                ? 'border-accent bg-accent-soft/60 text-accent'
                : 'border-transparent text-ink-muted hover:bg-surface-hover hover:text-ink',
            ]}
          >
            <link.icon size={16} />
            {link.label}
          </a>
        </li>
      {/each}
    </ul>
  </nav>
</aside>
