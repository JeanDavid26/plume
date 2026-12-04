<script lang="ts">
  import '../app.css';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import favicon from '#lib/assets/favicon.svg';
  import { createApi, onUnauthorized } from '#lib/api/client.js';
  import { adoptLegacyLocalData } from '#lib/auth/legacy-local.js';
  import { forgetSession, loginUrl } from '#lib/auth/session.svelte.js';
  import { legacyNoteOutbox, noteOutbox, replayNoteOutbox } from '#lib/notes/outbox.js';
  import OnboardingDialog from '#lib/onboarding/OnboardingDialog.svelte';
  import { onboarding, onboardingSeen } from '#lib/onboarding/onboarding.svelte.js';
  import { draftStore, legacyDraftStore } from '#lib/sync/drafts.js';
  import { replayDrafts } from '#lib/sync/replay.js';
  import type { LayoutProps } from './$types';

  let { children, data }: LayoutProps = $props();

  // Session expirée pendant l'utilisation : retour à la connexion, puis à la page en cours.
  // Brouillons et notes en attente restent dans IndexedDB et repartent après connexion.
  onUnauthorized(() => {
    if (page.route.id === '/login') return;
    forgetSession();
    // Chemin calculé (page en cours en retour) : resolve() ne s'applique pas
    // eslint-disable-next-line svelte/no-navigation-without-resolve
    void goto(loginUrl(page.url.pathname + page.url.search));
  });

  // Brouillons et notes restés en attente (API coupée, onglet fermé…) : renvoyés à la
  // connexion et au retour en ligne. Les essais ouverts gèrent leur propre sauvegarde ;
  // les notes, idempotentes, peuvent être renvoyées par les deux sans risque. Les
  // brouillons d'abord : une note peut viser une phrase qu'ils créent.
  const replay = async () => {
    if (!data.user) return;
    const api = createApi();
    await adoptLegacyLocalData(
      { drafts: legacyDraftStore(), notes: legacyNoteOutbox() },
      { drafts: draftStore(), notes: noteOutbox() },
    ).catch(() => undefined);
    await replayDrafts(draftStore(), api).catch(() => undefined);
    await replayNoteOutbox(noteOutbox(), api).catch(() => undefined);
  };

  // Une fois par compte connecté (et à nouveau après un changement de compte)
  $effect(() => {
    if (data.user?.id) void replay();
  });

  // Première visite connectée sur ce navigateur : présentation des 4 étapes
  $effect(() => {
    if (data.user?.id && !onboardingSeen()) onboarding.open = true;
  });
</script>

<svelte:head>
  <link rel="icon" href={favicon} />
  <title>Plume</title>
</svelte:head>
<svelte:window ononline={() => void replay()} />

{@render children()}

{#if data.user}
  <OnboardingDialog />
{/if}
