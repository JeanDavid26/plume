<script lang="ts">
  import AppShell from '#lib/components/AppShell.svelte';
  import { GUIDE_STEPS, PRINCIPLES, type GuideRule } from '#lib/guide/content.js';
</script>

<svelte:head><title>Guide · Plume</title></svelte:head>

{#snippet rules(items: readonly GuideRule[])}
  <ul class="mt-3 space-y-2">
    {#each items as rule, i (i)}
      <li class="relative pl-4 text-[15px] leading-relaxed text-ink-muted">
        <span class="absolute top-[0.7em] left-0 size-1.5 rounded-full bg-ink-faint"></span>
        {#if rule.lead}<strong class="font-semibold text-ink">{rule.lead}</strong>{/if}
        {rule.text}
      </li>
    {/each}
  </ul>
{/snippet}

<AppShell>
  {#snippet breadcrumb()}
    <span class="text-ink">Guide</span>
  {/snippet}

  <div class="flex max-w-5xl gap-8 px-8 py-7">
    <!-- Sommaire : reste visible pendant la lecture -->
    <nav
      class="sticky top-7 order-last hidden h-fit w-48 shrink-0 border-l border-line pl-4 lg:block"
      aria-label="Sommaire"
    >
      <ol class="space-y-1.5 text-sm">
        <li><a href="#principes" class="text-ink-muted hover:text-ink">Principes</a></li>
        {#each GUIDE_STEPS as step (step.id)}
          <li>
            <a href="#{step.id}" class="text-ink-muted hover:text-ink">{step.label}</a>
          </li>
        {/each}
      </ol>
    </nav>

    <article class="max-w-3xl min-w-0 flex-1">
      <h1 class="font-title text-2xl font-semibold tracking-tight">Guide d’écriture</h1>
      <p class="mt-3 text-[15px] leading-relaxed text-ink-muted">
        Une méthode en étapes, calée sur les modes de Plume : on cadre, on planifie, on écrit un
        premier jet, on réécrit phrase par phrase, on réorganise, puis on relit. Chaque étape a un
        objectif, quelques règles et une question à se poser avant de passer à la suivante.
      </p>

      <section id="principes" class="mt-10 scroll-mt-4" aria-labelledby="principes-titre">
        <h2 id="principes-titre" class="font-title text-xl font-semibold">Principes</h2>
        {@render rules(PRINCIPLES)}
      </section>

      {#each GUIDE_STEPS as step (step.id)}
        <section
          id={step.id}
          class="mt-10 scroll-mt-4 border-t border-line pt-8"
          aria-labelledby="{step.id}-titre"
        >
          <h2 id="{step.id}-titre" class="font-title text-xl font-semibold">{step.title}</h2>
          {#if step.where}
            <p class="mt-1 text-xs text-accent">{step.where}</p>
          {/if}
          <p class="mt-3 text-[15px] leading-relaxed text-ink">
            <span class="font-semibold">Objectif :</span>
            {step.objective}
          </p>
          {@render rules(step.rules)}
          {#if step.question}
            <div class="mt-5 rounded-md border border-accent/30 bg-accent-soft/40 px-4 py-3">
              <p class="text-[11px] tracking-wide text-accent uppercase">
                Avant de passer à la suite
              </p>
              <p class="mt-1 text-[15px] leading-relaxed text-ink">{step.question}</p>
            </div>
          {/if}
        </section>
      {/each}
    </article>
  </div>
</AppShell>
