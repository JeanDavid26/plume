import { activeVariant } from './essay.js';
import { normalizeRuns } from './runs.js';
import type { Essay, Run } from './schemas/essay.js';

/**
 * Essai prêt à exporter : titre, sections et texte de chaque phrase (variante active).
 * Le serveur le construit à partir de l'essai enregistré, le client à partir de l'éditeur.
 */
export interface ExportableEssay {
  title: string;
  sections: {
    title: string;
    paragraphs: { sentences: { runs: Run[] }[] }[];
  }[];
}

export function exportableFromEssay(essay: Essay): ExportableEssay {
  return {
    title: essay.title,
    sections: essay.sections.map((section) => ({
      title: section.title,
      paragraphs: section.paragraphs.map((paragraph) => ({
        sentences: paragraph.sentences.map((s) => ({ runs: activeVariant(s).runs })),
      })),
    })),
  };
}

/** Texte d'un paragraphe : ses phrases à la suite, mise en forme comprise. */
export function paragraphRunsOf(paragraph: { sentences: { runs: Run[] }[] }): Run[] {
  return normalizeRuns(paragraph.sentences.flatMap((s) => s.runs));
}

/** Échappe les caractères qui changeraient le sens du texte en markdown. */
export function escapeMarkdown(text: string): string {
  return text.replace(/([\\`*_[\]<>])/g, '\\$1');
}

/** Échappe ce qui, en début de paragraphe, ferait un titre, une liste ou une citation. */
function escapeBlockStart(text: string): string {
  return text.replace(
    /^(\s*)(#{1,6}\s|[-+]\s|\d+[.)]\s|>)/,
    (_m, space: string, marker: string) => {
      const escaped = /^\d/.test(marker) ? marker.replace(/([.)])/, '\\$1') : `\\${marker}`;
      return `${space}${escaped}`;
    },
  );
}

/**
 * Texte formaté → markdown : gras `**…**`, italique `*…*`, le reste échappé. Le soulignement
 * n'a pas d'équivalent en markdown et reste du texte simple. Les espaces de bord restent
 * hors des marqueurs (`** gras**` ne serait pas reconnu).
 */
export function runsToMarkdown(runs: readonly Run[]): string {
  return normalizeRuns(runs)
    .map((run) => {
      const text = escapeMarkdown(run.text);
      const bold = run.marks.includes('bold');
      const italic = run.marks.includes('italic');
      if (!bold && !italic) return text;
      const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!;
      if (!core) return text;
      const wrapper = bold && italic ? '***' : bold ? '**' : '*';
      return `${lead}${wrapper}${core}${wrapper}${trail}`;
    })
    .join('');
}

/** Essai complet en markdown : titre, titres de section, paragraphes (vides ignorés). */
export function essayToMarkdown(essay: ExportableEssay): string {
  const blocks: string[] = [];
  if (essay.title.trim()) blocks.push(`# ${escapeMarkdown(essay.title.trim())}`);
  for (const section of essay.sections) {
    if (section.title.trim()) blocks.push(`## ${escapeMarkdown(section.title.trim())}`);
    for (const paragraph of section.paragraphs) {
      const text = runsToMarkdown(paragraphRunsOf(paragraph)).trim();
      if (text) blocks.push(escapeBlockStart(text));
    }
  }
  return blocks.length ? `${blocks.join('\n\n')}\n` : '';
}

/** Nom de fichier à partir du titre : sans accents ni ponctuation, « essai » par défaut. */
export function exportFileName(title: string, extension: 'md' | 'docx' | 'pdf'): string {
  const slug = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${slug || 'essai'}.${extension}`;
}
