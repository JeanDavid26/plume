<script lang="ts">
  import { goto } from '$app/navigation';
  import { LogIn } from '@lucide/svelte';
  import { createApi } from '#lib/api/client.js';
  import { loadSession } from '#lib/auth/session.svelte.js';
  import Logo from '#lib/components/Logo.svelte';
  import ThemeToggle from '#lib/components/ThemeToggle.svelte';
  import { describeError } from '#lib/essays/essay-list.svelte.js';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();

  const ERRORS: Record<string, string> = {
    cancelled: 'Connexion annulée.',
    state: 'La connexion a expiré ou a été ouverte dans un autre onglet. Réessaie.',
    failed: 'La connexion a échoué. Réessaie dans un instant.',
  };
  const error = $derived(data.error ? (ERRORS[data.error] ?? ERRORS.failed) : null);

  const startUrl = (provider: string) =>
    `/api/auth/${provider}/start?returnTo=${encodeURIComponent(data.returnTo)}`;

  // Connexion de test (tests automatisés uniquement : proposée si l'API l'active)
  let testName = $state('Testeur');
  let testError = $state<string | null>(null);
  async function testLogin(event: SubmitEvent) {
    event.preventDefault();
    testError = null;
    try {
      await createApi().testLogin(testName);
      await loadSession();
      // Chemin de retour déjà vérifié (safeReturnTo), donc dynamique
      // eslint-disable-next-line svelte/no-navigation-without-resolve
      await goto(data.returnTo, { invalidateAll: true });
    } catch (e) {
      testError = describeError(e);
    }
  }
</script>

<svelte:head><title>Connexion · Plume</title></svelte:head>

<div class="relative flex min-h-screen items-center justify-center bg-chrome px-4">
  <div class="absolute top-3 right-3"><ThemeToggle /></div>
  <main class="w-full max-w-sm rounded-xl border border-line bg-surface p-8">
    <div class="flex items-center gap-2.5">
      <Logo size={34} />
      <span class="font-title text-xl font-semibold tracking-tight">Plume</span>
    </div>
    <h1 class="mt-6 font-title text-lg font-semibold">Connexion</h1>
    <p class="mt-1 text-sm text-ink-muted">Retrouve tes essais, tes notes et ton carnet.</p>

    {#if error || data.loadError}
      <p
        role="alert"
        class="mt-4 rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm"
      >
        {error ?? data.loadError}
      </p>
    {/if}

    <div class="mt-6 space-y-2.5">
      {#each data.providers as provider (provider.id)}
        <!-- Navigation complète vers l'API (pas une page de l'app) : le fournisseur prend la
             main, puis l'API revient ici -->
        <!-- eslint-disable svelte/no-navigation-without-resolve -->
        <a
          href={startUrl(provider.id)}
          data-sveltekit-reload
          class="flex w-full items-center justify-center gap-2 rounded-md border border-line bg-surface-raised px-4 py-2.5 text-sm font-medium text-ink hover:border-accent/50 hover:bg-surface-hover"
        >
          <LogIn size={16} />
          Continuer avec {provider.label}
        </a>
        <!-- eslint-enable svelte/no-navigation-without-resolve -->
      {:else}
        {#if !data.loadError}
          <p class="text-sm text-ink-muted">
            Aucun fournisseur de connexion n’est configuré. Renseigne
            <code class="rounded bg-chrome px-1 font-sans text-[13px]">GITHUB_CLIENT_ID</code> ou
            <code class="rounded bg-chrome px-1 font-sans text-[13px]">GOOGLE_CLIENT_ID</code>
            (et leur secret) dans le fichier
            <code class="rounded bg-chrome px-1 font-sans text-[13px]">.env</code>, puis relance
            l’API.
          </p>
        {/if}
      {/each}
    </div>

    {#if data.testLogin}
      <form onsubmit={testLogin} class="mt-6 border-t border-line pt-5">
        <label for="test-name" class="text-xs text-ink-faint">Connexion de test</label>
        <div class="mt-1.5 flex gap-2">
          <input
            id="test-name"
            bind:value={testName}
            class="min-w-0 flex-1 rounded-md border border-line bg-chrome px-2.5 py-1.5 text-sm outline-none focus:border-accent"
          />
          <button
            type="submit"
            class="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-hover"
          >
            Entrer
          </button>
        </div>
        {#if testError}<p role="alert" class="mt-2 text-xs text-danger">{testError}</p>{/if}
      </form>
    {/if}
  </main>
</div>
