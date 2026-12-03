import { z } from 'zod';
import type { AuthProvider } from '@plume/shared';

/** Identité renvoyée par un fournisseur, normalisée. */
export interface ProviderProfile {
  providerUserId: string;
  name: string;
  email: string | null;
  avatarUrl: string | null;
}

export interface OAuthClient {
  clientId: string;
  clientSecret: string;
}

/** `fetch` injectable : remplacé dans les tests, aucun appel réseau. */
export type HttpFetch = (url: string, init?: RequestInit) => Promise<Response>;

export interface ProviderDefinition {
  label: string;
  authorizeUrl(params: {
    client: OAuthClient;
    redirectUri: string;
    state: string;
    codeChallenge: string;
  }): string;
  /** Échange le code contre un jeton d'accès, puis lit l'identité. */
  fetchProfile(params: {
    client: OAuthClient;
    redirectUri: string;
    code: string;
    codeVerifier: string;
    http: HttpFetch;
  }): Promise<ProviderProfile>;
}

export class OAuthError extends Error {}

const TokenResponse = z.object({ access_token: z.string().min(1) });

async function json(response: Response, what: string): Promise<unknown> {
  if (!response.ok) throw new OAuthError(`${what} : HTTP ${response.status}`);
  return response.json();
}

const optionalUrl = (value: string | null | undefined): string | null =>
  value && z.url().safeParse(value).success ? value : null;
const optionalEmail = (value: string | null | undefined): string | null =>
  value && z.email().safeParse(value).success ? value : null;

// ---------- GitHub ----------

const GithubUser = z.object({
  id: z.number(),
  login: z.string(),
  name: z.string().nullish(),
  email: z.string().nullish(),
  avatar_url: z.string().nullish(),
});
const GithubEmails = z.array(
  z.object({ email: z.string(), primary: z.boolean(), verified: z.boolean() }),
);

const github: ProviderDefinition = {
  label: 'GitHub',
  authorizeUrl({ client, redirectUri, state, codeChallenge }) {
    const url = new URL('https://github.com/login/oauth/authorize');
    url.search = new URLSearchParams({
      client_id: client.clientId,
      redirect_uri: redirectUri,
      scope: 'read:user user:email',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      allow_signup: 'true',
    }).toString();
    return url.toString();
  },
  async fetchProfile({ client, redirectUri, code, codeVerifier, http }) {
    const token = TokenResponse.safeParse(
      await json(
        await http('https://github.com/login/oauth/access_token', {
          method: 'POST',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client_id: client.clientId,
            client_secret: client.clientSecret,
            code,
            redirect_uri: redirectUri,
            code_verifier: codeVerifier,
          }),
        }),
        'Jeton GitHub',
      ),
    );
    if (!token.success) throw new OAuthError('Jeton GitHub refusé');
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token.data.access_token}`,
      'User-Agent': 'Plume',
    };
    const user = GithubUser.parse(
      await json(await http('https://api.github.com/user', { headers }), 'Profil GitHub'),
    );
    let email = user.email ?? null;
    if (!email) {
      // Email privé sur le profil : l'adresse principale vérifiée
      const emails = GithubEmails.safeParse(
        await json(
          await http('https://api.github.com/user/emails', { headers }),
          'Emails GitHub',
        ).catch(() => []),
      );
      email = emails.success
        ? (emails.data.find((e) => e.primary && e.verified)?.email ?? null)
        : null;
    }
    return {
      providerUserId: String(user.id),
      name: (user.name || user.login).slice(0, 200),
      email: optionalEmail(email),
      avatarUrl: optionalUrl(user.avatar_url),
    };
  },
};

// ---------- Google ----------

const GoogleUser = z.object({
  sub: z.string().min(1),
  name: z.string().nullish(),
  email: z.string().nullish(),
  email_verified: z.boolean().nullish(),
  picture: z.string().nullish(),
});

const google: ProviderDefinition = {
  label: 'Google',
  authorizeUrl({ client, redirectUri, state, codeChallenge }) {
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.search = new URLSearchParams({
      client_id: client.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString();
    return url.toString();
  },
  async fetchProfile({ client, redirectUri, code, codeVerifier, http }) {
    const token = TokenResponse.safeParse(
      await json(
        await http('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: client.clientId,
            client_secret: client.clientSecret,
            code,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
            code_verifier: codeVerifier,
          }).toString(),
        }),
        'Jeton Google',
      ),
    );
    if (!token.success) throw new OAuthError('Jeton Google refusé');
    const user = GoogleUser.parse(
      await json(
        await http('https://openidconnect.googleapis.com/v1/userinfo', {
          headers: { Authorization: `Bearer ${token.data.access_token}` },
        }),
        'Profil Google',
      ),
    );
    const email = user.email_verified === false ? null : optionalEmail(user.email);
    return {
      providerUserId: user.sub,
      name: (user.name || email || 'Utilisateur Google').slice(0, 200),
      email,
      avatarUrl: optionalUrl(user.picture),
    };
  },
};

export const PROVIDERS: Record<AuthProvider, ProviderDefinition> = { github, google };
