import { expect, test } from '@playwright/test';

test('Accès Claude : créer un jeton, s’en servir depuis un Claude externe, le révoquer', async ({
  page,
  request,
}) => {
  // Un essai avec une phrase fautive
  const essay = await (await request.post('/api/essays', { data: { title: 'Externe' } })).json();
  await request.post(`/api/essays/${essay.id}/ops`, {
    data: {
      ops: [
        {
          type: 'setParagraph',
          paragraphId: essay.sections[0].paragraphs[0].id,
          sentences: [
            { id: 'st_e2eextern001', runs: [{ text: 'Je sais pas quoi dire.', marks: [] }] },
          ],
        },
      ],
    },
  });

  // Depuis le menu du compte
  await page.goto('/');
  await page.getByRole('button', { name: /^Compte/ }).click();
  await page.getByRole('menuitem', { name: 'Accès Claude' }).click();
  await expect(page.getByRole('heading', { name: 'Accès Claude', level: 1 })).toBeVisible();

  await page.getByLabel('Nom du jeton').fill('Portable');
  await page.getByRole('button', { name: 'Créer un jeton' }).click();
  const fresh = page.getByRole('region', { name: 'Nouveau jeton' });
  await expect(fresh).toContainText('il ne sera plus affiché');
  const token = (await fresh.locator('code').first().textContent())!.trim();
  expect(token).toMatch(/^plume_/);
  await expect(fresh.locator('code').nth(1)).toHaveText(
    `claude mcp add --transport http plume http://127.0.0.1:5174/api/mcp --header "Authorization: Bearer ${token}"`,
  );
  await expect(page.getByRole('listitem').filter({ hasText: 'Portable' })).toContainText(
    'jamais utilisé',
  );

  // Un Claude externe ajoute un indice par le serveur MCP (comme Claude Code, en HTTP)
  const mcp = (body: object) =>
    request.post('/api/mcp', {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json, text/event-stream',
      },
      data: { jsonrpc: '2.0', id: 1, ...body },
    });
  const added = await (
    await mcp({
      method: 'tools/call',
      params: {
        name: 'add_hint',
        arguments: {
          essayId: essay.id,
          sentenceId: 'st_e2eextern001',
          category: 'negation',
          quote: 'sais pas',
          question: 'Que manque-t-il à cette négation ?',
          explanation: 'À l’écrit, une négation a deux parties.',
        },
      },
    })
  ).json();
  expect(added.result.content[0].text).toBe('Indice enregistré.');

  // L'indice apparaît dans le panneau de l'essai
  await page.goto(`/essays/${essay.id}`);
  await page.getByRole('button', { name: 'Indices' }).click();
  const panel = page.getByRole('complementary', { name: 'Indices' });
  await expect(panel.getByText('Que manque-t-il à cette négation ?')).toBeVisible();

  // Révocation : le jeton ne marche plus
  await page.goto('/acces-claude');
  await expect(page.getByRole('listitem').filter({ hasText: 'Portable' })).toContainText('utilisé');
  await page.getByRole('button', { name: 'Révoquer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Révoquer' }).click();
  await expect(page.getByText('Aucun jeton pour l’instant.')).toBeVisible();
  expect((await mcp({ method: 'tools/list' })).status()).toBe(401);
});

test('Relecture côté serveur coupée : pas de bouton « Relire », renvoi vers Accès Claude', async ({
  page,
  request,
}) => {
  const essay = await (
    await request.post('/api/essays', { data: { title: 'Sans Relire' } })
  ).json();
  // Instance configurée avec PLUME_SERVER_REVIEW=0 (simulée ici)
  await page.route(
    (url) => url.pathname === '/api/features',
    (route) => route.fulfill({ json: { serverReview: false } }),
  );
  await page.goto(`/essays/${essay.id}`);
  await page.getByRole('button', { name: 'Indices' }).click();
  const panel = page.getByRole('complementary', { name: 'Indices' });
  await expect(panel).toContainText('demande-la à ton Claude Code');
  await expect(page.getByRole('button', { name: /Relire/ })).toHaveCount(0);
  await panel.getByRole('link', { name: 'Accès Claude' }).click();
  await expect(page).toHaveURL(/\/acces-claude$/);
});
