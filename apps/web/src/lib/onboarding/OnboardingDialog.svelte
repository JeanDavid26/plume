<script lang="ts">
  import { ArrowLeft, ArrowRight, X } from '@lucide/svelte';
  import { markOnboardingSeen, onboarding } from './onboarding.svelte.js';
  import { ONBOARDING_STEPS } from './steps.js';

  let dialog: HTMLDialogElement;
  let index = $state(0);

  const step = $derived(ONBOARDING_STEPS[index]!);
  const last = $derived(index === ONBOARDING_STEPS.length - 1);

  $effect(() => {
    if (onboarding.open && !dialog.open) {
      index = 0;
      dialog.showModal();
    }
    if (!onboarding.open && dialog.open) dialog.close();
  });

  // Fermée de n'importe quelle façon (bouton, Échap) : vue
  function onclose() {
    onboarding.open = false;
    markOnboardingSeen();
  }

  function go(to: number) {
    index = Math.max(0, Math.min(ONBOARDING_STEPS.length - 1, to));
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key === 'ArrowRight') go(index + 1);
    else if (event.key === 'ArrowLeft') go(index - 1);
  }
</script>

<dialog
  bind:this={dialog}
  {onclose}
  {onkeydown}
  aria-labelledby="onboarding-title"
  class="m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl border border-line bg-surface-raised p-0 text-ink shadow-2xl backdrop:bg-black/60"
>
  <div class="flex items-start justify-between gap-4 px-6 pt-5">
    <div>
      <p class="text-xs font-medium tracking-wide text-accent uppercase">Bienvenue sur Plume</p>
      <h2 id="onboarding-title" class="mt-1 font-title text-xl font-semibold tracking-tight">
        Écrire en 4 étapes
      </h2>
    </div>
    <button
      type="button"
      aria-label="Fermer la présentation"
      onclick={() => (onboarding.open = false)}
      class="-mr-2 grid size-8 place-items-center rounded-md text-ink-muted hover:bg-surface-hover hover:text-ink"
    >
      <X size={16} />
    </button>
  </div>

  <!-- Les 4 étapes, cliquables -->
  <ol class="mt-4 grid grid-cols-4 gap-1.5 px-6" aria-label="Étapes">
    {#each ONBOARDING_STEPS as s, i (s.label)}
      <li>
        <button
          type="button"
          aria-current={i === index ? 'step' : undefined}
          onclick={() => go(i)}
          class="group w-full text-left"
        >
          <span
            class={[
              'block h-1 rounded-full transition-colors',
              i <= index ? 'bg-accent' : 'bg-line group-hover:bg-ink-faint',
            ]}
          ></span>
          <span
            class={[
              'mt-1.5 block truncate text-xs',
              i === index ? 'font-medium text-ink' : 'text-ink-muted group-hover:text-ink',
            ]}
          >
            {i + 1}. {s.label}
          </span>
        </button>
      </li>
    {/each}
  </ol>

  {#key index}
    {@const Icon = step.icon}
    <section class="px-6 pt-6 pb-2" aria-live="polite">
      <div class="flex items-center gap-3">
        <span
          class="grid size-10 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent"
        >
          <Icon size={20} />
        </span>
        <div>
          <p class="text-xs text-ink-faint">Étape {index + 1} sur {ONBOARDING_STEPS.length}</p>
          <h3 class="text-base font-semibold">{step.label}</h3>
        </div>
      </div>
      <p class="mt-4 text-[15px] leading-relaxed text-ink">{step.objective}</p>
      <p class="mt-2 text-sm leading-relaxed text-ink-muted">{step.how}</p>
      <p class="mt-3 text-xs text-ink-faint">{step.where}</p>
      {#if last}
        <p class="mt-4 rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink-muted">
          Chaque étape est détaillée dans le <span class="text-ink">Guide</span>, accessible depuis
          la barre de gauche et le rail de droite de l’éditeur.
        </p>
      {/if}
    </section>
  {/key}

  <div class="flex items-center justify-between gap-2 px-6 pt-4 pb-5">
    {#if last}
      <span></span>
    {:else}
      <button
        type="button"
        onclick={() => (onboarding.open = false)}
        class="rounded-md px-2 py-1.5 text-sm text-ink-muted hover:text-ink"
      >
        Passer
      </button>
    {/if}
    <div class="flex gap-2">
      {#if index > 0}
        <button
          type="button"
          onclick={() => go(index - 1)}
          class="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm text-ink-muted hover:bg-surface-hover hover:text-ink"
        >
          <ArrowLeft size={14} /> Précédent
        </button>
      {/if}
      {#if last}
        <button
          type="button"
          onclick={() => (onboarding.open = false)}
          class="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-hover"
        >
          C’est parti
        </button>
      {:else}
        <!-- Focus à l'ouverture sur « Suivant » plutôt que sur la croix de fermeture -->
        <!-- svelte-ignore a11y_autofocus -->
        <button
          type="button"
          autofocus
          onclick={() => go(index + 1)}
          class="flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-hover"
        >
          Suivant <ArrowRight size={14} />
        </button>
      {/if}
    </div>
  </div>
</dialog>
