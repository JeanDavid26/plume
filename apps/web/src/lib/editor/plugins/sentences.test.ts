import { describe, expect, it } from 'vitest';
import { Slice } from '@tiptap/pm/model';
import { undo } from '@tiptap/pm/history';
import { chunksOf, paragraphsOf } from '../doc-utils.js';
import { content, createTestState } from '../testing/editor-state.js';
import { dedupeSlice, existingIds } from './paste.js';
import { sentencesKey } from './sentences.js';

/** [id, texte] de chaque phrase de chaque paragraphe. */
function sentences(state: ReturnType<typeof createTestState>['state']) {
  return paragraphsOf(state.doc).map((p) => chunksOf(p.node).map((c) => [c.sentenceId, c.text]));
}

const base = () =>
  createTestState(
    content({
      id: 'sc_section0001',
      paragraphs: [
        [
          'pg_paragraph01',
          [
            ['st_aaaaaaaa0001', 'Le chat dort. '],
            ['st_bbbbbbbb0001', 'Le chien court.'],
          ],
        ],
        ['pg_paragraph02', [['st_cccccccc0001', 'Un autre paragraphe.']]],
      ],
    }),
  );

describe('segmentation dans l’éditeur', () => {
  it('ne marque rien à segmenter au chargement d’un document déjà segmenté', () => {
    expect(sentencesKey.getState(base().state)!.dirty.size).toBe(0);
  });

  it('marque seulement le paragraphe modifié', () => {
    const t = base().cursorAt('chat').type(' gris');
    expect([...sentencesKey.getState(t.state)!.dirty]).toEqual(['pg_paragraph01']);
  });

  it('garde l’ID quand on tape dans une phrase', () => {
    const t = base().cursorAt('chat').type(' gris').segment();
    expect(sentences(t.state)[0]).toEqual([
      ['st_aaaaaaaa0001', 'Le chat gris dort. '],
      ['st_bbbbbbbb0001', 'Le chien court.'],
    ]);
    expect(sentencesKey.getState(t.state)!.dirty.size).toBe(0);
  });

  it('donne un nouvel ID à une phrase ajoutée en fin de paragraphe', () => {
    const t = base().cursorAt('court.').type(' Il aboie.').segment();
    expect(sentences(t.state)[0]).toEqual([
      ['st_aaaaaaaa0001', 'Le chat dort. '],
      ['st_bbbbbbbb0001', 'Le chien court. '],
      [expect.stringMatching(/^st_gen/), 'Il aboie.'],
    ]);
  });

  it('coupe une phrase en deux quand on ajoute un point', () => {
    const t = base().cursorAt('Le chien').type('. Puis').segment();
    const [first, second, third] = sentences(t.state)[0]!;
    expect(first).toEqual(['st_aaaaaaaa0001', 'Le chat dort. ']);
    expect(second![1]).toBe('Le chien. ');
    expect(third![1]).toBe('Puis court.');
    expect(new Set([second![0], third![0]])).toContain('st_bbbbbbbb0001');
  });

  it('segmente le texte d’un nouveau paragraphe (Entrée puis frappe)', () => {
    const t = base().cursorAt('Un autre paragraphe.');
    t.apply(t.state.tr.split(t.state.selection.from));
    t.type('Nouveau texte. Deuxième phrase.').segment();
    const all = sentences(t.state);
    expect(all).toHaveLength(3);
    expect(all[2]!.map(([, text]) => text)).toEqual(['Nouveau texte. ', 'Deuxième phrase.']);
    expect(all[2]!.every(([id]) => id && id.startsWith('st_gen'))).toBe(true);
  });

  it('l’undo restaure le texte avec ses IDs d’origine', () => {
    const t = base().cursorAt('Le chien').type('. Puis').segment();
    // Deux annulations au plus : la frappe (la segmentation est hors historique)
    t.run(undo);
    t.segment();
    expect(sentences(t.state)[0]).toEqual([
      ['st_aaaaaaaa0001', 'Le chat dort. '],
      ['st_bbbbbbbb0001', 'Le chien court.'],
    ]);
  });

  it('couper-coller : la phrase déplacée garde son ID', () => {
    const t = base();
    // Coupe « Le chien court. » et le colle à la fin du second paragraphe
    const p1 = paragraphsOf(t.state.doc)[0]!;
    const from = p1.pos + 1 + 'Le chat dort. '.length;
    const to = p1.pos + 1 + p1.node.content.size;
    const slice = t.state.doc.slice(from, to);
    t.apply(t.state.tr.delete(from, to));
    const p2 = paragraphsOf(t.state.doc)[1]!;
    const end = p2.pos + 1 + p2.node.content.size;
    t.apply(t.state.tr.insertText(' ', end).replace(end + 1, end + 1, slice));
    t.segment();
    expect(sentences(t.state)).toEqual([
      [['st_aaaaaaaa0001', 'Le chat dort. ']],
      [
        ['st_cccccccc0001', 'Un autre paragraphe. '],
        ['st_bbbbbbbb0001', 'Le chien court.'],
      ],
    ]);
  });

  it('copier-coller : la copie reçoit de nouveaux IDs (collage) et l’original garde les siens', () => {
    const t = base();
    const p1 = paragraphsOf(t.state.doc)[0]!;
    const slice = t.state.doc.slice(p1.pos + 1, p1.pos + 1 + 'Le chat dort. '.length);
    const pasted = dedupeSlice(slice, existingIds(t.state.doc), t.newId);
    const p2 = paragraphsOf(t.state.doc)[1]!;
    const end = p2.pos + 1 + p2.node.content.size;
    t.apply(t.state.tr.insertText(' ', end).replace(end + 1, end + 1, pasted)).segment();
    const all = sentences(t.state);
    expect(all[0]![0]).toEqual(['st_aaaaaaaa0001', 'Le chat dort. ']);
    expect(all[1]![1]![1]).toBe('Le chat dort. ');
    expect(all[1]![1]![0]).not.toBe('st_aaaaaaaa0001');
  });

  it('même sans dédoublonnage au collage, un ID n’apparaît jamais deux fois', () => {
    const t = base();
    const p1 = paragraphsOf(t.state.doc)[0]!;
    const slice = t.state.doc.slice(p1.pos + 1, p1.pos + 1 + 'Le chat dort. '.length);
    // Collé avant l'original (dans un paragraphe modifié) : l'original, non modifié, garde l'ID
    const p2 = paragraphsOf(t.state.doc)[1]!;
    t.apply(t.state.tr.replace(p2.pos + 1, p2.pos + 1, slice as Slice)).segment();
    const ids = sentences(t.state)
      .flat()
      .map(([id]) => id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(sentences(t.state)[0]![0]![0]).toBe('st_aaaaaaaa0001');
  });

  it('supprimer un paragraphe puis recoller un texte proche ressuscite la phrase', () => {
    const t = base();
    const p2 = paragraphsOf(t.state.doc)[1]!;
    t.apply(t.state.tr.delete(p2.pos, p2.pos + p2.node.nodeSize)).segment();
    expect(sentencesKey.getState(t.state)!.graveyard.map((g) => g.id)).toContain('st_cccccccc0001');

    t.cursorAt('court.').type(' Un autre paragraphe !').segment();
    expect(sentences(t.state)[0]!.map(([id]) => id)).toEqual([
      'st_aaaaaaaa0001',
      'st_bbbbbbbb0001',
      'st_cccccccc0001',
    ]);
    expect(sentencesKey.getState(t.state)!.graveyard.map((g) => g.id)).not.toContain(
      'st_cccccccc0001',
    );
  });

  it('la segmentation est hors historique : un seul undo annule la frappe', () => {
    const t = base().cursorAt('chat').type(' gris').segment();
    t.run(undo);
    expect(t.state.doc.child(0).child(1).textContent).toBe('Le chat dort. Le chien court.');
  });
});

describe('IDs de blocs', () => {
  it('Entrée au milieu d’un paragraphe : le second morceau reçoit un nouvel ID', () => {
    const t = base().cursorAt('Le chien', { before: true });
    t.apply(t.state.tr.split(t.state.selection.from));
    const ids = paragraphsOf(t.state.doc).map((p) => p.id);
    expect(ids[0]).toBe('pg_paragraph01');
    expect(ids[1]).toMatch(/^pg_gen/);
    expect(ids[2]).toBe('pg_paragraph02');
  });

  it('le collage régénère les IDs de blocs déjà présents', () => {
    const t = base();
    const p2 = paragraphsOf(t.state.doc)[1]!;
    const slice = t.state.doc.slice(p2.pos, p2.pos + p2.node.nodeSize);
    const pasted = dedupeSlice(slice, existingIds(t.state.doc), t.newId);
    expect(pasted.content.firstChild!.attrs.id).toMatch(/^pg_gen/);
    // Le mark de phrase est remappé aussi, de façon cohérente
    expect(pasted.content.firstChild!.firstChild!.marks[0]!.attrs.id).toMatch(/^st_gen/);
  });
});
