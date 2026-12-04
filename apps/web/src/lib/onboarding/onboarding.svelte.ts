import { ONBOARDING_KEY } from './key.js';

/** Ouverture de la présentation, partagée entre le layout et le menu du compte. */
export const onboarding = $state({ open: false });

export function onboardingSeen(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_KEY) === '1';
  } catch {
    // Stockage indisponible : ne pas l'imposer à chaque page
    return true;
  }
}

export function markOnboardingSeen(): void {
  try {
    localStorage.setItem(ONBOARDING_KEY, '1');
  } catch {
    // Stockage indisponible : tant pis, elle reviendra
  }
}
