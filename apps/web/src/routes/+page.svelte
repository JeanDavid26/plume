<script lang="ts">
  import { resolve } from '$app/paths';
  import { goto } from '$app/navigation';
  import { ArrowDown, ArrowUp, ArrowUpDown, X } from '@lucide/svelte';
  import type { EssaySummary } from '@plume/shared';
  import { createApi } from '#lib/api/client.js';
  import AppShell from '#lib/components/AppShell.svelte';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import EssayRow from '#lib/essays/EssayRow.svelte';
  import { EssayList } from '#lib/essays/essay-list.svelte.js';
  import { DEFAULT_SORT, sortEssays, toggleSort, type SortKey } from '#lib/essays/sort.js';
  import { UNTITLED } from '#lib/format.js';
  import { draftStore } from '#lib/sync/drafts.js';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();

  // L'état initial vient du load ; la liste vit ensuite sa vie côté client.
  // svelte-ignore state_referenced_locally
  const list = new EssayList(createApi(), data.essays);
  // svelte-ignore state_referenced_locally
  if (data.loadError) list.error = data.loadError;

  let toDelete = $state<EssaySummary | null>(null);
  let confirmOpen = $state(false);

  async function createAndOpen() {
    const essay = await list.create();
    if (essay) await goto(resolve('/essays/[id]', { id: essay.id }));
  }

  async function removeEssay(id: string) {
    if (await list.remove(id))
      await draftStore()
        .delete(id)
        .catch(() => undefined);
  }

  let sort = $state(DEFAULT_SORT);
  const rows = $derived(sortEssays(list.essays, sort));

  const columns: { key: SortKey; label: string; class: string }[] = [
    { key: 'title', label: 'Nom', class: 'pl-8 pr-4' },
    { key: 'stage', label: 'Étape', class: 'w-44 px-4' },
    { key: 'wordCount', label: 'Mots', class: 'w-32 px-4' },
    { key: 'updatedAt', label: 'Modifié', class: 'w-44 px-4' },
  ];

  function askDelete(essay: EssaySummary) {
    toDelete = essay;
    confirmOpen = true;
  }
</script>

<svelte:head><title>Essais · Plume</title></svelte:head>

<AppShell>
  {#snippet breadcrumb()}
    <span class="text-ink">Essais</span>
  {/snippet}

  <h1 class="px-8 pt-7 pb-5 font-title text-2xl font-semibold tracking-tight">Mes essais</h1>

  {#if list.error}
    <div
      role="alert"
      class="mx-8 mb-4 flex items-start gap-2 rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm"
    >
      <p class="flex-1">{list.error}</p>
      <button type="button" aria-label="Fermer" onclick={() => list.dismissError()}>
        <X size={15} />
      </button>
    </div>
  {/if}

  {#if list.essays.length === 0}
    <div class="px-8 py-16 text-center">
      <p class="text-sm text-ink-muted">Aucun essai pour l’instant.</p>
      <button
        type="button"
        onclick={createAndOpen}
        disabled={list.busy}
        class="mt-3 text-sm text-accent hover:text-accent-hover"
      >
        Commencer un essai
      </button>
    </div>
  {:else}
    <table class="w-full table-fixed border-collapse text-left">
      <thead>
        <tr class="border-y border-line">
          {#each columns as column (column.key)}
            {@const active = sort.key === column.key}
            <th
              scope="col"
              aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
              class={['py-3 text-sm font-semibold', column.class]}
            >
              <button
                type="button"
                onclick={() => (sort = toggleSort(sort, column.key))}
                class={[
                  'flex items-center gap-1.5 hover:text-ink',
                  active ? 'text-ink' : 'text-ink-muted',
                ]}
              >
                {column.label}
                {#if !active}
                  <ArrowUpDown size={13} class="text-ink-faint" />
                {:else if sort.dir === 'asc'}
                  <ArrowUp size={13} />
                {:else}
                  <ArrowDown size={13} />
                {/if}
              </button>
            </th>
          {/each}
          <th scope="col" class="w-32 pr-6"><span class="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        {#each rows as essay (essay.id)}
          <EssayRow
            {essay}
            onrename={(title) => list.rename(essay.id, title)}
            onstage={(stage) => list.setStage(essay.id, stage)}
            onduplicate={() => list.duplicate(essay.id)}
            ondelete={() => askDelete(essay)}
          />
        {/each}
      </tbody>
    </table>
  {/if}
</AppShell>

<ConfirmDialog
  bind:open={confirmOpen}
  title="Supprimer l’essai ?"
  message={`« ${toDelete?.title || UNTITLED} » et toutes ses notes seront supprimés définitivement.`}
  confirmLabel="Supprimer"
  danger
  onconfirm={() => toDelete && removeEssay(toDelete.id)}
/>
