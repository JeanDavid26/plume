import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { LEGACY_OWNER_ID, STARTER_MISTAKES } from '@plume/shared';
import { starterMistakeId } from '../mistakes/mistakes.service';

/** Marqueur unique : la migration n'a lieu qu'une fois, pour le premier compte créé. */
const MIGRATION_ID = 'legacy-owner';
const OWNED = ['essays', 'notes', 'hints', 'mistakes'] as const;

export interface MigrationResult {
  migrated: boolean;
  counts: Record<(typeof OWNED)[number], number>;
}

/**
 * Données d'avant l'authentification (propriétaire « me ») : elles reviennent au premier
 * compte créé, en une transaction. Le marqueur posé dans `migrations` garantit qu'un seul
 * compte les reçoit, même si deux premières connexions arrivent en même temps.
 */
@Injectable()
export class LegacyMigration {
  private readonly logger = new Logger(LegacyMigration.name);

  constructor(@InjectConnection() private readonly connection: Connection) {}

  async claimFor(userId: string): Promise<MigrationResult> {
    const counts = { essays: 0, notes: 0, hints: 0, mistakes: 0 };
    const db = this.connection;
    const session = await db.startSession();
    let migrated = false;
    try {
      await session.withTransaction(async () => {
        const claimed = await db
          .collection<{ _id: string }>('migrations')
          .updateOne(
            { _id: MIGRATION_ID },
            { $setOnInsert: { userId, at: new Date() } },
            { upsert: true, session },
          );
        // Déjà migré (ou en cours pour un autre compte) : rien à faire
        if (claimed.upsertedCount === 0) return;
        migrated = true;

        for (const name of OWNED) {
          const res = await db
            .collection(name)
            .updateMany({ ownerId: LEGACY_OWNER_ID }, { $set: { ownerId: userId } }, { session });
          counts[name] = res.modifiedCount;
        }

        // Entrées du carnet de départ : elles prennent l'ID propre au compte, pour qu'un
        // nouvel import ne les duplique pas
        const mistakes = db.collection<{ _id: string }>('mistakes');
        for (const starter of STARTER_MISTAKES) {
          const legacy = await mistakes.findOne({ _id: starter.id, ownerId: userId }, { session });
          if (!legacy) continue;
          await mistakes.insertOne(
            { ...legacy, _id: starterMistakeId(starter.id, userId) },
            { session },
          );
          await mistakes.deleteOne({ _id: starter.id }, { session });
        }
      });
    } finally {
      await session.endSession();
    }
    if (migrated) {
      this.logger.log(
        `Données d'avant l'authentification rattachées au compte ${userId} : ${JSON.stringify(counts)}`,
      );
    }
    return { migrated, counts };
  }
}
