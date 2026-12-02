import type { NestExpressApplication } from '@nestjs/platform-express';

/** Configuration commune à `main.ts` et aux tests d'intégration. */
export function configureApp(app: NestExpressApplication): NestExpressApplication {
  app.setGlobalPrefix('api');
  // Un lot d'opérations peut contenir beaucoup de paragraphes
  app.useBodyParser('json', { limit: '5mb' });
  return app;
}
