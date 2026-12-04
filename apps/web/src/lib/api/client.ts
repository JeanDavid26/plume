import { z } from 'zod';
import {
  ApiToken,
  AuthProvider,
  CreatedApiToken,
  CurrentUser,
  Essay,
  EssaySummary,
  Hint,
  HintView,
  Mistake,
  NoteView,
  Review,
  type ApplyOpsRequest,
  type CreateEssayRequest,
  type UpdateEssayRequest,
  type UpdateHintRequest,
  type UpsertMistakeRequest,
  type UpsertNoteRequest,
} from '@plume/shared';

export type Fetch = typeof fetch;

/** Erreur HTTP de l'API (ou réseau : `status` vaut 0). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** Vrai si l'API n'a pas pu être jointe (hors ligne, serveur arrêté). */
  get isNetworkError(): boolean {
    return this.status === 0;
  }

  /** Session absente ou expirée : à réessayer une fois reconnecté, jamais à abandonner. */
  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  /** Vrai si la requête peut réussir plus tard telle quelle (réseau, serveur, session). */
  get isRetryable(): boolean {
    return this.isNetworkError || this.isUnauthorized || this.status >= 500;
  }
}

let unauthorizedHandler: (() => void) | undefined;

/** Appelé quand l'API répond 401 (session expirée) : la mise en page renvoie vers la connexion. */
export function onUnauthorized(handler: (() => void) | undefined): void {
  unauthorizedHandler = handler;
}

export const ProvidersResponse = z.object({
  providers: z.array(z.object({ id: AuthProvider, label: z.string() })),
  testLogin: z.boolean(),
});
export type ProvidersResponse = z.infer<typeof ProvidersResponse>;

/** Fonctions disponibles sur cette instance. */
export const Features = z.object({ serverReview: z.boolean() });
export type Features = z.infer<typeof Features>;

async function request<S extends z.ZodType>(
  fetchFn: Fetch,
  method: string,
  path: string,
  schema: S,
  body?: unknown,
): Promise<z.output<S>> {
  let res: Response;
  try {
    res = await fetchFn(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (cause) {
    throw new ApiError(0, 'API injoignable', cause);
  }

  const text = await res.text();
  const json: unknown = text ? JSON.parse(text) : undefined;
  if (!res.ok) {
    const message =
      json && typeof json === 'object' && 'message' in json && typeof json.message === 'string'
        ? json.message
        : `Erreur ${res.status}`;
    if (res.status === 401 && !path.startsWith('/auth/')) unauthorizedHandler?.();
    throw new ApiError(res.status, message, json);
  }
  return schema.parse(json);
}

const NoContent = z.undefined();
export const ApplyOpsResult = z.object({
  updatedAt: z.iso.datetime(),
  wordCount: z.number().int(),
});
export type ApplyOpsResult = z.infer<typeof ApplyOpsResult>;

/** Client typé de l'API ; les réponses sont validées par les schémas partagés. */
export function createApi(fetchFn: Fetch = fetch) {
  return {
    getMe: () => request(fetchFn, 'GET', '/auth/me', CurrentUser),
    getProviders: () => request(fetchFn, 'GET', '/auth/providers', ProvidersResponse),
    logout: () => request(fetchFn, 'POST', '/auth/logout', NoContent),
    testLogin: (name: string) =>
      request(fetchFn, 'POST', '/auth/test-login', CurrentUser, { name }),
    listTokens: () => request(fetchFn, 'GET', '/tokens', ApiToken.array()),
    createToken: (name: string) => request(fetchFn, 'POST', '/tokens', CreatedApiToken, { name }),
    revokeToken: (id: string) => request(fetchFn, 'DELETE', `/tokens/${id}`, NoContent),
    listEssays: () => request(fetchFn, 'GET', '/essays', EssaySummary.array()),
    getEssay: (id: string) => request(fetchFn, 'GET', `/essays/${id}`, Essay),
    createEssay: (body: CreateEssayRequest = {}) =>
      request(fetchFn, 'POST', '/essays', Essay, body),
    updateEssay: (id: string, body: UpdateEssayRequest) =>
      request(fetchFn, 'PATCH', `/essays/${id}`, Essay, body),
    deleteEssay: (id: string) => request(fetchFn, 'DELETE', `/essays/${id}`, NoContent),
    duplicateEssay: (id: string) => request(fetchFn, 'POST', `/essays/${id}/duplicate`, Essay),
    applyOps: (id: string, body: ApplyOpsRequest) =>
      request(fetchFn, 'POST', `/essays/${id}/ops`, ApplyOpsResult, body),
    listNotes: (essayId: string) =>
      request(fetchFn, 'GET', `/notes?essayId=${encodeURIComponent(essayId)}`, NoteView.array()),
    upsertNote: (id: string, body: UpsertNoteRequest) =>
      request(fetchFn, 'PUT', `/notes/${id}`, NoteView, body),
    deleteNote: (id: string) => request(fetchFn, 'DELETE', `/notes/${id}`, NoContent),
    listMistakes: () => request(fetchFn, 'GET', '/mistakes', Mistake.array()),
    upsertMistake: (id: string, body: UpsertMistakeRequest) =>
      request(fetchFn, 'PUT', `/mistakes/${id}`, Mistake, body),
    deleteMistake: (id: string) => request(fetchFn, 'DELETE', `/mistakes/${id}`, NoContent),
    importStarterMistakes: () => request(fetchFn, 'POST', '/mistakes/starter', Mistake.array()),
    listHints: (essayId: string) =>
      request(fetchFn, 'GET', `/hints?essayId=${encodeURIComponent(essayId)}`, HintView.array()),
    updateHint: (id: string, body: UpdateHintRequest) =>
      request(fetchFn, 'PATCH', `/hints/${id}`, Hint, body),
    startReview: (essayId: string, sectionId: string) =>
      request(fetchFn, 'POST', `/essays/${essayId}/reviews`, Review, { sectionId }),
    getReview: (id: string) => request(fetchFn, 'GET', `/reviews/${id}`, Review),
    getFeatures: () => request(fetchFn, 'GET', '/features', Features),
  };
}

export type Api = ReturnType<typeof createApi>;

/** Télécharge l'export d'un essai produit par l'API (Word, Markdown). */
export async function fetchExport(
  essayId: string,
  format: 'md' | 'docx' | 'pdf',
  fetchFn: Fetch = fetch,
): Promise<{ blob: Blob; fileName: string }> {
  let res: Response;
  try {
    res = await fetchFn(`/api/essays/${essayId}/export?format=${format}`);
  } catch (cause) {
    throw new ApiError(0, 'API injoignable', cause);
  }
  if (!res.ok) {
    if (res.status === 401) unauthorizedHandler?.();
    throw new ApiError(res.status, `Export impossible (erreur ${res.status})`);
  }
  const disposition = res.headers.get('content-disposition') ?? '';
  const fileName = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `essai.${format}`;
  return { blob: await res.blob(), fileName };
}
