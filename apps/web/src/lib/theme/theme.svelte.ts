/**
 * Thème de l'interface : clair, sombre, ou celui du système.
 * Le choix vit dans localStorage ; app.html l'applique avant le premier rendu (pas de flash).
 */
export type ThemeChoice = 'system' | 'light' | 'dark';

export const THEME_KEY = 'plume-theme';
const ORDER: ThemeChoice[] = ['system', 'light', 'dark'];

function read(): ThemeChoice {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return 'system';
  }
}

/** Applique le choix sur <html> : data-theme absent = suivre le système. */
export function applyTheme(choice: ThemeChoice): void {
  const root = document.documentElement;
  if (choice === 'system') delete root.dataset.theme;
  else root.dataset.theme = choice;
}

class ThemeState {
  choice = $state<ThemeChoice>(read());

  set(choice: ThemeChoice): void {
    this.choice = choice;
    applyTheme(choice);
    try {
      if (choice === 'system') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, choice);
    } catch {
      // Stockage indisponible : le choix vaut pour la session.
    }
  }

  /** Système → clair → sombre → système. */
  cycle(): void {
    this.set(ORDER[(ORDER.indexOf(this.choice) + 1) % ORDER.length] ?? 'system');
  }
}

export const theme = new ThemeState();
