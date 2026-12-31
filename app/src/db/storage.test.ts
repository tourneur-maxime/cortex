import { createStorage } from './storage';
import { openMigrated, slow } from './testing/appDatabase';
import type { NodeDatabase } from './testing/nodeDatabase';

const nothing = () => undefined;
const add = (key: string) => (db: { getAll: NodeDatabase['getAll'] }) =>
  db.getAll("INSERT INTO settings VALUES (?, '1')", [key]);

let db: NodeDatabase;

beforeEach(async () => {
  db = await openMigrated();
});

afterEach(() => db.close());

const keys = async () =>
  (await db.getAll<{ key: string }>('SELECT key FROM settings ORDER BY rowid')).map((r) => r.key);

test('des opérations lancées ensemble passent une à une, dans l’ordre des appels', async () => {
  const { db: slowDb, log } = slow(db);
  const storage = createStorage(async () => slowDb);
  const applied: string[] = [];

  await Promise.all(
    ['a', 'b', 'c'].map((key) => storage.run(add(key), () => applied.push(`${key}:${log.length}`))),
  );

  expect(log).toEqual(Array(3).fill(['BEGIN', 'INSERT', 'COMMIT']).flat());
  // `apply` passe après le COMMIT de son opération et avant le BEGIN de la suivante.
  expect(applied).toEqual(['a:3', 'b:6', 'c:9']);
  expect(await keys()).toEqual(['a', 'b', 'c']);
});

test('un refus annule tout, n’appelle pas `apply` et laisse passer la suite', async () => {
  const storage = createStorage(async () => slow(db).db);
  const apply = jest.fn();
  const results = await Promise.allSettled([
    storage.run(add('a'), nothing),
    storage.run(async (tx) => {
      await add('b')(tx);
      await add('a')(tx);
    }, apply),
    storage.run(add('c'), nothing),
  ]);

  expect(results.map((result) => result.status)).toEqual(['fulfilled', 'rejected', 'fulfilled']);
  expect(results[1]).toMatchObject({
    reason: {
      name: 'StorageError',
      reason: 'refused',
      cause: { message: expect.stringContaining('UNIQUE constraint failed') },
    },
  });
  expect(apply).not.toHaveBeenCalled();
  expect(await keys()).toEqual(['a', 'c']);
});

test('un COMMIT refusé vaut un refus : rien en base, rien appliqué, la suite passe', async () => {
  let refusals = 1;
  const storage = createStorage(async () => ({
    ...db,
    exec: async (sql) => {
      if (sql === 'COMMIT' && refusals-- > 0) throw new Error('disk I/O error');
      await db.exec(sql);
    },
  }));
  const apply = jest.fn();
  await expect(storage.run(add('a'), apply)).rejects.toMatchObject({ reason: 'refused' });
  expect(apply).not.toHaveBeenCalled();
  await storage.run(add('b'), nothing);
  expect(await keys()).toEqual(['b']);
});

test('si même ROLLBACK a manqué, la suite est refusée au lieu de paraître enregistrée', async () => {
  const storage = createStorage(async () => ({
    ...db,
    exec: async (sql) => {
      if (sql === 'COMMIT' || sql === 'ROLLBACK') throw new Error('disk I/O error');
      await db.exec(sql);
    },
  }));
  await expect(storage.run(add('a'), nothing)).rejects.toMatchObject({ reason: 'refused' });
  for (const query of [add('b'), () => db.getAll('SELECT * FROM settings')]) {
    await expect(storage.run(query, nothing)).rejects.toMatchObject({
      reason: 'refused',
      cause: { message: expect.stringContaining('within a transaction') },
    });
  }
});

test('base impossible à ouvrir : `unavailable`, puis l’appel suivant réessaie', async () => {
  const cause = new Error('dossier inaccessible');
  const open = jest.fn().mockRejectedValueOnce(cause).mockResolvedValue(db);
  const storage = createStorage(open);
  await expect(storage.run(add('a'), nothing)).rejects.toMatchObject({
    reason: 'unavailable',
    cause,
  });
  await storage.run(add('b'), nothing);
  expect(await keys()).toEqual(['b']);
});
