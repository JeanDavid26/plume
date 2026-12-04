import { describe, expect, it } from 'vitest';
import { reconcileSentenceIds, type IdChunk, type ReconcileInput } from './reconcile.js';

/** Générateur d'IDs prévisible : st_new0001, st_new0002… */
function idFactory() {
  let n = 0;
  return () => `st_new${String(++n).padStart(4, '0')}`;
}

const c = (sentenceId: string | null, text: string): IdChunk => ({ sentenceId, text });

function run(chunks: IdChunk[], extra: Partial<ReconcileInput> = {}) {
  return reconcileSentenceIds({ chunks, newId: idFactory(), locale: 'fr', ...extra });
}

const pairs = (r: ReturnType<typeof run>) => r.sentences.map((s) => [s.id, s.text]);

describe('reconcileSentenceIds', () => {
  it('garde les IDs quand rien ne change', () => {
    const r = run([c('st_aaaa0001', 'Le chat dort. '), c('st_bbbb0001', 'Le chien court.')]);
    expect(pairs(r)).toEqual([
      ['st_aaaa0001', 'Le chat dort. '],
      ['st_bbbb0001', 'Le chien court.'],
    ]);
    expect(r.sentences.map((s) => s.origin)).toEqual(['kept', 'kept']);
    expect(r.released).toEqual([]);
  });

  it('garde une frontière posée après un point, même devant une minuscule', () => {
    // Variante choisie ou phrase déplacée qui commence par une minuscule
    const r = run([c('st_aaaa0001', 'Le chat dort. '), c('st_bbbb0001', 'il court vite.')]);
    expect(pairs(r)).toEqual([
      ['st_aaaa0001', 'Le chat dort. '],
      ['st_bbbb0001', 'il court vite.'],
    ]);
    // Idem après « ! », « ? », « … » ou un guillemet fermant
    const r2 = run([c('st_aaaa0001', '« Il dort ! » '), c('st_bbbb0001', 'puis il part.')]);
    expect(r2.sentences.map((s) => s.id)).toEqual(['st_aaaa0001', 'st_bbbb0001']);
  });

  it('ne garde pas une frontière sans ponctuation finale (point supprimé : fusion)', () => {
    const r = run([c('st_aaaa0001', 'Le chat dort '), c('st_bbbb0001', 'il court vite.')]);
    // La plus longue garde son ID (comme pour toute suppression de point)
    expect(pairs(r)).toEqual([['st_bbbb0001', 'Le chat dort il court vite.']]);
  });

  it('du texte tapé dans une seule phrase suit toujours Intl.Segmenter', () => {
    // « etc. et » dans une même phrase : pas de coupure inventée
    const r = run([c('st_aaaa0001', 'Des chats, des chiens, etc. et des souris.')]);
    expect(pairs(r)).toEqual([['st_aaaa0001', 'Des chats, des chiens, etc. et des souris.']]);
  });

  it('garde l’ID quand on tape au milieu d’une phrase', () => {
    const previousText = new Map([['st_aaaa0001', 'Le chat dort. ']]);
    const r = run([c('st_aaaa0001', 'Le gros chat dort. ')], { previousText });
    expect(pairs(r)).toEqual([['st_aaaa0001', 'Le gros chat dort. ']]);
  });

  it('ajout d’un point au milieu : la plus grosse moitié garde l’ID', () => {
    const before = 'Le chat dort sur le canapé du salon depuis ce matin.';
    const previousText = new Map([['st_aaaa0001', before]]);
    const r = run([c('st_aaaa0001', 'Le chat dort. Sur le canapé du salon depuis ce matin.')], {
      previousText,
    });
    expect(pairs(r)).toEqual([
      ['st_new0001', 'Le chat dort. '],
      ['st_aaaa0001', 'Sur le canapé du salon depuis ce matin.'],
    ]);
    expect(r.released).toEqual([]);
  });

  it('coupure en deux moitiés équivalentes : la première garde l’ID', () => {
    const previousText = new Map([['st_aaaa0001', 'Un deux trois quatre un deux trois quatre']]);
    const r = run([c('st_aaaa0001', 'Un deux trois quatre. Un deux trois quatre.')], {
      previousText,
    });
    expect(r.sentences.map((s) => s.id)).toEqual(['st_aaaa0001', 'st_new0001']);
  });

  it('suppression du point entre deux phrases : la dominante garde son ID, l’autre est libérée', () => {
    const previousText = new Map([
      ['st_aaaa0001', 'Le chat dort sur le canapé du salon. '],
      ['st_bbbb0001', 'Tranquille.'],
    ]);
    const r = run(
      [c('st_aaaa0001', 'Le chat dort sur le canapé du salon '), c('st_bbbb0001', 'tranquille.')],
      { previousText },
    );
    expect(pairs(r)).toEqual([['st_aaaa0001', 'Le chat dort sur le canapé du salon tranquille.']]);
    expect(r.released).toEqual([{ id: 'st_bbbb0001', text: 'Tranquille.' }]);
  });

  it('phrase tapée en tête de paragraphe (elle hérite du mark de la suivante) : nouvel ID pour elle', () => {
    const previousText = new Map([['st_aaaa0001', 'Le chat dort.']]);
    const r = run([c('st_aaaa0001', 'Nouvelle idée. Le chat dort.')], { previousText });
    expect(pairs(r)).toEqual([
      ['st_new0001', 'Nouvelle idée. '],
      ['st_aaaa0001', 'Le chat dort.'],
    ]);
  });

  it('phrase tapée après une autre (elle hérite de son mark) : nouvel ID pour elle', () => {
    const previousText = new Map([['st_aaaa0001', 'Le chat dort. ']]);
    const r = run([c('st_aaaa0001', 'Le chat dort. Il rêve.')], { previousText });
    expect(pairs(r)).toEqual([
      ['st_aaaa0001', 'Le chat dort. '],
      ['st_new0001', 'Il rêve.'],
    ]);
  });

  it('couper-coller depuis un autre paragraphe : l’ID suit le texte', () => {
    const r = run([c('st_aaaa0001', 'Le chat dort. '), c('st_moved001', 'Phrase déplacée.')]);
    expect(r.sentences.map((s) => s.id)).toEqual(['st_aaaa0001', 'st_moved001']);
  });

  it('copier-coller : un ID déjà utilisé ailleurs donne un nouvel ID à la copie', () => {
    const r = run([c('st_aaaa0001', 'Le chat dort. '), c('st_dupe0001', 'Phrase copiée.')], {
      unavailable: new Set(['st_dupe0001']),
    });
    expect(pairs(r)).toEqual([
      ['st_aaaa0001', 'Le chat dort. '],
      ['st_new0001', 'Phrase copiée.'],
    ]);
  });

  it('texte collé sans ID mais proche d’une phrase supprimée : on la ressuscite', () => {
    const r = run([c('st_aaaa0001', 'Le chat dort. '), c(null, 'Le chien court dans le jardin.')], {
      graveyard: [{ id: 'st_gone0001', text: 'Le chien court dans le jardin !' }],
    });
    expect(r.sentences.map((s) => [s.id, s.origin])).toEqual([
      ['st_aaaa0001', 'kept'],
      ['st_gone0001', 'revived'],
    ]);
  });

  it('texte collé sans ID et sans ressemblance : nouvel ID', () => {
    const r = run([c(null, 'Rien à voir avec le reste.')], {
      graveyard: [{ id: 'st_gone0001', text: 'Le chien court dans le jardin.' }],
    });
    expect(r.sentences.map((s) => [s.id, s.origin])).toEqual([['st_new0001', 'new']]);
  });

  it('ne ressuscite pas un ID déjà utilisé ailleurs', () => {
    const r = run([c(null, 'Le chien court dans le jardin.')], {
      graveyard: [{ id: 'st_gone0001', text: 'Le chien court dans le jardin.' }],
      unavailable: new Set(['st_gone0001']),
    });
    expect(r.sentences[0]!.id).toBe('st_new0001');
  });

  it('remplacement complet du texte d’une phrase : l’ID est gardé', () => {
    const previousText = new Map([['st_aaaa0001', 'Ancienne phrase. ']]);
    const r = run([c('st_aaaa0001', 'Tout autre chose.')], { previousText });
    expect(pairs(r)).toEqual([['st_aaaa0001', 'Tout autre chose.']]);
  });

  it('undo : les marks restaurés redonnent les IDs d’origine', () => {
    // Après un undo, ProseMirror restaure le texte avec ses marks : même entrée qu'avant l'édition.
    const r = run([c('st_aaaa0001', 'Le chat dort. '), c('st_bbbb0001', 'Le chien court.')], {
      previousText: new Map([['st_aaaa0001', 'Le chat dort. Le chien court.']]),
    });
    expect(r.sentences.map((s) => s.id)).toEqual(['st_aaaa0001', 'st_bbbb0001']);
  });

  it('paragraphe vidé : aucune phrase, tous les IDs sont libérés', () => {
    const previousText = new Map([['st_aaaa0001', 'Le chat dort.']]);
    const r = run([], { previousText });
    expect(r.sentences).toEqual([]);
    expect(r.released).toEqual([]);
  });

  it('les phrases couvrent exactement le texte du paragraphe', () => {
    const chunks = [
      c('st_aaaa0001', '  Un. Deux '),
      c(null, 'trois. '),
      c('st_bbbb0001', 'Quatre ?'),
    ];
    const r = run(chunks);
    expect(r.sentences.map((s) => s.text).join('')).toBe(chunks.map((x) => x.text).join(''));
    expect(new Set(r.sentences.map((s) => s.id)).size).toBe(r.sentences.length);
  });
});
