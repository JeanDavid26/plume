// Serveur d'API pour les tests e2e : MongoDB en mémoire (replica set) + application compilée.
// Lancé par Playwright (voir apps/web/playwright.config.ts) ; aucune dépendance à Docker.
require('reflect-metadata');
const { NestFactory } = require('@nestjs/core');
const { getConnectionToken } = require('@nestjs/mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { AppModule } = require('../dist/app.module');
const { configureApp } = require('../dist/app.setup');

async function main() {
  // Connexion de test (POST /api/auth/test-login) : les tests e2e ne passent pas par un vrai fournisseur
  process.env.PLUME_TEST_LOGIN = '1';
  process.env.PLUME_PUBLIC_URL ??= 'http://127.0.0.1:5174';
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const app = await NestFactory.create(AppModule.forRoot(replSet.getUri('plume-e2e')), {
    logger: ['error', 'warn'],
  });
  configureApp(app);
  const connection = app.get(getConnectionToken());
  // Collections et index créés avant la première transaction
  await Promise.all(Object.values(connection.models).map((model) => model.init()));
  const port = Number(process.env.API_PORT ?? 3100);
  // Relectures : faux `claude` (aucun appel à Claude en test), qui passe par le vrai serveur MCP
  process.env.PLUME_API_URL ??= `http://127.0.0.1:${port}/api`;
  process.env.PLUME_CLAUDE_BIN ??= require('node:path').join(__dirname, 'fake-claude.cjs');
  await app.listen(port);
  console.log(`API e2e prête sur le port ${port}`);

  const stop = async () => {
    await app.close();
    await replSet.stop();
    process.exit(0);
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
