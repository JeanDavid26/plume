import { expect, test } from '@playwright/test';

test('Liste : un clic n’importe où sur la carte ouvre l’essai, sauf sur les actions', async ({
  page,
  request,
}) => {
  const essay = await (
    await request.post('/api/essays', { data: { title: 'Carte cliquable' } })
  ).json();
  await page.goto('/');
  // La carte de cet essai précis (la copie aura le même début de titre)
  const card = page.locator(`li:has(a[href="/essays/${essay.id}"])`);
  await expect(card).toBeVisible();

  // Les actions ne naviguent pas
  await card.hover();
  await card.getByRole('button', { name: 'Dupliquer' }).click();
  await expect(page.getByText('Carte cliquable (copie)')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);

  // Zone vide de la carte (à droite du texte, loin du titre) : ouvre l'essai
  const box = (await card.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height - 6);
  await expect(page).toHaveURL(new RegExp(`/essays/${essay.id}$`));
});
