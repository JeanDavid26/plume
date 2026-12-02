<script lang="ts">
  import { ChevronsRight, CloudOff } from '@lucide/svelte';
  import type { Note, NoteTarget, NoteTargetKind } from '@plume/shared';
  import type { CursorContext } from '../editor/context.js';
  import type { HighlightTarget } from '../editor/plugins/highlight.js';
  import type { NotesStatus } from './essay-notes.svelte.js';
  import { TARGET_LABELS } from './labels.js';
  import NoteCard from './NoteCard.svelte';

  let {
    notes,
    status,
    pendingCount,
    context,
    essayId,
    editingId = $bindable(null),
    isOrphan,
    liveText,
    oncreate,
    onchange,
    onremove,
    onhover,
    ongoto,
    onclose,
  }: {
    notes: Note[];
    status: NotesStatus;
    pendingCount: number;
    context: CursorContext;
    essayId: string;
    /** Note en cours d'édition (une nouvelle note s'ouvre directement en édition). */
    editingId?: string | null;
    isOrphan: (note: Note) => boolean;
    liveText: (target: NoteTarget) => string | undefined;
    oncreate: (kind: NoteTargetKind) => void;
    onchange: (id: string, body: string) => void;
    onremove: (id: string) => void;
    onhover: (target: HighlightTarget | null) => void;
    ongoto: (target: HighlightTarget) => void;
    onclose: () => void;
  } = $props();

  let showAll = $state(false);

  /** ID ciblé par chaque type de rattachement, selon la position du curseur. */
  const contextIds = $derived<Record<NoteTargetKind, string | null>>({
    sentence: context.sentenceId,
    paragraph: context.paragraphId,
    section: context.sectionId,
    essay: essayId,
  });

  const KINDS: NoteTargetKind[] = ['sentence', 'paragraph', 'section', 'essay'];

  const groups = $derived.by(() => {
    const live = notes.filter((n) => !isOrphan(n));
    // La note en cours d'édition reste visible même hors du contexte du curseur
    // (note créée depuis une carte de l'Outline, par exemple)
    const pick = (kind: NoteTargetKind) =>
      live.filter(
        (n) =>
          n.target.kind === kind &&
          (showAll || n.target.id === contextIds[kind] || n.id === editingId),
      );
    return KINDS.map((kind) => ({ kind, notes: pick(kind) })).filter((g) => g.notes.length > 0);
  });
  const orphans = $derived(notes.filter(isOrphan));
  const visibleCount = $derived(groups.reduce((n, g) => n + g.notes.length, 0));

  const highlightable = (note: Note): HighlightTarget | null =>
    note.target.kind === 'essay' || isOrphan(note)
      ? null
      : { kind: note.target.kind, id: note.target.id };
</script>

{#snippet card(note: Note)}
  <NoteCard
    {note}
    orphan={isOrphan(note)}
    liveText={liveText(note.target)}
    bind:editing={() => editingId === note.id, (v) => (editingId = v ? note.id : null)}
    onchange={(body) => onchange(note.id, body)}
    onremove={() => onremove(note.id)}
    onhover={(on) => onhover(on ? highlightable(note) : null)}
    ongoto={() => {
      const target = highlightable(note);
      if (target) ongoto(target);
    }}
  />
{/snippet}

<div class="flex h-full flex-col">
  <div class="flex items-center justify-between px-4 pt-4 pb-2">
    <h2 class="font-title text-[15px] font-semibold">Notes</h2>
    <div class="flex items-center gap-2">
      {#if status === 'offline' || pendingCount > 0}
        <span
          class="flex items-center gap-1 text-[11px] text-amber-400"
          title="Modifications gardées localement, envoyées au retour de l’API"
        >
          <CloudOff size={12} />
          {pendingCount || ''}
        </span>
      {/if}
      <button
        type="button"
        onclick={onclose}
        aria-label="Fermer les notes"
        title="Fermer les notes"
        class="grid size-7 place-items-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink"
      >
        <ChevronsRight size={15} />
      </button>
    </div>
  </div>

  <div class="px-4 pb-3">
    <p class="mb-1.5 text-[11px] text-ink-faint">Nouvelle note sur…</p>
    <div class="flex flex-wrap gap-1">
      {#each KINDS as kind (kind)}
        <button
          type="button"
          disabled={!contextIds[kind]}
          onclick={() => oncreate(kind)}
          title={contextIds[kind] ? undefined : 'Placez le curseur dans le texte'}
          class="rounded border border-line px-2 py-1 text-xs text-ink-muted hover:border-accent hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-line"
        >
          {TARGET_LABELS[kind]}
        </button>
      {/each}
    </div>
  </div>

  <div class="flex items-center gap-3 border-b border-line px-4 pb-2 text-xs">
    <button
      type="button"
      class={showAll ? 'text-ink-muted hover:text-ink' : 'text-ink'}
      aria-pressed={!showAll}
      onclick={() => (showAll = false)}
    >
      Contexte
    </button>
    <button
      type="button"
      class={showAll ? 'text-ink' : 'text-ink-muted hover:text-ink'}
      aria-pressed={showAll}
      onclick={() => (showAll = true)}
    >
      Toutes
    </button>
  </div>

  <div class="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
    {#each groups as group (group.kind)}
      <section aria-label={TARGET_LABELS[group.kind]}>
        <h3 class="mb-2 text-[11px] tracking-wide text-ink-faint uppercase">
          {TARGET_LABELS[group.kind]}
        </h3>
        <div class="space-y-2">
          {#each group.notes as note (note.id)}{@render card(note)}{/each}
        </div>
      </section>
    {/each}

    {#if visibleCount === 0}
      <p class="text-xs text-ink-faint">
        {showAll
          ? 'Aucune note pour cet essai.'
          : 'Aucune note ici. Placez le curseur dans le texte pour voir les notes de la phrase, du paragraphe et de la section.'}
      </p>
    {/if}

    {#if orphans.length > 0}
      <section aria-label="Orphelines">
        <h3 class="mb-1 text-[11px] tracking-wide text-ink-faint uppercase">Orphelines</h3>
        <p class="mb-2 text-[11px] text-ink-faint">
          Leur texte a été supprimé ; elles sont conservées.
        </p>
        <div class="space-y-2">
          {#each orphans as note (note.id)}{@render card(note)}{/each}
        </div>
      </section>
    {/if}
  </div>
</div>
