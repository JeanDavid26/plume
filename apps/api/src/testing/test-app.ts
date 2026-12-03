import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
import { AppModule } from '../app.module';
import { configureApp } from '../app.setup';

export interface TestApp {
  app: NestExpressApplication;
  connection: Connection;
  /** Vide toutes les collections entre deux tests. */
  reset(): Promise<void>;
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
  });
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
    async close() {
      await app.close();
      await replSet.stop();
    },
  };
}
