import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { NOTE_MODEL, NoteSchema } from './note.schema';
import { NotesService } from './notes.service';

@Module({
  imports: [MongooseModule.forFeature([{ name: NOTE_MODEL, schema: NoteSchema }])],
  providers: [NotesService],
  exports: [NotesService],
})
export class NotesModule {}
