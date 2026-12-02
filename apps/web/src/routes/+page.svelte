<script lang="ts">
  import { resolve } from '$app/paths';
  import { goto } from '$app/navigation';
  import { Plus, X } from '@lucide/svelte';
  import type { EssaySummary } from '@plume/shared';
  import { createApi } from '#lib/api/client.js';
  import AppHeader from '#lib/components/AppHeader.svelte';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import EssayRow from '#lib/essays/EssayRow.svelte';
  import { EssayList } from '#lib/essays/essay-list.svelte.js';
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

  function askDelete(essay: EssaySummary) {
    toDelete = essay;
    confirmOpen = true;
  }
</script>

<svelte:head><title>Essais · Plume</title></svelte:head>

<div class="flex min-h-screen flex-col">
  <AppHeader>
    {#snippet breadcrumb()}
      <span class="text-ink">Essais</span>
    {/snippet}
    {#snippet actions()}
      <button
        type="button"
        onclick={createAndOpen}
        disabled={list.busy}
        class="flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-60"
      >
        <Plus size={15} /> Nouvel essai
      </button>
    {/snippet}
  </AppHeader>

  <main class="flex-1 p-3 pt-0">
    <div class="mx-auto mt-3 max-w-3xl rounded-lg border border-line bg-surface p-6">
      <h1 class="mb-4 font-title text-xl font-semibold">Essais</h1>

      {#if list.error}
        <div
          role="alert"
          class="mb-4 flex items-start gap-2 rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm"
        >
          <p class="flex-1">{list.error}</p>
          <button type="button" aria-label="Fermer" onclick={() => list.dismissError()}>
            <X size={15} />
          </button>
        </div>
      {/if}

      {#if list.essays.length === 0}
        <div class="py-16 text-center">
          <p class="text-sm text-ink-muted">Aucun essai pour l’instant.</p>
          <button
            type="button"
            onclick={createAndOpen}
            class="mt-3 text-sm text-accent hover:text-accent-hover"
          >
            Commencer un essai
          </button>
        </div>
      {:else}
        <ul class="space-y-2.5">
          {#each list.essays as essay (essay.id)}
            <EssayRow
              {essay}
              onrename={(title) => list.rename(essay.id, title)}
              onduplicate={() => list.duplicate(essay.id)}
              ondelete={() => askDelete(essay)}
            />
          {/each}
        </ul>
      {/if}
    </div>
  </main>
</div>

<ConfirmDialog
  bind:open={confirmOpen}
  title="Supprimer l’essai ?"
  message={`« ${toDelete?.title || UNTITLED} » et toutes ses notes seront supprimés définitivement.`}
  confirmLabel="Supprimer"
  danger
  onconfirm={() => toDelete && removeEssay(toDelete.id)}
/>
