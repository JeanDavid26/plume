import { describe, expect, it } from 'vitest';
import { checkHint } from './hints.js';
import type { CreateHintRequest } from './schemas/hint.js';

const sentence = 'Hier, j’ai cloner le dépôt et les deux autres ticket sont prêts.';

const hint = (over: Partial<CreateHintRequest> = {}): CreateHintRequest => ({
  essayId: 'es_aaaaaaaa0001',
  sentenceId: 'st_aaaaaaaa0001',
  category: 'infinitif-participe',
  quote: 'j’ai cloner',
  question: 'Après « j’ai », quelle forme du verbe attend-on : infinitif ou participe ?',
  explanation: 'Remplace par « vendre » ou « vendu » : si « vendu » marche, le verbe finit en -é.',
  ...over,
});

describe('checkHint', () => {
  it('accepte un indice qui pointe sans corriger', () => {
    expect(checkHint(hint(), sentence)).toEqual([]);
  });

  it('refuse un passage qui n’est pas recopié tel quel', () => {
    expect(checkHint(hint({ quote: 'j’ai cloné' }), sentence)).toEqual([
      expect.stringMatching(/recopié tel quel/),
    ]);
  });

  it('refuse une forme corrigée citée entre guillemets', () => {
    const errors = checkHint(hint({ explanation: 'Il faut écrire « j’ai cloné ».' }), sentence);
    expect(errors.some((e) => e.includes('forme corrigée'))).toBe(true);
  });

  it('refuse un mot corrigé, même sans guillemets', () => {
    const errors = checkHint(
      hint({
        category: 'accord-nombre',
        quote: 'deux autres ticket',
        question: 'Et avec tickets ?',
      }),
      sentence,
    );
    expect(errors).toEqual([expect.stringMatching(/« tickets », une correction de « ticket »/)]);
  });

  it('refuse une phrase réécrite', () => {
    const errors = checkHint(
      hint({ question: 'Hier, j’ai cloné le dépôt et les deux autres tickets sont prêts ?' }),
      sentence,
    );
    expect(errors.some((e) => e.includes('réécriture'))).toBe(true);
  });

  it('laisse citer la phrase elle-même', () => {
    expect(
      checkHint(hint({ question: 'Relis « j’ai cloner » : quelle forme du verbe ?' }), sentence),
    ).toEqual([]);
  });
});
