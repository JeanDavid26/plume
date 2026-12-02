<script lang="ts">
  import { CheckCheck, Pencil, Plus, RotateCcw, Trash2, X } from '@lucide/svelte';
  import { MISTAKE_CATEGORIES, type Mistake } from '@plume/shared';
  import { createApi } from '#lib/api/client.js';
  import AppHeader from '#lib/components/AppHeader.svelte';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import IconButton from '#lib/components/IconButton.svelte';
  import { Carnet, type MistakeInput } from '#lib/carnet/carnet.svelte.js';
  import MistakeDialog from '#lib/carnet/MistakeDialog.svelte';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();

  // svelte-ignore state_referenced_locally
  const carnet = new Carnet(createApi(), data.mistakes);
  // svelte-ignore state_referenced_locally
  if (data.loadError) carnet.error = data.loadError;

  let dialogOpen = $state(false);
  let editing = $state<Mistake | null>(null);
  let toDelete = $state<Mistake | null>(null);
  let confirmOpen = $state(false);

  function openNew() {
    editing = null;
    dialogOpen = true;
  }

  function openEdit(mistake: Mistake) {
    editing = mistake;
    dialogOpen = true;
  }

  function save(input: MistakeInput) {
    if (editing) void carnet.edit(editing.id, input);
    else void carnet.add(input);
  }
</script>

<svelte:head><title>Carnet d’erreurs · Plume</title></svelte:head>

{#snippet entry(mistake: Mistake)}
  {@const category = MISTAKE_CATEGORIES[mistake.category]}
  <li class="group rounded-lg border border-line bg-surface-raised/40 px-4 py-3">
    <div class="flex items-start justify-between gap-3">
      <span class="rounded bg-surface-hover px-1.5 py-0.5 text-[11px] text-ink-muted">
        {category.label}
      </span>
      <div class="flex gap-0.5 opacity-60 group-hover:opacity-100 focus-within:opacity-100">
        <IconButton label="Modifier" onclick={() => openEdit(mistake)}>
          <Pencil size={14} />
        </IconButton>
        {#if mistake.status === 'active'}
          <IconButton label="Acquise" onclick={() => carnet.setStatus(mistake.id, 'learned')}>
            <CheckCheck size={14} />
          </IconButton>
        {:else}
          <IconButton
            label="Remettre à surveiller"
            onclick={() => carnet.setStatus(mistake.id, 'active')}
          >
            <RotateCcw size={14} />
          </IconButton>
        {/if}
        <IconButton
          label="Supprimer"
          danger
          onclick={() => {
            toDelete = mistake;
            confirmOpen = true;
          }}
        >
          <Trash2 size={14} />
        </IconButton>
      </div>
    </div>
    <dl class="mt-2 space-y-1.5 text-sm leading-relaxed">
      <div class="flex gap-2">
        <dt class="w-20 shrink-0 text-ink-faint">J’écris</dt>
        <dd class="text-danger/90">{mistake.example}</dd>
      </div>
      {#if mistake.correction}
        <div class="flex gap-2">
          <dt class="w-20 shrink-0 text-ink-faint">Correction</dt>
          <dd class="text-accent-hover">{mistake.correction}</dd>
        </div>
      {/if}
      {#if mistake.rule}
        <div class="flex gap-2">
          <dt class="w-20 shrink-0 text-ink-faint">Règle</dt>
          <dd class="text-ink-muted">{mistake.rule}</dd>
        </div>
      {/if}
    </dl>
  </li>
{/snippet}

<div class="flex min-h-screen flex-col">
  <AppHeader>
    {#snippet breadcrumb()}
      <span class="text-ink">Carnet d’erreurs</span>
    {/snippet}
    {#snippet actions()}
      <button
        type="button"
        onclick={openNew}
        class="flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-hover"
      >
        <Plus size={15} /> Nouvelle erreur
      </button>
    {/snippet}
  </AppHeader>

  <main class="flex-1 p-3 pt-0">
    <div class="mx-auto mt-3 max-w-3xl rounded-lg border border-line bg-surface p-6">
      <h1 class="font-title text-xl font-semibold">Carnet d’erreurs</h1>
      <p class="mt-1.5 text-sm text-ink-muted">
        Mes erreurs récurrentes, avec un exemple tiré de mes textes et la règle pour les repérer. À
        relire avant la relecture finale. Une erreur qui ne revient plus passe dans « Acquises ».
        Depuis un essai : Ctrl+Alt+E ajoute la sélection (ou la phrase) au carnet.
      </p>

      {#if carnet.error}
        <div
          role="alert"
          class="mt-4 flex items-start gap-2 rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm"
        >
          <p class="flex-1">{carnet.error}</p>
          <button type="button" aria-label="Fermer" onclick={() => carnet.dismissError()}>
            <X size={15} />
          </button>
        </div>
      {/if}

      {#if carnet.mistakes.length === 0}
        <div class="py-14 text-center">
          <p class="text-sm text-ink-muted">Le carnet est vide.</p>
          <div class="mt-3 flex justify-center gap-4 text-sm">
            <button
              type="button"
              disabled={carnet.busy}
              onclick={() => carnet.importStarter()}
              class="text-accent hover:text-accent-hover disabled:opacity-50"
            >
              Importer mon carnet de départ
            </button>
            <button type="button" onclick={openNew} class="text-ink-muted hover:text-ink">
              Ajouter une erreur
            </button>
          </div>
        </div>
      {:else}
        <section class="mt-6" aria-labelledby="actives-titre">
          <h2 id="actives-titre" class="mb-3 text-[11px] tracking-wide text-ink-faint uppercase">
            À surveiller ({carnet.active.length})
          </h2>
          {#if carnet.active.length}
            <ul class="space-y-2.5">
              {#each carnet.active as mistake (mistake.id)}{@render entry(mistake)}{/each}
            </ul>
          {:else}
            <p class="text-sm text-ink-muted">Plus rien à surveiller. Bravo.</p>
          {/if}
        </section>

        {#if carnet.learned.length}
          <section class="mt-8" aria-labelledby="acquises-titre">
            <h2 id="acquises-titre" class="mb-3 text-[11px] tracking-wide text-ink-faint uppercase">
              Acquises ({carnet.learned.length})
            </h2>
            <ul class="space-y-2.5 opacity-75">
              {#each carnet.learned as mistake (mistake.id)}{@render entry(mistake)}{/each}
            </ul>
          </section>
        {/if}
      {/if}
    </div>
  </main>
</div>

<MistakeDialog
  bind:open={dialogOpen}
  title={editing ? 'Modifier l’erreur' : 'Nouvelle erreur'}
  initial={editing ?? {}}
  onsave={save}
/>

<ConfirmDialog
  bind:open={confirmOpen}
  title="Supprimer l’erreur ?"
  message="Elle disparaît du carnet. Pour la garder comme progrès, marque-la plutôt « acquise »."
  confirmLabel="Supprimer"
  danger
  onconfirm={() => toDelete && carnet.remove(toDelete.id)}
/>
