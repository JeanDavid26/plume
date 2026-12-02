<script lang="ts">
  import { Circle, CircleCheck } from '@lucide/svelte';
  import { runsToText, type Variant } from '@plume/shared';

  let {
    variant,
    active,
    autofocus = false,
    onactivate,
    onedit,
    onpreview,
  }: {
    variant: Variant;
    active: boolean;
    autofocus?: boolean;
    onactivate: () => void;
    onedit: (text: string) => void;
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
  class="flex items-start gap-2 rounded px-1 py-1.5"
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
      'mt-0.5 shrink-0 rounded-full',
      active ? 'text-accent' : 'text-ink-faint hover:text-ink disabled:hover:text-ink-faint',
    ]}
  >
    {#if active}<CircleCheck size={17} />{:else}<Circle size={17} />{/if}
  </button>
  {#if active}
    <p class="text-ink min-w-0 flex-1 text-[13px] leading-relaxed" title="Modifiable dans le texte">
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
      class="text-ink-muted placeholder:text-ink-faint focus:text-ink min-w-0 flex-1 resize-none bg-transparent text-[13px] leading-relaxed outline-none"
    ></textarea>
  {/if}
</div>
