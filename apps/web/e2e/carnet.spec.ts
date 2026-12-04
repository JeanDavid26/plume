import { expect, test, type APIRequestContext } from '@playwright/test';

/** Vide le carnet (les tests e2e partagent la même base). */
async function clearCarnet(request: APIRequestContext) {
  for (const m of await (await request.get('/api/mistakes')).json()) {
    await request.delete(`/api/mistakes/${m.id}`);
  }
}

test('Carnet : importer, ajouter, marquer acquise, retrouver après rechargement', async ({
  page,
  request,
}) => {
  await clearCarnet(request);
  await page.goto('/');
  await page.getByRole('link', { name: 'Carnet' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Carnet d’erreurs');

  // Carnet de départ : 10 erreurs à surveiller
  await page.getByRole('button', { name: 'Importer mon carnet de départ' }).click();
  await expect(page.getByRole('heading', { name: 'À surveiller (10)' })).toBeVisible();

  // Nouvelle erreur
  await page.getByRole('button', { name: 'Nouvelle erreur' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nouvelle erreur' });
  await dialog.getByRole('combobox', { name: 'Catégorie' }).selectOption('ponctuation');
  await dialog.getByRole('textbox', { name: 'Exemple (mon texte)' }).fill('Bonjour ,');
  await dialog.getByRole('textbox', { name: 'Correction' }).fill('Bonjour,');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  const entry = page.getByRole('listitem').filter({ hasText: 'Bonjour ,' });
  await expect(entry).toContainText('Ponctuation');

  // Acquise : elle passe dans la section du bas, et le reste après rechargement
  await entry.getByRole('button', { name: 'Acquise' }).click();
  await expect(page.getByRole('region', { name: 'Acquises (1)' })).toContainText('Bonjour ,');
  await page.reload();
  await expect(page.getByRole('region', { name: 'Acquises (1)' })).toContainText('Bonjour ,');
  await expect(page.getByRole('heading', { name: 'À surveiller (10)' })).toBeVisible();
});

test('Carnet : Ctrl+Alt+E ajoute la phrase sous le curseur depuis un essai', async ({
  page,
  request,
}) => {
  await clearCarnet(request);
  const essay = await (await request.post('/api/essays', { data: { title: 'Carnet' } })).json();
  await request.post(`/api/essays/${essay.id}/ops`, {
    data: {
      ops: [
        {
          type: 'setParagraph',
          paragraphId: essay.sections[0].paragraphs[0].id,
          sentences: [{ id: 'st_e2ecarnet0001', runs: [{ text: 'Je sais pas.', marks: [] }] }],
        },
      ],
    },
  });
  await page.goto(`/essays/${essay.id}`);
  await page.locator('.essay-prose span[data-sid="st_e2ecarnet0001"]').click();
  await page.keyboard.press('Control+Alt+E');

  const dialog = page.getByRole('dialog', { name: 'Ajouter au carnet d’erreurs' });
  await expect(dialog.getByRole('textbox', { name: 'Exemple (mon texte)' })).toHaveValue(
    'Je sais pas.',
  );
  await dialog.getByRole('combobox', { name: 'Catégorie' }).selectOption('negation');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();

  await page.getByRole('button', { name: 'Afficher', exact: true }).click();
  await expect(page).toHaveURL(/\/carnet$/);
  await expect(page.getByRole('listitem').filter({ hasText: 'Je sais pas.' })).toContainText(
    'Négation',
  );
  const [saved] = await (await request.get('/api/mistakes')).json();
  expect(saved).toMatchObject({ essayId: essay.id, category: 'negation', status: 'active' });
});
