import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MistakesController } from './mistakes.controller';
import { MISTAKE_MODEL, MistakeSchema } from './mistake.schema';
import { MistakesService } from './mistakes.service';

@Module({
  imports: [MongooseModule.forFeature([{ name: MISTAKE_MODEL, schema: MistakeSchema }])],
  controllers: [MistakesController],
  providers: [MistakesService],
  exports: [MistakesService],
})
export class MistakesModule {}
