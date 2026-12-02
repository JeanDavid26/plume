import { expect, test, type APIRequestContext } from '@playwright/test';

/** Essai d'un paragraphe de deux phrases, créé par l'API. */
async function seedEssay(request: APIRequestContext): Promise<string> {
  const essay = await (await request.post('/api/essays', { data: { title: 'Notes' } })).json();
  await request.post(`/api/essays/${essay.id}/ops`, {
    data: {
      ops: [
        {
          type: 'setParagraph',
          paragraphId: essay.sections[0].paragraphs[0].id,
          sentences: [
            { id: 'st_e2enote00001', runs: [{ text: 'Première phrase. ', marks: [] }] },
            { id: 'st_e2enote00002', runs: [{ text: 'Seconde phrase.', marks: [] }] },
          ],
        },
      ],
    },
  });
  return essay.id;
}

test('Notes : créer, modifier, retrouver après rechargement, devenir orpheline', async ({
  page,
  request,
}) => {
  const id = await seedEssay(request);
  await page.goto(`/essays/${id}`);
  await page.locator('.essay-prose span[data-sid="st_e2enote00001"]').click();

  // Nouvelle note sur la phrase sous le curseur, puis modification
  await page.keyboard.press('Alt+Shift+N');
  const panel = page.getByRole('complementary', { name: 'Notes' });
  const textarea = panel.getByRole('textbox', { name: 'Texte de la note (markdown)' });
  await expect(textarea).toBeFocused();
  await page.keyboard.type('Trouver une **source**.');
  await page.keyboard.press('Escape');
  await expect(panel.locator('.note-body strong')).toHaveText('source');

  // Enregistrée côté serveur (création puis modification)
  await expect
    .poll(async () => (await (await request.get(`/api/notes?essayId=${id}`)).json())[0]?.body)
    .toBe('Trouver une **source**.');

  await page.reload();
  await page.getByRole('button', { name: 'Notes', exact: true }).click();
  await panel.getByRole('button', { name: 'Toutes' }).click();
  await expect(panel.locator('.note-body')).toContainText('Trouver une source.');

  // La phrase disparaît : la note passe dans « Orphelines », avec l'extrait du texte
  await page.locator('.essay-prose span[data-sid="st_e2enote00001"]').selectText();
  await page.keyboard.press('Delete');
  const orphans = panel.getByRole('region', { name: 'Orphelines' });
  await expect(orphans).toContainText('Phrase supprimée');
  await expect(orphans).toContainText('« Première phrase. »');
  await expect
    .poll(async () => (await (await request.get(`/api/notes?essayId=${id}`)).json())[0]?.orphan, {
      timeout: 10_000,
    })
    .toBe(true);
});
