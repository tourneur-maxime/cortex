import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Database } from '../db/database';
import { createStorage } from '../db/storage';
import { cutAfter, openMigrated, slow } from '../db/testing/appDatabase';
import type { NodeDatabase } from '../db/testing/nodeDatabase';
import { createTasksStore, type Task, type TaskChanges, type TasksState } from './useTasks';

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

const stepIds = ({ steps }: TasksState) =>
  Object.fromEntries(Object.entries(steps).map(([id, list]) => [id, list.map((step) => step.id)]));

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
  expect(stepIds(store.getState())).toEqual({ t2: ['s2'] });
  expect(await links(witness)).toEqual({
    tasks: ['t2'],
    steps: [{ id: 's2' }],
    captures: [{ ...CAPTURE, task_id: null }, OTHER],
  });
});

test('suppression coupée à n’importe quelle étape : tout ou rien, et l’état suit', async () => {
  const load = 5; // BEGIN, tâches, étapes, chrono, COMMIT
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
    expect(stepIds(store.getState())).toEqual(done ? { t2: ['s2'] } : { t1: ['s1'], t2: ['s2'] });
    connection.close();

    expect(await links(await open(path))).toEqual({
      tasks: done ? ['t2'] : ['t1', 't2'],
      steps: done ? [{ id: 's2' }] : [{ id: 's1' }, { id: 's2' }],
      captures: [{ ...CAPTURE, task_id: done ? null : 't1' }, OTHER],
    });
  }
});

/** Deux tâches. Les étapes de t1 ont deux positions égales et un trou : a, b, c dans l'ordre. */
async function seedSteps(database: NodeDatabase) {
  await database.exec(`
    INSERT INTO tasks (id, title, created_at, updated_at) VALUES
      ('t1', 'Ranger', '${minute(0)}', '${minute(0)}'),
      ('t2', 'Appeler', '${minute(0)}', '${minute(0)}');
    INSERT INTO steps (id, task_id, title, position, created_at) VALUES
      ('a', 't1', 'Trier', 0, '${minute(0)}'),
      ('x', 't2', 'Chercher', 0, '${minute(0)}'),
      ('b', 't1', 'Jeter', 0, '${minute(0)}'),
      ('c', 't1', 'Essuyer', 5, '${minute(0)}');
  `);
}

/** Ce qu'un nouveau lancement lirait, par une autre connexion : le seul état juste. */
async function afterRestart(source: Database = witness) {
  const { tasks, steps } = (await loadedStore(source)).getState();
  return { tasks, steps };
}

/** Chaque écriture d'étape, avec le nombre d'appels à la base, BEGIN et COMMIT compris. */
const STEP_WRITES: [string, number, (state: TasksState) => Promise<unknown>, object][] = [
  ['ajouter', 5, (s) => s.addSteps('t1', ['Un', 'Deux']), { t1: ['a', 'b', 'c', 'id-1', 'id-2'] }],
  ['renommer', 3, (s) => s.renameStep('b', 'Donner'), {}],
  ['cocher', 3, (s) => s.setStepStatus('b', 'done'), {}],
  ['déplacer', 5, (s) => s.moveStep('a', 'down'), { t1: ['b', 'a', 'c'] }],
  ['retirer', 3, (s) => s.removeStep('b'), { t1: ['a', 'c'] }],
];

test('étapes, cycle complet : à chaque action, l’état est ce qu’un nouveau lancement lirait', async () => {
  const store = await loadedStore();
  const { create, addSteps, renameStep, setStepStatus, moveStep, removeStep } = store.getState();
  const check = async (titles: string[]) => {
    const { tasks, steps } = store.getState();
    expect({ tasks, steps }).toEqual(await afterRestart());
    expect(steps['id-1']?.map((step) => step.title)).toEqual(titles);
  };
  await create({ title: 'Ranger' });
  await check([]);
  const added = await addSteps('id-1', ['Trier', 'Jeter', 'Jeter']);
  expect(added.map(({ id, position, created_at }) => [id, position, created_at])).toEqual([
    ['id-2', 0, minute(1)],
    ['id-3', 1, minute(1)],
    ['id-4', 2, minute(1)],
  ]);
  await check(['Trier', 'Jeter', 'Jeter']);
  expect(await addSteps('id-1', [])).toEqual([]);

  expect(await renameStep('id-4', 'Essuyer')).toEqual({ ...added[2], title: 'Essuyer' });
  await check(['Trier', 'Jeter', 'Essuyer']);
  const done = { ...added[1], status: 'done' };
  expect(await setStepStatus('id-3', 'done')).toEqual(done);
  expect(await setStepStatus('id-3', 'done')).toEqual(done);
  await check(['Trier', 'Jeter', 'Essuyer']);
  expect(await moveStep('id-4', 'up')).toEqual(store.getState().steps['id-1']);
  await check(['Trier', 'Essuyer', 'Jeter']);
  expect(await setStepStatus('id-3', 'open')).toMatchObject({ status: 'open', position: 2 });

  await removeStep('id-4');
  await addSteps('id-1', ['Aérer']);
  await check(['Trier', 'Jeter', 'Aérer']);
  for (const id of ['id-2', 'id-3', 'id-5']) await removeStep(id);
  await check([]);
});

test.each(STEP_WRITES)('%s une étape ne touche ni l’autre tâche, ni les tâches', async (...row) => {
  const [, , write, changed] = row;
  await seedSteps(db);
  const store = await loadedStore();
  const before = store.getState();
  await write(before);
  const { tasks, steps } = store.getState();
  expect(stepIds(store.getState())).toEqual({ t1: ['a', 'b', 'c'], t2: ['x'], ...changed });
  expect(tasks).toBe(before.tasks);
  expect(steps.t2).toBe(before.steps.t2);
  expect(steps.t1).not.toEqual(before.steps.t1);
  expect({ tasks, steps }).toEqual(await afterRestart());
});

test.each(STEP_WRITES)(
  '%s, coupé à chaque appel : tout ou rien, et l’état suit',
  async (...row) => {
    const [, length, write] = row;
    const load = 5; // BEGIN, tâches, étapes, chrono, COMMIT
    for (let limit = load; limit <= load + length; limit++) {
      const path = join(directory, `cut-${limit}.db`);
      const connection = await openMigrated(path);
      await seedSteps(connection);
      const before = await afterRestart(connection);
      const { db: cut, calls } = cutAfter(connection, limit);
      const store = await loadedStore(cut);
      expect(calls()).toBe(load);

      const [result] = await Promise.allSettled([write(store.getState())]);
      const done = limit === load + length;
      expect(result.status).toBe(done ? 'fulfilled' : 'rejected');
      if (done) expect(calls()).toBe(limit);
      const { tasks, steps } = store.getState();
      connection.close();

      expect({ tasks, steps }).toEqual(await afterRestart(await open(path)));
      if (done) expect(steps).not.toEqual(before.steps);
      else expect({ tasks, steps }).toEqual(before);
    }
  },
);

test.each(STEP_WRITES)(
  '%s, refusé par la base : rien ne change, puis un nouvel essai passe',
  async (...row) => {
    const [, , write] = row;
    await seedSteps(db);
    const store = await loadedStore();
    const before = store.getState();
    // Refuse au dernier moment : la deuxième étape ajoutée, la dernière étape renumérotée.
    await db.exec(`
    CREATE TRIGGER i BEFORE INSERT ON steps WHEN NEW.title = 'Deux' BEGIN SELECT RAISE(ABORT, 'non'); END;
    CREATE TRIGGER u BEFORE UPDATE ON steps WHEN NEW.id = 'c' OR NEW.position = OLD.position
      BEGIN SELECT RAISE(ABORT, 'non'); END;
    CREATE TRIGGER d BEFORE DELETE ON steps BEGIN SELECT RAISE(ABORT, 'non'); END;
  `);
    await expect(write(before)).rejects.toMatchObject({ name: 'StorageError', reason: 'refused' });
    expect(store.getState()).toBe(before);
    expect(await afterRestart()).toEqual({ tasks: before.tasks, steps: before.steps });

    await db.exec('DROP TRIGGER i; DROP TRIGGER u; DROP TRIGGER d');
    await write(before);
    const { tasks, steps } = store.getState();
    expect(steps).not.toEqual(before.steps);
    expect({ tasks, steps }).toEqual(await afterRestart());
  },
);

test.each(STEP_WRITES)(
  '%s, base muette : l’état attend, la suite aussi, puis tout s’applique',
  async (...row) => {
    const [, , write] = row;
    await seedSteps(db);
    let answer = () => {};
    let silent = false;
    const silence = new Promise<void>((resolve) => (answer = resolve));
    const log: string[] = [];
    const store = await loadedStore({
      exec: async (sql) => {
        if (silent && sql === 'COMMIT') await silence;
        log.push(sql);
        return db.exec(sql);
      },
      getAll: (sql, params) => db.getAll(sql, params),
    });
    const before = store.getState();
    silent = true;
    log.length = 0;
    const writes = Promise.all([write(before), before.renameStep('x', 'Ensuite')]);
    for (let turn = 0; turn < 20; turn++) await new Promise((resolve) => setImmediate(resolve));
    expect(log).toEqual(['BEGIN IMMEDIATE']);
    expect(store.getState()).toBe(before);

    answer();
    await writes;
    const { tasks, steps } = store.getState();
    expect(steps.t1).not.toEqual(before.steps.t1);
    expect(steps.t2).toMatchObject([{ title: 'Ensuite' }]);
    expect({ tasks, steps }).toEqual(await afterRestart());
  },
);

test.each(STEP_WRITES)(
  '%s, base qui ne s’ouvre pas : `unavailable`, rien ne change, puis un nouvel essai passe',
  async (...row) => {
    const [, , write] = row;
    await seedSteps(db);
    const open = jest.fn(async () => db);
    let ids = 0;
    const store = createTasksStore({
      storage: createStorage(open),
      now: () => new Date(minute(0)),
      newId: () => `id-${++ids}`,
    });
    await store.getState().load();
    const before = store.getState();
    const cause = new Error('dossier inaccessible');
    open.mockRejectedValueOnce(cause);
    await expect(write(before)).rejects.toMatchObject({ reason: 'unavailable', cause });
    expect(store.getState()).toBe(before);
    expect(await afterRestart()).toEqual({ tasks: before.tasks, steps: before.steps });

    await write(before);
    const { tasks, steps } = store.getState();
    expect(steps).not.toEqual(before.steps);
    expect({ tasks, steps }).toEqual(await afterRestart());
  },
);

test('titre où rien ne se voit : aucune ligne écrite, sans erreur, l’ancien titre reste', async () => {
  await seedSteps(db);
  const store = await loadedStore();
  const { tasks, steps, addSteps, renameStep } = store.getState();
  const written = () => db.getAll('SELECT total_changes() AS count');
  const count = await written();
  for (const blank of ['', ' \t\n ', '\u200b']) {
    expect(await addSteps('t1', [blank, blank])).toEqual([]);
    expect(await renameStep('a', blank)).toEqual(steps.t1?.[0]);
  }
  expect(await written()).toEqual(count);
  expect(store.getState()).toMatchObject({ tasks, steps });
  expect(await afterRestart()).toEqual({ tasks, steps });
});

test('étape ou tâche absente : `missing`, aucune ligne écrite, l’état reste', async () => {
  await seedSteps(db);
  const store = await loadedStore();
  const before = store.getState();
  const written = () => db.getAll('SELECT total_changes() AS count');
  const count = await written();
  for (const write of [
    () => before.addSteps('autre', ['Un']),
    () => before.addSteps('autre', []),
    () => before.renameStep('autre', 'X'),
    () => before.renameStep('autre', ' '),
    () => before.setStepStatus('autre', 'done'),
    () => before.moveStep('autre', 'up'),
    () => before.removeStep('autre'),
  ]) {
    await expect(write()).rejects.toMatchObject({ name: 'StorageError', reason: 'missing' });
    expect(store.getState()).toBe(before);
  }
  expect(await written()).toEqual(count);
  expect(await afterRestart()).toEqual({ tasks: before.tasks, steps: before.steps });
});

test('valeur ou identifiant refusé par le schéma : `refused`, aucune étape écrite', async () => {
  await seedSteps(db);
  const store = createTasksStore({
    storage: createStorage(async () => db),
    now: () => new Date(minute(0)),
    newId: () => 'id-1',
  });
  await store.getState().load();
  const before = store.getState();
  for (const write of [
    () => before.addSteps('t1', ['Un', 'Deux']),
    () => before.setStepStatus('a', 'dropped' as never),
  ]) {
    await expect(write()).rejects.toMatchObject({ reason: 'refused' });
    expect(store.getState()).toBe(before);
  }
  expect(await afterRestart()).toEqual({ tasks: before.tasks, steps: before.steps });
});

test('déplacer suit l’ordre de la base, pas la liste affichée', async () => {
  await seedSteps(db);
  const store = await loadedStore();
  // À l'écran : a, b, c. En base : c, b, a.
  await db.exec(`UPDATE steps SET position = -1 WHERE id = 'c';
    UPDATE steps SET position = 9 WHERE id = 'a'`);
  await store.getState().moveStep('a', 'up');
  expect(store.getState().steps.t1).toMatchObject([
    { id: 'c', position: 0 },
    { id: 'a', position: 1 },
    { id: 'b', position: 2 },
  ]);
  expect(store.getState().steps).toEqual((await afterRestart()).steps);
});

test('actions sur les étapes lancées sans attendre : toutes, dans l’ordre', async () => {
  await seedSteps(db);
  const store = await loadedStore(slow(db).db);
  const s = store.getState();
  const results = await Promise.allSettled([
    s.moveStep('a', 'down'),
    s.moveStep('a', 'down'),
    s.addSteps('t1', ['Un']),
    s.removeStep('b'),
    s.renameStep('b', 'Trop tard'),
    s.load(),
    s.moveStep('id-1', 'up'),
    s.remove('t2'),
    s.addSteps('t2', ['Trop tard']),
    s.setStepStatus('x', 'done'),
  ]);
  const missing = results.flatMap((result, index) =>
    result.status === 'rejected' ? [[index, result.reason.reason]] : [],
  );
  expect(missing).toEqual([
    [4, 'missing'],
    [8, 'missing'],
    [9, 'missing'],
  ]);
  expect(stepIds(store.getState())).toEqual({ t1: ['c', 'id-1', 'a'] });
  const { tasks, steps } = store.getState();
  expect({ tasks, steps }).toEqual(await afterRestart());
});

test('tâches, étapes et chrono sont lus dans la même transaction, et arrivent ensemble', async () => {
  await seedSteps(db);
  const { db: slowDb, log } = slow(db);
  const store = newStore(slowDb);
  const seen: unknown[] = [];
  store.subscribe((state) => seen.push([state.loaded, state.tasks.length, stepIds(state)]));
  await store.getState().load();
  expect(log).toEqual(['BEGIN', 'SELECT', 'SELECT', 'SELECT', 'COMMIT']);
  expect(seen).toEqual([[true, 2, { t1: ['a', 'b', 'c'], t2: ['x'] }]]);
});

test('écrire des étapes avant le chargement : en base, l’état reste vide, puis complet', async () => {
  await seedSteps(db);
  const store = newStore();
  const before = store.getState();
  await before.addSteps('t2', ['Un']);
  await before.moveStep('a', 'down');
  await before.removeStep('c');
  expect(store.getState()).toBe(before);
  expect(before).toMatchObject({ tasks: [], steps: {}, loaded: false });
  await before.load();
  expect(stepIds(store.getState())).toEqual({ t1: ['b', 'a'], t2: ['x', 'id-1'] });
});
