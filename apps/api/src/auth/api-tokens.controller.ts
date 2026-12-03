import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import {
  ApiTokenId,
  CreateApiTokenRequest,
  type ApiToken,
  type CreatedApiToken,
  type User,
} from '@plume/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ApiTokensService } from './api-tokens.service';
import { AuthUser } from './session.guard';

/**
 * Gestion des jetons personnels. Session obligatoire : un jeton ne peut ni lister, ni
 * créer, ni révoquer de jetons (ces routes ne sont pas ouvertes aux jetons).
 */
@Controller('tokens')
export class ApiTokensController {
  constructor(private readonly tokens: ApiTokensService) {}

  @Get()
  list(@AuthUser() user: User): Promise<ApiToken[]> {
    return this.tokens.list(user.id);
  }

  @Post()
  create(
    @AuthUser() user: User,
    @Body(new ZodValidationPipe(CreateApiTokenRequest)) body: CreateApiTokenRequest,
  ): Promise<CreatedApiToken> {
    return this.tokens.create(user.id, body.name);
  }

  @Delete(':id')
  @HttpCode(204)
  revoke(
    @AuthUser() user: User,
    @Param('id', new ZodValidationPipe(ApiTokenId)) id: string,
  ): Promise<void> {
    return this.tokens.revoke(user.id, id);
  }
}
