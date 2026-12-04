<script lang="ts">
  import { tick } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import {
    Archive,
    ChevronDown,
    ChevronsDownUp,
    ChevronsUpDown,
    GripVertical,
    MessageSquarePlus,
    Plus,
    StickyNote,
    Trash2,
    X,
  } from '@lucide/svelte';
  import RunsText from '../components/RunsText.svelte';
  import { stepTarget, type MoveTarget, type OutlineSection } from '../editor/outline.js';
  import type { HighlightTarget } from '../editor/plugins/highlight.js';
  import { UNTITLED } from '../format.js';
  import { dropTarget, halfOf, type DragItem, type DropHint } from './drop.js';
  import { sectionColors, sectionColorVar } from './section-colors.js';

  let {
    outline,
    expanded,
    onhover,
    onfocus,
    onmove,
    onadd,
    noteCounts = new Map(),
    onaddnote,
    onsaveforlater,
    onremoveparagraph,
  }: {
    outline: OutlineSection[];
    /**
     * Sections dépliées (repliées par défaut). Partagé avec l'éditeur, qui marque d'un filet
     * les sections détaillées dans le plan.
     */
    expanded: SvelteSet<string>;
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
    /** Supprimer un paragraphe vide (pas le seul de sa section). */
    onremoveparagraph?: (paragraphId: string) => void;
  } = $props();

  const anyExpanded = $derived(outline.some((s) => expanded.has(s.id)));
  // Une couleur par section, la même que le filet de ses paragraphes dans l'éditeur
  const colors = $derived(sectionColors(outline.map((s) => s.id)));

  function toggleAll() {
    if (anyExpanded) expanded.clear();
    else for (const s of outline) expanded.add(s.id);
  }

  function toggle(id: string) {
    if (expanded.has(id)) expanded.delete(id);
    else expanded.add(id);
  }

  // Une section qui apparaît (Nouvelle section, Ctrl+Entrée) s'ouvre : on va y écrire.
  // Les sections du premier plan non vide (chargement de l'essai) restent repliées.
  const known = new Set<string>();
  let seeded = false;
  $effect(() => {
    if (outline.length === 0) return;
    for (const s of outline) {
      if (known.has(s.id)) continue;
      known.add(s.id);
      if (seeded) expanded.add(s.id);
    }
    seeded = true;
  });

  // ---------- Bandeau d'aide (refermé une fois pour toutes) ----------

  const TIP_KEY = 'plume-outline-tip-dismissed';
  let showTip = $state(readTip());
  function readTip(): boolean {
    try {
      return localStorage.getItem(TIP_KEY) !== '1';
    } catch {
      return true;
    }
  }
  function dismissTip() {
    showTip = false;
    try {
      localStorage.setItem(TIP_KEY, '1');
    } catch {
      // Stockage indisponible : le bandeau reviendra au prochain chargement
    }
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
      class="flex shrink-0 items-center gap-0.5 rounded border border-amber-500/40 px-1 text-[11px] text-warn"
      title={`${count} note${count > 1 ? 's' : ''}`}
    >
      <StickyNote size={11} />{count}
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
        'grid size-6 place-items-center rounded text-ink-faint hover:text-ink focus:opacity-100',
        revealClass,
      ]}
    >
      <MessageSquarePlus size={14} />
    </button>
  {/if}
{/snippet}

<div class="flex h-full flex-col">
  <div class="flex items-center justify-between px-5 pt-5 pb-3">
    <h2 class="font-title text-lg font-semibold">Plan</h2>
    <button
      type="button"
      onclick={toggleAll}
      aria-label={anyExpanded ? 'Tout replier' : 'Tout déplier'}
      title={`${anyExpanded ? 'Tout replier' : 'Tout déplier'} (Alt+Maj+E)`}
      class="grid size-8 place-items-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink"
    >
      {#if anyExpanded}<ChevronsDownUp size={16} />{:else}<ChevronsUpDown size={16} />{/if}
    </button>
  </div>

  {#if showTip}
    <div
      class="mx-5 mb-4 flex items-start gap-2 rounded-md border border-accent/40 bg-accent-soft/40 px-3 py-2.5 text-[13px] leading-relaxed text-ink-muted"
    >
      <p class="flex-1">
        Le plan donne la structure de l’essai : une carte par section. Déplie une section pour voir
        ses paragraphes, glisse les cartes pour réorganiser (ou Alt+↑/↓).
      </p>
      <button
        type="button"
        onclick={dismissTip}
        aria-label="Fermer l’aide"
        class="mt-0.5 shrink-0 text-ink-faint hover:text-ink"
      >
        <X size={14} />
      </button>
    </div>
  {/if}

  <div class="border-b border-line px-5 pb-4">
    <button
      type="button"
      onclick={onadd}
      class="flex items-center gap-1.5 rounded-md bg-accent px-3 py-2 text-sm font-medium text-white hover:bg-accent-hover"
    >
      <Plus size={15} /> Nouvelle section
    </button>
  </div>

  <ol
    bind:this={list}
    class="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pt-5 pb-8"
    aria-label="Plan de l’essai"
  >
    {#each outline as section (section.id)}
      {@const isOpen = expanded.has(section.id)}
      {@const color = sectionColorVar(colors.get(section.id) ?? 0)}
      <li
        style:--section-color={color}
        draggable="true"
        ondragstart={(e) => onDragStart(e, { kind: 'section', id: section.id })}
        ondragend={onDragEnd}
        ondragover={(e) => overSection(e, section.id)}
        ondrop={onDrop}
        class={[
          'overflow-hidden rounded-lg border bg-surface-raised transition-[opacity,border-color]',
          isOpen ? 'border-(--section-color)' : 'border-line hover:border-ink-faint/60',
          dragging?.id === section.id && 'opacity-40',
          hintClass('section', section.id),
        ]}
      >
        <div
          class={[
            'group group/card flex items-center gap-1.5 py-3.5 pr-3 pl-2',
            isOpen && 'border-b border-line bg-surface-hover/50',
          ]}
          role="presentation"
          onmouseenter={() => !dragging && onhover({ kind: 'section', id: section.id })}
          onmouseleave={() => onhover(null)}
        >
          <span
            class="cursor-grab text-ink-faint opacity-0 group-hover:opacity-100"
            aria-hidden="true"
          >
            <GripVertical size={15} />
          </span>
          <span class="size-2.5 shrink-0 rounded-full bg-(--section-color)" aria-hidden="true"
          ></span>
          <button
            type="button"
            data-card={section.id}
            onclick={() => onfocus({ kind: 'section', id: section.id })}
            onkeydown={(e) => onCardKeydown(e, { kind: 'section', id: section.id })}
            title="Aller à la section (Alt+↑/↓ pour déplacer)"
            class={[
              'min-w-0 flex-1 rounded text-left font-title text-[15px] leading-snug font-semibold',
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
            aria-label={isOpen ? 'Replier la section' : 'Déplier la section'}
            aria-expanded={isOpen}
            class="grid size-7 shrink-0 place-items-center rounded text-ink-muted hover:bg-surface-hover hover:text-ink"
          >
            <ChevronDown size={16} class={['transition-transform', isOpen && 'rotate-180']} />
          </button>
        </div>

        {#if isOpen}
          <ol class="space-y-1 p-2">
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
                  'group/card relative flex items-start rounded-md border-l-[3px] border-transparent hover:border-(--section-color) hover:bg-surface-hover',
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
                    'min-w-0 flex-1 cursor-grab px-3 py-2.5 text-left text-sm leading-relaxed',
                    paragraph.empty ? 'text-ink-faint italic' : 'text-ink',
                  ]}
                >
                  <span class="line-clamp-3">
                    {#if paragraph.empty}Paragraphe vide{:else}<RunsText
                        runs={paragraph.runs}
                      />{/if}
                  </span>
                </button>
                <!-- Le compteur a sa propre place : le texte ne passe jamais dessous -->
                <span class="mt-3 mr-2 flex shrink-0 empty:hidden">
                  {@render noteCount({ kind: 'paragraph', id: paragraph.id })}
                </span>
                <!-- Actions au survol, sur fond opaque par-dessus le texte -->
                <span
                  class="pointer-events-none absolute top-1.5 right-1.5 flex items-center gap-1 rounded bg-surface-hover pl-1 opacity-0 group-focus-within/card:pointer-events-auto group-focus-within/card:opacity-100 group-hover/card:pointer-events-auto group-hover/card:opacity-100"
                >
                  {@render addNote({ kind: 'paragraph', id: paragraph.id }, '')}
                  {#if onsaveforlater && !paragraph.empty}
                    <button
                      type="button"
                      aria-label="Mettre de côté"
                      title="Mettre de côté dans une note (Ctrl+Alt+Maj+L)"
                      onclick={() => onsaveforlater(paragraph.id)}
                      class="grid size-6 place-items-center rounded text-ink-faint hover:text-ink"
                    >
                      <Archive size={14} />
                    </button>
                  {/if}
                  {#if onremoveparagraph && paragraph.empty && section.paragraphs.length > 1}
                    <button
                      type="button"
                      aria-label="Supprimer le paragraphe vide"
                      title="Supprimer le paragraphe vide"
                      onclick={() => onremoveparagraph(paragraph.id)}
                      class="grid size-6 place-items-center rounded text-ink-faint hover:text-danger"
                    >
                      <Trash2 size={14} />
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
