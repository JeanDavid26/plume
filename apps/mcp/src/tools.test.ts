import { describe, expect, it, vi } from 'vitest';
import { addHint, getCarnet, getSection, type ReviewScope } from './tools.js';

const scope: ReviewScope = {
  apiUrl: 'http://api.test/api',
  essayId: 'es_aaaaaaaa0001',
  sectionId: 'sc_aaaaaaaa0001',
  apiToken: 'jeton-relecture',
};

const now = '2026-12-02T10:00:00.000Z';
const sentence = (id: string, text: string) => ({
  id,
  activeVariantId: `vr_${id.slice(3)}`,
  variants: [{ id: `vr_${id.slice(3)}`, runs: [{ text, marks: [] }], createdAt: now }],
});
const essay = {
  id: scope.essayId,
  ownerId: 'me',
  title: 'Essai',
  stage: 'rewrite',
  createdAt: now,
  updatedAt: now,
  sections: [
    {
      id: scope.sectionId,
      title: 'Intro',
      paragraphs: [
        { id: 'pg_aaaaaaaa0001', sentences: [sentence('st_aaaaaaaa0001', 'Je sais pas.')] },
      ],
    },
    {
      id: 'sc_bbbbbbbb0001',
      title: 'Autre',
      paragraphs: [
        { id: 'pg_bbbbbbbb0001', sentences: [sentence('st_bbbbbbbb0001', 'Ailleurs.')] },
      ],
    },
  ],
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const existingHint = (over: Record<string, unknown>) => ({
  id: 'hn_aaaaaaaa0001',
  ownerId: 'me',
  essayId: scope.essayId,
  sentenceId: 'st_aaaaaaaa0001',
  category: 'negation',
  quote: 'Je sais pas',
  question: 'Que manque-t-il ?',
  explanation: 'Une négation a deux mots.',
  level: 1,
  status: 'dismissed',
  orphan: false,
  createdAt: now,
  updatedAt: now,
  ...over,
});

function fakeApi(hintResponse: Response = json({}, 201), existingHints: unknown[] = []) {
  return vi.fn<typeof fetch>(async (input) => {
    const url = String(input);
    if (url.endsWith(`/essays/${scope.essayId}`)) return json(essay);
    if (url.endsWith('/mistakes')) {
      return json([
        {
          id: 'er_aaaaaaaa0001',
          ownerId: 'me',
          category: 'negation',
          example: 'je sais pas',
          correction: 'je ne sais pas',
          rule: 'chaque pas a son ne',
          status: 'active',
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'er_bbbbbbbb0001',
          ownerId: 'me',
          category: 'homophone',
          example: 'acquise',
          correction: '',
          rule: '',
          status: 'learned',
          createdAt: now,
          updatedAt: now,
        },
      ]);
    }
    if (url.includes('/hints?essayId=')) return json(existingHints);
    if (url.endsWith('/hints')) return hintResponse;
    return json({}, 404);
  });
}

const input = {
  sentenceId: 'st_aaaaaaaa0001',
  category: 'negation' as const,
  quote: 'Je sais pas',
  question: 'Que manque-t-il à cette négation ?',
  explanation: 'À l’écrit, une négation a deux mots.',
};

describe('outils MCP', () => {
  it('get_section ne donne que la section relue, phrase par phrase', async () => {
    const result = JSON.parse((await getSection(scope, fakeApi())).text);
    expect(result).toEqual({
      essayTitle: 'Essai',
      stage: 'Réécriture',
      sectionTitle: 'Intro',
      paragraphs: [[{ sentenceId: 'st_aaaaaaaa0001', text: 'Je sais pas.' }]],
    });
  });

  it('get_section donne les indices déjà présents sur chaque phrase, hors orphelins', async () => {
    const hints = [
      existingHint({}),
      existingHint({ id: 'hn_bbbbbbbb0001', sentenceId: 'st_disparue0001', orphan: true }),
    ];
    const result = JSON.parse((await getSection(scope, fakeApi(undefined, hints))).text);
    expect(result.paragraphs[0][0].existingHints).toEqual([
      { category: 'negation', quote: 'Je sais pas', status: 'dismissed' },
    ]);
  });

  it('get_carnet donne les catégories et les erreurs à surveiller seulement', async () => {
    const result = JSON.parse((await getCarnet(scope, fakeApi())).text);
    expect(result.carnet).toEqual([
      { category: 'negation', example: 'je sais pas', rule: 'chaque pas a son ne' },
    ]);
    expect(result.categories.map((c: { id: string }) => c.id)).toContain('infinitif-participe');
  });

  it('add_hint envoie l’indice à l’API pour l’essai relu', async () => {
    const fetchFn = fakeApi();
    expect(await addHint(scope, input, fetchFn)).toEqual({ text: 'Indice enregistré.' });
    const [url, init] = fetchFn.mock.calls.at(-1)!;
    expect(String(url)).toBe('http://api.test/api/hints');
    expect(JSON.parse(String(init?.body))).toEqual({ ...input, essayId: scope.essayId });
    // Tous les appels portent le jeton de la relecture
    for (const [, callInit] of fetchFn.mock.calls) {
      expect(new Headers(callInit?.headers).get('authorization')).toBe('Bearer jeton-relecture');
    }
    expect(new Headers(init?.headers).get('content-type')).toBe('application/json');
  });

  it('add_hint refuse une phrase hors de la section, sans appeler l’API', async () => {
    const fetchFn = fakeApi();
    const result = await addHint(scope, { ...input, sentenceId: 'st_bbbbbbbb0001' }, fetchFn);
    expect(result.isError).toBe(true);
    expect(fetchFn.mock.calls.some(([u]) => String(u).endsWith('/hints'))).toBe(false);
  });

  it('add_hint renvoie au modèle le motif d’un refus de l’API', async () => {
    const refused = json({ message: 'explanation cite une forme corrigée' }, 422);
    const result = await addHint(scope, input, fakeApi(refused));
    expect(result).toEqual({
      isError: true,
      text: 'Indice refusé : explanation cite une forme corrigée',
    });
  });
});
