import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { loadConfig } from './config';

async function bootstrap() {
  try {
    // .env à la racine du monorepo (optionnel : des valeurs par défaut existent)
    process.loadEnvFile('../../.env');
  } catch {
    // pas de .env : on garde les valeurs par défaut
  }
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  await app.listen(loadConfig().port);
}
void bootstrap();
