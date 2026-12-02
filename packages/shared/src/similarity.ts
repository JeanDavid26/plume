function normalize(text: string): string {
  return text.toLocaleLowerCase().replace(/\s+/g, ' ').trim();
}

function bigrams(text: string): Map<string, number> {
  const out = new Map<string, number>();
  for (let i = 0; i < text.length - 1; i++) {
    const bg = text.slice(i, i + 2);
    out.set(bg, (out.get(bg) ?? 0) + 1);
  }
  return out;
}

/**
 * Coefficient de Dice sur les bigrammes de caractères (0 = rien en commun, 1 = identique),
 * après normalisation de la casse et des espaces.
 */
export function textSimilarity(a: string, b: string): number {
  const na = normalize(a);
  const nb = normalize(b);
  if (na === nb) return na.length > 0 ? 1 : 0;
  if (na.length < 2 || nb.length < 2) return 0;
  const ba = bigrams(na);
  const bb = bigrams(nb);
  let common = 0;
  for (const [bg, count] of ba) common += Math.min(count, bb.get(bg) ?? 0);
  return (2 * common) / (na.length - 1 + (nb.length - 1));
}
