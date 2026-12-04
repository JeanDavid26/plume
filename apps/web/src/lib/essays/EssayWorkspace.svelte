<script lang="ts">
  import { onDestroy, tick } from 'svelte';
  import { resolve } from '$app/paths';
  import { goto } from '$app/navigation';
  import { LoaderCircle, Sparkles } from '@lucide/svelte';
  import type { Editor } from '@tiptap/core';
  import { TextSelection } from '@tiptap/pm/state';
  import { countWords, newId } from '@plume/shared';
  import { createApi } from '#lib/api/client.js';
  import AppHeader from '#lib/components/AppHeader.svelte';
  import { docToContent, type EssayContent } from '#lib/editor/convert.js';
  import EssayEditor from '#lib/editor/EssayEditor.svelte';
  import EssayTitle from './EssayTitle.svelte';
  import { flushSegmentation } from '#lib/editor/plugins/sentences.js';
  import { highlightKey, type HighlightTarget } from '#lib/editor/plugins/highlight.js';
  import { outlineOf, type MoveTarget } from '#lib/editor/outline.js';
  import { paragraphsOf } from '#lib/editor/doc-utils.js';
  import { addSection, applyMove, blockTextStart } from '#lib/editor/structure.js';
  import ModeRail, { type Mode } from '#lib/components/ModeRail.svelte';
  import OutlinePanel from '#lib/outline/OutlinePanel.svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { openSectionsKey } from '#lib/editor/plugins/open-sections.js';
  import { sentencesOutline } from '#lib/editor/outline.js';
  import {
    replaceSentence,
    rewriteKey,
    sentenceRange,
    sentenceRuns,
  } from '#lib/editor/plugins/rewrite.js';
  import RewritePanel, { type FormatMark } from '#lib/variants/RewritePanel.svelte';
  import ReorderPanel from '#lib/reorder/ReorderPanel.svelte';
  import { applyReorder, type ReorderTarget } from '#lib/reorder/moves.js';
  import { removeSentence } from '#lib/editor/sentence-move.js';
  import { removeParagraph } from '#lib/editor/structure.js';
  import { paragraphRuns } from '#lib/editor/doc-utils.js';
  import Toast from '#lib/components/Toast.svelte';
  import ExportMenu, { type ExportFormat } from '#lib/components/ExportMenu.svelte';
  import { ApiError, fetchExport } from '#lib/api/client.js';
  import { saveBlob } from '#lib/download.js';
  import { describeError } from '#lib/essays/essay-list.svelte.js';
  import { runsForActivation, SentenceVariants } from '#lib/variants/variants.svelte.js';
  import type { VariantSets } from '#lib/sync/drafts.js';
  import SideRail, { type SidePanel } from '#lib/components/SideRail.svelte';
  import { EssayHints } from '#lib/hints/essay-hints.svelte.js';
  import HintsPanel from '#lib/hints/HintsPanel.svelte';
  import { hintsKey } from '#lib/editor/plugins/hints.js';
  import MistakeDialog from '#lib/carnet/MistakeDialog.svelte';
  import type { MistakeInput } from '#lib/carnet/carnet.svelte.js';
  import {
    cursorContext,
    EMPTY_CONTEXT,
    targetText,
    type CursorContext,
  } from '#lib/editor/context.js';
  import { docIds } from '#lib/editor/doc-utils.js';
  import { EssayNotes } from '#lib/notes/essay-notes.svelte.js';
  import NotesPanel from '#lib/notes/NotesPanel.svelte';
  import { noteOutbox } from '#lib/notes/outbox.js';
  import {
    isOrphanTarget,
    newId as makeId,
    LEGACY_OWNER_ID,
    essayToMarkdown,
    exportFileName,
    runsToMarkdown,
    runsToText,
    textToRuns,
    type EssayOp,
    type EssayStage,
    type HintView,
    type Note,
    type NoteTarget,
    type NoteTargetKind,
  } from '@plume/shared';
  import { formatWordCount, UNTITLED } from '#lib/format.js';
  import { draftStore } from '#lib/sync/drafts.js';
  import { EssaySync } from '#lib/sync/essay-sync.svelte.js';
  import SaveIndicator from '#lib/sync/SaveIndicator.svelte';

  let {
    essayId,
    data,
  }: {
    essayId: string;
    data: {
      title: string;
      /** Étape de la méthode ; null hors ligne (inconnue). */
      stage: EssayStage | null;
      base: EssayContent;
      queuedOps: EssayOp[];
      queuedBase: EssayContent;
      initial: EssayContent;
      variants: VariantSets;
      offline: boolean;
    };
  } = $props();
  // Titre modifiable en tête de l'éditeur ; l'état initial vient du load
  // svelte-ignore state_referenced_locally
  let essayTitle = $state(data.title);
  const title = $derived(essayTitle.trim() || UNTITLED);
  // Essai sans titre (tout juste créé) : on commence par le titre
  // svelte-ignore state_referenced_locally
  const focusTitle = !data.title.trim();

  let showSentences = $state(false);
  let wordCount = $state(0);
  let editor = $state.raw<Editor>();
  /** Incrémenté à chaque modification du document : les vues dérivées se recalculent. */
  let docVersion = $state(0);
  let panel = $state<Mode | null>('outline');
  /** Panneau de droite : notes ou indices, un seul à la fois. */
  let side = $state<SidePanel | null>(null);
  let editingNoteId = $state<string | null>(null);
  let context = $state<CursorContext>(EMPTY_CONTEXT);

  // svelte-ignore state_referenced_locally
  const notes = new EssayNotes(essayId, createApi(), noteOutbox());
  void notes.load();

  const ids = $derived.by(() => {
    void docVersion;
    return editor ? docIds(editor.state.doc) : null;
  });
  const essayMeta = $derived({ id: essayId, title: essayTitle });

  function isOrphan(note: Note): boolean {
    // Tant que l'éditeur n'est pas prêt, on ne déclare rien orphelin
    return ids ? isOrphanTarget(note.target, essayId, ids) : false;
  }

  function liveText(target: NoteTarget): string | undefined {
    void docVersion;
    return editor ? targetText(editor.state.doc, essayMeta, target) : undefined;
  }

  /** Nombre de notes non orphelines par section ou paragraphe (badges de l'Outline). */
  const noteCounts = $derived.by(() => {
    const counts = new Map<string, number>();
    for (const note of notes.notes) {
      if ((note.target.kind === 'section' || note.target.kind === 'paragraph') && !isOrphan(note)) {
        counts.set(note.target.id, (counts.get(note.target.id) ?? 0) + 1);
      }
    }
    return counts;
  });

  function createNote(kind: NoteTargetKind, id?: string) {
    const targetId =
      id ??
      {
        sentence: context.sentenceId,
        paragraph: context.paragraphId,
        section: context.sectionId,
        essay: essayId,
      }[kind];
    if (!targetId) return;
    const target: NoteTarget = { kind, id: targetId };
    const excerpt = liveText(target);
    const note = notes.create(excerpt === undefined ? target : { ...target, excerpt });
    side = 'notes';
    editingNoteId = note.id;
  }

  /** Nouvelle note sur l'élément le plus précis sous le curseur (Alt+Maj+N). */
  function createNoteHere() {
    const kind: NoteTargetKind = context.sentenceId
      ? 'sentence'
      : context.paragraphId
        ? 'paragraph'
        : context.sectionId
          ? 'section'
          : 'essay';
    createNote(kind);
  }

  // Extraits des notes tenus à jour avec le texte de leur cible : une note qui devient
  // orpheline garde ainsi le dernier état du texte qu'elle commentait.
  let excerptTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    void docVersion;
    clearTimeout(excerptTimer);
    excerptTimer = setTimeout(() => {
      for (const note of notes.notes) {
        const text = liveText(note.target);
        if (text !== undefined && text !== note.target.excerpt && note.target.kind !== 'essay') {
          notes.update(note.id, { target: { ...note.target, excerpt: text } });
        }
      }
    }, 2000);
    return () => clearTimeout(excerptTimer);
  });

  // ---------- Réécriture : variantes de phrase ----------

  // svelte-ignore state_referenced_locally
  const variants = new SentenceVariants(data.variants);
  let focusVariantId = $state<string | null>(null);

  const rewriteSections = $derived.by(() => {
    void docVersion;
    return editor ? sentencesOutline(editor.state.doc) : [];
  });

  /** Texte actuel (formaté) d'une phrase dans l'éditeur. */
  function liveRuns(sentenceId: string) {
    return editor ? sentenceRuns(editor.state, sentenceId) : [];
  }

  function variantsOf(sentenceId: string) {
    void docVersion;
    void variants.sets;
    return variants.view(sentenceId, liveRuns(sentenceId));
  }

  function addVariant(sentenceId: string) {
    const { variant, ops } = variants.add(sentenceId, liveRuns(sentenceId));
    sync.recordOps(ops);
    focusVariantId = variant.id;
  }

  function editVariant(sentenceId: string, variantId: string, text: string) {
    sync.recordOps(variants.update(sentenceId, variantId, textToRuns(text)));
  }

  /** Supprime un paragraphe vide depuis le plan ou la réorganisation (annulable). */
  function removeEmptyParagraph(paragraphId: string) {
    if (editor) removeParagraph(paragraphId, newId)(editor.state, editor.view.dispatch);
  }

  function deleteVariant(sentenceId: string, variantId: string) {
    previewVariant(sentenceId, null);
    sync.recordOps(variants.remove(sentenceId, variantId));
  }

  /**
   * Gras, italique ou souligné depuis le panneau Réécriture : sur la sélection du texte, ou
   * sur toute la phrase travaillée (sans ses espaces de fin) si rien n'est sélectionné.
   */
  function formatSentence(mark: FormatMark) {
    const sentenceId = context.sentenceId;
    if (!editor || !sentenceId) return;
    const { from, to } = editor.state.selection;
    if (from !== to) {
      editor.chain().focus().toggleMark(mark).run();
      return;
    }
    const range = sentenceRange(editor.state, sentenceId);
    if (!range) return;
    const text = editor.state.doc.textBetween(range.from, range.to);
    const end = range.from + text.trimEnd().length;
    editor.chain().focus().setTextSelection({ from: range.from, to: end }).toggleMark(mark).run();
  }

  function activateVariant(sentenceId: string, variantId: string) {
    if (!editor) return;
    const result = variants.activate(sentenceId, variantId, liveRuns(sentenceId));
    if (!result) return;
    previewVariant(sentenceId, null);
    // La file reçoit l'état d'avant, puis le choix ; le nouveau texte suivra
    sync.recordOps(result.ops);
    const tr = replaceSentence(editor.state, sentenceId, result.runs);
    if (tr) editor.view.dispatch(tr);
  }

  function previewVariant(sentenceId: string, variantId: string | null) {
    if (!editor) return;
    const variant = variantId
      ? variants.view(sentenceId, liveRuns(sentenceId)).variants.find((v) => v.id === variantId)
      : undefined;
    // Mêmes espaces de fin qu'à l'activation : l'aperçu montre exactement le résultat
    const preview =
      variant && variant.runs.length
        ? runsForActivation(variant.runs, runsToText(liveRuns(sentenceId)))
        : null;
    editor.view.dispatch(editor.state.tr.setMeta(rewriteKey, { preview }));
  }

  /** Sélectionne la phrase entière dans l'éditeur (le curseur seul, à la frontière avec la
   * phrase précédente, désignerait celle-ci). */
  function reorder(target: ReorderTarget) {
    if (editor) applyReorder(target, newId)(editor.state, editor.view.dispatch);
  }

  /** Clic sur une carte du panneau Réorganisation : aller à l'élément dans le texte. */
  function focusReorderItem(target: HighlightTarget) {
    if (target.kind === 'sentence') selectSentence(target.id);
    else focusBlock(target);
  }

  function selectSentence(sentenceId: string) {
    if (!editor) return;
    const range = sentenceRange(editor.state, sentenceId);
    if (!range) return;
    const { state, view } = editor;
    const end = range.from + runsToText(liveRuns(sentenceId)).trimEnd().length;
    view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, range.from, end)));
    view.focus();
    const dom = view.domAtPos(range.from).node;
    const element = dom instanceof HTMLElement ? dom : dom.parentElement;
    element?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  // État du plugin de réécriture : actif avec le panneau, sur la phrase du curseur
  $effect(() => {
    const active = panel === 'rewrite' && !produce;
    const sentenceId = context.sentenceId;
    if (!editor) return;
    const current = rewriteKey.getState(editor.state);
    if (current?.active !== active || current.sentenceId !== sentenceId) {
      editor.view.dispatch(
        editor.state.tr.setMeta(rewriteKey, { active, sentenceId, preview: null }),
      );
    }
  });

  // Sections dépliées dans le plan (repliées par défaut) : filet dans l'éditeur, plan ouvert
  const openSections = new SvelteSet<string>();
  $effect(() => {
    const open = panel === 'outline' && !produce ? new Set(openSections) : new Set<string>();
    if (!editor) return;
    const current = openSectionsKey.getState(editor.state);
    const same = current?.size === open.size && [...open].every((id) => current.has(id));
    if (!same) editor.view.dispatch(editor.state.tr.setMeta(openSectionsKey, open));
  });

  // ---------- Save for later : envoyer une phrase ou un paragraphe dans une note ----------

  let toast = $state<string | null>(null);
  /** Action proposée par le message affiché (aucune pour une erreur). */
  let toastAction = $state<{ label: string; run: () => void } | undefined>();

  function showToast(message: string, action?: { label: string; run: () => void }) {
    toast = message;
    toastAction = action;
  }

  /**
   * Met une phrase ou un paragraphe de côté : son texte devient une note de l'essai et il
   * est retiré du document. La note part dans le même lot d'opérations que le retrait, donc
   * dans la même transaction côté serveur : le texte ne peut pas disparaître sans sa note.
   */
  function saveForLater(target: { kind: 'sentence' | 'paragraph'; id: string }) {
    if (!editor) return;
    const runs =
      target.kind === 'sentence'
        ? sentenceRuns(editor.state, target.id)
        : paragraphRuns(
            paragraphsOf(editor.state.doc).find((p) => p.id === target.id)?.node ??
              editor.state.schema.nodes.paragraph!.create(),
          );
    const body = runsToMarkdown(runs).trim();
    if (!body) return;
    const now = new Date().toISOString();
    const note: Note = {
      id: makeId('note'),
      ownerId: LEGACY_OWNER_ID,
      essayId,
      target: { kind: 'essay', id: essayId },
      body,
      origin: { type: 'savedForLater', fromKind: target.kind, fromId: target.id },
      createdAt: now,
      updatedAt: now,
    };
    highlight(null);
    // D'abord la note dans la file (après l'état actuel du texte), puis le retrait
    sync.recordOps([{ type: 'saveForLater', note }]);
    notes.addLocal(note);
    const command =
      target.kind === 'sentence' ? removeSentence(target.id) : removeParagraph(target.id, newId);
    command(editor.state, editor.view.dispatch);
    showToast(
      target.kind === 'sentence'
        ? 'Phrase mise de côté dans les notes'
        : 'Paragraphe mis de côté dans les notes',
      { label: 'Afficher', run: () => (side = 'notes') },
    );
  }

  // ---------- Export (variantes actives seulement) ----------

  let exporting = $state(false);

  /**
   * Markdown : produit dans le navigateur à partir du texte affiché (toujours à jour, et
   * possible hors ligne). Word et PDF : produits par l'API, après un enregistrement immédiat pour
   * qu'elle ait la dernière version.
   */
  async function exportEssay(format: ExportFormat) {
    if (!editor || exporting) return;
    exporting = true;
    try {
      if (format === 'md') {
        const content = readContent();
        const markdown = essayToMarkdown({ title: essayTitle, sections: content.sections });
        saveBlob(
          new Blob([markdown], { type: 'text/markdown;charset=utf-8' }),
          exportFileName(essayTitle, 'md'),
        );
      } else {
        await sync.flush();
        if (sync.status !== 'saved')
          throw new Error(
            `Enregistrement impossible : export ${format === 'pdf' ? 'PDF' : 'Word'} annulé.`,
          );
        const { blob, fileName } = await fetchExport(essayId, format);
        saveBlob(blob, fileName);
      }
    } catch (error) {
      const reason =
        error instanceof ApiError || !(error instanceof Error)
          ? describeError(error)
          : error.message;
      showToast(`Export impossible : ${reason}`);
    } finally {
      exporting = false;
    }
  }

  // ---------- Relecture par Claude Code : indices, sans réécriture ----------

  // svelte-ignore state_referenced_locally
  const hints = new EssayHints(essayId, createApi());
  void hints.load();
  // Bouton « Relire » (Claude Code sur le serveur) : masqué tant que l'API ne l'a pas confirmé,
  // et si l'instance l'a coupé (chacun branche alors son Claude depuis « Accès Claude »)
  let serverReview = $state(false);
  void createApi()
    .getFeatures()
    .then((features) => (serverReview = features.serverReview))
    .catch(() => undefined);
  let activeHintId = $state<string | null>(null);

  /** Indices ouverts dans l'ordre du texte. */
  const orderedHints = $derived.by(() => {
    void docVersion;
    if (!editor) return hints.open;
    const state = editor.state;
    const position = (id: string) => sentenceRange(state, id)?.from ?? Infinity;
    return [...hints.open].sort((a, b) => position(a.sentenceId) - position(b.sentenceId));
  });

  const sectionLabel = $derived.by(() => {
    if (!context.sectionId) return null;
    const section = outline.find((s) => s.id === context.sectionId);
    return section ? section.title.trim() || 'Section sans titre' : null;
  });

  // Soulignement dans le texte (rien en Produce : on ne corrige pas pendant le jet)
  $effect(() => {
    if (!editor) return;
    const marks = produce
      ? []
      : hints.open.map(({ id, sentenceId, quote, level }) => ({ id, sentenceId, quote, level }));
    editor.view.dispatch(
      editor.state.tr.setMeta(hintsKey, { hints: marks, activeId: activeHintId }),
    );
  });

  /** Relit la section sous le curseur, sur la dernière version enregistrée du texte. */
  async function reviewSection() {
    const sectionId = context.sectionId;
    if (!sectionId || hints.reviewing) return;
    side = 'hints';
    await sync.flush();
    if (sync.status !== 'saved') {
      hints.error = 'Enregistrement impossible : relecture annulée.';
      return;
    }
    await hints.startReview(sectionId);
  }

  function hintToCarnet(hint: HintView) {
    mistakeInitial = {
      category: hint.category,
      example: hint.quote,
      rule: hint.explanation,
      essayId,
    };
    mistakeOpen = true;
  }

  const api = createApi();

  // ---------- Carnet d'erreurs : ajouter un exemple tiré du texte ----------

  let mistakeOpen = $state(false);
  let mistakeInitial = $state<Partial<MistakeInput>>({});

  /** Ctrl+Alt+E : la sélection, ou à défaut la phrase sous le curseur, devient l'exemple. */
  function addToCarnet() {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    const selected = editor.state.doc.textBetween(from, to, ' ').trim();
    const example =
      selected || (context.sentenceId ? runsToText(liveRuns(context.sentenceId)).trim() : '');
    mistakeInitial = { example, essayId };
    mistakeOpen = true;
  }

  async function saveMistake(input: MistakeInput) {
    try {
      await api.upsertMistake(newId('mistake'), { ...input, status: 'active' });
      showToast('Ajoutée au carnet d’erreurs', {
        label: 'Afficher',
        run: () => void goto(resolve('/carnet')),
      });
    } catch (error) {
      showToast(`Ajout au carnet impossible : ${describeError(error)}`);
    }
  }

  // ---------- Mode Produce : rédaction plein écran, sans distraction ----------

  let produce = $state(false);
  let produceHint = $state(false);
  let hintTimer: ReturnType<typeof setTimeout> | undefined;

  function enterProduce() {
    if (produce) return;
    produce = true;
    showSentences = false;
    highlight(null);
    produceHint = true;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => (produceHint = false), 2500);
    // Vrai plein écran si le navigateur l'accorde ; sinon, le mode fonctionne dans la fenêtre
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => undefined);
    }
    void tick().then(() => editor?.view.focus());
  }

  function exitProduce() {
    if (!produce) return;
    produce = false;
    produceHint = false;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    void tick().then(() => editor?.view.focus());
  }

  // Échap en plein écran : le navigateur quitte le plein écran sans transmettre la touche
  function onfullscreenchange() {
    if (!document.fullscreenElement) exitProduce();
  }

  // Pas de soulignement des fautes en mode Produce
  $effect(() => {
    editor?.view.dom.setAttribute('spellcheck', produce ? 'false' : 'true');
  });

  function onWindowKeydown(event: KeyboardEvent) {
    if (event.ctrlKey && event.altKey && event.code === 'KeyP') {
      event.preventDefault();
      if (produce) exitProduce();
      else enterProduce();
      return;
    }
    if (event.ctrlKey && event.altKey && event.code === 'KeyL') {
      // Ctrl+Alt+L : la phrase sous le curseur ; avec Maj, son paragraphe
      event.preventDefault();
      const id = event.shiftKey ? context.paragraphId : context.sentenceId;
      if (id) saveForLater({ kind: event.shiftKey ? 'paragraph' : 'sentence', id });
      return;
    }
    if (event.ctrlKey && event.altKey && event.code === 'KeyR') {
      event.preventDefault();
      if (!produce) selectMode('reorder');
      return;
    }
    if (event.ctrlKey && event.altKey && event.code === 'KeyW') {
      event.preventDefault();
      if (!produce) selectMode('rewrite');
      return;
    }
    if (produce) {
      if (event.key === 'Escape') {
        event.preventDefault();
        exitProduce();
      }
      return; // aucun panneau en mode Produce
    }
    if (event.altKey && event.shiftKey && event.code === 'KeyN') {
      event.preventDefault();
      createNoteHere();
      return;
    }
    if (event.ctrlKey && event.altKey && event.code === 'KeyE') {
      event.preventDefault();
      addToCarnet();
    }
  }

  const outline = $derived.by(() => {
    void docVersion;
    return editor ? outlineOf(editor.state.doc) : [];
  });

  function selectMode(mode: Mode) {
    if (mode === 'produce') enterProduce();
    else panel = panel === mode ? null : mode;
  }

  function highlight(target: HighlightTarget | null) {
    if (editor) editor.view.dispatch(editor.state.tr.setMeta(highlightKey, target));
  }

  /** Place le curseur au début du bloc et le fait défiler au centre. */
  function focusBlock(target: HighlightTarget) {
    if (!editor) return;
    const pos = blockTextStart(editor.state, target);
    if (pos === null) return;
    const { state, view } = editor;
    view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, pos)));
    // Focus synchrone (la commande focus() de TipTap attend la frame suivante, et une
    // frappe immédiate partirait ailleurs)
    view.focus();
    const dom = editor.view.nodeDOM(pos - 1);
    if (dom instanceof HTMLElement) dom.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  function move(target: MoveTarget) {
    if (editor) applyMove(target, newId)(editor.state, editor.view.dispatch);
  }

  function newSection() {
    if (!editor) return;
    addSection(newId)(editor.state, editor.view.dispatch);
    editor.view.focus();
  }

  /** Contenu courant, après segmentation des paragraphes en attente. */
  function readContent() {
    if (!editor) throw new Error('Éditeur non initialisé');
    flushSegmentation(editor.view, newId);
    return docToContent(editor.state.doc);
  }

  // svelte-ignore state_referenced_locally
  const sync = new EssaySync({
    essayId,
    title: data.title,
    api: createApi(),
    store: draftStore(),
    base: data.base,
    queuedOps: data.queuedOps,
    queuedBase: data.queuedBase,
    getContent: readContent,
    getVariants: () => variants.snapshot(),
  });
  // svelte-ignore state_referenced_locally
  if (data.offline) sync.status = 'offline';

  /** Sortie du titre (Entrée, flèche bas) : curseur au début du premier paragraphe. */
  function leaveTitle() {
    const first = editor && paragraphsOf(editor.state.doc)[0];
    if (first) focusBlock({ kind: 'paragraph', id: first.id });
    else editor?.commands.focus('start');
  }

  function onTitleInput(value: string) {
    essayTitle = value;
    sync.setTitle(value);
  }

  function onselection(e: Editor) {
    context = cursorContext(e.state);
  }

  function onchange(e: Editor) {
    docVersion++;
    context = cursorContext(e.state);
    // Comme côté API : les paragraphes seulement, sans les titres de section
    wordCount = paragraphsOf(e.state.doc).reduce((n, p) => n + countWords(p.node.textContent), 0);
    sync.markDirty();
  }

  function onready(e: Editor) {
    onchange(e);
    // Brouillon local plus récent que le serveur, ou section complétée à l'ouverture
    if (sync.hasUnsavedChanges || data.offline) void sync.flush();
  }

  // Quitter la page ou l'onglet : on enregistre sans attendre le minuteur
  const flushNow = () => {
    if (editor && sync.hasUnsavedChanges) void sync.flush();
  };
  function onvisibilitychange() {
    if (document.visibilityState === 'hidden') flushNow();
    // Retour sur l'onglet : des indices ont pu arriver par un Claude branché sur Plume
    else void hints.refresh();
  }

  onDestroy(() => {
    hints.dispose();
    flushNow();
    sync.dispose();
    void notes.flush().finally(() => notes.dispose());
    clearTimeout(hintTimer);
    if (produce && document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
  });
</script>

<svelte:window
  onbeforeunload={() => {
    flushNow();
    void notes.flush();
  }}
  onkeydown={onWindowKeydown}
/>
<svelte:document {onvisibilitychange} {onfullscreenchange} />
<!-- Suit le titre modifié dans l'éditeur -->
<svelte:head><title>{title} · Plume</title></svelte:head>

<div class={['flex h-screen flex-col', produce && 'bg-surface']} data-produce={produce}>
  {#if !produce}
    <!-- Carnet, Guide et Phrases sont dans la barre de droite -->
    <AppHeader showLinks={false}>
      {#snippet breadcrumb()}
        <a href={resolve('/')} class="hover:text-ink">Essais</a>
        <span class="text-ink-faint">/</span>
        <span class="truncate text-ink">{title}</span>
      {/snippet}
      {#snippet actions()}
        <SaveIndicator status={sync.status} errorMessage={sync.errorMessage} />
        <ExportMenu busy={exporting} onexport={exportEssay} />
        {#if serverReview}
          <button
            type="button"
            onclick={reviewSection}
            disabled={hints.reviewing || !context.sectionId}
            title="Relire la section sous le curseur avec Claude Code (indices, sans réécriture)"
            class="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-ink-muted hover:bg-surface-hover hover:text-ink disabled:opacity-50 disabled:hover:bg-transparent"
          >
            {#if hints.reviewing}
              <LoaderCircle size={14} class="animate-spin" /> Relecture…
            {:else}
              <Sparkles size={14} /> Relire
            {/if}
          </button>
        {/if}
      {/snippet}
    </AppHeader>
  {/if}

  <div class="flex min-h-0 flex-1">
    {#if !produce}
      <ModeRail active={panel} onselect={selectMode} />
    {/if}
    {#if !produce && panel === 'outline'}
      <aside
        class="my-3 mr-3 w-[26rem] shrink-0 overflow-hidden rounded-lg border border-line bg-surface"
      >
        <OutlinePanel
          {outline}
          expanded={openSections}
          onhover={highlight}
          onfocus={focusBlock}
          onmove={move}
          onadd={newSection}
          {noteCounts}
          onaddnote={(target) => createNote(target.kind, target.id)}
          onsaveforlater={(id) => saveForLater({ kind: 'paragraph', id })}
          onremoveparagraph={removeEmptyParagraph}
        />
      </aside>
    {/if}
    {#if !produce && panel === 'rewrite'}
      <aside
        class="my-3 mr-3 w-96 shrink-0 overflow-hidden rounded-lg border border-line bg-surface"
        aria-label="Réécriture"
      >
        <RewritePanel
          sections={rewriteSections}
          selectedId={context.sentenceId}
          {focusVariantId}
          {variantsOf}
          countOf={(id) => (void variants.sets, variants.count(id))}
          onselect={selectSentence}
          onadd={addVariant}
          onedit={editVariant}
          onactivate={activateVariant}
          ondelete={deleteVariant}
          onpreview={previewVariant}
          onformat={formatSentence}
          onsaveforlater={(id) => saveForLater({ kind: 'sentence', id })}
          onaddnote={(id) => createNote('sentence', id)}
        />
      </aside>
    {/if}
    {#if !produce && panel === 'reorder'}
      <aside
        class="my-3 mr-3 w-96 shrink-0 overflow-hidden rounded-lg border border-line bg-surface"
        aria-label="Réorganisation"
      >
        <ReorderPanel
          sections={rewriteSections}
          onmove={reorder}
          onhover={highlight}
          onfocus={focusReorderItem}
          onsaveforlater={saveForLater}
          onremoveparagraph={removeEmptyParagraph}
        />
      </aside>
    {/if}
    <!-- Même arbre dans les deux modes : l'éditeur n'est pas recréé en entrant en Produce -->
    <main class={['relative min-h-0 flex-1', !produce && 'py-3 pr-3']}>
      <div
        class={['h-full overflow-y-auto', !produce && 'rounded-lg border border-line bg-surface']}
      >
        <div
          class={produce
            ? 'produce mx-auto max-w-[40rem] px-8 pt-[18vh] pb-[45vh]'
            : 'mx-auto max-w-[46rem] px-10 py-12'}
        >
          <EssayTitle
            value={essayTitle}
            oninput={onTitleInput}
            onleave={leaveTitle}
            autofocus={focusTitle}
          />
          <EssayEditor
            initialContent={data.initial}
            {showSentences}
            bind:editor
            {onchange}
            {onready}
            {onselection}
          />
        </div>
      </div>
      <!-- Dans la zone d'écriture : ne déborde jamais sur les panneaux -->
      <footer
        class={[
          'pointer-events-none absolute right-6 bottom-5 flex items-center gap-3 text-xs',
          produce ? 'text-ink-faint/60' : 'text-ink-faint',
        ]}
        aria-label="Compteur de mots"
      >
        {#if produce && (sync.status === 'offline' || sync.status === 'error')}
          <!-- En Produce, seul un problème d'enregistrement est signalé -->
          <span class={sync.status === 'error' ? 'text-danger' : 'text-warn'}>
            {sync.status === 'error' ? 'Erreur d’enregistrement' : 'Hors ligne, gardé localement'}
          </span>
        {/if}
        {formatWordCount(wordCount)}
      </footer>
    </main>
    {#if !produce && side === 'notes'}
      <aside
        class="my-3 mr-3 w-96 shrink-0 overflow-hidden rounded-lg border border-line bg-surface"
        aria-label="Notes"
      >
        <NotesPanel
          notes={notes.notes}
          status={notes.status}
          pendingCount={notes.pendingCount}
          {context}
          {essayId}
          bind:editingId={editingNoteId}
          {isOrphan}
          {liveText}
          oncreate={(kind) => createNote(kind)}
          onchange={(id, body) => notes.update(id, { body })}
          onremove={(id) => notes.remove(id)}
          onhover={highlight}
          ongoto={focusBlock}
          onclose={() => (side = null)}
        />
      </aside>
    {/if}
    {#if !produce && side === 'hints'}
      <aside
        class="my-3 mr-3 w-96 shrink-0 overflow-hidden rounded-lg border border-line bg-surface"
        aria-label="Indices"
      >
        <HintsPanel
          hints={orderedHints}
          reviewing={hints.reviewing}
          error={hints.error}
          {sectionLabel}
          onreview={reviewSection}
          {serverReview}
          onreveal={(id) => hints.reveal(id)}
          onfixed={(id) => hints.setStatus(id, 'fixed')}
          ondismiss={(id) => hints.setStatus(id, 'dismissed')}
          oncarnet={hintToCarnet}
          onhover={(id) => (activeHintId = id)}
          ongoto={selectSentence}
          ondismisserror={() => hints.dismissError()}
          onrefresh={() => hints.refresh()}
          onclose={() => (side = null)}
        />
      </aside>
    {/if}
    {#if !produce}
      <SideRail
        open={side}
        notesCount={notes.notes.length}
        hintsCount={hints.open.length}
        ontoggle={(panel) => (side = side === panel ? null : panel)}
        {showSentences}
        ontogglesentences={() => (showSentences = !showSentences)}
      />
    {/if}
  </div>

  {#if toast}
    <Toast
      message={toast}
      action={produce ? undefined : toastAction}
      ondismiss={() => (toast = null)}
    />
  {/if}

  <MistakeDialog
    bind:open={mistakeOpen}
    title="Ajouter au carnet d’erreurs"
    initial={mistakeInitial}
    onsave={saveMistake}
  />

  {#if produce && produceHint}
    <p
      class="pointer-events-none fixed top-5 left-1/2 -translate-x-1/2 text-xs text-ink-faint"
      aria-live="polite"
    >
      Échap ou Ctrl+Alt+P pour quitter
    </p>
  {/if}
</div>
