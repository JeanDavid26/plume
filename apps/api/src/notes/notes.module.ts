import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ESSAY_MODEL, EssaySchema } from '../essays/essay.schema';
import { NotesController } from './notes.controller';
import { NOTE_MODEL, NoteSchema } from './note.schema';
import { NotesService } from './notes.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: NOTE_MODEL, schema: NoteSchema },
      // Lecture seule : pour savoir si la cible d'une note existe encore
      { name: ESSAY_MODEL, schema: EssaySchema },
    ]),
  ],
  controllers: [NotesController],
  providers: [NotesService],
  exports: [NotesService],
})
export class NotesModule {}
