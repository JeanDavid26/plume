import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import { normalizeRuns, paragraphRunsOf, type ExportableEssay } from '@plume/shared';

/**
 * Essai au format Word : titre (style Titre), titres de section (Titre 1), paragraphes avec
 * gras, italique et souligné. Variante active seulement (voir `exportableFromEssay`).
 */
export async function essayToDocx(essay: ExportableEssay): Promise<Buffer> {
  const children: Paragraph[] = [];
  if (essay.title.trim()) {
    children.push(new Paragraph({ text: essay.title.trim(), heading: HeadingLevel.TITLE }));
  }
  for (const section of essay.sections) {
    if (section.title.trim()) {
      children.push(new Paragraph({ text: section.title.trim(), heading: HeadingLevel.HEADING_1 }));
    }
    for (const paragraph of section.paragraphs) {
      const runs = normalizeRuns(paragraphRunsOf(paragraph));
      if (!runs.some((r) => r.text.trim())) continue;
      // Pas d'espace en fin de paragraphe (séparateur entre phrases)
      const last = runs.at(-1)!;
      last.text = last.text.replace(/\s+$/, '');
      children.push(
        new Paragraph({
          children: runs
            .filter((r) => r.text)
            .map(
              (r) =>
                new TextRun({
                  text: r.text,
                  bold: r.marks.includes('bold'),
                  italics: r.marks.includes('italic'),
                  underline: r.marks.includes('underline') ? {} : undefined,
                }),
            ),
        }),
      );
    }
  }
  const doc = new Document({
    creator: 'Plume',
    title: essay.title.trim() || 'Essai',
    sections: [{ children }],
  });
  return Packer.toBuffer(doc);
}
