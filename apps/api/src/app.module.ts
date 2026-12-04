import { Module, type DynamicModule } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from './auth/auth.module';
import { EssaysModule } from './essays/essays.module';
import { HealthModule } from './health/health.module';
import { HintsModule } from './hints/hints.module';
import { McpModule } from './mcp/mcp.module';
import { MistakesModule } from './mistakes/mistakes.module';
import { ReviewsModule } from './reviews/reviews.module';
import { NotesModule } from './notes/notes.module';

@Module({})
export class AppModule {
  static forRoot(mongoUri: string): DynamicModule {
    return {
      module: AppModule,
      imports: [
        MongooseModule.forRoot(mongoUri),
        HealthModule,
        AuthModule,
        EssaysModule,
        NotesModule,
        MistakesModule,
        HintsModule,
        ReviewsModule,
        McpModule,
      ],
    };
  }
}
