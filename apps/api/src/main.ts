import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { loadConfig } from './config';

async function bootstrap() {
  try {
    // .env à la racine du monorepo (optionnel : des valeurs par défaut existent)
    process.loadEnvFile('../../.env');
  } catch {
    // pas de .env : on garde les valeurs par défaut
  }
  const config = loadConfig();
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(config.mongoUri));
  configureApp(app);
  await app.listen(config.port);
}
void bootstrap();
