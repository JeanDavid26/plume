import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ESSAY_MODEL, EssaySchema } from '../essays/essay.schema';
import { HintsController } from './hints.controller';
import { HINT_MODEL, HintSchema } from './hint.schema';
import { HintsService } from './hints.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: HINT_MODEL, schema: HintSchema },
      // Lecture seule : le texte des phrases, pour valider les indices
      { name: ESSAY_MODEL, schema: EssaySchema },
    ]),
  ],
  controllers: [HintsController],
  providers: [HintsService],
  exports: [HintsService],
})
export class HintsModule {}
