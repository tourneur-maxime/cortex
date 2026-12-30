import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Database } from '../db/database';
import { createStorage } from '../db/storage';
import { cutAfter, openMigrated, slow } from '../db/testing/appDatabase';
import type { NodeDatabase } from '../db/testing/nodeDatabase';
import { createTasksStore, type Task, type TaskChanges } from './useTasks';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));

/** L'horloge avance d'une minute à chaque lecture. */
const minute = (count: number) => new Date(Date.UTC(2027, 0, 4, 8, count)).toISOString();

let directory: string;
let file: string;
let connections: NodeDatabase[];
let db: NodeDatabase;
/** Autre connexion au même fichier : elle ne voit que ce qui est validé. */
let witness: NodeDatabase;

async function open(path = file) {
  const connection = await openMigrated(path);
  connections.push(connection);
  return connection;
}

beforeEach(async () => {
  directory = mkdtempSync(join(tmpdir(), 'cortex-tasks-'));
  file = join(directory, 'cortex.db');
  connections = [];
  db = await open();
  witness = await open();
});

afterEach(() => {
  for (const connection of connections) connection.close();
  rmSync(directory, { recursive: true, force: true });
});

function newStore(source: Database = db) {
  let ticks = 0;
  let ids = 0;
  return createTasksStore({
    storage: createStorage(async () => source),
    now: () => new Date(minute(ticks++)),
    newId: () => `id-${++ids}`,
  });
}

async function loadedStore(source?: Database) {
  const store = newStore(source);
  await store.getState().load();
  return store;
}

const inDatabase = () => witness.getAll<Task>('SELECT * FROM tasks ORDER BY rowid');

const FULL = {
  title: 'Ranger le bureau',
  bucket: 'week',
  estimated_min: 20,
  actual_min: 32.5,
  energy_cost: 3,
  due_at: '2027-01-09T10:00:00.000Z',
  recurrence_rule: 'FREQ=WEEKLY',
  notes: 'Commencer par le tiroir',
} as const;

test('cycle complet : à chaque étape, l’état est exactement le contenu de la base', async () => {
  const store = await loadedStore();
  const { create, update, setStatus, remove } = store.getState();
  const check = async (expected: Partial<Task>[]) => {
    expect(store.getState().tasks).toEqual(await inDatabase());
    expect(store.getState().tasks).toMatchObject(expected);
    expect(store.getState().tasks).toHaveLength(expected.length);
  };

  expect(await create({ title: 'Appeler' })).toEqual({
    id: 'id-1',
    title: 'Appeler',
    bucket: 'inbox',
    status: 'open',
    estimated_min: null,
    actual_min: null,
    energy_cost: null,
    due_at: null,
    recurrence_rule: null,
    notes: null,
    created_at: minute(0),
    updated_at: minute(0),
    done_at: null,
  });
  await check([{ id: 'id-1' }]);

  const second = await create(FULL);
  await check([{ id: 'id-1' }, { id: 'id-2', ...FULL, created_at: minute(1) }]);

  const updated = await update('id-1', { title: 'Appeler le dentiste', bucket: 'now' });
  expect(updated).toMatchObject({ created_at: minute(0), updated_at: minute(2) });
  await check([{ title: 'Appeler le dentiste', bucket: 'now', notes: null }, second]);

  await setStatus('id-1', 'done');
  await check([{ status: 'done', done_at: minute(3), updated_at: minute(3) }, second]);

  await remove('id-1');
  await check([second]);
});

test.each(Object.entries(FULL))('modifier %s ne change que ce champ', async (name, value) => {
  const store = await loadedStore();
  const before = await store.getState().create({ title: 'Avant' });
  await store.getState().update(before.id, { [name]: value });
  expect(await inDatabase()).toEqual([{ ...before, [name]: value, updated_at: minute(1) }]);
});

test('un champ `undefined` garde sa valeur, `null` l’efface', async () => {
  const store = await loadedStore();
  await store.getState().create(FULL);
  await store.getState().update('id-1', { title: undefined, notes: undefined, due_at: null });
  expect(store.getState().tasks).toMatchObject([{ ...FULL, due_at: null }]);
});

test('modifier avec une tâche entière et ancienne ne touche ni identité, ni statut, ni dates', async () => {
  const store = await loadedStore();
  const old = await store.getState().create({ title: 'Avant' });
  await store.getState().setStatus(old.id, 'done');
  const stale: TaskChanges = { ...old, title: 'Après', id: 'autre' } as TaskChanges;
  await store.getState().update(old.id, stale);
  expect(store.getState().tasks).toEqual([
    { ...old, title: 'Après', status: 'done', done_at: minute(1), updated_at: minute(2) },
  ]);
  expect(await inDatabase()).toEqual(store.getState().tasks);
});

test('changer de statut ne touche que status, done_at et updated_at, tous champs remplis', async () => {
  const store = await loadedStore();
  let expected = await store.getState().create(FULL);
  const steps = [
    ['done', minute(1)],
    ['dropped', null],
    ['open', null],
  ] as const;
  for (const [index, [status, done_at]] of steps.entries()) {
    expected = { ...expected, status, done_at, updated_at: minute(index + 1) };
    await store.getState().setStatus('id-1', status);
    expect(await inDatabase()).toEqual([expected]);
    expect(store.getState().tasks).toEqual([expected]);
  }
});

test('done_at suit le statut : posé par « done », gardé si répété, effacé sinon', async () => {
  const store = await loadedStore();
  await store.getState().create({ title: 'Appeler' });
  const steps = [
    ['done', minute(1)],
    ['done', minute(1)],
    ['dropped', null],
    ['done', minute(4)],
    ['open', null],
  ] as const;
  for (const [index, [status, done_at]] of steps.entries()) {
    const task = await store.getState().setStatus('id-1', status);
    expect(task).toMatchObject({ status, done_at, updated_at: minute(index + 1) });
    expect(await inDatabase()).toEqual([task]);
  }
});

test('une écriture refusée laisse l’état et la base inchangés, et l’erreur remonte', async () => {
  const store = await loadedStore();
  const task = await store.getState().create({ title: 'Appeler' });
  const before = store.getState();
  const refused: [() => Promise<unknown>, string][] = [
    [() => before.create({ title: 'X', energy_cost: 6 }), 'CHECK constraint failed'],
    [() => before.create({ title: 'X', bucket: 'today' as never }), 'CHECK constraint failed'],
    [() => before.create({ title: null as never }), 'NOT NULL constraint failed'],
    [() => before.update(task.id, { title: 'X', energy_cost: 0 }), 'CHECK constraint failed'],
    [() => before.setStatus(task.id, 'late' as never), 'CHECK constraint failed'],
  ];
  for (const [write, message] of refused) {
    await expect(write()).rejects.toMatchObject({
      name: 'StorageError',
      reason: 'refused',
      cause: { message: expect.stringContaining(message) },
    });
    expect(store.getState()).toBe(before);
    expect(await inDatabase()).toEqual([task]);
  }
});

test('identifiant en double : refusé, la tâche d’origine reste intacte', async () => {
  const store = createTasksStore({
    storage: createStorage(async () => db),
    now: () => new Date(minute(0)),
    newId: () => 'id-1',
  });
  await store.getState().load();
  const original = await store.getState().create(FULL);
  await expect(store.getState().create({ title: 'Autre' })).rejects.toMatchObject({
    reason: 'refused',
    cause: { message: expect.stringContaining('UNIQUE constraint failed') },
  });
  expect(store.getState().tasks).toEqual([original]);
  expect(await inDatabase()).toEqual([original]);
});

test('un abonné qui lève une exception ne fait pas passer une écriture validée pour refusée', async () => {
  const logged = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  const store = await loadedStore();
  const cause = new Error('abonné');
  const unsubscribe = store.subscribe(() => {
    throw cause;
  });
  const [first, second] = await Promise.all([
    store.getState().create({ title: 'Une' }),
    store.getState().create({ title: 'Deux' }),
  ]);
  unsubscribe();
  expect(store.getState().tasks).toEqual([first, second]);
  expect(await inDatabase()).toEqual([first, second]);
  expect(logged.mock.calls).toEqual([
    [expect.any(String), cause],
    [expect.any(String), cause],
  ]);
  logged.mockRestore();
});

test('disque plein : l’état reste, la lecture marche encore, l’écriture reprend ensuite', async () => {
  const store = await loadedStore();
  const task = await store.getState().create({ title: 'Appeler' });
  await db.exec('PRAGMA max_page_count = 1');
  await expect(
    store.getState().create({ title: 'Longue', notes: 'x'.repeat(100_000) }),
  ).rejects.toMatchObject({ reason: 'refused', cause: { message: 'database or disk is full' } });
  expect(store.getState().tasks).toEqual([task]);
  await store.getState().load();
  expect(store.getState().tasks).toEqual([task]);

  await db.exec('PRAGMA max_page_count = 10000');
  await store.getState().create({ title: 'Courte' });
  expect(store.getState().tasks).toEqual(await inDatabase());
});

test('base verrouillée ou identifiant impossible à créer : refusé, puis la suite passe', async () => {
  const newId = jest.fn(() => 'id-1');
  const store = createTasksStore({
    storage: createStorage(async () => db),
    now: () => new Date(minute(0)),
    newId,
  });
  await store.getState().load();
  const before = store.getState();

  await witness.exec('BEGIN IMMEDIATE');
  await expect(before.create({ title: 'X' })).rejects.toMatchObject({
    reason: 'refused',
    cause: { message: 'database is locked' },
  });
  await witness.exec('ROLLBACK');

  const cause = new Error('générateur absent');
  newId.mockImplementationOnce(() => {
    throw cause;
  });
  await expect(before.create({ title: 'X' })).rejects.toMatchObject({ reason: 'refused', cause });
  expect(store.getState()).toBe(before);
  expect(await inDatabase()).toEqual([]);

  await before.create({ title: 'Appeler' });
  expect(store.getState().tasks).toEqual(await inDatabase());
});

test('une tâche absente : `missing` pour modifier, sans effet pour supprimer', async () => {
  const store = await loadedStore();
  await store.getState().create({ title: 'Appeler' });
  const { tasks } = store.getState();
  await expect(store.getState().update('autre', { title: 'X' })).rejects.toMatchObject({
    reason: 'missing',
  });
  await expect(store.getState().setStatus('autre', 'done')).rejects.toMatchObject({
    reason: 'missing',
  });
  await store.getState().remove('autre');
  expect(store.getState().tasks).toEqual(tasks);
  expect(await inDatabase()).toEqual(tasks);
});

test('après un redémarrage, un nouveau store retrouve les mêmes tâches dans le même ordre', async () => {
  const first = await loadedStore();
  await first.getState().create(FULL);
  await first.getState().create({ title: 'Appeler' });
  await first.getState().setStatus('id-1', 'dropped');

  const second = newStore(await open());
  expect(second.getState()).toMatchObject({ tasks: [], loaded: false });
  await second.getState().load();
  expect(second.getState()).toMatchObject({ tasks: first.getState().tasks, loaded: true });
});

test('écrire avant le chargement : en base, l’état reste vide, puis complet', async () => {
  await (await loadedStore()).getState().create({ title: 'Ancienne' });
  const store = createTasksStore({
    storage: createStorage(async () => db),
    now: () => new Date(minute(5)),
    newId: () => 'id-nouvelle',
  });
  await store.getState().create({ title: 'Nouvelle' });
  expect(store.getState()).toMatchObject({ tasks: [], loaded: false });
  await store.getState().load();
  expect(store.getState().tasks.map((task) => task.title)).toEqual(['Ancienne', 'Nouvelle']);
});

test('des actions lancées sans attendre s’appliquent toutes, dans l’ordre', async () => {
  const { db: slowDb, log } = slow(db);
  const store = await loadedStore(slowDb);
  log.length = 0;
  const seen: Promise<Task[]>[] = [];
  store.subscribe(() => seen.push(inDatabase()));
  const { create, update, setStatus, remove, load } = store.getState();

  const results = await Promise.allSettled([
    create({ title: 'Une' }),
    create({ title: 'Deux' }),
    update('id-1', { title: 'Une bis' }),
    update('id-1', { energy_cost: 9 }),
    setStatus('id-2', 'done'),
    load(),
    create({ title: 'Trois' }),
    remove('id-1'),
  ]);

  expect(results.map((result) => result.status)).toEqual([
    ...['fulfilled', 'fulfilled', 'fulfilled', 'rejected'],
    ...['fulfilled', 'fulfilled', 'fulfilled', 'fulfilled'],
  ]);
  expect(store.getState().tasks).toMatchObject([
    { id: 'id-2', status: 'done' },
    { id: 'id-3', title: 'Trois' },
  ]);
  expect(store.getState().tasks).toEqual(await inDatabase());
  // Aucune transaction dans une autre : chaque BEGIN est refermé avant le suivant.
  const bounds = log.filter((word) => ['BEGIN', 'COMMIT', 'ROLLBACK'].includes(word));
  expect(bounds).toHaveLength(16);
  bounds.forEach((word, index) => expect(word === 'BEGIN').toBe(index % 2 === 0));
  // Au moment où l'état change, la base validée le contient déjà.
  expect(seen).toHaveLength(7);
  expect((await Promise.all(seen)).map((tasks) => tasks.map((task) => task.title))).toEqual([
    ['Une'],
    ['Une', 'Deux'],
    ['Une bis', 'Deux'],
    ['Une bis', 'Deux'],
    ['Une bis', 'Deux'],
    ['Une bis', 'Deux', 'Trois'],
    ['Deux', 'Trois'],
  ]);
});

test('base impossible à ouvrir : `unavailable`, état vide et non chargé, puis nouvel essai', async () => {
  const open = jest.fn().mockRejectedValueOnce(new Error('dossier inaccessible'));
  open.mockResolvedValue(db);
  const store = createTasksStore({
    storage: createStorage(open),
    now: () => new Date(minute(0)),
    newId: () => 'id-1',
  });
  await expect(store.getState().load()).rejects.toMatchObject({ reason: 'unavailable' });
  expect(store.getState()).toMatchObject({ tasks: [], loaded: false });
  await store.getState().load();
  expect(store.getState().loaded).toBe(true);
});

/** Une tâche née d'une capture, avec une étape. */
async function seedCapturedTask(database: NodeDatabase) {
  await database.exec(`
    INSERT INTO tasks (id, title, created_at, updated_at) VALUES
      ('t1', 'Appeler le dentiste', '${minute(0)}', '${minute(0)}'),
      ('t2', 'Autre', '${minute(0)}', '${minute(0)}');
    INSERT INTO captures (id, raw, source, processed, task_id, created_at) VALUES
      ('c1', 'appeler le dentiste', 'voice', 1, 't1', '${minute(0)}'),
      ('c2', 'autre', 'voice', 1, 't2', '${minute(0)}');
    INSERT INTO steps (id, task_id, title, position, created_at) VALUES
      ('s1', 't1', 'Chercher le numéro', 0, '${minute(0)}'),
      ('s2', 't2', 'Autre', 0, '${minute(0)}');
  `);
}

const links = async (database: Database) => ({
  tasks: (await database.getAll<Task>('SELECT * FROM tasks')).map((task) => task.id),
  steps: await database.getAll('SELECT id FROM steps'),
  captures: await database.getAll('SELECT id, raw, processed, task_id FROM captures'),
});

const OTHER = { id: 'c2', raw: 'autre', processed: 1, task_id: 't2' };
const CAPTURE = { id: 'c1', raw: 'appeler le dentiste', processed: 1 };

// Défauts de QUESTIONS.md, 4 (la capture reste, détachée) et 6 (les étapes partent).
test('supprimer une tâche née d’une capture : la capture reste, les étapes partent', async () => {
  await seedCapturedTask(db);
  const store = await loadedStore();
  await store.getState().remove('t1');
  expect(store.getState().tasks.map((task) => task.id)).toEqual(['t2']);
  expect(await links(witness)).toEqual({
    tasks: ['t2'],
    steps: [{ id: 's2' }],
    captures: [{ ...CAPTURE, task_id: null }, OTHER],
  });
});

test('suppression coupée à n’importe quelle étape : tout ou rien, et l’état suit', async () => {
  const load = 3;
  const remove = 4;
  for (let limit = load; limit <= load + remove; limit++) {
    const path = join(directory, `cut-${limit}.db`);
    const connection = await openMigrated(path);
    await seedCapturedTask(connection);
    const { db: cut, calls } = cutAfter(connection, limit);
    const store = await loadedStore(cut);
    expect(calls()).toBe(load);

    const [result] = await Promise.allSettled([store.getState().remove('t1')]);
    const done = limit === load + remove;
    expect(result.status).toBe(done ? 'fulfilled' : 'rejected');
    expect(store.getState().tasks).toHaveLength(done ? 1 : 2);
    connection.close();

    expect(await links(await open(path))).toEqual({
      tasks: done ? ['t2'] : ['t1', 't2'],
      steps: done ? [{ id: 's2' }] : [{ id: 's1' }, { id: 's2' }],
      captures: [{ ...CAPTURE, task_id: done ? null : 't1' }, OTHER],
    });
  }
});
