import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NoteView } from '@plume/shared';
import { ApiError } from '../api/client.js';
import { EssayNotes } from './essay-notes.svelte.js';
import { MemoryNoteOutbox, replayNoteOutbox } from './outbox.js';

const ESSAY = 'es_abcdefgh0001';
const target = { kind: 'paragraph' as const, id: 'pg_paragraph01', excerpt: 'Un paragraphe.' };

const serverNote = (id: string, body: string): NoteView => ({
  id,
  ownerId: 'me',
  essayId: ESSAY,
  target,
  body,
  origin: { type: 'manual' },
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  orphan: false,
});

function setup(server: NoteView[] = []) {
  const outbox = new MemoryNoteOutbox();
  const api = {
    listNotes: vi.fn().mockResolvedValue(server),
    upsertNote: vi
      .fn()
      .mockImplementation(async (id: string, body) => ({ ...serverNote(id, body.body), ...body })),
    deleteNote: vi.fn().mockResolvedValue(undefined),
  };
  return { outbox, api, notes: new EssayNotes(ESSAY, api, outbox) };
}

const offline = () => new ApiError(0, 'API injoignable');

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('EssayNotes', () => {
  it('charge les notes du serveur, sans le champ orphan', async () => {
    const t = setup([serverNote('nt_aaaaaaaa0001', 'Note')]);
    await t.notes.load();
    expect(t.notes.status).toBe('ready');
    expect(t.notes.notes).toEqual([expect.not.objectContaining({ orphan: expect.anything() })]);
    expect(t.notes.notes[0]!.body).toBe('Note');
  });

  it('crée une note, l’affiche tout de suite et l’envoie', async () => {
    const t = setup();
    await t.notes.load();
    const note = t.notes.create(target, 'Idée');
    expect(t.notes.notes.map((n) => n.id)).toEqual([note.id]);
    await vi.advanceTimersByTimeAsync(0);
    expect(t.api.upsertNote).toHaveBeenCalledWith(note.id, {
      essayId: ESSAY,
      target,
      body: 'Idée',
      origin: { type: 'manual' },
    });
    expect(t.outbox.changes.size).toBe(0);
    expect(t.notes.pendingCount).toBe(0);
  });

  it('regroupe les frappes avant d’envoyer une modification', async () => {
    const t = setup([serverNote('nt_aaaaaaaa0001', 'A')]);
    await t.notes.load();
    t.notes.update('nt_aaaaaaaa0001', { body: 'AB' });
    t.notes.update('nt_aaaaaaaa0001', { body: 'ABC' });
    expect(t.notes.notes[0]!.body).toBe('ABC');
    await vi.advanceTimersByTimeAsync(600);
    expect(t.api.upsertNote).toHaveBeenCalledTimes(1);
    expect(t.api.upsertNote.mock.calls[0]![1].body).toBe('ABC');
  });

  it('API injoignable : la modification reste en file et repart au retour', async () => {
    const t = setup();
    await t.notes.load();
    t.api.upsertNote.mockRejectedValue(offline());
    t.notes.create(target, 'Hors ligne');
    await vi.advanceTimersByTimeAsync(0);
    expect(t.notes.status).toBe('offline');
    expect(t.notes.pendingCount).toBe(1);

    t.api.upsertNote.mockResolvedValue(serverNote('x', 'ok'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(t.notes.status).toBe('ready');
    expect(t.notes.pendingCount).toBe(0);
  });

  it('au chargement, les modifications locales en attente l’emportent sur le serveur', async () => {
    const t = setup([
      serverNote('nt_aaaaaaaa0001', 'Serveur'),
      serverNote('nt_bbbbbbbb0001', 'À supprimer'),
    ]);
    await t.outbox.put({
      noteId: 'nt_aaaaaaaa0001',
      essayId: ESSAY,
      op: 'upsert',
      note: { essayId: ESSAY, target, body: 'Local', origin: { type: 'manual' } },
      queuedAt: '2026-12-02T10:00:00.000Z',
    });
    await t.outbox.put({
      noteId: 'nt_bbbbbbbb0001',
      essayId: ESSAY,
      op: 'delete',
      queuedAt: '2026-12-02T10:00:00.000Z',
    });
    await t.notes.load();
    expect(t.notes.notes.map((n) => [n.id, n.body])).toEqual([['nt_aaaaaaaa0001', 'Local']]);
    expect(t.notes.notes[0]!.createdAt).toBe('2026-12-01T10:00:00.000Z');
    await vi.advanceTimersByTimeAsync(0);
    expect(t.api.deleteNote).toHaveBeenCalledWith('nt_bbbbbbbb0001');
  });

  it('hors ligne au chargement : affiche les notes en attente', async () => {
    const t = setup();
    t.api.listNotes.mockRejectedValue(offline());
    t.api.upsertNote.mockRejectedValue(offline());
    await t.outbox.put({
      noteId: 'nt_aaaaaaaa0001',
      essayId: ESSAY,
      op: 'upsert',
      note: { essayId: ESSAY, target, body: 'En attente', origin: { type: 'manual' } },
      queuedAt: '2026-12-02T10:00:00.000Z',
    });
    await t.notes.load();
    expect(t.notes.status).toBe('offline');
    expect(t.notes.notes.map((n) => n.body)).toEqual(['En attente']);
  });

  it('ajoute une note transmise ailleurs (save for later) sans la renvoyer', async () => {
    const t = setup();
    await t.notes.load();
    const { orphan: _orphan, ...note } = serverNote('nt_saved000001', 'Mise de côté.');
    t.notes.addLocal(note);
    t.notes.addLocal(note); // pas de doublon
    await vi.advanceTimersByTimeAsync(1000);
    expect(t.notes.notes.map((n) => n.id)).toEqual(['nt_saved000001']);
    expect(t.api.upsertNote).not.toHaveBeenCalled();
  });

  it('supprime une note', async () => {
    const t = setup([serverNote('nt_aaaaaaaa0001', 'A')]);
    await t.notes.load();
    t.notes.remove('nt_aaaaaaaa0001');
    expect(t.notes.notes).toEqual([]);
    await vi.advanceTimersByTimeAsync(0);
    expect(t.api.deleteNote).toHaveBeenCalledWith('nt_aaaaaaaa0001');
  });
});

describe('replayNoteOutbox', () => {
  it('envoie la file, abandonne un refus définitif et s’arrête hors ligne', async () => {
    const outbox = new MemoryNoteOutbox();
    const change = (noteId: string) => ({
      noteId,
      essayId: ESSAY,
      op: 'upsert' as const,
      note: { essayId: ESSAY, target, body: noteId, origin: { type: 'manual' as const } },
      queuedAt: '2026-12-02T10:00:00.000Z',
    });
    await outbox.put(change('nt_aaaaaaaa0001'));
    await outbox.put(change('nt_bbbbbbbb0001'));
    await outbox.put(change('nt_cccccccc0001'));
    const api = {
      upsertNote: vi
        .fn()
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new ApiError(404, 'Essai introuvable'))
        .mockRejectedValueOnce(offline()),
      deleteNote: vi.fn(),
    };
    expect(await replayNoteOutbox(outbox, api)).toBe(1);
    expect([...outbox.changes.keys()]).toEqual(['nt_cccccccc0001']);
  });
});
