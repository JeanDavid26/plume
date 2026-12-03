import { expect, test } from '@playwright/test';

test('Thème : le bouton passe système → clair → sombre, et le choix survit au rechargement', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  const html = page.locator('html');
  const toggle = page.getByRole('button', { name: /^Thème/ });
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

  // Système (sombre ici)
  await expect(toggle).toHaveAccessibleName('Thème : système');
  await expect(html).not.toHaveAttribute('data-theme');
  const dark = await background();

  await toggle.click();
  await expect(toggle).toHaveAccessibleName('Thème : clair');
  await expect(html).toHaveAttribute('data-theme', 'light');
  expect(await background()).not.toBe(dark);

  // Appliqué dès le chargement, avant l'application
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'light');

  await toggle.click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  expect(await background()).toBe(dark);

  await toggle.click();
  await expect(html).not.toHaveAttribute('data-theme');
});
