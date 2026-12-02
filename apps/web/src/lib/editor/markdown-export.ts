import { normalizeRuns, type Run } from '@plume/shared';

/**
 * Texte formaté → markdown simple : gras `**…**`, italique `*…*`. Le soulignement n'a pas
 * d'équivalent en markdown et reste du texte simple. Les espaces de bord restent hors des
 * marqueurs (`** gras**` ne serait pas reconnu).
 */
export function runsToMarkdown(runs: readonly Run[]): string {
  return normalizeRuns(runs)
    .map((run) => {
      const bold = run.marks.includes('bold');
      const italic = run.marks.includes('italic');
      if (!bold && !italic) return run.text;
      const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(run.text)!;
      if (!core) return run.text;
      const wrapper = bold && italic ? '***' : bold ? '**' : '*';
      return `${lead}${wrapper}${core}${wrapper}${trail}`;
    })
    .join('');
}
