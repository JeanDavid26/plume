import PDFDocument from 'pdfkit';
import { normalizeRuns, paragraphRunsOf, type ExportableEssay, type Run } from '@plume/shared';

/**
 * Police Inter embarquée (sous-ensemble latin) : les polices standard du PDF ne couvrent
 * pas toute la typographie française (espaces fines insécables, guillemets, œ…).
 */
const FONTS = {
  regular: 'inter-latin-400-normal.woff',
  bold: 'inter-latin-700-normal.woff',
  italic: 'inter-latin-400-italic.woff',
  boldItalic: 'inter-latin-700-italic.woff',
} as const;
type FontName = keyof typeof FONTS;

const fontPath = (file: string) => require.resolve(`@fontsource/inter/files/${file}`);

function fontFor(marks: Run['marks']): FontName {
  const bold = marks.includes('bold');
  const italic = marks.includes('italic');
  return bold && italic ? 'boldItalic' : bold ? 'bold' : italic ? 'italic' : 'regular';
}

const INK = '#1f2024';
const MUTED = '#6b6c73';

/**
 * Essai au format PDF (A4) : titre, titres de section, paragraphes avec gras, italique et
 * souligné, numéros de page. Mêmes règles que l'export Word : variante active seulement,
 * paragraphes vides ignorés.
 */
export function essayToPdf(essay: ExportableEssay): Promise<Buffer> {
  const title = essay.title.trim();
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 72, bottom: 72, left: 72, right: 72 },
    bufferPages: true,
    info: { Title: title || 'Essai', Creator: 'Plume' },
  });
  for (const [name, file] of Object.entries(FONTS)) doc.registerFont(name, fontPath(file));

  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  if (title) {
    doc.font('bold').fontSize(22).fillColor(INK).text(title, { lineGap: 4 });
    doc.moveDown(1.2);
  }

  let first = true;
  for (const section of essay.sections) {
    const sectionTitle = section.title.trim();
    if (sectionTitle) {
      if (!first) doc.moveDown(0.8);
      doc.font('bold').fontSize(15).fillColor(INK).text(sectionTitle, { lineGap: 3 });
      doc.moveDown(0.5);
    }
    for (const paragraph of section.paragraphs) {
      const runs = normalizeRuns(paragraphRunsOf(paragraph));
      if (!runs.some((r) => r.text.trim())) continue;
      // Pas d'espace en fin de paragraphe (séparateur entre phrases)
      const last = runs.at(-1)!;
      last.text = last.text.replace(/\s+$/, '');
      const visible = runs.filter((r) => r.text);
      doc.fontSize(11.5).fillColor(INK);
      visible.forEach((run, i) => {
        doc.font(fontFor(run.marks)).text(run.text, {
          continued: i < visible.length - 1,
          underline: run.marks.includes('underline'),
          lineGap: 4,
        });
      });
      doc.moveDown(0.7);
    }
    first = false;
  }

  // Numéro de page en bas, centré
  const { start, count } = doc.bufferedPageRange();
  for (let i = start; i < start + count; i++) {
    doc.switchToPage(i);
    const bottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc
      .font('regular')
      .fontSize(9)
      .fillColor(MUTED)
      .text(`${i + 1} / ${count}`, 0, doc.page.height - bottom / 2 - 6, {
        width: doc.page.width,
        align: 'center',
      });
    doc.page.margins.bottom = bottom;
  }

  doc.end();
  return done;
}
