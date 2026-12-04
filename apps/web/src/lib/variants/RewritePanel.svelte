<script lang="ts">
  import {
    Archive,
    Bold,
    Italic,
    MessageSquarePlus,
    PenLine,
    Plus,
    Underline,
  } from '@lucide/svelte';
  import type { SentenceOutlineSection } from '../editor/outline.js';
  import { sectionColors, sectionColorVar } from '../outline/section-colors.js';
  import type { VariantView } from './variants.svelte.js';
  import VariantRow from './VariantRow.svelte';

  export type FormatMark = 'bold' | 'italic' | 'underline';

  let {
    sections,
    selectedId,
    focusVariantId = null,
    variantsOf,
    countOf,
    onselect,
    onadd,
    onedit,
    onactivate,
    ondelete,
    onpreview,
    onformat,
    onsaveforlater,
    onaddnote,
  }: {
    sections: SentenceOutlineSection[];
    /** Phrase travaillée (celle du curseur). */
    selectedId: string | null;
    /** Variante qui vient d'être créée, à mettre au focus. */
    focusVariantId?: string | null;
    variantsOf: (sentenceId: string) => VariantView;
    countOf: (sentenceId: string) => number;
    onselect: (sentenceId: string) => void;
    onadd: (sentenceId: string) => void;
    onedit: (sentenceId: string, variantId: string, text: string) => void;
    onactivate: (sentenceId: string, variantId: string) => void;
    ondelete: (sentenceId: string, variantId: string) => void;
    onpreview: (sentenceId: string, variantId: string | null) => void;
    /** Gras, italique, souligné sur la phrase travaillée (ou la sélection) dans le texte. */
    onformat: (mark: FormatMark) => void;
    /** Mettre la phrase de côté (dans une note). */
    onsaveforlater?: (sentenceId: string) => void;
    /** Ajouter une note sur la phrase. */
    onaddnote?: (sentenceId: string) => void;
  } = $props();

  let list: HTMLElement;

  // La phrase sélectionnée reste visible dans le panneau quand le curseur bouge
  $effect(() => {
    if (!selectedId) return;
    list
      ?.querySelector<HTMLElement>(`[data-sentence="${selectedId}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  });
  // Même couleur de section que dans le plan et l'éditeur
  const colors = $derived(sectionColors(sections.map((s) => s.id)));

  const formats: { mark: FormatMark; label: string; icon: typeof Bold }[] = [
    { mark: 'bold', label: 'Gras (Ctrl+B)', icon: Bold },
    { mark: 'italic', label: 'Italique (Ctrl+I)', icon: Italic },
    { mark: 'underline', label: 'Souligné (Ctrl+U)', icon: Underline },
  ];
</script>

{#snippet tool(label: string, onclick: () => void, Icon: typeof Bold)}
  <button
    type="button"
    {onclick}
    disabled={!selectedId}
    aria-label={label}
    title={label}
    class="grid size-8 place-items-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink disabled:opacity-40 disabled:hover:bg-transparent"
  >
    <Icon size={16} />
  </button>
{/snippet}

<div class="flex h-full flex-col">
  <div class="px-5 pt-5 pb-2">
    <h2 class="font-title text-lg font-semibold">Réécriture</h2>
    <p class="mt-1 text-xs text-ink-faint">
      Choisissez une phrase, écrivez des variantes, comparez-les dans le paragraphe (survol) et
      gardez la meilleure.
    </p>
  </div>

  <!-- Outils de la phrase travaillée -->
  <div
    class="flex items-center gap-0.5 border-b border-line px-4 pb-2"
    role="toolbar"
    aria-label="Outils de la phrase"
  >
    {#each formats as f (f.mark)}
      {@render tool(f.label, () => onformat(f.mark), f.icon)}
    {/each}
    <span class="mx-1.5 h-5 w-px bg-line" aria-hidden="true"></span>
    {#if onsaveforlater}
      {@render tool(
        'Mettre la phrase de côté dans une note (Ctrl+Alt+L)',
        () => selectedId && onsaveforlater(selectedId),
        Archive,
      )}
    {/if}
    {#if onaddnote}
      {@render tool(
        'Ajouter une note sur la phrase',
        () => selectedId && onaddnote(selectedId),
        MessageSquarePlus,
      )}
    {/if}
  </div>

  <div bind:this={list} class="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-4">
    {#each sections as section (section.id)}
      <section aria-label={section.title || 'Section sans titre'}>
        {#if section.title}
          <h3 class="mb-2 flex items-center gap-2 font-title text-[15px] font-semibold text-ink">
            <span
              class="size-2.5 shrink-0 rounded-full"
              style:background={sectionColorVar(colors.get(section.id) ?? 0)}
              aria-hidden="true"
            ></span>
            {section.title}
          </h3>
        {/if}
        <!-- Liste à plat : un espace plus grand sépare deux paragraphes -->
        <div class="space-y-4">
          {#each section.paragraphs as paragraph (paragraph.id)}
            {#if paragraph.sentences.length > 0}
              <ol class="space-y-1">
                {#each paragraph.sentences as sentence (sentence.id)}
                  {@const selected = sentence.id === selectedId}
                  {@const count = countOf(sentence.id)}
                  <li data-sentence={sentence.id}>
                    {#if selected}
                      {@const view = variantsOf(sentence.id)}
                      <div
                        class="rounded-lg border border-line bg-surface-raised px-2 py-2"
                        aria-label="Variantes de la phrase"
                      >
                        {#each view.variants as variant (variant.id)}
                          <VariantRow
                            {variant}
                            active={variant.id === view.activeVariantId}
                            autofocus={variant.id === focusVariantId}
                            onactivate={() => onactivate(sentence.id, variant.id)}
                            onedit={(text) => onedit(sentence.id, variant.id, text)}
                            ondelete={() => ondelete(sentence.id, variant.id)}
                            onpreview={(on) =>
                              onpreview(
                                sentence.id,
                                on && variant.id !== view.activeVariantId ? variant.id : null,
                              )}
                          />
                        {/each}
                        <button
                          type="button"
                          onclick={() => onadd(sentence.id)}
                          aria-label="Ajouter une variante"
                          title="Ajouter une variante"
                          class="mt-1 ml-1 grid size-8 place-items-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink"
                        >
                          <Plus size={18} />
                        </button>
                      </div>
                    {:else}
                      <button
                        type="button"
                        onclick={() => onselect(sentence.id)}
                        class="flex w-full items-start gap-2 rounded-md px-3 py-2 text-left text-sm leading-relaxed text-ink hover:bg-surface-hover"
                      >
                        <span class="min-w-0 flex-1">{sentence.text.trim()}</span>
                        {#if count > 1}
                          <span
                            class="mt-0.5 flex shrink-0 items-center gap-0.5 rounded border border-accent/40 px-1 text-[11px] text-accent"
                            title={`${count} variantes`}
                          >
                            <PenLine size={11} />{count}
                          </span>
                        {/if}
                      </button>
                    {/if}
                  </li>
                {/each}
              </ol>
            {/if}
          {/each}
        </div>
      </section>
    {/each}
  </div>
</div>
