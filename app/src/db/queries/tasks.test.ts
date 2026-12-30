import { openMigrated } from '../testing/appDatabase';
import type { NodeDatabase } from '../testing/nodeDatabase';
import {
  type Bucket,
  BUCKETS,
  getTask,
  insertTask,
  listTasks,
  setTaskStatus,
  TASK_STATUSES,
} from './tasks';

const NOW = '2027-01-04T08:00:00.000Z';

let db: NodeDatabase;

beforeEach(async () => {
  db = await openMigrated();
});

afterEach(() => db.close());

test('les types sont ceux du schéma : mêmes colonnes, mêmes valeurs permises', async () => {
  const task = await insertTask(db, { title: 'Appeler' }, 't1', NOW);
  // Exhaustif dans les deux sens : une colonne en plus ou en moins ne compile pas ou échoue ici.
  const columns: Record<keyof typeof task, true> = {
    id: true,
    title: true,
    bucket: true,
    status: true,
    estimated_min: true,
    actual_min: true,
    energy_cost: true,
    due_at: true,
    recurrence_rule: true,
    notes: true,
    created_at: true,
    updated_at: true,
    done_at: true,
  };
  expect(Object.keys(task)).toEqual(Object.keys(columns));

  const [table] = await db.getAll<{ sql: string }>(
    "SELECT sql FROM sqlite_master WHERE name = 'tasks'",
  );
  const allowed = (column: string) =>
    [...(table?.sql.match(`${column} IN \\(([^)]*)\\)`)?.[1] ?? '').matchAll(/'(\w+)'/g)].map(
      ([, value]) => value,
    );
  expect(allowed('bucket')).toEqual([...BUCKETS]);
  expect(allowed('status')).toEqual([...TASK_STATUSES]);
});

test('listTasks filtre par emplacement, par statut, ou les deux, dans l’ordre de création', async () => {
  // Identifiants et dates à rebours : seul l'ordre d'insertion peut donner ce résultat.
  const rows: [id: string, bucket: Bucket, done: boolean][] = [
    ['z', 'now', false],
    ['y', 'now', true],
    ['x', 'week', false],
    ['w', 'now', false],
  ];
  for (const [index, [id, bucket, done]] of rows.entries()) {
    await insertTask(db, { title: id, bucket }, id, `2027-01-0${9 - index}T08:00:00.000Z`);
    if (done) await setTaskStatus(db, id, 'done', NOW);
  }
  const ids = async (filter?: Parameters<typeof listTasks>[1]) =>
    (await listTasks(db, filter)).map((task) => task.id);

  expect(await ids()).toEqual(['z', 'y', 'x', 'w']);
  expect(await ids({ bucket: 'now' })).toEqual(['z', 'y', 'w']);
  expect(await ids({ status: 'open' })).toEqual(['z', 'x', 'w']);
  expect(await ids({ bucket: 'now', status: 'open' })).toEqual(['z', 'w']);
  expect(await ids({ bucket: 'idea' })).toEqual([]);
});

test('getTask rend la tâche demandée, ou `missing`', async () => {
  await insertTask(db, { title: 'Une' }, 't1', NOW);
  const second = await insertTask(db, { title: 'Deux' }, 't2', NOW);
  expect(await getTask(db, 't2')).toEqual(second);
  await expect(getTask(db, 't3')).rejects.toMatchObject({ reason: 'missing' });
});

test('le texte est lié, jamais interprété comme du SQL', async () => {
  const title = `l'eau"; DROP TABLE tasks; -- ?`;
  await insertTask(db, { title }, 't1', NOW);
  expect(await listTasks(db)).toMatchObject([{ title }]);
});
