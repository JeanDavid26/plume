export const toIso = (date: Date): string => date.toISOString();
export const fromIso = (iso: string): Date => new Date(iso);
