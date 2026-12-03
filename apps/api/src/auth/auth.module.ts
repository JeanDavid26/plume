import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { loadConfig } from '../config';
import { AuthController } from './auth.controller';
import {
  OAUTH_STATE_MODEL,
  OAuthStateSchema,
  SESSION_MODEL,
  SessionSchema,
  USER_MODEL,
  UserSchema,
} from './auth.schema';
import { AUTH_CONFIG, AuthService, OAUTH_HTTP } from './auth.service';
import type { HttpFetch } from './providers';
import { LegacyMigration } from './legacy-migration';
import { ReviewTokens } from './review-tokens';
import { SessionGuard } from './session.guard';

const httpFetch: HttpFetch = (url, init) => fetch(url, init);

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: USER_MODEL, schema: UserSchema },
      { name: SESSION_MODEL, schema: SessionSchema },
      { name: OAUTH_STATE_MODEL, schema: OAuthStateSchema },
    ]),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    LegacyMigration,
    ReviewTokens,
    SessionGuard,
    // Toutes les routes exigent une session, sauf celles marquées @Public()
    { provide: APP_GUARD, useExisting: SessionGuard },
    { provide: AUTH_CONFIG, useFactory: () => loadConfig().auth },
    { provide: OAUTH_HTTP, useValue: httpFetch },
  ],
  exports: [AuthService, ReviewTokens],
})
export class AuthModule {}
