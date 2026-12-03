import type { IdKind } from './ids.js';

/** Générateur d'IDs prévisible pour les tests : sc_test0001, pg_test0002… */
export function sequentialIds() {
  let n = 0;
  const prefix: Record<IdKind, string> = {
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
  };
  return (kind: IdKind) => `${prefix[kind]}_test${String(++n).padStart(4, '0')}`;
}
