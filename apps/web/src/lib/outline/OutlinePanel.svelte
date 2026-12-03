<script lang="ts">
  import { tick } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import {
    ChevronDown,
    ChevronsDownUp,
    ChevronsUpDown,
    GripVertical,
    MessageSquarePlus,
    Plus,
    StickyNote,
    Archive,
  } from '@lucide/svelte';
  import { stepTarget, type MoveTarget, type OutlineSection } from '../editor/outline.js';
  import type { HighlightTarget } from '../editor/plugins/highlight.js';
  import { UNTITLED } from '../format.js';
  import { dropTarget, halfOf, type DragItem, type DropHint } from './drop.js';

  let {
    outline,
    onhover,
    onfocus,
    onmove,
    onadd,
    noteCounts = new Map(),
    onaddnote,
    onsaveforlater,
  }: {
    outline: OutlineSection[];
    /** Survol d'une carte : mettre le bloc en évidence dans l'éditeur (null : plus rien). */
    onhover: (target: HighlightTarget | null) => void;
    /** Clic ou Entrée sur une carte : aller au bloc dans l'éditeur. */
    onfocus: (target: HighlightTarget) => void;
    onmove: (target: MoveTarget) => void;
    onadd: () => void;
    /** Nombre de notes rattachées à chaque section ou paragraphe (par ID). */
    noteCounts?: ReadonlyMap<string, number>;
    onaddnote?: (target: HighlightTarget) => void;
    /** Mettre un paragraphe de côté (dans une note). */
    onsaveforlater?: (paragraphId: string) => void;
  } = $props();

  const collapsed = new SvelteSet<string>();
  const allCollapsed = $derived(outline.length > 0 && outline.every((s) => collapsed.has(s.id)));

  function toggleAll() {
    if (allCollapsed) collapsed.clear();
    else for (const s of outline) collapsed.add(s.id);
  }

  function toggle(id: string) {
    if (collapsed.has(id)) collapsed.delete(id);
    else collapsed.add(id);
  }

  // ---------- Glisser-déposer ----------

  let dragging = $state<DragItem | null>(null);
  let hint = $state<DropHint | null>(null);

  function onDragStart(event: DragEvent, item: DragItem) {
    dragging = item;
    onhover(null);
    event.dataTransfer?.setData('text/plain', item.id);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  function onDragEnd() {
    dragging = null;
    hint = null;
  }

  function overSection(event: DragEvent, sectionId: string) {
    if (!dragging) return;
    event.preventDefault();
    const card = event.currentTarget as HTMLElement;
    hint =
      dragging.kind === 'section'
        ? { on: 'section', id: sectionId, position: halfOf(event, card) }
        : { on: 'section', id: sectionId, position: 'inside' };
  }

  function overParagraph(event: DragEvent, paragraphId: string) {
    if (dragging?.kind !== 'paragraph') return; // une section se dépose sur les sections
    event.preventDefault();
    event.stopPropagation();
    hint = {
      on: 'paragraph',
      id: paragraphId,
      position: halfOf(event, event.currentTarget as HTMLElement),
    };
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    const target = dragging && hint ? dropTarget(outline, dragging, hint) : null;
    onDragEnd();
    if (target) onmove(target);
  }

  const hintClass = (on: 'section' | 'paragraph', id: string) => {
    if (!hint || hint.on !== on || hint.id !== id) return '';
    if (hint.position === 'inside') return 'ring-1 ring-accent';
    return hint.position === 'before'
      ? 'shadow-[inset_0_2px_0_var(--color-accent)]'
      : 'shadow-[inset_0_-2px_0_var(--color-accent)]';
  };

  // ---------- Clavier ----------

  let list: HTMLElement;

  async function onCardKeydown(event: KeyboardEvent, item: DragItem) {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const target = stepTarget(outline, item, event.key === 'ArrowUp' ? 'up' : 'down');
    if (!target) return;
    onmove(target);
    await tick();
    list.querySelector<HTMLElement>(`[data-card="${item.id}"]`)?.focus();
  }

  function onWindowKeydown(event: KeyboardEvent) {
    if (event.altKey && event.shiftKey && event.code === 'KeyE') {
      event.preventDefault();
      toggleAll();
    }
  }
</script>

<svelte:window onkeydown={onWindowKeydown} />

{#snippet noteCount(target: HighlightTarget)}
  {@const count = noteCounts.get(target.id) ?? 0}
  {#if count > 0}
    <span
      class="flex shrink-0 items-center gap-0.5 rounded border border-amber-500/40 px-1 text-[10px] text-warn"
      title={`${count} note${count > 1 ? 's' : ''}`}
    >
      <StickyNote size={10} />{count}
    </span>
  {/if}
{/snippet}

{#snippet addNote(target: HighlightTarget, revealClass: string)}
  {#if onaddnote}
    <button
      type="button"
      aria-label="Ajouter une note"
      title="Ajouter une note"
      onclick={() => onaddnote(target)}
      class={[
        'grid size-5 place-items-center rounded text-ink-faint hover:text-ink focus:opacity-100',
        revealClass,
      ]}
    >
      <MessageSquarePlus size={12} />
    </button>
  {/if}
{/snippet}

<div class="flex h-full flex-col">
  <div class="flex items-center justify-between px-4 pt-4 pb-3">
    <h2 class="font-title text-base font-semibold">Plan</h2>
    <button
      type="button"
      onclick={toggleAll}
      aria-label={allCollapsed ? 'Tout déplier' : 'Tout replier'}
      title={`${allCollapsed ? 'Tout déplier' : 'Tout replier'} (Alt+Maj+E)`}
      class="grid size-7 place-items-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink"
    >
      {#if allCollapsed}<ChevronsUpDown size={15} />{:else}<ChevronsDownUp size={15} />{/if}
    </button>
  </div>

  <div class="px-4 pb-3">
    <button
      type="button"
      onclick={onadd}
      class="flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
    >
      <Plus size={14} /> Nouvelle section
    </button>
  </div>

  <ol
    bind:this={list}
    class="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 pb-6"
    aria-label="Plan de l’essai"
  >
    {#each outline as section (section.id)}
      {@const isCollapsed = collapsed.has(section.id)}
      <li
        draggable="true"
        ondragstart={(e) => onDragStart(e, { kind: 'section', id: section.id })}
        ondragend={onDragEnd}
        ondragover={(e) => overSection(e, section.id)}
        ondrop={onDrop}
        class={[
          'rounded-md border border-line bg-surface-raised transition-opacity',
          dragging?.id === section.id && 'opacity-40',
          hintClass('section', section.id),
        ]}
      >
        <div
          class="group group/card flex items-start gap-1 px-2 py-2"
          role="presentation"
          onmouseenter={() => !dragging && onhover({ kind: 'section', id: section.id })}
          onmouseleave={() => onhover(null)}
        >
          <span
            class="mt-0.5 cursor-grab text-ink-faint opacity-0 group-hover:opacity-100"
            aria-hidden="true"
          >
            <GripVertical size={14} />
          </span>
          <button
            type="button"
            data-card={section.id}
            onclick={() => onfocus({ kind: 'section', id: section.id })}
            onkeydown={(e) => onCardKeydown(e, { kind: 'section', id: section.id })}
            title="Aller à la section (Alt+↑/↓ pour déplacer)"
            class={[
              'min-w-0 flex-1 rounded text-left font-title text-sm leading-snug font-medium',
              section.title ? 'text-ink' : 'text-ink-faint italic',
            ]}
          >
            <span class="line-clamp-2">{section.title || UNTITLED}</span>
          </button>
          <span class="flex shrink-0 items-center gap-1">
            {@render noteCount({ kind: 'section', id: section.id })}
            {@render addNote(
              { kind: 'section', id: section.id },
              'opacity-0 group-hover/card:opacity-100',
            )}
          </span>
          <button
            type="button"
            onclick={() => toggle(section.id)}
            aria-label={isCollapsed ? 'Déplier la section' : 'Replier la section'}
            aria-expanded={!isCollapsed}
            class="grid size-6 shrink-0 place-items-center rounded text-ink-muted hover:bg-surface-hover hover:text-ink"
          >
            <ChevronDown size={14} class={['transition-transform', isCollapsed && '-rotate-90']} />
          </button>
        </div>

        {#if !isCollapsed}
          <ol class="space-y-1 px-2 pb-2">
            {#each section.paragraphs as paragraph (paragraph.id)}
              <li
                draggable="true"
                ondragstart={(e) => {
                  e.stopPropagation();
                  onDragStart(e, { kind: 'paragraph', id: paragraph.id });
                }}
                ondragend={onDragEnd}
                ondragover={(e) => overParagraph(e, paragraph.id)}
                ondrop={onDrop}
                onmouseenter={() => !dragging && onhover({ kind: 'paragraph', id: paragraph.id })}
                onmouseleave={() => onhover(null)}
                class={[
                  'group/card relative flex items-start rounded border-l-2 border-transparent hover:border-accent hover:bg-surface-hover',
                  dragging?.id === paragraph.id && 'opacity-40',
                  hintClass('paragraph', paragraph.id),
                ]}
              >
                <button
                  type="button"
                  data-card={paragraph.id}
                  onclick={() => onfocus({ kind: 'paragraph', id: paragraph.id })}
                  onkeydown={(e) => onCardKeydown(e, { kind: 'paragraph', id: paragraph.id })}
                  title="Aller au paragraphe (Alt+↑/↓ pour déplacer)"
                  class={[
                    'min-w-0 flex-1 cursor-grab px-2 py-1.5 text-left text-xs leading-relaxed',
                    paragraph.empty ? 'text-ink-faint italic' : 'text-ink-muted',
                  ]}
                >
                  <span class="line-clamp-3">
                    {paragraph.empty ? 'Paragraphe vide' : paragraph.summary}
                  </span>
                </button>
                <!-- Le compteur a sa propre place : le texte ne passe jamais dessous -->
                <span class="mt-1.5 mr-1.5 flex shrink-0 empty:hidden">
                  {@render noteCount({ kind: 'paragraph', id: paragraph.id })}
                </span>
                <!-- Actions au survol, sur fond opaque par-dessus le texte -->
                <span
                  class="pointer-events-none absolute top-1 right-1 flex items-center gap-1 rounded bg-surface-hover pl-1 opacity-0 group-focus-within/card:pointer-events-auto group-focus-within/card:opacity-100 group-hover/card:pointer-events-auto group-hover/card:opacity-100"
                >
                  {@render addNote({ kind: 'paragraph', id: paragraph.id }, '')}
                  {#if onsaveforlater && !paragraph.empty}
                    <button
                      type="button"
                      aria-label="Mettre de côté"
                      title="Mettre de côté dans une note (Ctrl+Alt+Maj+L)"
                      onclick={() => onsaveforlater(paragraph.id)}
                      class="grid size-5 place-items-center rounded text-ink-faint hover:text-ink"
                    >
                      <Archive size={12} />
                    </button>
                  {/if}
                </span>
              </li>
            {/each}
          </ol>
        {/if}
      </li>
    {/each}
  </ol>
</div>
