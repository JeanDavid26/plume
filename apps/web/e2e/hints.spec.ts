import { expect, test } from '@playwright/test';

test('Relecture : « Relire » ajoute un indice, révélé niveau par niveau, puis corrigé', async ({
  page,
  request,
}) => {
  const essay = await (await request.post('/api/essays', { data: { title: 'Relecture' } })).json();
  await request.post(`/api/essays/${essay.id}/ops`, {
    data: {
      ops: [
        {
          type: 'setParagraph',
          paragraphId: essay.sections[0].paragraphs[0].id,
          sentences: [
            { id: 'st_e2ehint00001', runs: [{ text: 'Bon, la dette ralentit tout.', marks: [] }] },
          ],
        },
      ],
    },
  });
  await page.goto(`/essays/${essay.id}`);
  await page.locator('.essay-prose span[data-sid="st_e2ehint00001"]').click();

  // Le serveur e2e utilise un faux `claude`, qui passe par le vrai serveur MCP
  await page.getByRole('button', { name: 'Relire', exact: true }).click();
  const panel = page.getByRole('complementary', { name: 'Indices' });
  const card = panel.getByRole('article', { name: 'Mots inutiles' });
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card).toContainText('Ce passage apporte-t-il quelque chose au lecteur ?');

  // Niveau 1 : la phrase est soulignée ; niveau 2 : le passage exact
  await expect(page.locator('.essay-prose .hint-sentence')).toHaveText(
    'Bon, la dette ralentit tout.',
  );
  await card.getByRole('button', { name: 'Montrer le passage' }).click();
  await expect(page.locator('.essay-prose .hint-quote')).toHaveText('Bon,');
  await card.getByRole('button', { name: 'Expliquer la règle' }).click();
  await expect(card).toContainText('si le sens reste entier, il est en trop');

  // Corrigé : l'indice disparaît, et le reste après rechargement
  await card.getByRole('button', { name: 'C’est corrigé' }).click();
  await expect(card).toBeHidden();
  await expect(page.locator('.essay-prose .hint-quote')).toHaveCount(0);
  await expect
    .poll(
      async () => (await (await request.get(`/api/hints?essayId=${essay.id}`)).json())[0].status,
    )
    .toBe('fixed');
});
