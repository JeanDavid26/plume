import { HintsModule } from '../hints/hints.module';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { NotesModule } from '../notes/notes.module';
import { EssaysController } from './essays.controller';
import { ESSAY_MODEL, EssaySchema } from './essay.schema';
import { EssaysService } from './essays.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: ESSAY_MODEL, schema: EssaySchema }]),
    NotesModule,
    HintsModule,
  ],
  controllers: [EssaysController],
  providers: [EssaysService],
  exports: [EssaysService],
})
export class EssaysModule {}
