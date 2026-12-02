import { expect, test } from '@playwright/test';

test('Liste : un clic n’importe où sur la ligne ouvre l’essai, sauf sur les actions', async ({
  page,
  request,
}) => {
  const essay = await (
    await request.post('/api/essays', { data: { title: 'Carte cliquable' } })
  ).json();
  await page.goto('/');
  // La ligne de cet essai précis (la copie aura le même début de titre)
  const card = page.locator(`tr:has(a[href="/essays/${essay.id}"])`);
  await expect(card).toBeVisible();

  // Les actions ne naviguent pas
  await card.hover();
  await card.getByRole('button', { name: 'Dupliquer' }).click();
  await expect(page.getByText('Carte cliquable (copie)')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);

  // Zone vide de la ligne (colonne « Mots », hors du titre) : ouvre l'essai
  // (clic aux coordonnées : le lien étiré de la ligne recouvre la cellule, c'est voulu)
  const box = (await card.getByRole('cell').nth(2).boundingBox())!;
  await page.mouse.click(box.x + 4, box.y + 4);
  await expect(page).toHaveURL(new RegExp(`/essays/${essay.id}$`));
});

test('Étapes : changer l’étape dans la liste, avancer depuis l’essai avec la question du guide', async ({
  page,
  request,
}) => {
  const essay = await (await request.post('/api/essays', { data: { title: 'Étapes' } })).json();
  await page.goto('/');
  const row = page.locator(`tr:has(a[href="/essays/${essay.id}"])`);
  await expect(row).toContainText('Cadrage');

  // Dans la liste : le sélecteur d'étape ne navigue pas
  await row.getByRole('combobox', { name: 'Étape' }).selectOption('outline');
  await expect(row).toContainText('Plan');
  await expect(page).toHaveURL(/\/$/);
  await expect
    .poll(async () => (await (await request.get(`/api/essays/${essay.id}`)).json()).stage)
    .toBe('outline');

  // Dans l'essai : « Étape suivante » pose la question de sortie du plan
  await row.getByRole('link').click();
  await page.getByRole('button', { name: 'Étape suivante' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Si je ne lis que les résumés');
  await dialog.getByRole('button', { name: 'Pas encore' }).click();
  await expect(page.getByRole('combobox', { name: 'Étape' })).toHaveValue('outline');

  await page.getByRole('button', { name: 'Étape suivante' }).click();
  await dialog.getByRole('button', { name: 'Oui, j’avance' }).click();
  await expect(page.getByRole('combobox', { name: 'Étape' })).toHaveValue('produce');
  await expect
    .poll(async () => (await (await request.get(`/api/essays/${essay.id}`)).json()).stage)
    .toBe('produce');
});
