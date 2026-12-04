<script lang="ts">
  import { tick } from 'svelte';
  import { Archive, GripVertical, LocateFixed, Trash2 } from '@lucide/svelte';
  import type { SentenceOutlineSection } from '../editor/outline.js';
  import type { HighlightTarget } from '../editor/plugins/highlight.js';
  import { UNTITLED } from '../format.js';
  import { halfOf } from '../outline/drop.js';
  import { sectionColors, sectionColorVar } from '../outline/section-colors.js';
  import {
    reorderDropTarget,
    reorderStep,
    type ReorderHint,
    type ReorderItem,
    type ReorderTarget,
  } from './moves.js';

  let {
    sections,
    onmove,
    onhover,
    onfocus,
    onsaveforlater,
    onremoveparagraph,
  }: {
    sections: SentenceOutlineSection[];
    onmove: (target: ReorderTarget) => void;
    onhover: (target: HighlightTarget | null) => void;
    onfocus: (target: HighlightTarget) => void;
    /** Mettre une phrase ou un paragraphe de côté (dans une note). */
    onsaveforlater?: (target: { kind: 'sentence' | 'paragraph'; id: string }) => void;
    /** Supprimer un paragraphe vide (pas le seul de sa section). */
    onremoveparagraph?: (paragraphId: string) => void;
  } = $props();

  let dragging = $state<ReorderItem | null>(null);
  let hint = $state<ReorderHint | null>(null);
  let list: HTMLElement;

  function start(event: DragEvent, item: ReorderItem) {
    event.stopPropagation();
    dragging = item;
    onhover(null);
    event.dataTransfer?.setData('text/plain', item.id);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  function end() {
    dragging = null;
    hint = null;
  }

  /** Accepte le survol si `next` est une indication valable pour l'élément glissé. */
  function over(event: DragEvent, next: ReorderHint | null) {
    if (!dragging || !next) return;
    event.preventDefault();
    event.stopPropagation();
    hint = next;
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    const target = dragging && hint ? reorderDropTarget(sections, dragging, hint) : null;
    end();
    if (target) onmove(target);
  }

  const half = (event: DragEvent) => halfOf(event, event.currentTarget as HTMLElement);

  function hintClass(on: ReorderHint['on'], id: string): string {
    if (!hint || hint.on !== on || hint.id !== id) return '';
    if (hint.position === 'inside') return 'ring-1 ring-reorder';
    return hint.position === 'before'
      ? 'shadow-[inset_0_2px_0_var(--color-reorder)]'
      : 'shadow-[inset_0_-2px_0_var(--color-reorder)]';
  }

  async function onkeydown(event: KeyboardEvent, item: ReorderItem) {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const target = reorderStep(sections, item, event.key === 'ArrowUp' ? 'up' : 'down');
    if (!target) return;
    onmove(target);
    await tick();
    list.querySelector<HTMLElement>(`[data-card="${item.id}"]`)?.focus();
  }

  const isDragged = (id: string) => dragging?.id === id;
  // Même couleur de section que dans le plan et l'éditeur
  const colors = $derived(sectionColors(sections.map((s) => s.id)));
</script>

<div class="flex h-full flex-col">
  <div class="px-5 pt-5 pb-2">
    <h2 class="font-title text-lg font-semibold">Réorganisation</h2>
    <p class="mt-1 text-xs text-ink-faint">
      Glissez sections, paragraphes et phrases, ou Alt+↑/↓ sur une carte.
    </p>
  </div>

  <ol
    bind:this={list}
    class="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 pt-2 pb-6"
    aria-label="Structure de l’essai"
  >
    {#each sections as section (section.id)}
      <li
        draggable="true"
        ondragstart={(e) => start(e, { kind: 'section', id: section.id })}
        ondragend={end}
        ondragover={(e) =>
          over(
            e,
            dragging?.kind === 'section'
              ? { on: 'section', id: section.id, position: half(e) }
              : null,
          )}
        ondrop={drop}
        class={[
          'rounded-md transition-opacity',
          isDragged(section.id) && 'opacity-40',
          hintClass('section', section.id),
        ]}
      >
        <!-- Titre de section dans sa propre carte, au-dessus de ses paragraphes -->
        <div
          class="group flex items-center gap-2 rounded-lg border border-line bg-surface-raised px-3 py-3"
          role="presentation"
          ondragover={(e) =>
            over(
              e,
              dragging?.kind === 'paragraph'
                ? { on: 'section', id: section.id, position: 'inside' }
                : null,
            )}
          ondrop={drop}
          onmouseenter={() => !dragging && onhover({ kind: 'section', id: section.id })}
          onmouseleave={() => onhover(null)}
        >
          <span
            class="cursor-grab text-ink-faint opacity-0 group-hover:opacity-100"
            aria-hidden="true"
          >
            <GripVertical size={14} />
          </span>
          <span
            class="size-2.5 shrink-0 rounded-full"
            style:background={sectionColorVar(colors.get(section.id) ?? 0)}
            aria-hidden="true"
          ></span>
          <button
            type="button"
            data-card={section.id}
            onclick={() => onfocus({ kind: 'section', id: section.id })}
            onkeydown={(e) => onkeydown(e, { kind: 'section', id: section.id })}
            class={[
              'min-w-0 flex-1 truncate text-left font-title text-[15px] font-semibold',
              section.title ? 'text-ink' : 'text-ink-faint italic',
            ]}
            title="Section (Alt+↑/↓ pour déplacer)"
          >
            {section.title || UNTITLED}
          </button>
        </div>

        <ol class="mt-2 space-y-2">
          {#each section.paragraphs as paragraph, index (paragraph.id)}
            <li
              draggable="true"
              ondragstart={(e) => start(e, { kind: 'paragraph', id: paragraph.id })}
              ondragend={end}
              ondragover={(e) =>
                over(
                  e,
                  dragging?.kind === 'paragraph'
                    ? { on: 'paragraph', id: paragraph.id, position: half(e) }
                    : dragging?.kind === 'sentence'
                      ? { on: 'paragraph', id: paragraph.id, position: 'inside' }
                      : null,
                )}
              ondrop={drop}
              onmouseenter={() => !dragging && onhover({ kind: 'paragraph', id: paragraph.id })}
              onmouseleave={() => onhover(null)}
              class={[
                'group/para relative rounded-lg border border-line bg-surface-raised py-1.5 pr-9 pl-1.5 transition-[opacity,background-color] hover:bg-surface-hover/60',
                isDragged(paragraph.id) && 'border-reorder opacity-40',
                hintClass('paragraph', paragraph.id),
              ]}
            >
              <!-- Actions du paragraphe : colonne réservée à droite (le texte ne passe jamais
                   dessous), visibles au survol ou au focus clavier, sans étiquette -->
              <div
                class={[
                  'absolute top-1.5 right-1.5 flex items-center gap-0.5 text-ink-faint opacity-0 group-hover/para:opacity-100 focus-within:opacity-100',
                  // Carte vide trop basse pour une colonne : les actions en ligne
                  paragraph.sentences.length > 0 ? 'flex-col' : 'flex-row',
                ]}
              >
                <span class="grid size-6 cursor-grab place-items-center" aria-hidden="true">
                  <GripVertical size={13} />
                </span>
                <button
                  type="button"
                  data-card={paragraph.id}
                  onclick={() => onfocus({ kind: 'paragraph', id: paragraph.id })}
                  onkeydown={(e) => onkeydown(e, { kind: 'paragraph', id: paragraph.id })}
                  aria-label={`Paragraphe ${index + 1}`}
                  title="Aller au paragraphe (Alt+↑/↓ pour déplacer)"
                  class="grid size-6 place-items-center rounded hover:text-ink"
                >
                  <LocateFixed size={13} />
                </button>
                {#if onsaveforlater && paragraph.sentences.length > 0}
                  <button
                    type="button"
                    aria-label="Mettre le paragraphe de côté"
                    title="Mettre le paragraphe de côté dans une note"
                    onclick={() => onsaveforlater({ kind: 'paragraph', id: paragraph.id })}
                    class="grid size-6 place-items-center rounded hover:text-ink"
                  >
                    <Archive size={13} />
                  </button>
                {/if}
                {#if onremoveparagraph && paragraph.sentences.length === 0 && section.paragraphs.length > 1}
                  <button
                    type="button"
                    aria-label="Supprimer le paragraphe vide"
                    title="Supprimer le paragraphe vide"
                    onclick={() => onremoveparagraph(paragraph.id)}
                    class="grid size-6 place-items-center rounded hover:text-danger"
                  >
                    <Trash2 size={13} />
                  </button>
                {/if}
              </div>
              {#if paragraph.sentences.length === 0}
                <p class="px-2.5 py-2 text-sm text-ink-faint italic">Paragraphe vide</p>
              {:else}
                <ol class="space-y-1.5">
                  {#each paragraph.sentences as sentence (sentence.id)}
                    <li
                      draggable="true"
                      ondragstart={(e) => start(e, { kind: 'sentence', id: sentence.id })}
                      ondragend={end}
                      ondragover={(e) =>
                        over(
                          e,
                          dragging?.kind === 'sentence'
                            ? { on: 'sentence', id: sentence.id, position: half(e) }
                            : null,
                        )}
                      ondrop={drop}
                      onmouseenter={() =>
                        !dragging && onhover({ kind: 'sentence', id: sentence.id })}
                      onmouseleave={() => onhover(null)}
                      class={[
                        'group/sentence relative rounded border-l-2 border-transparent hover:border-reorder hover:bg-surface-hover',
                        isDragged(sentence.id) && 'opacity-40',
                        hintClass('sentence', sentence.id),
                      ]}
                    >
                      <button
                        type="button"
                        data-card={sentence.id}
                        onclick={() => onfocus({ kind: 'sentence', id: sentence.id })}
                        onkeydown={(e) => onkeydown(e, { kind: 'sentence', id: sentence.id })}
                        class="w-full cursor-grab px-2.5 py-2 text-left text-sm leading-relaxed text-ink"
                        title="Phrase (Alt+↑/↓ pour déplacer)"
                      >
                        <span class="line-clamp-3">{sentence.text.trim()}</span>
                      </button>
                    </li>
                  {/each}
                </ol>
              {/if}
            </li>
          {/each}
        </ol>
      </li>
    {/each}
  </ol>
</div>
