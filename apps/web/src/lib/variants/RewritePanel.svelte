<script lang="ts">
  import { Archive, PenLine, Plus } from '@lucide/svelte';
  import type { SentenceOutlineSection } from '../editor/outline.js';
  import { UNTITLED } from '../format.js';
  import { sectionColors, sectionColorVar } from '../outline/section-colors.js';
  import type { VariantView } from './variants.svelte.js';
  import VariantRow from './VariantRow.svelte';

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
    onpreview,
    onsaveforlater,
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
    onpreview: (sentenceId: string, variantId: string | null) => void;
    /** Mettre la phrase de côté (dans une note). */
    onsaveforlater?: (sentenceId: string) => void;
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
</script>

<div class="flex h-full flex-col">
  <div class="px-5 pt-5 pb-1">
    <h2 class="font-title text-lg font-semibold">Réécriture</h2>
    <p class="mt-1 text-xs text-ink-faint">
      Choisissez une phrase, écrivez des variantes, comparez-les dans le paragraphe (survol) et
      gardez la meilleure.
    </p>
  </div>

  <div bind:this={list} class="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-3">
    {#each sections as section (section.id)}
      <section aria-label={section.title || UNTITLED}>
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
        <div class="space-y-2">
          {#each section.paragraphs as paragraph (paragraph.id)}
            {#if paragraph.sentences.length > 0}
              <ol class="space-y-1 rounded-md border border-line bg-surface-raised p-1">
                {#each paragraph.sentences as sentence (sentence.id)}
                  {@const selected = sentence.id === selectedId}
                  {@const count = countOf(sentence.id)}
                  <li data-sentence={sentence.id}>
                    {#if selected}
                      {@const view = variantsOf(sentence.id)}
                      <div
                        class="rounded border border-accent/40 bg-surface p-2"
                        aria-label="Variantes de la phrase"
                      >
                        <div class="mb-1 flex items-center justify-between text-xs text-ink-faint">
                          <span>
                            {view.variants.length} variante{view.variants.length > 1 ? 's' : ''}
                          </span>
                          {#if onsaveforlater}
                            <button
                              type="button"
                              onclick={() => onsaveforlater(sentence.id)}
                              title="Mettre la phrase de côté dans une note (Ctrl+Alt+L)"
                              class="flex items-center gap-1 rounded px-1 hover:bg-surface-hover hover:text-ink"
                            >
                              <Archive size={11} /> Mettre de côté
                            </button>
                          {/if}
                        </div>
                        {#each view.variants as variant (variant.id)}
                          <VariantRow
                            {variant}
                            active={variant.id === view.activeVariantId}
                            autofocus={variant.id === focusVariantId}
                            onactivate={() => onactivate(sentence.id, variant.id)}
                            onedit={(text) => onedit(sentence.id, variant.id, text)}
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
                          class="mt-1 ml-1 grid size-6 place-items-center rounded text-ink-muted hover:bg-surface-hover hover:text-ink"
                        >
                          <Plus size={15} />
                        </button>
                      </div>
                    {:else}
                      <button
                        type="button"
                        onclick={() => onselect(sentence.id)}
                        class="flex w-full items-start gap-2 rounded px-2.5 py-2 text-left text-sm leading-relaxed text-ink hover:bg-surface-hover"
                      >
                        <span class="line-clamp-2 min-w-0 flex-1">{sentence.text.trim()}</span>
                        {#if count > 1}
                          <span
                            class="mt-0.5 flex shrink-0 items-center gap-0.5 rounded border border-accent/40 px-1 text-[11px] text-accent"
                            title={`${count} variantes`}
                          >
                            <PenLine size={10} />{count}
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
