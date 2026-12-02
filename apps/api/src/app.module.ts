import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { loadConfig } from './config';
import { HealthModule } from './health/health.module';

@Module({
  imports: [MongooseModule.forRoot(loadConfig().mongoUri), HealthModule],
})
export class AppModule {}
