import { expect, test } from '@playwright/test';

test('la présentation des 4 étapes s’ouvre une fois, puis depuis le menu du compte', async ({
  page,
}) => {
  // Session partagée, mais comme si la présentation n'avait jamais été vue
  await page.goto('/');
  await page.evaluate(() => localStorage.removeItem('plume-onboarding-seen'));
  await page.reload();
  const dialog = page.getByRole('dialog', { name: 'Écrire en 4 étapes' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Plan', exact: true })).toBeVisible();

  await dialog.getByRole('button', { name: 'Suivant' }).click();
  await expect(dialog.getByRole('heading', { name: 'Premier jet' })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByRole('heading', { name: 'Réécriture' })).toBeVisible();
  await dialog.getByRole('button', { name: '4. Réorganisation' }).click();
  await expect(dialog.getByRole('heading', { name: 'Réorganisation' })).toBeVisible();
  await dialog.getByRole('button', { name: 'C’est parti' }).click();
  await expect(dialog).toBeHidden();

  // Vue : elle ne revient pas au rechargement
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Mes essais' })).toBeVisible();
  await expect(dialog).toBeHidden();

  // Mais se rouvre depuis le menu du compte
  await page.getByRole('button', { name: 'Compte : Testeur' }).click();
  await page.getByRole('menuitem', { name: 'Les 4 étapes' }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Plan', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
