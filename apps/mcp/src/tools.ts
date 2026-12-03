import {
  Essay,
  ESSAY_STAGE_LABELS,
  HintView,
  Mistake,
  MISTAKE_CATEGORIES,
  MISTAKE_FAMILIES,
  sentenceText,
  type CreateHintRequest,
} from '@plume/shared';

/**
 * Outils du serveur MCP, limités à une relecture : une section d'un essai, fixés par
 * l'API de Plume au lancement. Le modèle ne peut que lire cette section et le carnet, et
 * proposer des indices, que l'API valide (aucune réécriture possible).
 */
export interface ReviewScope {
  apiUrl: string;
  essayId: string;
  sectionId: string;
  /** Jeton de la relecture, donné par l'API : limité à cet essai et à la durée de la relecture. */
  apiToken: string;
}

export interface ToolResult {
  text: string;
  isError?: boolean;
}

type Fetch = typeof fetch;

/** Chaque appel à l'API porte le jeton de la relecture. */
function withToken(scope: ReviewScope, fetchFn: Fetch): Fetch {
  return (input, init) => {
    const headers = new Headers(init?.headers);
    headers.set('authorization', `Bearer ${scope.apiToken}`);
    return fetchFn(input, { ...init, headers });
  };
}

async function getJson(fetchFn: Fetch, url: string): Promise<unknown> {
  const res = await fetchFn(url);
  if (!res.ok) throw new Error(`${url} : erreur ${res.status}`);
  return res.json();
}

async function loadSection(scope: ReviewScope, fetchFn: Fetch) {
  const essay = Essay.parse(await getJson(fetchFn, `${scope.apiUrl}/essays/${scope.essayId}`));
  const section = essay.sections.find((s) => s.id === scope.sectionId);
  if (!section) throw new Error(`Section ${scope.sectionId} introuvable`);
  return { essay, section };
}

/**
 * La section à relire, phrase par phrase, avec l'ID de chaque phrase et les indices déjà
 * donnés sur elle (ouverts, corrigés ou ignorés) : le modèle évite ainsi de les reproposer.
 */
export async function getSection(scope: ReviewScope, fetchFn: Fetch = fetch): Promise<ToolResult> {
  fetchFn = withToken(scope, fetchFn);
  const { essay, section } = await loadSection(scope, fetchFn);
  const hints = HintView.array().parse(
    await getJson(fetchFn, `${scope.apiUrl}/hints?essayId=${encodeURIComponent(scope.essayId)}`),
  );
  const existing = (sentenceId: string) =>
    hints
      .filter((h) => h.sentenceId === sentenceId && !h.orphan)
      .map(({ category, quote, status }) => ({ category, quote, status }));
  return {
    text: JSON.stringify(
      {
        essayTitle: essay.title,
        stage: ESSAY_STAGE_LABELS[essay.stage],
        sectionTitle: section.title,
        paragraphs: section.paragraphs.map((p) =>
          p.sentences.map((s) => {
            const previous = existing(s.id);
            return {
              sentenceId: s.id,
              text: sentenceText(s),
              ...(previous.length ? { existingHints: previous } : {}),
            };
          }),
        ),
      },
      null,
      2,
    ),
  };
}

/** Les catégories d'erreurs et le carnet de l'auteur (erreurs à surveiller seulement). */
export async function getCarnet(scope: ReviewScope, fetchFn: Fetch = fetch): Promise<ToolResult> {
  fetchFn = withToken(scope, fetchFn);
  const mistakes = Mistake.array().parse(await getJson(fetchFn, `${scope.apiUrl}/mistakes`));
  return {
    text: JSON.stringify(
      {
        categories: Object.entries(MISTAKE_CATEGORIES).map(([id, c]) => ({
          id,
          family: MISTAKE_FAMILIES[c.family],
          label: c.label,
          check: c.check,
        })),
        carnet: mistakes
          .filter((m) => m.status === 'active')
          .map((m) => ({ category: m.category, example: m.example, rule: m.rule })),
      },
      null,
      2,
    ),
  };
}

export type AddHintInput = Omit<CreateHintRequest, 'essayId'>;

/** Propose un indice ; un refus de l'API est renvoyé au modèle pour qu'il corrige ou abandonne. */
export async function addHint(
  scope: ReviewScope,
  input: AddHintInput,
  fetchFn: Fetch = fetch,
): Promise<ToolResult> {
  fetchFn = withToken(scope, fetchFn);
  const { section } = await loadSection(scope, fetchFn);
  const inSection = section.paragraphs.some((p) =>
    p.sentences.some((s) => s.id === input.sentenceId),
  );
  if (!inSection) {
    return {
      isError: true,
      text: `Indice refusé : la phrase ${input.sentenceId} n'est pas dans la section relue.`,
    };
  }
  const res = await fetchFn(`${scope.apiUrl}/hints`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...input, essayId: scope.essayId }),
  });
  if (res.ok) return { text: 'Indice enregistré.' };
  const body = (await res.json().catch(() => ({}))) as { message?: unknown };
  const message = Array.isArray(body.message) ? body.message.join(' ') : String(body.message ?? '');
  return { isError: true, text: `Indice refusé : ${message || `erreur ${res.status}`}` };
}
