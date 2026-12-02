import { expect, test, type APIRequestContext } from '@playwright/test';

async function seedEssay(request: APIRequestContext): Promise<string> {
  const essay = await (await request.post('/api/essays', { data: { title: 'Ordre' } })).json();
  const first = essay.sections[0].paragraphs[0].id;
  const sentence = (id: string, text: string) => ({ id, runs: [{ text, marks: [] }] });
  await request.post(`/api/essays/${essay.id}/ops`, {
    data: {
      ops: [
        {
          type: 'setStructure',
          sections: [
            { id: essay.sections[0].id, title: '', paragraphIds: [first, 'pg_e2eordr00002'] },
          ],
        },
        {
          type: 'setParagraph',
          paragraphId: first,
          sentences: [
            sentence('st_e2eordr00001', 'Un. '),
            sentence('st_e2eordr00002', 'Deux. '),
            sentence('st_e2eordr00003', 'Trois.'),
          ],
        },
        {
          type: 'setParagraph',
          paragraphId: 'pg_e2eordr00002',
          sentences: [sentence('st_e2eordr00004', 'Quatre.')],
        },
      ],
    },
  });
  return essay.id;
}

async function serverParagraphs(request: APIRequestContext, id: string): Promise<string[][]> {
  const essay = await (await request.get(`/api/essays/${id}`)).json();
  return essay.sections[0].paragraphs.map((p: { sentences: { id: string }[] }) =>
    p.sentences.map((s) => s.id.slice(-1)),
  );
}

test('Reorder : glisser une phrase vers un autre paragraphe, déplacer un paragraphe au clavier', async ({
  page,
  request,
}) => {
  const id = await seedEssay(request);
  await page.goto(`/essays/${id}`);
  const editor = page.locator('.essay-prose');
  await expect(editor).toContainText('Un. Deux. Trois.');
  await page.keyboard.press('Control+Alt+KeyR');

  const panel = page.getByRole('complementary', { name: 'Réorganisation' });
  const quatre = panel.getByRole('button', { name: 'Quatre.' });
  const box = (await quatre.boundingBox())!;
  await panel.getByRole('button', { name: 'Deux.' }).dragTo(quatre, {
    targetPosition: { x: 10, y: box.height - 2 },
  });

  const paragraphs = editor.locator('p');
  await expect(paragraphs).toHaveText(['Un. Trois.', 'Quatre. Deux.']);

  // Le second paragraphe remonte avant le premier
  await panel.getByRole('button', { name: 'Paragraphe 2' }).focus();
  await page.keyboard.press('Alt+ArrowUp');
  await expect(paragraphs).toHaveText(['Quatre. Deux.', 'Un. Trois.']);

  // Une phrase descend d'un cran au clavier, et passe dans le paragraphe suivant
  await panel.getByRole('button', { name: 'Deux.' }).focus();
  await page.keyboard.press('Alt+ArrowDown');
  await expect(paragraphs).toHaveText(['Quatre.', 'Deux. Un. Trois.']);

  await expect(page.getByRole('status')).toHaveAttribute('data-status', 'saved', {
    timeout: 10_000,
  });
  // Les IDs des phrases ont suivi le texte
  expect(await serverParagraphs(request, id)).toEqual([['4'], ['2', '1', '3']]);
});
