import { describe, expect, it } from 'vitest';
import { applyOps } from './apply-ops.js';
import { createEssay } from './essay.js';
import {
  essayToMarkdown,
  exportableFromEssay,
  exportFileName,
  runsToMarkdown,
  type ExportableEssay,
} from './export.js';
import { textToRuns } from './runs.js';
import { sequentialIds } from './test-utils.js';

const sample: ExportableEssay = {
  title: 'Pourquoi écrire',
  sections: [
    {
      title: '',
      paragraphs: [
        {
          sentences: [
            {
              runs: [
                { text: 'Écrire oblige à ', marks: [] },
                { text: 'ralentir', marks: ['italic'] },
                { text: '. ', marks: [] },
              ],
            },
            {
              runs: [
                { text: 'C’est ', marks: [] },
                { text: 'essentiel.', marks: ['bold'] },
              ],
            },
          ],
        },
        { sentences: [] },
      ],
    },
    {
      title: 'Les limites',
      paragraphs: [{ sentences: [{ runs: textToRuns('La main fatigue.') }] }],
    },
  ],
};

describe('essayToMarkdown', () => {
  it('produit titre, titres de section et paragraphes, en ignorant les vides', () => {
    expect(essayToMarkdown(sample)).toBe(
      [
        '# Pourquoi écrire',
        '',
        'Écrire oblige à *ralentir*. C’est **essentiel.**',
        '',
        '## Les limites',
        '',
        'La main fatigue.',
        '',
      ].join('\n'),
    );
  });

  it('échappe le markdown présent dans le texte', () => {
    const md = essayToMarkdown({
      title: '',
      sections: [
        {
          title: '',
          paragraphs: [
            { sentences: [{ runs: textToRuns('# Pas un titre, 2 * 3 = 6 et [lien].') }] },
            { sentences: [{ runs: textToRuns('- pas une liste') }] },
            { sentences: [{ runs: textToRuns('1. pas une liste numérotée') }] },
          ],
        },
      ],
    });
    expect(md).toBe(
      '\\# Pas un titre, 2 \\* 3 = 6 et \\[lien\\].\n\n\\- pas une liste\n\n1\\. pas une liste numérotée\n',
    );
  });

  it('renvoie une chaîne vide pour un essai vide', () => {
    expect(
      essayToMarkdown({ title: ' ', sections: [{ title: '', paragraphs: [{ sentences: [] }] }] }),
    ).toBe('');
  });
});

describe('runsToMarkdown', () => {
  it('garde les espaces hors des marqueurs et gère gras + italique', () => {
    expect(
      runsToMarkdown([
        { text: 'Un ', marks: [] },
        { text: 'mot fort ', marks: ['bold'] },
        { text: 'et', marks: ['italic'] },
        { text: ' souligné', marks: ['underline'] },
        { text: ' tout', marks: ['bold', 'italic'] },
      ]),
    ).toBe('Un **mot fort** *et* souligné ***tout***');
  });
});

describe('exportableFromEssay', () => {
  it('ne garde que la variante active de chaque phrase', () => {
    const now = '2026-12-02T10:00:00.000Z';
    const essay = applyOps(
      createEssay({
        id: 'es_test0000',
        ownerId: 'me',
        title: 'Titre',
        now,
        newId: sequentialIds(),
      }),
      [
        {
          type: 'setParagraph',
          paragraphId: 'pg_test0002',
          sentences: [{ id: 'st_aaaaaaaa0001', runs: textToRuns('Version A.') }],
        },
        {
          type: 'addVariant',
          sentenceId: 'st_aaaaaaaa0001',
          variant: { id: 'vr_alt00001', runs: textToRuns('Version B.'), createdAt: now },
        },
        { type: 'activateVariant', sentenceId: 'st_aaaaaaaa0001', variantId: 'vr_alt00001' },
      ],
      now,
    );
    expect(essayToMarkdown(exportableFromEssay(essay))).toBe('# Titre\n\nVersion B.\n');
  });
});

describe('exportFileName', () => {
  it('construit un nom de fichier sûr', () => {
    expect(exportFileName('Pourquoi écrire à la main ?', 'docx')).toBe(
      'pourquoi-ecrire-a-la-main.docx',
    );
    expect(exportFileName('   ', 'md')).toBe('essai.md');
  });
});
