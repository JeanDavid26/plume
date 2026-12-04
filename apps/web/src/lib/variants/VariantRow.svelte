<script lang="ts">
  import { Check, Trash2 } from '@lucide/svelte';
  import { runsToText, type Variant } from '@plume/shared';

  let {
    variant,
    active,
    autofocus = false,
    onactivate,
    onedit,
    ondelete,
    onpreview,
  }: {
    variant: Variant;
    active: boolean;
    autofocus?: boolean;
    onactivate: () => void;
    onedit: (text: string) => void;
    /** Supprimer la variante (inactive seulement). */
    ondelete?: () => void;
    onpreview: (on: boolean) => void;
  } = $props();

  const text = $derived(runsToText(variant.runs).trim());
  let textarea = $state<HTMLTextAreaElement>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  function autosize() {
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${textarea.scrollHeight}px`;
  }

  $effect(() => {
    autosize();
    if (autofocus) textarea?.focus();
  });

  function oninput(event: Event & { currentTarget: HTMLTextAreaElement }) {
    autosize();
    const value = event.currentTarget.value;
    clearTimeout(timer);
    timer = setTimeout(() => onedit(value), 300);
  }

  function flushEdit() {
    if (timer && textarea) {
      clearTimeout(timer);
      timer = undefined;
      onedit(textarea.value);
    }
  }
</script>

<div
  class="group/variant flex items-start gap-2.5 rounded-md px-2 py-2 hover:bg-surface-hover/60"
  role="group"
  aria-label={active ? 'Variante active' : 'Variante'}
  data-variant={variant.id}
  onmouseenter={() => {
    // La saisie en attente d'abord : l'aperçu montre le texte tel qu'il est tapé
    flushEdit();
    onpreview(true);
  }}
  onmouseleave={() => onpreview(false)}
>
  <button
    type="button"
    aria-label={active ? 'Variante active' : 'Choisir cette variante'}
    aria-pressed={active}
    disabled={active || !text}
    onclick={() => {
      flushEdit();
      onactivate();
    }}
    title={active ? 'Variante active' : text ? 'Choisir cette variante' : 'Variante vide'}
    class={[
      // Bouton radio : rond plein vert coché pour la variante active, gris pour les autres
      'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full transition-colors',
      active
        ? 'bg-accent text-white'
        : 'bg-surface-hover ring-1 ring-line hover:ring-accent disabled:hover:ring-line',
    ]}
  >
    {#if active}<Check size={13} strokeWidth={3} />{/if}
  </button>
  {#if active}
    <p class="min-w-0 flex-1 text-sm leading-relaxed text-ink" title="Modifiable dans le texte">
      {text}
    </p>
  {:else}
    <textarea
      bind:this={textarea}
      value={text}
      {oninput}
      onblur={flushEdit}
      rows="1"
      aria-label="Texte de la variante"
      placeholder="Nouvelle variante…"
      class="min-w-0 flex-1 resize-none bg-transparent text-sm leading-relaxed text-ink outline-none placeholder:text-ink-faint"
    ></textarea>
    {#if ondelete}
      <button
        type="button"
        onclick={ondelete}
        aria-label="Supprimer la variante"
        title="Supprimer la variante"
        class="grid size-6 shrink-0 place-items-center rounded text-ink-faint opacity-0 group-hover/variant:opacity-100 hover:text-danger focus:opacity-100"
      >
        <Trash2 size={14} />
      </button>
    {/if}
  {/if}
</div>
