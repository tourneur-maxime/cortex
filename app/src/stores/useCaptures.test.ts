import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Database } from '../db/database';
import { deleteTask, listTasks } from '../db/queries/tasks';
import { createStorage } from '../db/storage';
import { cutAfter, openMigrated, slow } from '../db/testing/appDatabase';
import type { NodeDatabase } from '../db/testing/nodeDatabase';
import { type Capture, createCapturesStore } from './useCaptures';
import { createTasksStore } from './useTasks';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));

const NOW = '2027-01-05T08:00:00.000Z';

let folder: string;
let path: string;
let db: NodeDatabase;
let opened: NodeDatabase[];

async function open() {
  const connection = await openMigrated(path);
  opened.push(connection);
  return connection;
}

beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'cortex-captures-'));
  path = join(folder, 'cortex.db');
  opened = [];
  db = await open();
});

afterEach(() => {
  for (const connection of opened) connection.close();
  rmSync(folder, { recursive: true });
});

let ids = 0;
beforeEach(() => (ids = 0));
/** Les deux stores, sur la même file, comme dans l'app. */
function newStores(source: Database = db, newId = () => `id-${++ids}`) {
  const shared = { storage: createStorage(async () => source), now: () => new Date(NOW), newId };
  const tasks = createTasksStore(shared);
  return { tasks, captures: createCapturesStore({ ...shared, tasks }) };
}
const newStore = (...args: Parameters<typeof newStores>) => newStores(...args).captures;

async function loadedStore(source?: Database) {
  const store = newStore(source);
  await store.getState().load();
  return store;
}

const row = (id: string, raw: string): Capture => ({
  id,
  raw,
  source: 'keyboard',
  processed: 0,
  task_id: null,
  created_at: NOW,
});
const inDatabase = () => db.getAll<Capture>('SELECT * FROM captures ORDER BY rowid DESC');
const raws = (captures: Capture[]) => captures.map(({ raw }) => raw);

test.each([0, 1, 3])('%i textes : autant de lignes complètes, la dernière en tête', async (n) => {
  const store = await loadedStore();
  await store.getState().add(['ancienne']);
  const texts = ['du pain', 'rappeler maman', 'trier le garage'].slice(0, n);
  const created = await store.getState().add(texts);

  expect(created).toEqual(texts.map((raw, i) => row(`id-${i + 2}`, raw)));
  expect(store.getState().captures).toEqual([...[...created].reverse(), row('id-1', 'ancienne')]);
  expect(store.getState().captures).toEqual(await inDatabase());
});

test('lues après un redémarrage : mêmes captures, même ordre', async () => {
  const first = await loadedStore();
  await first.getState().add(['a', 'b']);
  await first.getState().add(['c']);

  const second = newStore(await open());
  expect(second.getState()).toMatchObject({ captures: [], loaded: false });
  await second.getState().load();
  expect(raws(second.getState().captures)).toEqual(['c', 'b', 'a']);
  expect(second.getState().captures).toEqual(first.getState().captures);
});

test('une capture déjà triée ne revient pas', async () => {
  const store = await loadedStore();
  await store.getState().add(['a', 'b']);
  await db.exec("UPDATE captures SET processed = 1 WHERE raw = 'a'");
  await store.getState().load();
  expect(raws(store.getState().captures)).toEqual(['b']);
});

test('textes identiques, apostrophes, emoji, SQL, très long : gardés tels quels', async () => {
  const store = await loadedStore();
  const texts = [
    ...['du pain', 'du pain', 'l’été d\'"Ana" ; DROP TABLE captures; --', '👩🏽‍🚀 🇫🇷 Ünïcödé ?1 %'],
    'x'.repeat(10_000),
  ];
  await store.getState().add(texts);
  expect(raws(await inDatabase())).toEqual([...texts].reverse());
  expect(new Set((await inDatabase()).map(({ id }) => id)).size).toBe(texts.length);
});

test('500 lignes d’un coup : toutes en base, dans une seule transaction', async () => {
  const { db: slowDb, log } = slow(db);
  const store = await loadedStore(slowDb);
  log.length = 0;
  await store.getState().add(Array.from({ length: 500 }, (_, i) => `ligne ${i}`));
  expect(await inDatabase()).toHaveLength(500);
  expect(log.filter((word) => word !== 'INSERT')).toEqual(['BEGIN', 'COMMIT']);
});

// Trois textes font cinq appels : BEGIN, INSERT, INSERT, INSERT, COMMIT. La lecture en fait trois.
test.each([0, 1, 2, 3, 4, 5])('coupure après %i appels : tout ou rien', async (limit) => {
  const store = await loadedStore(cutAfter(db, 3 + limit).db);
  const [result] = await Promise.allSettled([store.getState().add(['a', 'b', 'c'])]);
  const done = limit === 5;
  expect(result.status).toBe(done ? 'fulfilled' : 'rejected');
  expect(store.getState().captures).toHaveLength(done ? 3 : 0);
  db.close();
  opened = [];
  db = await open();
  expect(await inDatabase()).toHaveLength(done ? 3 : 0);
});

test('une ligne refusée : aucune n’est écrite, l’état reste, puis un nouvel essai passe', async () => {
  const store = await loadedStore();
  await store.getState().add(['ancienne']);
  const before = store.getState();
  await db.exec(
    "CREATE TRIGGER refus BEFORE INSERT ON captures WHEN NEW.raw = 'b' BEGIN SELECT RAISE(ABORT, 'refus'); END",
  );
  await expect(before.add(['a', 'b', 'c'])).rejects.toMatchObject({
    name: 'StorageError',
    reason: 'refused',
  });
  expect(store.getState()).toBe(before);
  expect(raws(await inDatabase())).toEqual(['ancienne']);

  await db.exec('DROP TRIGGER refus');
  await before.add(['a', 'b', 'c']);
  expect(raws(store.getState().captures)).toEqual(['c', 'b', 'a', 'ancienne']);
});

test('identifiant en double : refusé, rien n’est écrit', async () => {
  const store = newStore(db, () => 'id-1');
  await expect(store.getState().add(['a', 'b'])).rejects.toMatchObject({ reason: 'refused' });
  expect(await inDatabase()).toEqual([]);
});

test('noter avant la lecture : en base, l’état reste vide, puis complet', async () => {
  const store = newStore();
  await store.getState().add(['a']);
  expect(store.getState()).toMatchObject({ captures: [], loaded: false });
  await store.getState().load();
  expect(store.getState().captures).toEqual([row('id-1', 'a')]);
});

test('la capture d’une tâche supprimée reste, détachée (QUESTIONS.md 4)', async () => {
  const store = await loadedStore();
  await store.getState().add(['a']);
  await db.exec(`INSERT INTO tasks (id, title, created_at, updated_at) VALUES ('t', 'a', '', '');
    UPDATE captures SET task_id = 't'`);
  await store.getState().load();
  expect(store.getState().captures).toEqual([{ ...row('id-1', 'a'), task_id: 't' }]);

  await deleteTask(db, 't');
  await store.getState().load();
  expect(store.getState().captures).toEqual([row('id-1', 'a')]);
});

/** Une tâche « Avant » et deux captures, « a » puis « b », dans deux stores lus. */
async function seeded(source: Database = db) {
  await db.exec(`INSERT INTO tasks (id, title, bucket, created_at, updated_at)
      VALUES ('avant', 'Avant', 'now', '${NOW}', '${NOW}');
    INSERT INTO captures (id, raw, source, created_at)
      VALUES ('a', 'du pain', 'keyboard', '${NOW}'), ('b', 'maman', 'keyboard', '${NOW}')`);
  const { tasks, captures } = newStores(source);
  await tasks.getState().load();
  await captures.getState().load();
  const state = () => ({
    tasks: tasks.getState().tasks,
    steps: tasks.getState().steps,
    captures: captures.getState().captures,
  });
  return { tasks, captures, state, toTask: captures.getState().toTask };
}
/** Ce que deux stores neufs liraient. */
async function afterRestart() {
  const { tasks, captures } = newStores(await open());
  await tasks.getState().load();
  await captures.getState().load();
  const { steps } = tasks.getState();
  return { tasks: tasks.getState().tasks, steps, captures: captures.getState().captures };
}

test('une capture devient une tâche de « maintenant », après les autres, et quitte la liste', async () => {
  const { toTask, state } = await seeded();
  const task = await toTask('a');
  expect(task).toMatchObject({ id: 'id-1', title: 'du pain', bucket: 'now', status: 'open' });
  expect(state().tasks.map(({ id }) => id)).toEqual(['avant', 'id-1']);
  expect(state().steps).toEqual({ avant: [], 'id-1': [] });
  expect(raws(state().captures)).toEqual(['maman']);
  expect(state()).toEqual(await afterRestart());
  // Le texte d'origine reste, lié à sa tâche ; l'autre capture n'a pas bougé.
  expect(await inDatabase()).toEqual([
    { ...row('b', 'maman') },
    { ...row('a', 'du pain'), processed: 1, task_id: 'id-1' },
  ]);
});

test.each([
  ['  du pain \u200b', 'du pain'],
  ['du pain\n\n et du lait ', 'du pain et du lait'],
])('le titre suit la règle des étapes : %j donne %j', async (raw, title) => {
  await db.getAll(
    "INSERT INTO captures (id, raw, source, created_at) VALUES ('c', ?, 'keyboard', '')",
    [raw],
  );
  expect(await newStore().getState().toTask('c')).toMatchObject({ title });
  expect(raws(await inDatabase())).toEqual([raw]);
});

test('une capture où rien ne se voit : refusée, aucune tâche sans titre', async () => {
  await db.exec(
    "INSERT INTO captures (id, raw, source, created_at) VALUES ('c', ' ', 'voice', '')",
  );
  await expect(newStore().getState().toTask('c')).rejects.toMatchObject({ reason: 'refused' });
  expect(await listTasks(db)).toEqual([]);
  expect(await inDatabase()).toMatchObject([{ processed: 0, task_id: null }]);
});

// BEGIN, SELECT, INSERT, UPDATE, COMMIT, après deux lectures de quatre et trois appels.
test.each([0, 1, 2, 3, 4, 5])(
  'changer en tâche, coupé après %i appels : tout ou rien, et les deux états suivent',
  async (limit) => {
    const { db: cut, calls } = cutAfter(db, 7 + limit);
    const { toTask, state } = await seeded(cut);
    expect(calls()).toBe(7);
    const before = state();
    const [result] = await Promise.allSettled([toTask('a')]);
    const done = limit === 5;
    expect(result.status).toBe(done ? 'fulfilled' : 'rejected');
    db.close();
    opened = [];
    db = await open();
    expect(state()).toEqual(await afterRestart());
    if (done) expect(state().tasks).toHaveLength(2);
    else expect(state()).toEqual(before);
  },
);

test.each(['INSERT ON tasks', 'UPDATE ON captures'])(
  'refusée à %s : rien ne change, puis un nouvel essai passe',
  async (what) => {
    const { toTask, state } = await seeded();
    const before = state();
    await db.exec(`CREATE TRIGGER refus BEFORE ${what} BEGIN SELECT RAISE(ABORT, 'non'); END`);
    await expect(toTask('a')).rejects.toMatchObject({ reason: 'refused' });
    expect(state()).toEqual(before);
    expect(await afterRestart()).toEqual(before);
    await db.exec('DROP TRIGGER refus');
    await toTask('a');
    expect(state().tasks).toHaveLength(2);
    expect(state()).toEqual(await afterRestart());
  },
);

test('deux fois la même, lancées ensemble, ou une capture absente : `missing`, une seule tâche', async () => {
  const { toTask, state } = await seeded();
  const results = await Promise.allSettled([toTask('a'), toTask('a'), toTask('inconnue')]);
  expect(results).toMatchObject([
    { status: 'fulfilled' },
    { status: 'rejected', reason: { reason: 'missing' } },
    { status: 'rejected', reason: { reason: 'missing' } },
  ]);
  expect(state().tasks).toHaveLength(2);
  expect(state()).toEqual(await afterRestart());
});

test('changer en tâche avant toute lecture : les deux états restent vides, puis complets', async () => {
  await seeded();
  const { tasks, captures } = newStores();
  await captures.getState().toTask('a');
  expect(tasks.getState()).toMatchObject({ tasks: [], steps: {}, loaded: false });
  await tasks.getState().load();
  await captures.getState().load();
  expect(tasks.getState().tasks).toHaveLength(2);
  expect(raws(captures.getState().captures)).toEqual(['maman']);
});

test('un abonné des tâches qui lève ne laisse pas la capture dans la liste', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  const { tasks, toTask, state } = await seeded();
  tasks.subscribe(() => {
    throw new Error('abonné');
  });
  await toTask('a');
  expect(state()).toEqual(await afterRestart());
  expect(log).toHaveBeenCalledTimes(1);
  log.mockRestore();
});

test('la tâche supprimée ensuite : la capture, détachée, ne revient pas dans la liste', async () => {
  const { tasks, toTask, state } = await seeded();
  const { id } = await toTask('a');
  await tasks.getState().remove(id);
  expect(raws(state().captures)).toEqual(['maman']);
  expect(state()).toEqual(await afterRestart());
  expect(await inDatabase()).toContainEqual({ ...row('a', 'du pain'), processed: 1 });
});
