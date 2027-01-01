import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Database } from '../db/database';
import { createStorage } from '../db/storage';
import { cutAfter, openMigrated, slow } from '../db/testing/appDatabase';
import type { NodeDatabase } from '../db/testing/nodeDatabase';
import { createTasksStore, type Task, type TasksState } from './useTasks';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));

const START = Date.UTC(2027, 0, 4, 8);
const MINUTE = 60_000;
/** L'heure du téléphone : elle ne bouge que si un test la change. */
let clock: number;

let directory: string;
let file: string;
let connections: Set<NodeDatabase>;
let db: NodeDatabase;

async function open(path = file) {
  const connection = await openMigrated(path);
  connections.add(connection);
  return connection;
}

function close(connection: NodeDatabase) {
  connections.delete(connection);
  connection.close();
}

beforeEach(async () => {
  directory = mkdtempSync(join(tmpdir(), 'cortex-timer-'));
  file = join(directory, 'cortex.db');
  connections = new Set();
  clock = START;
  db = await open();
});

afterEach(() => {
  for (const connection of connections) connection.close();
  rmSync(directory, { recursive: true, force: true });
});

function newStore(source: Database = db) {
  return createTasksStore({
    storage: createStorage(async () => source),
    now: () => new Date(clock),
    newId: () => 'nouvelle',
  });
}

async function loadedStore(source?: Database) {
  const store = newStore(source);
  await store.getState().load();
  return store;
}

/** t1 a son chrono lancé depuis `START`. t2 a déjà 10 minutes. */
async function seed(database: NodeDatabase = db) {
  const now = new Date(START).toISOString();
  await database.exec(`
    INSERT INTO tasks (id, title, actual_min, created_at, updated_at) VALUES
      ('t1', 'Ranger', NULL, '${now}', '${now}'), ('t2', 'Appeler', 10, '${now}', '${now}');
    INSERT INTO timer VALUES (1, 't1', '${now}');
  `);
}

const shown = ({ tasks, timer }: TasksState) => ({ tasks, timer });

/** Ce qu'un nouveau lancement lirait, par une autre connexion : le seul état juste. */
async function afterRestart(path = file) {
  const connection = await open(path);
  const state = shown((await loadedStore(connection)).getState());
  close(connection);
  return state;
}

const times = ({ tasks }: Pick<TasksState, 'tasks'>) =>
  Object.fromEntries(tasks.map((task) => [task.id, task.actual_min]));

/** Cinq minutes après le départ. Appels à la base, BEGIN et COMMIT compris ; chrono ; durées. */
type Write = [
  name: string,
  calls: number,
  write: (state: TasksState) => Promise<unknown>,
  running: string | null,
  actual: Record<string, number | null>,
];
const WRITES: Write[] = [
  ['arrêter', 7, (s) => s.stopTimer('t1'), null, { t1: 5, t2: 10 }],
  ['en lancer un autre', 9, (s) => s.startTimer('t2'), 't2', { t1: 5, t2: 10 }],
  ['tâche faite', 9, (s) => s.setStatus('t1', 'done'), null, { t1: 5, t2: 10 }],
  ['tâche laissée', 9, (s) => s.setStatus('t1', 'dropped'), null, { t1: 5, t2: 10 }],
  ['supprimer', 4, (s) => s.remove('t1'), null, { t2: 10 }],
  ['durée prévue', 4, (s) => s.setEstimate('t1', 20), 't1', { t1: null, t2: 10 }],
];

test.each(WRITES)('%s : l’état est ce qu’un nouveau lancement lirait', async (...row) => {
  const [, , write, running, actual] = row;
  await seed();
  const store = await loadedStore();
  expect(shown(store.getState())).toEqual(await afterRestart());
  const other = store.getState().tasks[1];
  clock += 5 * MINUTE;
  await write(store.getState());
  const state = store.getState();
  expect(state.timer?.task_id ?? null).toBe(running);
  expect(times(state)).toEqual(actual);
  expect(state.tasks.at(-1)).toBe(other);
  expect(shown(state)).toEqual(await afterRestart());
});

test.each(WRITES)('%s, coupé à chaque appel : tout ou rien', async (...row) => {
  const [, length, write] = row;
  const load = 5; // BEGIN, tâches, étapes, chrono, COMMIT
  for (let limit = load; limit <= load + length; limit++) {
    clock = START;
    const path = join(directory, `cut-${limit}.db`);
    const connection = await open(path);
    await seed(connection);
    const { db: cut, calls } = cutAfter(connection, limit);
    const store = await loadedStore(cut);
    const before = store.getState();
    clock += 5 * MINUTE;
    const [result] = await Promise.allSettled([write(before)]);
    const done = limit === load + length;
    expect(result.status).toBe(done ? 'fulfilled' : 'rejected');
    if (done) expect(calls()).toBe(limit);
    else expect(store.getState()).toBe(before);
    close(connection);
    expect(shown(store.getState())).toEqual(await afterRestart(path));
  }
});

test.each(WRITES)(
  '%s, refusé au dernier moment : rien ne change, puis ça passe',
  async (...row) => {
    const [, , write, running, actual] = row;
    await seed();
    let refusals = 0;
    const store = await loadedStore({
      ...db,
      exec: async (sql) => {
        if (sql === 'COMMIT' && refusals-- > 0) throw new Error('disk I/O error');
        await db.exec(sql);
      },
    });
    const before = store.getState();
    clock += 5 * MINUTE;
    refusals = 1;
    await expect(write(before)).rejects.toMatchObject({ reason: 'refused' });
    expect(store.getState()).toBe(before);
    expect(shown(before)).toEqual(await afterRestart());

    await write(before);
    expect(store.getState().timer?.task_id ?? null).toBe(running);
    expect(times(store.getState())).toEqual(actual);
    expect(shown(store.getState())).toEqual(await afterRestart());
  },
);

test('base qui ne s’ouvre pas : `unavailable`, le chrono tourne encore, puis ça passe', async () => {
  await seed();
  const openOnce = jest.fn(async () => db);
  const store = createTasksStore({
    storage: createStorage(openOnce),
    now: () => new Date(clock),
    newId: () => 'nouvelle',
  });
  await store.getState().load();
  const before = store.getState();
  openOnce.mockRejectedValueOnce(new Error('dossier inaccessible'));
  clock += MINUTE;
  await expect(before.stopTimer('t1')).rejects.toMatchObject({ reason: 'unavailable' });
  expect(store.getState()).toBe(before);
  await before.stopTimer('t1');
  expect(times(store.getState())).toEqual({ t1: 1, t2: 10 });
});

test('base muette : l’attente ne compte pas, l’heure est celle de l’appui', async () => {
  await seed();
  let answer = () => {};
  const silence = new Promise<void>((resolve) => (answer = resolve));
  let silent = false;
  const store = await loadedStore({
    ...db,
    exec: async (sql) => {
      if (silent) await silence;
      await db.exec(sql);
    },
  });
  const before = store.getState();
  silent = true;
  clock += 5 * MINUTE;
  const writes = [before.startTimer('t2')];
  clock += 2 * MINUTE;
  writes.push(before.stopTimer('t2'));
  clock += MINUTE;
  writes.push(before.startTimer('t1'));
  clock += 3 * MINUTE;
  const done = before.setStatus('t1', 'done');
  clock += 600 * MINUTE;
  for (let turn = 0; turn < 20; turn++) await new Promise((resolve) => setImmediate(resolve));
  expect(store.getState()).toBe(before);

  answer();
  await Promise.all(writes);
  expect((await done).done_at).toBe(new Date(START + 11 * MINUTE).toISOString());
  expect(times(store.getState())).toEqual({ t1: 8, t2: 12 });
  expect(store.getState().timer).toBeNull();
  expect(shown(store.getState())).toEqual(await afterRestart());
});

test('deux lancements dans le même instant : un seul chrono, le dernier demandé', async () => {
  await seed();
  const store = await loadedStore(slow(db).db);
  const { startTimer } = store.getState();
  await Promise.all([startTimer('t2'), startTimer('t1'), startTimer('t2')]);
  const now = new Date(START).toISOString();
  expect(store.getState().timer).toEqual({ task_id: 't2', started_at: now });
  expect(times(store.getState())).toEqual({ t1: null, t2: 10 });
  expect(shown(store.getState())).toEqual(await afterRestart());
});

test('app arrêtée trois jours : le chrono est encore là, et tout compte', async () => {
  await seed();
  clock += 3 * 1440 * MINUTE;
  const store = await loadedStore();
  expect(store.getState()).toMatchObject({ timer: { task_id: 't1' }, lastStop: null });
  await store.getState().stopTimer('t1');
  expect(times(store.getState())).toEqual({ t1: 4320, t2: 10 });
});

test('le dernier arrêt se retient, puis s’oublie une fois non compté ou la tâche supprimée', async () => {
  await seed();
  const store = await loadedStore();
  const { startTimer, stopTimer, discardTimer, setStatus, remove, setEstimate } = store.getState();
  const last = () => store.getState().lastStop;
  clock += MINUTE;
  await startTimer('t2');
  const first = last()!;
  expect(first).toEqual({ taskId: 't1', minutes: 1, clockBack: false, before: null, after: 1 });

  // Une autre écriture ne l'efface pas, et le temps peut ne pas compter même si un autre chrono tourne.
  await setEstimate('t1', 20);
  await setStatus('t1', 'open');
  expect(last()).toBe(first);
  expect(await discardTimer(first)).toMatchObject({ actual_min: null, estimated_min: 20 });
  expect(last()).toBeNull();
  expect(store.getState().timer).toMatchObject({ task_id: 't2' });
  expect(shown(store.getState())).toEqual(await afterRestart());

  clock -= 60 * MINUTE;
  await setStatus('t2', 'done');
  const second = last()!;
  expect(second).toEqual({ taskId: 't2', minutes: 0, clockBack: true, before: 10, after: 10 });
  // Un arrêt plus ancien n'efface pas le dernier.
  await discardTimer(first);
  expect(last()).toBe(second);
  await remove('t1');
  expect(last()).toBe(second);
  await remove('t2');
  expect(last()).toBeNull();
  await expect(stopTimer('t2')).rejects.toMatchObject({ reason: 'missing' });
});

test('durée prévue hors bornes : `refused`, l’état et la base restent ; aux bornes, elle passe', async () => {
  await seed();
  const store = await loadedStore();
  for (const accepted of [1, 1440]) {
    const task = await store.getState().setEstimate('t1', accepted);
    expect(task.estimated_min).toBe(accepted);
    const before = store.getState();
    expect(before.tasks[0]).toEqual(task);
    for (const minutes of [0, 1441, 20.5])
      await expect(before.setEstimate('t1', minutes)).rejects.toMatchObject({
        name: 'StorageError',
        reason: 'refused',
      });
    expect(store.getState()).toBe(before);
    expect(shown(before)).toEqual(await afterRestart());
  }
});

test('supprimer une autre tâche laisse le chrono', async () => {
  await seed();
  const store = await loadedStore();
  const { timer } = store.getState();
  await store.getState().remove('t2');
  expect(store.getState().timer).toBe(timer);
  expect(shown(store.getState())).toEqual(await afterRestart());
});

test('écrire avant le chargement : en base, l’état reste vide, puis complet', async () => {
  await seed();
  const store = newStore();
  const before = store.getState();
  clock += MINUTE;
  await before.startTimer('t2');
  await before.setEstimate('t2', 15);
  expect(store.getState()).toBe(before);
  expect(before).toMatchObject({ tasks: [], timer: null, lastStop: null, loaded: false });
  await before.load();
  expect(store.getState()).toMatchObject({
    timer: { task_id: 't2' },
    tasks: [{ actual_min: 1 }, { estimated_min: 15 }],
  });
});

/** Générateur déterministe (mulberry32) : même graine, même suite. */
function random(seedValue: number) {
  let a = seedValue;
  return (below: number) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % below;
  };
}

interface Model {
  tasks: Record<string, { status: Task['status']; ms: number | null }>;
  running: { id: string; since: number } | null;
  last: { id: string; before: number | null; after: number | null } | null;
}

/** Ce que l'action doit donner, calculé à part, en millisecondes entières. Rend faux si rien ne change. */
function play(model: Model, action: string, id: string, status: Task['status']): boolean {
  const task = model.tasks[id];
  const halt = () => {
    const { id: stopped, since } = model.running!;
    const target = model.tasks[stopped]!;
    const before = target.ms;
    if (clock > since) target.ms = (before ?? 0) + clock - since;
    model.last = { id: stopped, before, after: target.ms };
    model.running = null;
  };
  if (action === 'load') return true;
  if (action === 'remove') {
    delete model.tasks[id];
    if (model.running?.id === id) model.running = null;
    if (model.last?.id === id) model.last = null;
    return true;
  }
  if (action === 'discard') {
    const { last } = model;
    if (last && model.tasks[last.id]!.ms === last.after) model.tasks[last.id]!.ms = last.before;
    model.last = null;
    return true;
  }
  if (!task) return false;
  if (action === 'start') {
    if (task.status !== 'open') return false;
    if (model.running?.id === id) return true;
    if (model.running) halt();
    model.running = { id, since: clock };
  } else if (action === 'stop') {
    if (model.running?.id !== id) return false;
    halt();
  } else {
    if (status !== 'open' && model.running?.id === id) halt();
    task.status = status;
  }
  return true;
}

// Chaque action peut être refusée à un appel au hasard, ou l'app tuée : la durée et le chrono ne divergent pas.
test.each([1, 2, 3, 4, 5, 6])('suite au hasard avec pannes, graine %i', async (seedValue) => {
  const pick = random(seedValue);
  await seed();
  let model: Model = {
    tasks: { t1: { status: 'open', ms: null }, t2: { status: 'open', ms: 10 * MINUTE } },
    running: { id: 't1', since: START },
    last: null,
  };
  const counts = { done: 0, rejected: 0, killed: 0 };
  let connection = db;
  let failAt = Infinity;
  let killed = false;
  let calls = 0;
  const guard = () => {
    const call = calls++;
    if (call === failAt || (killed && call > failAt)) throw new Error('panne');
  };
  const source: Database = {
    exec: async (sql) => {
      // App vivante, ROLLBACK répond : sinon la connexion reste bloquée (`storage.test.ts`).
      if (sql !== 'ROLLBACK' || killed) guard();
      await connection.exec(sql);
    },
    getAll: async (sql, params) => (guard(), connection.getAll(sql, params)),
  };
  let store = await loadedStore(source);

  for (let turn = 0; turn < 150; turn++) {
    // Le plus souvent quelques secondes ou minutes, parfois des jours, parfois un recul.
    clock += [pick(50_000), pick(40 * MINUTE), pick(4 * 1440 * MINUTE), -pick(90 * MINUTE)][
      [0, 0, 1, 1, 1, 2, 3][pick(7)]!
    ]!;
    const actions = ['start', 'start', 'start', 'stop', 'stop', 'discard', 'status', 'load'];
    // Une suppression de temps en temps, puis la tâche revient, pour que la suite garde de quoi faire.
    const action = pick(25) === 0 ? 'remove' : actions[pick(actions.length)]!;
    const id = ['t1', 't2', 't3'][pick(3)]!;
    const status = (['open', 'open', 'done', 'dropped'] as const)[pick(4)]!;
    const state = store.getState();
    const next = structuredClone(model);
    const accepted = play(next, action, id, status);

    calls = 0;
    failAt = pick(3) === 0 ? pick(10) : Infinity;
    killed = failAt < Infinity && pick(2) === 0;
    const write = {
      start: () => state.startTimer(id),
      stop: () => state.stopTimer(id),
      discard: async () => state.lastStop && state.discardTimer(state.lastStop),
      status: () => state.setStatus(id, status),
      remove: () => state.remove(id),
      load: () => state.load(),
    }[action as 'start']!;
    const [result] = await Promise.allSettled([write()]);
    const broken = calls > failAt;
    expect(result.status).toBe(accepted && !broken ? 'fulfilled' : 'rejected');
    counts[result.status === 'fulfilled' ? 'done' : 'rejected']++;
    if (result.status === 'fulfilled') model = next;
    else expect(store.getState()).toBe(state);
    failAt = Infinity;

    if (killed) {
      counts.killed++;
      if (connection === db) connections.delete(db);
      close(connection);
      connection = await open();
      store = await loadedStore(source);
      model.last = null;
    }
    const now = store.getState();
    expect(shown(now)).toEqual(await afterRestart());
    expect(Object.keys(times(now)).sort()).toEqual(Object.keys(model.tasks).sort());
    for (const task of now.tasks) {
      const expected = model.tasks[task.id]!;
      expect(task.status).toBe(expected.status);
      if (expected.ms === null) expect(task.actual_min).toBeNull();
      else expect(task.actual_min).toBeCloseTo(expected.ms / MINUTE, 6);
    }
    expect(now.timer).toEqual(
      model.running && {
        task_id: model.running.id,
        started_at: new Date(model.running.since).toISOString(),
      },
    );
    expect(now.lastStop?.taskId).toBe(model.last?.id);

    for (const back of ['t1', 't2', 't3'])
      if (!model.tasks[back] && pick(4) === 0) {
        await connection.getAll(
          'INSERT INTO tasks (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)',
          [back, back, new Date(clock).toISOString(), new Date(clock).toISOString()],
        );
        model.tasks[back] = { status: 'open', ms: null };
        await store.getState().load();
      }
  }
  // La suite a bien tout traversé : des réussites, des refus et des arrêts de l'app.
  expect(Math.min(counts.done, counts.rejected, counts.killed)).toBeGreaterThan(5);
});
