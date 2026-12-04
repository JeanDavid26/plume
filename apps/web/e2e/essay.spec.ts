import { expect, test, type Page } from '@playwright/test';

const saveStatus = (page: Page) => page.getByRole('status');

/** Requêtes vers l'API (et non les modules Vite comme /src/lib/api/client.ts). */
const isApi = (pattern: RegExp) => (url: URL) => pattern.test(url.pathname);

async function createEssay(page: Page): Promise<string> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Nouvel essai' }).click();
  await page.waitForURL(/\/essays\/es_/);
  await expect(page.locator('.essay-prose')).toBeVisible();
  return page.url().split('/').pop()!;
}

/** Texte des phrases enregistrées côté serveur pour un essai. */
async function serverText(page: Page, essayId: string): Promise<string> {
  const res = await page.request.get(`/api/essays/${essayId}`);
  const essay = (await res.json()) as {
    sections: {
      paragraphs: {
        sentences: {
          activeVariantId: string;
          variants: { id: string; runs: { text: string }[] }[];
        }[];
      }[];
    }[];
  };
  return essay.sections
    .flatMap((s) => s.paragraphs)
    .flatMap((p) => p.sentences)
    .map((s) =>
      s.variants
        .find((v) => v.id === s.activeVariantId)!
        .runs.map((r) => r.text)
        .join(''),
    )
    .join('');
}

test('titre : saisi en tête de l’éditeur à la création, Entrée passe au texte', async ({
  page,
}) => {
  const essayId = await createEssay(page);
  const title = page.getByRole('textbox', { name: 'Titre de l’essai' });
  // Essai tout juste créé : le curseur est dans le titre
  await expect(title).toBeFocused();
  await page.keyboard.type('Pourquoi ralentir');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Écrire oblige à ralentir.');
  await expect(page.locator('.essay-prose p').first()).toHaveText('Écrire oblige à ralentir.');
  await expect(page).toHaveTitle('Pourquoi ralentir · Plume');
  await expect(saveStatus(page)).toHaveAttribute('data-status', 'saved', { timeout: 10_000 });

  const essay = (await (await page.request.get(`/api/essays/${essayId}`)).json()) as {
    title: string;
  };
  expect(essay.title).toBe('Pourquoi ralentir');
  // Retrouvé au rechargement, et dans la liste ; le titre n'a plus le focus
  await page.reload();
  await expect(title).toHaveValue('Pourquoi ralentir');
  await expect(title).not.toBeFocused();
  await page.goto('/');
  await expect(page.getByText('Pourquoi ralentir')).toBeVisible();
});

test('parcours principal : créer, écrire, retrouver le texte après rechargement', async ({
  page,
}) => {
  const essayId = await createEssay(page);

  await page.locator('.essay-prose p').first().click();
  await page.keyboard.type('Écrire oblige à ralentir. Et c’est une bonne chose.');
  await expect(saveStatus(page)).toHaveText('Enregistré', { timeout: 10_000 });
  await expect(saveStatus(page)).toHaveAttribute('data-status', 'saved');
  expect(await serverText(page, essayId)).toBe(
    'Écrire oblige à ralentir. Et c’est une bonne chose.',
  );

  await page.reload();
  await expect(page.locator('.essay-prose')).toContainText(
    'Écrire oblige à ralentir. Et c’est une bonne chose.',
  );
  // Deux phrases détectées, chacune avec son ID
  await expect(page.locator('.essay-prose span[data-sid]')).toHaveCount(2);

  await page.getByRole('link', { name: 'Essais', exact: true }).click();
  await expect(page.getByText('9 mots')).toBeVisible();
});

test('API indisponible : le texte est gardé localement puis envoyé au retour', async ({ page }) => {
  const essayId = await createEssay(page);

  // Les sauvegardes échouent comme si l'API était arrêtée
  await page.route(isApi(/^\/api\/essays\/[^/]+\/ops$/), (route) =>
    route.abort('connectionrefused'),
  );
  await page.locator('.essay-prose p').first().click();
  await page.keyboard.type('Texte écrit sans réseau.');
  await expect(saveStatus(page)).toHaveAttribute('data-status', 'offline', { timeout: 10_000 });
  expect(await serverText(page, essayId)).toBe('');

  // Rechargement avec toute l'API coupée : le brouillon local (IndexedDB) prend le relais
  await page.route(isApi(/^\/api\//), (route) => route.abort('connectionrefused'));
  await page.reload();
  await expect(page.locator('.essay-prose')).toContainText('Texte écrit sans réseau.');
  await expect(saveStatus(page)).toHaveAttribute('data-status', 'offline');

  // Retour de l'API : la file locale est rejouée
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(saveStatus(page)).toHaveAttribute('data-status', 'saved', { timeout: 15_000 });
  expect(await serverText(page, essayId)).toBe('Texte écrit sans réseau.');
});
