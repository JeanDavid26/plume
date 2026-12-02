<script lang="ts">
  import {
    MISTAKE_CATEGORIES,
    MISTAKE_FAMILIES,
    type MistakeCategory,
    type MistakeFamily,
  } from '@plume/shared';
  import type { MistakeInput } from './carnet.svelte.js';

  let {
    open = $bindable(false),
    title,
    initial,
    onsave,
  }: {
    open?: boolean;
    title: string;
    /** Valeurs de départ (exemple tiré de l'éditeur, entrée à modifier). */
    initial: Partial<MistakeInput>;
    onsave: (input: MistakeInput) => void;
  } = $props();

  const groups = (Object.keys(MISTAKE_FAMILIES) as MistakeFamily[]).map((family) => ({
    label: MISTAKE_FAMILIES[family],
    categories: (Object.keys(MISTAKE_CATEGORIES) as MistakeCategory[]).filter(
      (id) => MISTAKE_CATEGORIES[id].family === family,
    ),
  }));

  let dialog: HTMLDialogElement;
  let category = $state<MistakeCategory>('infinitif-participe');
  let example = $state('');
  let correction = $state('');
  let rule = $state('');

  // Formulaire rempli à chaque ouverture
  $effect(() => {
    if (open && !dialog.open) {
      category = initial.category ?? 'infinitif-participe';
      example = initial.example ?? '';
      correction = initial.correction ?? '';
      rule = initial.rule ?? '';
      dialog.showModal();
    }
    if (!open && dialog.open) dialog.close();
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!example.trim()) return;
    open = false;
    onsave({
      category,
      example: example.trim(),
      correction: correction.trim(),
      rule: rule.trim(),
      ...(initial.essayId ? { essayId: initial.essayId } : {}),
    });
  }

  const field =
    'w-full rounded border border-line bg-chrome px-2 py-1.5 text-sm leading-relaxed text-ink outline-none focus:border-accent';
</script>

<dialog
  bind:this={dialog}
  onclose={() => (open = false)}
  aria-label={title}
  class="m-auto w-full max-w-lg rounded-lg border border-line bg-surface-raised p-5 text-ink shadow-2xl backdrop:bg-black/60"
>
  <form onsubmit={submit} class="space-y-3.5">
    <h2 class="text-base font-medium">{title}</h2>

    <label class="block">
      <span class="mb-1 block text-xs text-ink-muted">Catégorie</span>
      <select bind:value={category} class={field}>
        {#each groups as group (group.label)}
          <optgroup label={group.label}>
            {#each group.categories as id (id)}
              <option value={id}>{MISTAKE_CATEGORIES[id].label}</option>
            {/each}
          </optgroup>
        {/each}
      </select>
      <span class="mt-1 block text-[11px] text-ink-faint">
        {MISTAKE_CATEGORIES[category].check}
      </span>
    </label>

    <label class="block">
      <span class="mb-1 block text-xs text-ink-muted">Exemple (mon texte)</span>
      <textarea bind:value={example} rows="2" required class={[field, 'resize-y']}></textarea>
    </label>

    <label class="block">
      <span class="mb-1 block text-xs text-ink-muted">Correction</span>
      <textarea bind:value={correction} rows="2" class={[field, 'resize-y']}></textarea>
    </label>

    <label class="block">
      <span class="mb-1 block text-xs text-ink-muted">Règle, ou test pour la repérer</span>
      <textarea
        bind:value={rule}
        rows="2"
        placeholder="Ex. : remplacer par « vendre » / « vendu »"
        class={[field, 'resize-y']}></textarea>
    </label>

    <div class="flex justify-end gap-2 pt-1">
      <button
        type="button"
        class="rounded-md px-3 py-1.5 text-sm text-ink-muted hover:bg-surface-hover hover:text-ink"
        onclick={() => (open = false)}
      >
        Annuler
      </button>
      <button
        type="submit"
        disabled={!example.trim()}
        class="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50"
      >
        Enregistrer
      </button>
    </div>
  </form>
</dialog>
