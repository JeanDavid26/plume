import { expect, test } from '@playwright/test';

test('Guide : page dédiée, accessible depuis un essai, sommaire vers les étapes', async ({
  page,
  request,
}) => {
  const essay = await (await request.post('/api/essays', { data: { title: 'Guide' } })).json();
  await page.goto(`/essays/${essay.id}`);

  // Lien de l'en-tête : la page du guide, pas un panneau de l'éditeur
  await page.getByRole('link', { name: 'Guide' }).click();
  await expect(page).toHaveURL(/\/guide$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Guide d’écriture');
  await expect(page.getByRole('link', { name: 'Guide' })).toHaveAttribute('aria-current', 'page');

  // Toutes les étapes, chacune avec sa question de sortie
  const rewrite = page.getByRole('region', { name: 'Réécriture' });
  await expect(rewrite).toContainText('Une phrase, une idée.');
  await expect(rewrite).toContainText('Un lecteur pressé comprend-il chaque phrase');

  // Le sommaire mène à l'étape
  await page
    .getByRole('navigation', { name: 'Sommaire' })
    .getByRole('link', { name: 'Réorganisation' })
    .click();
  await expect(page).toHaveURL(/#reorder$/);
  await expect(page.getByRole('region', { name: 'Réorganisation' })).toBeInViewport();
});
