import { expect, test, type APIRequestContext } from '@playwright/test';

async function seedEssay(request: APIRequestContext): Promise<string> {
  const essay = await (await request.post('/api/essays', { data: { title: 'Plus tard' } })).json();
  const first = essay.sections[0].paragraphs[0].id;
  const sentence = (id: string, text: string) => ({ id, runs: [{ text, marks: [] }] });
  await request.post(`/api/essays/${essay.id}/ops`, {
    data: {
      ops: [
        {
          type: 'setStructure',
          sections: [
            { id: essay.sections[0].id, title: '', paragraphIds: [first, 'pg_e2elatr00002'] },
          ],
        },
        {
          type: 'setParagraph',
          paragraphId: first,
          sentences: [
            sentence('st_e2elatr00001', 'Un. '),
            sentence('st_e2elatr00002', 'Deux. '),
            sentence('st_e2elatr00003', 'Trois.'),
          ],
        },
        {
          type: 'setParagraph',
          paragraphId: 'pg_e2elatr00002',
          sentences: [sentence('st_e2elatr00004', 'Un paragraphe à garder pour plus tard.')],
        },
      ],
    },
  });
  return essay.id;
}

test('Save for later : une phrase puis un paragraphe partent dans les notes', async ({
  page,
  request,
}) => {
  const id = await seedEssay(request);
  await page.goto(`/essays/${id}`);
  const editor = page.locator('.essay-prose');

  // Phrase sous le curseur : Ctrl+Alt+L
  await editor.locator('span[data-sid="st_e2elatr00002"]').click();
  await page.keyboard.press('Control+Alt+KeyL');
  await expect(editor.locator('p').first()).toHaveText('Un. Trois.');
  const toast = page.locator('[data-toast]');
  await expect(toast).toContainText('Phrase mise de côté dans les notes');
  await toast.getByRole('button', { name: 'Afficher', exact: true }).click();
  const panel = page.getByRole('complementary', { name: 'Notes' });
  await expect(panel).toContainText('Deux.');
  await expect(panel).toContainText('Mis de côté depuis une phrase');

  // Paragraphe sous le curseur : Ctrl+Alt+Maj+L
  await editor.locator('span[data-sid="st_e2elatr00004"]').click();
  await page.keyboard.press('Control+Alt+Shift+KeyL');
  await expect(editor.locator('p')).toHaveCount(1);
  await expect(panel).toContainText('Un paragraphe à garder pour plus tard.');

  // Côté serveur : texte retiré et notes créées (même transaction que le retrait)
  await expect(page.getByRole('status')).toHaveAttribute('data-status', 'saved', {
    timeout: 10_000,
  });
  const essay = await (await request.get(`/api/essays/${id}`)).json();
  expect(essay.sections[0].paragraphs).toHaveLength(1);
  const notes = await (await request.get(`/api/notes?essayId=${id}`)).json();
  expect(
    notes.map((n: { body: string; origin: { type: string; fromKind: string } }) => [
      n.body,
      n.origin.type,
      n.origin.fromKind,
    ]),
  ).toEqual([
    ['Deux.', 'savedForLater', 'sentence'],
    ['Un paragraphe à garder pour plus tard.', 'savedForLater', 'paragraph'],
  ]);

  // Toujours là après rechargement
  await page.reload();
  await page.getByRole('button', { name: 'Notes', exact: true }).click();
  await expect(panel).toContainText('Deux.');
  await expect(panel).toContainText('Un paragraphe à garder pour plus tard.');
});
