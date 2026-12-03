import type { ExportableEssay } from '@plume/shared';
import { essayToPdf } from './essay-pdf';

const paragraph = (text: string) => ({ sentences: [{ runs: [{ text, marks: [] }] }] });

describe('essayToPdf', () => {
  it('passe à la page suivante pour un long essai, typographie française comprise', async () => {
    const long = 'Une phrase assez longue pour remplir la page, avec « guillemets » et œ ! ';
    const essay: ExportableEssay = {
      title: 'Long essai',
      sections: [
        {
          title: 'Partie',
          paragraphs: Array.from({ length: 40 }, () => paragraph(long.repeat(3))),
        },
      ],
    };
    const pdf = (await essayToPdf(essay)).toString('latin1');
    expect(pdf.startsWith('%PDF-')).toBe(true);
    expect((pdf.match(/\/Type \/Page\b/g) ?? []).length).toBeGreaterThan(1);
  });

  it('produit un document même sans titre ni texte', async () => {
    const pdf = await essayToPdf({ title: '', sections: [{ title: '', paragraphs: [] }] });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  });
});
