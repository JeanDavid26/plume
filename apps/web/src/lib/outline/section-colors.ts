/** Nombre de couleurs de section (jetons `--color-section-0` à `--color-section-5`). */
export const SECTION_COLOR_COUNT = 6;

function hash(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/**
 * Couleur de chaque section, dans l'ordre du texte. Elle dépend de l'ID (une section garde
 * sa couleur quand on la déplace), en évitant la couleur de la section précédente.
 */
export function sectionColors(sectionIds: readonly string[]): Map<string, number> {
  const colors = new Map<string, number>();
  let previous = -1;
  for (const id of sectionIds) {
    let color = hash(id) % SECTION_COLOR_COUNT;
    if (color === previous) color = (color + 1) % SECTION_COLOR_COUNT;
    colors.set(id, color);
    previous = color;
  }
  return colors;
}

/** Valeur CSS de la couleur d'une section. */
export const sectionColorVar = (index: number) => `var(--color-section-${index})`;
