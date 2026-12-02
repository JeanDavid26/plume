import { Controller, Get } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';

export interface HealthStatus {
  status: 'ok';
  db: 'up' | 'down';
}

@Controller('health')
export class HealthController {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  @Get()
  check(): HealthStatus {
    // 1 = connected (mongoose ConnectionStates)
    return { status: 'ok', db: this.connection.readyState === 1 ? 'up' : 'down' };
  }
}
