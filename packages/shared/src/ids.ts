/**
 * Identifiants générés côté client : `<préfixe>_<12 caractères alphanumériques>`.
 * Le préfixe rend les IDs lisibles dans les logs et la base.
 */
export const ID_PREFIXES = {
  essay: 'es',
  section: 'sc',
  paragraph: 'pg',
  sentence: 'st',
  variant: 'vr',
  note: 'nt',
  mistake: 'er',
  hint: 'hn',
  user: 'us',
  token: 'tk',
} as const;

export type IdKind = keyof typeof ID_PREFIXES;
export type IdPrefix = (typeof ID_PREFIXES)[IdKind];

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const ID_BODY_LENGTH = 12;

export const ID_PATTERN = /^(es|sc|pg|st|vr|nt|er|hn|us|tk)_[A-Za-z0-9]{8,24}$/;

export function newId(kind: IdKind): string {
  let body = '';
  while (body.length < ID_BODY_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(ID_BODY_LENGTH))) {
      // 248 = plus grand multiple de 62 sous 256 : on rejette au-delà pour éviter le biais
      if (byte < 248 && body.length < ID_BODY_LENGTH) body += ALPHABET[byte % 62];
    }
  }
  return `${ID_PREFIXES[kind]}_${body}`;
}

export type IdGenerator = (kind: IdKind) => string;

/**
 * ID de la première variante d'une phrase, dérivé de l'ID de la phrase.
 * Déterministe pour que le client et le serveur produisent le même résultat
 * en appliquant les mêmes opérations.
 */
export function firstVariantId(sentenceId: string): string {
  return `${ID_PREFIXES.variant}_${sentenceId.slice(3)}`;
}
