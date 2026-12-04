import { expect, test, type APIRequestContext } from '@playwright/test';

type Structure = { title: string; paragraphs: { id: string }[] }[];

/** Essai à deux sections créé directement par l'API. */
async function seedEssay(request: APIRequestContext): Promise<string> {
  const essay = await (await request.post('/api/essays', { data: { title: 'Plan' } })).json();
  const section = essay.sections[0];
  const first = section.paragraphs[0].id;
  const para = (paragraphId: string, sentenceId: string, text: string) => ({
    type: 'setParagraph',
    paragraphId,
    sentences: [{ id: sentenceId, runs: [{ text, marks: [] }] }],
  });
  await request.post(`/api/essays/${essay.id}/ops`, {
    data: {
      ops: [
        {
          type: 'setStructure',
          sections: [
            { id: section.id, title: 'Première partie', paragraphIds: [first, 'pg_e2epara00002'] },
            { id: 'sc_e2esect00002', title: 'Seconde partie', paragraphIds: ['pg_e2epara00003'] },
          ],
        },
        para(first, 'st_e2esent00001', 'Paragraphe A.'),
        para('pg_e2epara00002', 'st_e2esent00002', 'Paragraphe B.'),
        para('pg_e2epara00003', 'st_e2esent00003', 'Paragraphe C.'),
      ],
    },
  });
  return essay.id;
}

async function structure(request: APIRequestContext, id: string): Promise<string[][]> {
  const essay = (await (await request.get(`/api/essays/${id}`)).json()) as { sections: Structure };
  return essay.sections.map((s) => [s.title, ...s.paragraphs.map((p) => p.id)]);
}

test('Outline : glisser un paragraphe vers une autre section met à jour le document', async ({
  page,
  request,
}) => {
  const id = await seedEssay(request);
  await page.goto(`/essays/${id}`);
  const plan = page.getByRole('list', { name: 'Plan de l’essai' });
  // Sections repliées par défaut : rien dans l'éditeur n'est marqué comme détaillé
  await expect(plan.getByText('Paragraphe B.')).toHaveCount(0);
  await expect(page.locator('.essay-prose .is-outline-open')).toHaveCount(0);

  // Une section dépliée est marquée d'un filet dans l'éditeur
  await plan.getByRole('button', { name: 'Déplier la section' }).first().click();
  await expect(page.locator('.essay-prose .is-outline-open h2')).toHaveText('Première partie');
  // Une section ouverte : le bouton du haut replie tout ; on déplie la seconde à la main
  await expect(page.getByRole('button', { name: 'Tout replier' })).toBeVisible();
  await plan.getByRole('button', { name: 'Déplier la section' }).click();
  await expect(plan.getByText('Paragraphe B.')).toBeVisible();
  await expect(page.locator('.essay-prose .is-outline-open')).toHaveCount(2);

  // Survol : le paragraphe correspondant est mis en évidence dans l'éditeur
  await plan.getByText('Paragraphe B.').hover();
  await expect(page.locator('.essay-prose .is-highlighted')).toHaveText('Paragraphe B.');

  // B glissé sur la moitié basse de C : B passe en fin de seconde partie
  const target = plan.getByText('Paragraphe C.');
  const box = (await target.boundingBox())!;
  await plan.getByText('Paragraphe B.').dragTo(target, {
    targetPosition: { x: 10, y: box.height - 2 },
  });

  const sections = page.locator('.essay-prose section');
  await expect(sections.nth(1).locator('p')).toHaveText(['Paragraphe C.', 'Paragraphe B.']);
  await expect(page.getByRole('status')).toHaveAttribute('data-status', 'saved', {
    timeout: 10_000,
  });
  const saved = await structure(request, id);
  const firstParagraph = saved[0]![1]!;
  expect(saved).toEqual([
    ['Première partie', firstParagraph],
    ['Seconde partie', 'pg_e2epara00003', 'pg_e2epara00002'],
  ]);

  // Clavier : la seconde partie remonte avant la première
  await plan.getByRole('button', { name: 'Seconde partie' }).focus();
  await page.keyboard.press('Alt+ArrowUp');
  await expect(page.locator('.essay-prose h2')).toHaveText(['Seconde partie', 'Première partie']);
});

test('Poignées dans l’éditeur : « + » ajoute un paragraphe, « ⠿ » le déplace', async ({
  page,
  request,
}) => {
  const id = await seedEssay(request);
  await page.goto(`/essays/${id}`);
  const editor = page.locator('.essay-prose');
  const sections = editor.locator('section');

  // « + » au survol de A : un paragraphe vide juste après, prêt à écrire
  await editor.getByText('Paragraphe A.').hover();
  await page.getByRole('button', { name: 'Ajouter un paragraphe', exact: true }).click();
  await page.keyboard.type('Paragraphe nouveau.');
  await expect(sections.nth(0).locator('p')).toHaveText([
    'Paragraphe A.',
    'Paragraphe nouveau.',
    'Paragraphe B.',
  ]);

  // « ⠿ » de B, glissé sous C : B passe en fin de seconde partie
  await editor.getByText('Paragraphe B.').hover();
  const grip = page.getByRole('button', { name: 'Glisser pour déplacer le paragraphe' });
  const from = (await grip.boundingBox())!;
  const to = (await editor.getByText('Paragraphe C.').boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + 20, to.y + to.height + 6, { steps: 8 });
  await expect(page.locator('.block-drop-indicator')).toBeVisible();
  await page.mouse.up();
  await expect(sections.nth(1).locator('p')).toHaveText(['Paragraphe C.', 'Paragraphe B.']);

  await expect(page.getByRole('status')).toHaveAttribute('data-status', 'saved', {
    timeout: 10_000,
  });
  const saved = await structure(request, id);
  expect(saved[1]).toEqual(['Seconde partie', 'pg_e2epara00003', 'pg_e2epara00002']);
});

test('Paragraphe vide : supprimé depuis le plan, la réorganisation, ou Retour arrière', async ({
  page,
  request,
}) => {
  const id = await seedEssay(request);
  await page.goto(`/essays/${id}`);
  const editor = page.locator('.essay-prose');
  const first = editor.locator('section').nth(0);
  const addAtTop = async () => {
    await first.locator('h2').hover();
    await page.getByRole('button', { name: 'Ajouter un paragraphe en tête de section' }).click();
    await expect(first.locator('p')).toHaveCount(3);
  };

  // Plan
  await addAtTop();
  const plan = page.getByRole('list', { name: 'Plan de l’essai' });
  await plan.getByRole('button', { name: 'Déplier la section' }).first().click();
  await plan.getByText('Paragraphe vide').hover();
  await plan.getByRole('button', { name: 'Supprimer le paragraphe vide' }).click();
  await expect(first.locator('p')).toHaveText(['Paragraphe A.', 'Paragraphe B.']);

  // Réorganisation
  await addAtTop();
  await page.keyboard.press('Control+Alt+KeyR');
  const reorder = page.getByRole('complementary', { name: 'Réorganisation' });
  await reorder.getByText('Paragraphe vide').hover();
  await reorder.getByRole('button', { name: 'Supprimer le paragraphe vide' }).click();
  await expect(first.locator('p')).toHaveText(['Paragraphe A.', 'Paragraphe B.']);

  // Retour arrière dans le paragraphe vide en tête de section
  await addAtTop();
  await page.keyboard.press('Backspace');
  await expect(first.locator('p')).toHaveText(['Paragraphe A.', 'Paragraphe B.']);
});
