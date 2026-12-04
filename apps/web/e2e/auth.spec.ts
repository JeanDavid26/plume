import { expect, test } from '@playwright/test';

test.describe('sans session', () => {
  // Contexte vierge : pas la session partagée des autres tests
  test.use({ storageState: { cookies: [], origins: [] } });
  // La présentation de bienvenue a son propre test
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('plume-onboarding-seen', '1'));
  });

  test('redirige vers la connexion, puis revient à la page demandée', async ({ page }) => {
    await page.goto('/carnet');
    await expect(page).toHaveURL(/\/login\?returnTo=%2Fcarnet$/);
    await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible();
    // Aucun fournisseur configuré dans l'environnement de test
    await expect(page.getByText('Aucun fournisseur de connexion n’est configuré')).toBeVisible();

    await page.getByLabel('Connexion de test').fill('Zoé');
    await page.getByRole('button', { name: 'Entrer' }).click();
    await expect(page).toHaveURL(/\/carnet$/);
    await expect(page.getByRole('button', { name: 'Compte : Zoé' })).toBeVisible();
  });

  test('affiche l’erreur renvoyée par le fournisseur', async ({ page }) => {
    await page.goto('/login?error=cancelled');
    await expect(page.getByRole('alert')).toHaveText('Connexion annulée.');
  });

  test('chaque compte ne voit que ses essais ; la déconnexion ramène à la connexion', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel('Connexion de test').fill('Zoé');
    await page.getByRole('button', { name: 'Entrer' }).click();
    await expect(page.getByRole('heading', { name: 'Mes essais' })).toBeVisible();
    const created = await page.request.post('/api/essays', { data: { title: 'Secret de Zoé' } });
    expect(created.ok()).toBe(true);
    await page.reload();
    await expect(page.getByText('Secret de Zoé')).toBeVisible();

    await page.getByRole('button', { name: 'Compte : Zoé' }).click();
    await page.getByRole('menuitem', { name: 'Se déconnecter' }).click();
    await expect(page).toHaveURL(/\/login$/);
    // Plus de session : l'app renvoie à la connexion
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel('Connexion de test').fill('Yann');
    await page.getByRole('button', { name: 'Entrer' }).click();
    await expect(page.getByRole('heading', { name: 'Mes essais' })).toBeVisible();
    await expect(page.getByText('Secret de Zoé')).toHaveCount(0);
    const { id } = (await created.json()) as { id: string };
    await page.goto(`/essays/${id}`);
    await expect(page.getByText('Essai introuvable')).toBeVisible();
  });
});

test('le menu du compte montre l’utilisateur connecté', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Compte : Testeur' }).click();
  const menu = page.getByRole('menu', { name: 'Compte' });
  await expect(menu).toContainText('Testeur');
  await expect(menu.getByRole('menuitem', { name: 'Se déconnecter' })).toBeVisible();
});
