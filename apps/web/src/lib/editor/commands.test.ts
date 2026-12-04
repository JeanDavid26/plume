import { describe, expect, it } from 'vitest';
import { insertParagraph } from './block-handles.js';
import { backspaceAtBlockStart, enterInTitle, splitSectionAfterParagraph } from './commands.js';
import { content, createTestState } from './testing/editor-state.js';

/** Structure lisible : [titre, ...textes des paragraphes] par section. */
function outline(t: ReturnType<typeof createTestState>) {
  const out: string[][] = [];
  t.state.doc.forEach((section) => {
    const row: string[] = [];
    section.forEach((child) => row.push(child.textContent));
    out.push(row);
  });
  return out;
}

const parentName = (t: ReturnType<typeof createTestState>) =>
  t.state.selection.$from.parent.type.name;

const twoSections = () =>
  createTestState(
    content(
      {
        id: 'sc_section0001',
        title: 'Introduction',
        paragraphs: [
          ['pg_paragraph01', [['st_aaaaaaaa0001', 'Premier.']]],
          ['pg_paragraph02', [['st_bbbbbbbb0001', 'Deuxième.']]],
        ],
      },
      {
        id: 'sc_section0002',
        title: '',
        paragraphs: [['pg_paragraph03', [['st_cccccccc0001', 'Troisième.']]]],
      },
    ),
  );

describe('Entrée dans un titre', () => {
  it('envoie la fin du titre dans un nouveau paragraphe sous le titre', () => {
    const t = twoSections().cursorAt('Intro');
    expect(t.run(enterInTitle(t.newId))).toBe(true);
    expect(outline(t)[0]).toEqual(['Intro', 'duction', 'Premier.', 'Deuxième.']);
    expect(parentName(t)).toBe('paragraph');
    expect(t.state.selection.$from.parentOffset).toBe(0);
    t.state.doc.check();
  });

  it('en fin de titre, va dans le premier paragraphe s’il est vide au lieu d’en créer un', () => {
    const t = createTestState(
      content({ id: 'sc_section0001', title: 'Conclusion', paragraphs: [['pg_paragraph01', []]] }),
    ).cursorAt('Conclusion');
    t.run(enterInTitle(t.newId));
    expect(outline(t)).toEqual([['Conclusion', '']]);
    expect(parentName(t)).toBe('paragraph');
    expect(t.state.selection.$from.parent.attrs.id).toBe('pg_paragraph01');
  });

  it('ne fait rien hors d’un titre', () => {
    const t = twoSections().cursorAt('Premier');
    expect(t.run(enterInTitle(t.newId))).toBe(false);
  });
});

describe('Retour arrière en début de bloc', () => {
  it('début du premier paragraphe : le curseur remonte en fin de titre', () => {
    const t = twoSections().cursorAt('Premier', { before: true });
    expect(t.run(backspaceAtBlockStart())).toBe(true);
    expect(parentName(t)).toBe('sectionTitle');
    expect(t.state.selection.$from.parentOffset).toBe('Introduction'.length);
    expect(outline(t)[0]).toEqual(['Introduction', 'Premier.', 'Deuxième.']);
  });

  it('premier paragraphe vide (pas le seul) : supprimé, curseur en fin de titre', () => {
    const t = twoSections();
    t.run(insertParagraph('sc_section0001', null, t.newId)); // vide, en tête, curseur dedans
    expect(outline(t)[0]).toEqual(['Introduction', '', 'Premier.', 'Deuxième.']);
    expect(t.run(backspaceAtBlockStart())).toBe(true);
    expect(outline(t)[0]).toEqual(['Introduction', 'Premier.', 'Deuxième.']);
    expect(parentName(t)).toBe('sectionTitle');
    t.state.doc.check();
  });

  it('début d’un paragraphe suivant : laisse la jointure native faire', () => {
    const t = twoSections().cursorAt('Deuxième', { before: true });
    expect(t.run(backspaceAtBlockStart())).toBe(false);
  });

  it('titre vide : la section fusionne avec la précédente', () => {
    const t = twoSections().cursorAt('Troisième', { before: true });
    t.run(backspaceAtBlockStart()); // remonte dans le titre vide
    expect(parentName(t)).toBe('sectionTitle');
    t.run(backspaceAtBlockStart()); // fusionne
    expect(outline(t)).toEqual([['Introduction', 'Premier.', 'Deuxième.', 'Troisième.']]);
    expect(t.state.selection.$from.parent.textContent).toBe('Troisième.');
    t.state.doc.check();
  });

  it('titre non vide : le curseur va en fin de la section précédente, sans fusion', () => {
    const t = createTestState(
      content(
        { id: 'sc_section0001', paragraphs: [['pg_paragraph01', [['st_aaaaaaaa0001', 'Fin.']]]] },
        {
          id: 'sc_section0002',
          title: 'Partie 2',
          paragraphs: [['pg_paragraph02', [['st_bbbbbbbb0001', 'Suite.']]]],
        },
      ),
    ).cursorAt('Partie', { before: true });
    t.run(backspaceAtBlockStart());
    expect(outline(t)).toHaveLength(2);
    expect(t.state.selection.$from.parent.textContent).toBe('Fin.');
    expect(t.state.selection.$from.parentOffset).toBe(4);
  });

  it('début du titre de la première section : ne fait rien', () => {
    const t = twoSections().cursorAt('Introduction', { before: true });
    expect(t.run(backspaceAtBlockStart())).toBe(true);
    expect(outline(t)).toHaveLength(2);
  });
});

describe('Nouvelle section', () => {
  it('crée une section après le paragraphe courant, avec les paragraphes suivants', () => {
    const t = twoSections().cursorAt('Premier');
    t.run(splitSectionAfterParagraph(t.newId));
    expect(outline(t)).toEqual([
      ['Introduction', 'Premier.'],
      ['', 'Deuxième.'],
      ['', 'Troisième.'],
    ]);
    expect(parentName(t)).toBe('sectionTitle');
    expect(t.state.selection.$from.index(0)).toBe(1);
    t.state.doc.check();
  });

  it('crée un paragraphe vide si le paragraphe courant est le dernier', () => {
    const t = twoSections().cursorAt('Deuxième');
    t.run(splitSectionAfterParagraph(t.newId));
    expect(outline(t)).toEqual([
      ['Introduction', 'Premier.', 'Deuxième.'],
      ['', ''],
      ['', 'Troisième.'],
    ]);
    t.state.doc.check();
  });
});
