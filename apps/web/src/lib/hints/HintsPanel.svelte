<script lang="ts">
  import {
    Check,
    ChevronsRight,
    EyeOff,
    LoaderCircle,
    NotebookPen,
    RefreshCw,
    Sparkles,
    X,
  } from '@lucide/svelte';
  import { resolve } from '$app/paths';
  import { MISTAKE_CATEGORIES, type HintView } from '@plume/shared';

  let {
    hints,
    reviewing,
    error,
    sectionLabel,
    onreview,
    serverReview = true,
    onreveal,
    onfixed,
    ondismiss,
    oncarnet,
    onhover,
    ongoto,
    ondismisserror,
    onrefresh,
    onclose,
  }: {
    /** Indices ouverts, dans l'ordre du texte. */
    hints: HintView[];
    reviewing: boolean;
    error: string | null;
    /** Section sous le curseur (null : curseur hors du texte). */
    sectionLabel: string | null;
    onreview: () => void;
    /** Bouton « Relire » disponible (relecture côté serveur) ; sinon, renvoi vers Accès Claude. */
    serverReview?: boolean;
    onreveal: (id: string) => void;
    onfixed: (id: string) => void;
    ondismiss: (id: string) => void;
    oncarnet: (hint: HintView) => void;
    onhover: (id: string | null) => void;
    ongoto: (sentenceId: string) => void;
    ondismisserror: () => void;
    /** Recharger les indices (ajoutés depuis Claude Code, par exemple). */
    onrefresh: () => void;
    onclose: () => void;
  } = $props();

  const nextLabel = { 1: 'Montrer le passage', 2: 'Expliquer la règle' } as const;
</script>

<div class="flex h-full flex-col">
  <div class="flex items-center justify-between px-4 pt-4 pb-2">
    <h2 class="font-title text-base font-semibold">Indices</h2>
    <div class="flex items-center gap-0.5">
      <button
        type="button"
        onclick={onrefresh}
        disabled={reviewing}
        aria-label="Actualiser les indices"
        title="Actualiser (indices ajoutés depuis Claude Code)"
        class="grid size-7 place-items-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink disabled:opacity-40"
      >
        <RefreshCw size={14} />
      </button>
      <button
        type="button"
        onclick={onclose}
        aria-label="Fermer les indices"
        title="Fermer les indices"
        class="grid size-7 place-items-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink"
      >
        <ChevronsRight size={15} />
      </button>
    </div>
  </div>

  <div class="border-b border-line px-4 pb-3">
    {#if serverReview}
      <button
        type="button"
        onclick={onreview}
        disabled={reviewing || !sectionLabel}
        title={sectionLabel ? undefined : 'Placez le curseur dans la section à relire'}
        class="flex w-full items-center justify-center gap-1.5 rounded-md border border-accent/50 bg-accent-soft px-3 py-1.5 text-sm text-accent hover:bg-accent-soft/70 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {#if reviewing}
          <LoaderCircle size={14} class="animate-spin" /> Relecture en cours…
        {:else}
          <Sparkles size={14} /> Relire la section
        {/if}
      </button>
      <p class="mt-1.5 truncate text-[11px] text-ink-faint">
        {#if reviewing}
          Claude Code relit (ton abonnement), sans réécrire ton texte.
        {:else if sectionLabel}
          Section : {sectionLabel}
        {:else}
          Placez le curseur dans une section.
        {/if}
      </p>
    {:else}
      <p class="text-xs leading-relaxed text-ink-muted">
        Pour une relecture, demande-la à ton Claude Code branché sur Plume (<a
          href={resolve('/acces-claude')}
          class="text-accent hover:text-accent-hover"
        >
          Accès Claude
        </a>). Ses indices arrivent ici ; « Actualiser » les recharge.
      </p>
    {/if}
  </div>

  <div class="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-4">
    {#if error}
      <div
        role="alert"
        class="flex items-start gap-2 rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-xs"
      >
        <p class="flex-1">{error}</p>
        <button type="button" aria-label="Fermer" onclick={ondismisserror}><X size={13} /></button>
      </div>
    {/if}

    {#each hints as hint (hint.id)}
      {@const category = MISTAKE_CATEGORIES[hint.category]}
      <article
        class="rounded-md border border-line bg-surface-raised/50 px-3 py-2.5"
        aria-label={category.label}
        onmouseenter={() => onhover(hint.id)}
        onmouseleave={() => onhover(null)}
      >
        <div class="flex items-center justify-between gap-2">
          <button
            type="button"
            onclick={() => ongoto(hint.sentenceId)}
            class="rounded bg-amber-400/15 px-1.5 py-0.5 text-[11px] text-warn hover:bg-amber-400/25"
            title="Aller à la phrase"
          >
            {category.label}
          </button>
          <span class="text-[10px] text-ink-faint">Niveau {hint.level}/3</span>
        </div>
        <p class="mt-2 text-[13px] leading-relaxed text-ink">{hint.question}</p>
        {#if hint.level >= 2}
          <p class="mt-2 text-[13px] text-ink-muted">
            Passage : <span class="text-warn">« {hint.quote} »</span>
          </p>
        {/if}
        {#if hint.level >= 3}
          <p class="mt-2 text-[13px] leading-relaxed text-ink-muted">{hint.explanation}</p>
        {/if}
        <div class="mt-2.5 flex flex-wrap items-center gap-1">
          {#if hint.level < 3}
            <button
              type="button"
              onclick={() => onreveal(hint.id)}
              class="rounded border border-line px-2 py-0.5 text-[11px] text-ink-muted hover:border-accent hover:text-ink"
            >
              {nextLabel[hint.level as 1 | 2]}
            </button>
          {/if}
          <button
            type="button"
            onclick={() => onfixed(hint.id)}
            class="flex items-center gap-1 rounded border border-line px-2 py-0.5 text-[11px] text-ink-muted hover:border-accent hover:text-ink"
          >
            <Check size={11} /> C’est corrigé
          </button>
          <button
            type="button"
            onclick={() => oncarnet(hint)}
            title="Ajouter au carnet d’erreurs"
            class="flex items-center gap-1 rounded border border-line px-2 py-0.5 text-[11px] text-ink-muted hover:border-accent hover:text-ink"
          >
            <NotebookPen size={11} /> Au carnet
          </button>
          <button
            type="button"
            onclick={() => ondismiss(hint.id)}
            title="Ignorer cet indice"
            class="ml-auto grid size-6 place-items-center rounded text-ink-faint hover:bg-surface-hover hover:text-ink"
            aria-label="Ignorer"
          >
            <EyeOff size={12} />
          </button>
        </div>
      </article>
    {:else}
      {#if !reviewing && !error}
        <p class="text-xs leading-relaxed text-ink-faint">
          Aucun indice. « Relire la section » demande à Claude Code de pointer les erreurs de la
          section sous le curseur, en commençant par celles de ton carnet. Il ne réécrit rien : à
          toi de corriger.
        </p>
      {/if}
    {/each}
  </div>
</div>
