import { openMigrated } from '../testing/appDatabase';
import type { NodeDatabase } from '../testing/nodeDatabase';
import { getTask, insertTask, listTasks, setEstimate, setTaskStatus } from './tasks';
import { discardStop, getTimer, setStatusAndTimer, startTimer, stopTimer } from './timer';

/** Le 4 janvier 2027 à 8 h UTC, plus tant de minutes. */
const at = (minutes: number) => new Date(Date.UTC(2027, 0, 4, 8) + minutes * 60_000).toISOString();

let db: NodeDatabase;

beforeEach(async () => {
  db = await openMigrated();
  await insertTask(db, { title: 'Ranger' }, 't1', at(0));
  await insertTask(db, { title: 'Appeler', actual_min: 10 }, 't2', at(0));
});

afterEach(() => db.close());

const written = async () =>
  (await db.getAll<{ count: number }>('SELECT total_changes() AS count'))[0]?.count;

test('lancer puis arrêter : le temps s’ajoute à la durée, et rien d’autre ne change', async () => {
  const before = await listTasks(db);
  expect(await getTimer(db)).toBeNull();
  expect(await startTimer(db, 't2', at(5))).toEqual({
    timer: { task_id: 't2', started_at: at(5) },
    tasks: [],
    stop: null,
  });
  expect(await getTimer(db)).toEqual({ task_id: 't2', started_at: at(5) });
  expect(await listTasks(db)).toEqual(before);

  const counted = { ...before[1], actual_min: 32.5, updated_at: at(27.5) };
  expect(await stopTimer(db, 't2', at(27.5))).toEqual({
    timer: null,
    tasks: [counted],
    stop: { taskId: 't2', minutes: 22.5, clockBack: false, before: 10, after: 32.5 },
  });
  expect(await getTimer(db)).toBeNull();
  expect(await listTasks(db)).toEqual([before[0], counted]);
});

test('des séances de vingt secondes s’additionnent au lieu de se perdre', async () => {
  for (let turn = 0; turn < 3; turn++) {
    await startTimer(db, 't1', at(turn));
    await stopTimer(db, 't1', at(turn + 1 / 3));
  }
  expect((await getTask(db, 't1')).actual_min).toBeCloseTo(1, 9);
});

test('lancer un autre chrono arrête le premier et compte son temps', async () => {
  await startTimer(db, 't1', at(0));
  const first = { ...(await getTask(db, 't1')), actual_min: 7, updated_at: at(7) };
  expect(await startTimer(db, 't2', at(7))).toEqual({
    timer: { task_id: 't2', started_at: at(7) },
    tasks: [first],
    stop: { taskId: 't1', minutes: 7, clockBack: false, before: null, after: 7 },
  });
  expect(await getTimer(db)).toEqual({ task_id: 't2', started_at: at(7) });
  expect(await getTask(db, 't1')).toEqual(first);
  expect((await getTask(db, 't2')).actual_min).toBe(10);
});

test('relancer la même tâche garde le premier départ, sans rien écrire', async () => {
  await startTimer(db, 't1', at(0));
  const count = await written();
  expect(await startTimer(db, 't1', at(9))).toEqual({
    timer: { task_id: 't1', started_at: at(0) },
    tasks: [],
    stop: null,
  });
  expect(await written()).toBe(count);
});

test.each([
  ['reculée', -30, 0, true],
  ['au même instant', 0, 0, false],
  ['avancée de trois jours, comptée telle quelle', 4320, 4320, false],
])('horloge %s', async (_name, minutes, counted, clockBack) => {
  for (const [id, before] of [
    ['t1', null],
    ['t2', 10],
  ] as const) {
    await startTimer(db, id, at(0));
    const task = await getTask(db, id);
    const after = counted ? (before ?? 0) + counted : before;
    const { stop } = await stopTimer(db, id, at(minutes));
    expect(stop).toEqual({ taskId: id, minutes: counted, clockBack, before, after });
    expect(await getTimer(db)).toBeNull();
    // Rien à compter : la tâche n'est pas touchée, pas même sa date de modification.
    expect(await getTask(db, id)).toEqual(
      counted ? { ...task, actual_min: after, updated_at: at(minutes) } : task,
    );
  }
});

test('heure de départ illisible : le chrono s’arrête, la durée reste', async () => {
  await db.exec("INSERT INTO timer VALUES (1, 't2', 'hier')");
  const { stop } = await stopTimer(db, 't2', at(5));
  expect(stop).toMatchObject({ minutes: 0, before: 10, after: 10 });
  expect(await getTimer(db)).toBeNull();
  expect((await getTask(db, 't2')).actual_min).toBe(10);
});

test('tâche absente, chrono d’une autre ou déjà arrêté : `missing`, rien n’est écrit', async () => {
  await startTimer(db, 't1', at(0));
  const count = await written();
  const gone = { taskId: 'absente', minutes: 1, clockBack: false, before: null, after: 1 };
  for (const write of [
    () => startTimer(db, 'absente', at(1)),
    () => stopTimer(db, 'absente', at(1)),
    () => stopTimer(db, 't2', at(1)),
    () => discardStop(db, gone, at(1)),
    () => setStatusAndTimer(db, 'absente', 'done', at(1)),
    () => setEstimate(db, 'absente', 5, at(1)),
  ])
    await expect(write()).rejects.toMatchObject({ name: 'StorageError', reason: 'missing' });
  expect(await written()).toBe(count);
  expect(await getTimer(db)).toEqual({ task_id: 't1', started_at: at(0) });

  await stopTimer(db, 't1', at(1));
  await expect(stopTimer(db, 't1', at(2))).rejects.toMatchObject({ reason: 'missing' });
});

test('lancer une tâche qui n’est plus ouverte : `refused`, l’autre chrono continue', async () => {
  await startTimer(db, 't1', at(0));
  for (const status of ['done', 'dropped'] as const) {
    await setTaskStatus(db, 't2', status, at(1));
    const count = await written();
    await expect(startTimer(db, 't2', at(2))).rejects.toMatchObject({ reason: 'refused' });
    expect(await written()).toBe(count);
  }
  expect(await getTimer(db)).toEqual({ task_id: 't1', started_at: at(0) });
});

test.each(['done', 'dropped'] as const)(
  'passer à « %s » arrête le chrono et compte',
  async (to) => {
    await startTimer(db, 't2', at(0));
    const { timer, tasks, stop } = await setStatusAndTimer(db, 't2', to, at(5));
    expect(timer).toBeNull();
    expect(stop).toEqual({ taskId: 't2', minutes: 5, clockBack: false, before: 10, after: 15 });
    expect(tasks).toEqual([await getTask(db, 't2')]);
    expect(tasks[0]).toMatchObject({ status: to, actual_min: 15, updated_at: at(5) });
    expect(await getTimer(db)).toBeNull();
  },
);

test('changer le statut d’une autre tâche, ou rouvrir, laisse le chrono', async () => {
  const timer = { task_id: 't1', started_at: at(0) };
  await startTimer(db, 't1', at(0));
  for (const [id, status] of [
    ['t2', 'done'],
    ['t2', 'open'],
    ['t1', 'open'],
  ] as const) {
    expect(await setStatusAndTimer(db, id, status, at(5))).toEqual({
      timer,
      tasks: [await getTask(db, id)],
      stop: null,
    });
    expect(await getTimer(db)).toEqual(timer);
  }
});

test('ne pas compter : la durée d’avant revient, vide comprise, une seule fois', async () => {
  for (const [id, before] of [
    ['t1', null],
    ['t2', 10],
  ] as const) {
    await startTimer(db, id, at(0));
    // Un tiers : une soustraction ne retomberait pas juste.
    const { stop } = await stopTimer(db, id, at(1 / 3));
    const task = await discardStop(db, stop!, at(2));
    expect(task).toMatchObject({ actual_min: before, updated_at: at(2) });
    expect(task).toEqual(await getTask(db, id));
    const count = await written();
    expect(await discardStop(db, stop!, at(3))).toEqual(task);
    expect(await written()).toBe(count);
  }
});

test('ne pas compter un arrêt dépassé par un autre, ou nul : rien n’est écrit', async () => {
  await startTimer(db, 't1', at(0));
  const { stop: first } = await stopTimer(db, 't1', at(5));
  await startTimer(db, 't1', at(6));
  const { stop: second } = await stopTimer(db, 't1', at(8));
  await startTimer(db, 't1', at(9));
  const { stop: empty } = await stopTimer(db, 't1', at(9));
  const count = await written();
  for (const stop of [first, empty])
    expect(await discardStop(db, stop!, at(10))).toMatchObject({ actual_min: 7 });
  expect(await written()).toBe(count);
  expect(await discardStop(db, second!, at(10))).toMatchObject({ actual_min: 5 });
});

test('durée prévue : fixée, effacée, refusée hors bornes, sans toucher au reste', async () => {
  const task = await getTask(db, 't2');
  for (const [minute, value] of [1, 1440, null, 25].entries()) {
    const expected = { ...task, estimated_min: value, updated_at: at(minute) };
    expect(await setEstimate(db, 't2', value, at(minute))).toEqual(expected);
    expect(await getTask(db, 't2')).toEqual(expected);
  }
  const count = await written();
  for (const value of [0, -5, 2.5, 1441, NaN, Infinity])
    await expect(setEstimate(db, 't2', value, at(9))).rejects.toMatchObject({ reason: 'refused' });
  expect(await written()).toBe(count);
});
