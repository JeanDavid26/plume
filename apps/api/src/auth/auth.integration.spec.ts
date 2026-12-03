import request from 'supertest';
import type { App } from 'supertest/types';
import { CurrentUser } from '@plume/shared';
import type { AuthConfig } from '../config';
import { createTestApp, type TestApp } from '../testing/test-app';
import { AUTH_CONFIG, OAUTH_HTTP } from './auth.service';
import type { HttpFetch } from './providers';
import { safeReturnTo } from './tokens';

jest.setTimeout(120_000);

const config: AuthConfig = {
  publicUrl: 'http://plume.test',
  github: { clientId: 'gh-id', clientSecret: 'gh-secret' },
  google: { clientId: 'go-id', clientSecret: 'go-secret' },
  sessionTtlDays: 30,
  testLogin: true,
};

/** Faux fournisseurs : répond selon l'URL et garde les appels pour les vérifier. */
const calls: { url: string; init?: RequestInit }[] = [];
let githubUser: Record<string, unknown> = {};
const fakeHttp: HttpFetch = async (url, init) => {
  calls.push({ url, init });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  if (url === 'https://github.com/login/oauth/access_token') {
    const { code } = JSON.parse(String(init?.body)) as { code: string };
    return code === 'bad'
      ? json({ error: 'bad_verification_code' })
      : json({ access_token: 'gh-token' });
  }
  if (url === 'https://api.github.com/user') return json(githubUser);
  if (url === 'https://api.github.com/user/emails')
    return json([
      { email: 'old@example.com', primary: false, verified: true },
      { email: 'ada@example.com', primary: true, verified: true },
    ]);
  if (url === 'https://oauth2.googleapis.com/token') return json({ access_token: 'go-token' });
  if (url === 'https://openidconnect.googleapis.com/v1/userinfo')
    return json({
      sub: 'g-42',
      name: 'Ada G',
      email: 'ada@example.com',
      email_verified: true,
      picture: 'https://example.com/a.png',
    });
  return json({}, 404);
};

let t: TestApp;
let http: () => ReturnType<typeof request>;

beforeAll(async () => {
  t = await createTestApp({
    override: (b) =>
      b
        .overrideProvider(AUTH_CONFIG)
        .useValue(config)
        .overrideProvider(OAUTH_HTTP)
        .useValue(fakeHttp),
  });
  http = () => request(t.app.getHttpServer() as App);
});
beforeEach(() => {
  calls.length = 0;
  githubUser = {
    id: 7,
    login: 'ada',
    name: 'Ada Lovelace',
    email: null,
    avatar_url: 'https://example.com/ada.png',
  };
});
afterEach(() => t.reset());
afterAll(() => t.close());

function cookiesOf(res: request.Response): string[] {
  const header = res.headers['set-cookie'] as unknown;
  return Array.isArray(header) ? (header as string[]) : [];
}
const cookieValue = (res: request.Response, name: string) =>
  cookiesOf(res)
    .find((c) => c.startsWith(`${name}=`))
    ?.split(';')[0]!
    .slice(name.length + 1);

/** Démarre une connexion et renvoie le `state` posé en cookie et passé au fournisseur. */
async function start(provider: string, returnTo = '/essays/es_abcdefgh1234') {
  const res = await http().get(`/api/auth/${provider}/start`).query({ returnTo }).expect(302);
  const location = new URL(res.headers.location as string);
  const state = location.searchParams.get('state')!;
  expect(cookieValue(res, 'plume_oauth_state')).toBe(state);
  return { location, state };
}

describe('auth', () => {
  it('liste les fournisseurs configurés', async () => {
    const res = await http().get('/api/auth/providers').expect(200);
    expect(res.body).toEqual({
      providers: [
        { id: 'github', label: 'GitHub' },
        { id: 'google', label: 'Google' },
      ],
      testLogin: true,
    });
  });

  it('GitHub : redirige avec state et PKCE, crée le compte au retour, puis ouvre la session', async () => {
    const { location, state } = await start('github');
    expect(location.origin + location.pathname).toBe('https://github.com/login/oauth/authorize');
    expect(location.searchParams.get('client_id')).toBe('gh-id');
    expect(location.searchParams.get('redirect_uri')).toBe(
      'http://plume.test/api/auth/github/callback',
    );
    expect(location.searchParams.get('code_challenge_method')).toBe('S256');

    const callback = await http()
      .get('/api/auth/github/callback')
      .query({ code: 'ok', state })
      .set('Cookie', `plume_oauth_state=${state}`)
      .expect(302);
    expect(callback.headers.location).toBe('http://plume.test/essays/es_abcdefgh1234');
    const session = cookieValue(callback, 'plume_session')!;
    expect(session).toBeTruthy();
    expect(cookiesOf(callback).find((c) => c.startsWith('plume_session='))).toMatch(
      /HttpOnly.*SameSite=Lax|SameSite=Lax.*HttpOnly/,
    );

    // Le vérificateur PKCE a bien été envoyé à l'échange du code
    const exchange = JSON.parse(String(calls[0]!.init?.body)) as Record<string, string>;
    expect(exchange.code_verifier).toBeTruthy();

    const me = CurrentUser.parse(
      (await http().get('/api/auth/me').set('Cookie', `plume_session=${session}`).expect(200)).body,
    );
    // Email privé sur le profil : l'adresse principale vérifiée
    expect(me).toMatchObject({
      provider: 'github',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
    });
    expect(me.id).toMatch(/^us_/);
  });

  it('reconnaît le compte à la connexion suivante et met son profil à jour', async () => {
    const login = async () => {
      const { state } = await start('github');
      const res = await http()
        .get('/api/auth/github/callback')
        .query({ code: 'ok', state })
        .set('Cookie', `plume_oauth_state=${state}`);
      return CurrentUser.parse(
        (
          await http()
            .get('/api/auth/me')
            .set('Cookie', `plume_session=${cookieValue(res, 'plume_session')}`)
        ).body,
      );
    };
    const first = await login();
    githubUser = { ...githubUser, name: 'Ada King' };
    const second = await login();
    expect(second.id).toBe(first.id);
    expect(second.name).toBe('Ada King');
  });

  it('Google : même email que GitHub, mais un compte distinct (pas de fusion)', async () => {
    const { location, state } = await start('google');
    expect(location.hostname).toBe('accounts.google.com');
    const res = await http()
      .get('/api/auth/google/callback')
      .query({ code: 'ok', state })
      .set('Cookie', `plume_oauth_state=${state}`)
      .expect(302);
    const google = CurrentUser.parse(
      (
        await http()
          .get('/api/auth/me')
          .set('Cookie', `plume_session=${cookieValue(res, 'plume_session')}`)
      ).body,
    );
    expect(google).toMatchObject({ provider: 'google', name: 'Ada G', email: 'ada@example.com' });

    const gh = await http().post('/api/auth/test-login').send({ name: 'ada' });
    expect(CurrentUser.parse(gh.body).id).not.toBe(google.id);
  });

  it('refuse un retour sans le cookie state, avec un autre state, ou rejoué', async () => {
    const { state } = await start('github');
    const noCookie = await http().get('/api/auth/github/callback').query({ code: 'ok', state });
    expect(noCookie.headers.location).toBe('http://plume.test/login?error=state');

    const other = await http()
      .get('/api/auth/github/callback')
      .query({ code: 'ok', state })
      .set('Cookie', 'plume_oauth_state=autre');
    expect(other.headers.location).toBe('http://plume.test/login?error=state');

    const ok = await http()
      .get('/api/auth/github/callback')
      .query({ code: 'ok', state })
      .set('Cookie', `plume_oauth_state=${state}`);
    expect(ok.headers.location).toBe('http://plume.test/essays/es_abcdefgh1234');
    const replay = await http()
      .get('/api/auth/github/callback')
      .query({ code: 'ok', state })
      .set('Cookie', `plume_oauth_state=${state}`);
    expect(replay.headers.location).toBe('http://plume.test/login?error=failed');
    expect(cookieValue(replay, 'plume_session')).toBeFalsy();
  });

  it('renvoie vers la connexion si le fournisseur refuse ou si l’utilisateur annule', async () => {
    const { state } = await start('github');
    const refused = await http()
      .get('/api/auth/github/callback')
      .query({ code: 'bad', state })
      .set('Cookie', `plume_oauth_state=${state}`);
    expect(refused.headers.location).toBe('http://plume.test/login?error=failed');

    const cancelled = await http()
      .get('/api/auth/github/callback')
      .query({ error: 'access_denied', state });
    expect(cancelled.headers.location).toBe('http://plume.test/login?error=cancelled');
  });

  it('n’accepte qu’un chemin interne comme retour', async () => {
    expect(safeReturnTo('/carnet')).toBe('/carnet');
    for (const bad of ['https://evil.test', '//evil.test', '/\\evil.test', 'carnet', undefined])
      expect(safeReturnTo(bad)).toBe('/');
    const { state } = await start('github', 'https://evil.test');
    const res = await http()
      .get('/api/auth/github/callback')
      .query({ code: 'ok', state })
      .set('Cookie', `plume_oauth_state=${state}`);
    expect(res.headers.location).toBe('http://plume.test/');
  });

  it('me exige une session valide ; la déconnexion la supprime', async () => {
    await http().get('/api/auth/me').expect(401);
    await http().get('/api/auth/me').set('Cookie', 'plume_session=inconnu').expect(401);

    const login = await http().post('/api/auth/test-login').send({ name: 'Béa' }).expect(201);
    const session = cookieValue(login, 'plume_session')!;
    await http().get('/api/auth/me').set('Cookie', `plume_session=${session}`).expect(200);

    const logout = await http()
      .post('/api/auth/logout')
      .set('Cookie', `plume_session=${session}`)
      .expect(204);
    expect(cookiesOf(logout).some((c) => c.startsWith('plume_session=;'))).toBe(true);
    await http().get('/api/auth/me').set('Cookie', `plume_session=${session}`).expect(401);
  });

  it('ne stocke que l’empreinte du jeton de session', async () => {
    const login = await http().post('/api/auth/test-login').send({ name: 'Béa' });
    const session = cookieValue(login, 'plume_session')!;
    const stored = await t.connection.collection('sessions').find().toArray();
    expect(stored).toHaveLength(1);
    expect(stored[0]!._id).not.toBe(session);
  });

  it('refuse un fournisseur inconnu', async () => {
    await http().get('/api/auth/twitter/start').expect(400);
  });
});

describe('auth sans fournisseur ni connexion de test', () => {
  let bare: TestApp;
  beforeAll(async () => {
    bare = await createTestApp({
      override: (b) =>
        b
          .overrideProvider(AUTH_CONFIG)
          .useValue({ ...config, github: null, google: null, testLogin: false }),
    });
  });
  afterAll(() => bare.close());

  it('ne propose rien et refuse la connexion de test', async () => {
    const api = () => request(bare.app.getHttpServer() as App);
    expect((await api().get('/api/auth/providers').expect(200)).body).toEqual({
      providers: [],
      testLogin: false,
    });
    await api().get('/api/auth/github/start').expect(404);
    await api().post('/api/auth/test-login').send({ name: 'x' }).expect(404);
  });
});
