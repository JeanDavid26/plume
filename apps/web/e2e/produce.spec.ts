import { expect, test } from '@playwright/test';

test('Produce : plein écran sans panneau, compteur discret, sortie par Échap', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nouvel essai' }).click();
  await page.waitForURL(/\/essays\/es_/);
  const editor = page.locator('.essay-prose');
  await expect(editor).toBeVisible();
  await expect(page.getByRole('list', { name: 'Plan de l’essai' })).toBeVisible();

  await editor.locator('p').first().click();
  await page.keyboard.press('Control+Alt+KeyP');

  // Plus d'en-tête, de rails ni de panneaux ; l'éditeur reste le même (curseur conservé)
  await expect(page.locator('[data-produce="true"]')).toBeVisible();
  await expect(page.getByRole('banner')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Modes' })).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Plan de l’essai' })).toHaveCount(0);
  await expect(editor).toHaveAttribute('spellcheck', 'false');
  await expect(page.getByText('Échap ou Ctrl+Alt+P pour quitter')).toBeVisible();

  await page.keyboard.type('Écrire sans distraction. Juste le texte.');
  await expect(page.getByLabel('Compteur de mots')).toHaveText('6 mots');

  await page.keyboard.press('Escape');
  await expect(page.getByRole('banner')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Plan de l’essai' })).toBeVisible();
  await expect(editor).toHaveAttribute('spellcheck', 'true');
  await expect(editor).toContainText('Écrire sans distraction. Juste le texte.');
  await expect(page.getByRole('status')).toHaveAttribute('data-status', 'saved', {
    timeout: 10_000,
  });
});
