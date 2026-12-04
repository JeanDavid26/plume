<script lang="ts">
  import { page } from '$app/state';
  import { Check, Copy, KeyRound, Trash2, X } from '@lucide/svelte';
  import type { ApiToken, CreatedApiToken } from '@plume/shared';
  import { createApi } from '#lib/api/client.js';
  import AppShell from '#lib/components/AppShell.svelte';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import IconButton from '#lib/components/IconButton.svelte';
  import { describeError } from '#lib/essays/essay-list.svelte.js';
  import { formatRelativeDate } from '#lib/format.js';
  import { mcpAddCommand, mcpUrl } from '#lib/tokens/mcp-command.js';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();

  const api = createApi();
  // svelte-ignore state_referenced_locally
  let tokens = $state.raw<ApiToken[]>(data.tokens);
  // svelte-ignore state_referenced_locally
  let error = $state<string | null>(data.loadError);
  let name = $state('');
  let busy = $state(false);
  /** Jeton tout juste créé : sa valeur n'est montrée qu'ici, une seule fois. */
  let created = $state.raw<CreatedApiToken | null>(null);
  let copied = $state<'token' | 'command' | null>(null);
  let toRevoke = $state<ApiToken | null>(null);
  let confirmOpen = $state(false);

  const origin = page.url.origin;
  const command = $derived(created ? mcpAddCommand(origin, created.token) : '');

  async function create(event: SubmitEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    busy = true;
    error = null;
    try {
      const token = await api.createToken(name.trim());
      const { token: _secret, ...listed } = token;
      tokens = [...tokens, listed];
      created = token;
      name = '';
    } catch (e) {
      error = describeError(e);
    } finally {
      busy = false;
    }
  }

  async function revoke(token: ApiToken) {
    error = null;
    try {
      await api.revokeToken(token.id);
      tokens = tokens.filter((t) => t.id !== token.id);
      if (created?.id === token.id) created = null;
    } catch (e) {
      error = describeError(e);
    }
  }

  async function copy(what: 'token' | 'command', text: string) {
    try {
      await navigator.clipboard.writeText(text);
      copied = what;
      setTimeout(() => (copied = copied === what ? null : copied), 2000);
    } catch {
      error = 'Copie impossible : sélectionne le texte et copie-le à la main.';
    }
  }
</script>

<svelte:head><title>Accès Claude · Plume</title></svelte:head>

{#snippet copyButton(what: 'token' | 'command', text: string, label: string)}
  <button
    type="button"
    onclick={() => copy(what, text)}
    class="flex shrink-0 items-center gap-1 rounded-md border border-line px-2 py-1 text-xs text-ink-muted hover:bg-surface-hover hover:text-ink"
  >
    {#if copied === what}<Check size={13} class="text-accent" /> Copié{:else}<Copy size={13} />
      {label}{/if}
  </button>
{/snippet}

<AppShell>
  {#snippet breadcrumb()}
    <span class="text-ink">Accès Claude</span>
  {/snippet}

  <div class="max-w-3xl px-8 pt-7 pb-12">
    <h1 class="font-title text-2xl font-semibold tracking-tight">Accès Claude</h1>
    <p class="mt-2 text-sm leading-relaxed text-ink-muted">
      Branche ton propre Claude Code sur Plume : il peut lire tes essais et ton carnet et te laisser
      des indices dans le panneau Indices, sans jamais réécrire ton texte ni donner la correction.
      Un jeton par appareil, révocable à tout moment.
    </p>

    {#if error}
      <div
        role="alert"
        class="mt-5 flex items-start gap-2 rounded-md border border-danger/40 bg-danger-soft px-3 py-2 text-sm"
      >
        <p class="flex-1">{error}</p>
        <button type="button" aria-label="Fermer" onclick={() => (error = null)}>
          <X size={15} />
        </button>
      </div>
    {/if}

    <form onsubmit={create} class="mt-6 flex items-end gap-2">
      <label class="flex-1">
        <span class="text-xs text-ink-faint">Nom du jeton</span>
        <input
          bind:value={name}
          maxlength={60}
          placeholder="Portable, ordinateur du bureau…"
          class="mt-1 w-full rounded-md border border-line bg-chrome px-3 py-2 text-sm outline-none placeholder:text-ink-faint focus:border-accent"
        />
      </label>
      <button
        type="submit"
        disabled={busy || !name.trim()}
        class="flex items-center gap-1.5 rounded-md bg-accent px-3 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50"
      >
        <KeyRound size={15} /> Créer un jeton
      </button>
    </form>

    {#if created}
      <section
        aria-label="Nouveau jeton"
        class="mt-5 rounded-lg border border-accent/50 bg-accent-soft/40 p-4"
      >
        <div class="flex items-start justify-between gap-3">
          <p class="text-sm font-medium text-ink">
            Copie ce jeton maintenant : il ne sera plus affiché.
          </p>
          <IconButton label="Masquer" onclick={() => (created = null)}><X size={15} /></IconButton>
        </div>
        <div class="mt-3 flex items-center gap-2">
          <code
            class="min-w-0 flex-1 truncate rounded bg-chrome px-2 py-1.5 font-sans text-[13px] text-ink"
          >
            {created.token}
          </code>
          {@render copyButton('token', created.token, 'Copier')}
        </div>
        <p class="mt-4 text-xs text-ink-muted">Dans un terminal, branche Plume à Claude Code :</p>
        <div class="mt-1.5 flex items-start gap-2">
          <code
            class="min-w-0 flex-1 rounded bg-chrome px-2 py-1.5 font-sans text-[13px] break-all text-ink"
          >
            {command}
          </code>
          {@render copyButton('command', command, 'Copier')}
        </div>
        <p class="mt-4 text-xs leading-relaxed text-ink-muted">
          Puis demande par exemple à Claude : « Relis la section Constat de mon essai La dette dans
          Plume ». Les indices apparaissent dans le panneau Indices de l’essai.
        </p>
      </section>
    {/if}

    <h2 class="mt-9 font-title text-base font-semibold">Jetons</h2>
    {#if tokens.length === 0}
      <p class="mt-2 text-sm text-ink-muted">Aucun jeton pour l’instant.</p>
    {:else}
      <ul class="mt-3 space-y-2">
        {#each tokens as token (token.id)}
          <li
            class="flex items-center gap-4 rounded-lg border border-line bg-surface-raised px-4 py-3"
          >
            <KeyRound size={16} class="shrink-0 text-ink-faint" />
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-medium text-ink">{token.name}</p>
              <p class="text-xs text-ink-muted">
                {token.hint}… · créé {formatRelativeDate(token.createdAt)} ·
                {token.lastUsedAt
                  ? `utilisé ${formatRelativeDate(token.lastUsedAt)}`
                  : 'jamais utilisé'}
              </p>
            </div>
            <IconButton
              label="Révoquer"
              danger
              onclick={() => {
                toRevoke = token;
                confirmOpen = true;
              }}
            >
              <Trash2 size={15} />
            </IconButton>
          </li>
        {/each}
      </ul>
    {/if}

    <p class="mt-8 text-xs text-ink-faint">
      Adresse du serveur MCP : <span class="text-ink-muted">{mcpUrl(origin)}</span>
    </p>
  </div>
</AppShell>

<ConfirmDialog
  bind:open={confirmOpen}
  title="Révoquer le jeton ?"
  message={`Le Claude branché avec « ${toRevoke?.name ?? ''} » n’aura plus accès à Plume.`}
  confirmLabel="Révoquer"
  danger
  onconfirm={() => toRevoke && revoke(toRevoke)}
/>
