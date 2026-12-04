import { expect, test, type APIRequestContext } from '@playwright/test';

async function seedEssay(request: APIRequestContext): Promise<string> {
  const essay = await (await request.post('/api/essays', { data: { title: 'Réécriture' } })).json();
  await request.post(`/api/essays/${essay.id}/ops`, {
    data: {
      ops: [
        {
          type: 'setParagraph',
          paragraphId: essay.sections[0].paragraphs[0].id,
          sentences: [
            { id: 'st_e2erewr00001', runs: [{ text: 'Le chat dort. ', marks: [] }] },
            { id: 'st_e2erewr00002', runs: [{ text: 'Il rêve de souris.', marks: [] }] },
          ],
        },
      ],
    },
  });
  return essay.id;
}

type ServerSentence = {
  id: string;
  activeVariantId: string;
  variants: { id: string; runs: { text: string }[] }[];
};

async function serverSentence(request: APIRequestContext, essayId: string, id: string) {
  const essay = await (await request.get(`/api/essays/${essayId}`)).json();
  const s = (essay.sections[0].paragraphs[0].sentences as ServerSentence[]).find(
    (x) => x.id === id,
  )!;
  const text = (v: ServerSentence['variants'][number]) => v.runs.map((r) => r.text).join('');
  return {
    active: text(s.variants.find((v) => v.id === s.activeVariantId)!),
    all: s.variants.map(text),
  };
}

test('Rewrite : créer une variante, la choisir, revenir à l’originale retouchée', async ({
  page,
  request,
}) => {
  const id = await seedEssay(request);
  await page.goto(`/essays/${id}`);
  const editor = page.locator('.essay-prose');
  await editor.locator('span[data-sid="st_e2erewr00001"]').click();
  await page.keyboard.press('Control+Alt+KeyW');

  const panel = page.getByRole('complementary', { name: 'Réécriture' });
  await panel.getByRole('button', { name: /Il rêve de souris/ }).click();
  await expect(editor).toHaveClass(/rewrite-focus/);
  await expect(editor.locator('.is-current-sentence')).toHaveText('Il rêve de souris.');

  // Nouvelle variante, aperçue au survol dans le paragraphe
  await panel.getByRole('button', { name: 'Ajouter une variante' }).click();
  await page.keyboard.type('Il rêve de poissons');
  const variant = panel.getByRole('group', { name: 'Variante', exact: true });
  // Le pointeur est encore sur le bouton « + » : on l'écarte avant de survoler
  await page.mouse.move(5, 5);
  await variant.hover();
  await expect(editor.locator('.variant-preview')).toHaveText('Il rêve de poissons');
  // Le document n'est pas modifié : la phrase est seulement masquée pendant l'aperçu
  await expect(editor.locator('.variant-preview-hidden')).toHaveText('Il rêve de souris.');

  // Choix de la variante : le texte change, l'originale est gardée
  await variant.getByRole('button', { name: 'Choisir cette variante' }).click();
  await expect(editor.locator('p')).toHaveText('Le chat dort. Il rêve de poissons');
  await expect
    .poll(() => serverSentence(request, id, 'st_e2erewr00002'))
    .toEqual({ active: 'Il rêve de poissons', all: ['Il rêve de souris.', 'Il rêve de poissons'] });

  // Retouche de la variante active dans le texte, puis retour à l'originale
  await editor.locator('span[data-sid="st_e2erewr00002"]').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' rouges.');
  await panel
    .getByRole('group', { name: 'Variante', exact: true })
    .getByRole('button', { name: 'Choisir cette variante' })
    .click();
  await expect(editor.locator('p')).toHaveText('Le chat dort. Il rêve de souris.');
  await expect
    .poll(() => serverSentence(request, id, 'st_e2erewr00002'))
    .toEqual({
      active: 'Il rêve de souris.',
      all: ['Il rêve de souris.', 'Il rêve de poissons rouges.'],
    });

  // Après rechargement, les deux variantes sont là
  await page.reload();
  await editor.locator('span[data-sid="st_e2erewr00002"]').click();
  await page.keyboard.press('Control+Alt+KeyW');
  await expect(panel.getByRole('group', { name: 'Variante active' })).toContainText(
    'Il rêve de souris.',
  );
  await expect(panel.getByRole('textbox', { name: 'Texte de la variante' })).toHaveValue(
    'Il rêve de poissons rouges.',
  );
});

test('Rewrite : supprimer une variante, mettre la phrase en gras depuis la barre d’outils', async ({
  page,
  request,
}) => {
  const id = await seedEssay(request);
  await page.goto(`/essays/${id}`);
  const editor = page.locator('.essay-prose');
  await editor.locator('span[data-sid="st_e2erewr00002"]').click();
  await page.keyboard.press('Control+Alt+KeyW');
  const panel = page.getByRole('complementary', { name: 'Réécriture' });

  // Variante ajoutée puis supprimée : il ne reste que l'originale
  await panel.getByRole('button', { name: 'Ajouter une variante' }).click();
  await page.keyboard.type('Il rêve de fromage.');
  const variant = panel.getByRole('group', { name: 'Variante', exact: true });
  await variant.hover();
  await variant.getByRole('button', { name: 'Supprimer la variante' }).click();
  await expect(panel.getByRole('group', { name: 'Variante', exact: true })).toHaveCount(0);
  await expect
    .poll(() => serverSentence(request, id, 'st_e2erewr00002'))
    .toEqual({ active: 'Il rêve de souris.', all: ['Il rêve de souris.'] });

  // Gras sur toute la phrase travaillée (sans l'espace de fin)
  await panel.getByRole('button', { name: 'Gras (Ctrl+B)' }).click();
  await expect(editor.locator('strong')).toHaveText('Il rêve de souris.');
});
