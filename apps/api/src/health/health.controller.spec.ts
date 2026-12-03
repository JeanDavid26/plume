import { Test } from '@nestjs/testing';
import { getConnectionToken } from '@nestjs/mongoose';
import { LEGACY_OWNER_ID } from '@plume/shared';
import { HealthController } from './health.controller';

async function controllerWithReadyState(readyState: number) {
  const moduleRef = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [{ provide: getConnectionToken(), useValue: { readyState } }],
  }).compile();
  return moduleRef.get(HealthController);
}

describe('HealthController', () => {
  it('signale la base comme disponible quand mongoose est connecté', async () => {
    const controller = await controllerWithReadyState(1);
    expect(controller.check()).toEqual({ status: 'ok', db: 'up' });
  });

  it('signale la base comme indisponible sinon', async () => {
    const controller = await controllerWithReadyState(0);
    expect(controller.check()).toEqual({ status: 'ok', db: 'down' });
  });

  it('résout le package partagé', () => {
    expect(LEGACY_OWNER_ID).toBe('me');
  });
});
