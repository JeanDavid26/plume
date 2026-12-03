import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import type { App } from 'supertest/types';
import { CurrentUser } from '@plume/shared';
import type { Connection } from 'mongoose';
import { AppModule } from '../app.module';
import { configureApp } from '../app.setup';
import { AUTH_CONFIG } from '../auth/auth.service';
import type { AuthConfig } from '../config';

/** Configuration de connexion des tests : connexion de test active, aucun fournisseur réel. */
export const TEST_AUTH_CONFIG: AuthConfig = {
  publicUrl: 'http://plume.test',
  github: null,
  google: null,
  sessionTtlDays: 30,
  testLogin: true,
};

export type TestAgent = ReturnType<typeof request.agent>;

export interface TestApp {
  app: NestExpressApplication;
  connection: Connection;
  /** Vide toutes les collections entre deux tests (comptes et sessions compris). */
  reset(): Promise<void>;
  /** Client HTTP connecté (cookie de session gardé) sous le nom donné. */
  login(name?: string): Promise<{ agent: TestAgent; user: CurrentUser }>;
  close(): Promise<void>;
}

/** Application complète sur un MongoDB en mémoire en replica set (transactions disponibles). */
export async function createTestApp(
  options: {
    /** Remplacements de fournisseurs (configuration, client HTTP…). */
    override?: (builder: TestingModuleBuilder) => TestingModuleBuilder;
  } = {},
): Promise<TestApp> {
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const builder = Test.createTestingModule({
    imports: [AppModule.forRoot(replSet.getUri('plume-test'))],
  })
    .overrideProvider(AUTH_CONFIG)
    .useValue(TEST_AUTH_CONFIG);
  const moduleRef = await (options.override?.(builder) ?? builder).compile();
  const app = configureApp(moduleRef.createNestApplication<NestExpressApplication>());
  await app.init();
  const connection = app.get<Connection>(getConnectionToken());
  // Les index (et donc les collections) doivent exister avant les transactions
  await Promise.all(Object.values(connection.models).map((m) => m.init()));

  return {
    app,
    connection,
    async reset() {
      await Promise.all(Object.values(connection.collections).map((c) => c.deleteMany({})));
    },
    async login(name = 'Ada') {
      const agent = request.agent(app.getHttpServer() as App);
      const res = await agent.post('/api/auth/test-login').send({ name });
      if (res.status !== 201) throw new Error(`Connexion de test refusée : ${res.status}`);
      return { agent, user: CurrentUser.parse(res.body) };
    },
    async close() {
      await app.close();
      await replSet.stop();
    },
  };
}
