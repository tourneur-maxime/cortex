import { openMigrated } from '../testing/appDatabase';
import type { NodeDatabase } from '../testing/nodeDatabase';
import {
  BUCKETS,
  getTask,
  insertTask,
  listTasks,
  setTaskStatus,
  TASK_STATUSES,
  updateTask,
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
  // Chaque emplacement avec chaque statut, deux fois. Identifiants et dates à rebours : seul
  // l'ordre d'insertion peut donner ce résultat.
  const pairs = BUCKETS.flatMap((bucket) => TASK_STATUSES.map((status) => ({ bucket, status })));
  const rows = [...pairs, ...pairs].map((pair, index) => ({ ...pair, id: `t${99 - index}` }));
  for (const [index, { id, bucket, status }] of rows.entries()) {
    const createdAt = new Date(Date.UTC(2027, 0, 4, 8, 59 - index)).toISOString();
    await insertTask(db, { title: id, bucket }, id, createdAt);
    await setTaskStatus(db, id, status, NOW);
  }
  for (const bucket of [undefined, ...BUCKETS]) {
    for (const status of [undefined, ...TASK_STATUSES]) {
      const expected = rows.filter(
        (row) => (bucket ?? row.bucket) === row.bucket && (status ?? row.status) === row.status,
      );
      const found = await listTasks(db, { bucket, status });
      expect(found.map((task) => task.id)).toEqual(expected.map((row) => row.id));
    }
  }
  expect(await listTasks(db)).toHaveLength(30);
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

test('un titre tient sur une ligne, sans bords vides, à la création comme au changement', async () => {
  const made = await insertTask(db, { title: '\u200b Ranger \n\n le  bureau\t' }, 't1', NOW);
  expect(made.title).toBe('Ranger le  bureau');
  expect((await updateTask(db, 't1', { title: ' Trier\u2028tout ' }, NOW)).title).toBe(
    'Trier tout',
  );
  // Rien de visible : l'ancien titre reste, les autres champs changent.
  for (const title of ['', ' \n\u200b', undefined]) {
    const notes = `avec ${JSON.stringify(title)}`;
    expect(await updateTask(db, 't1', { title, notes }, NOW)).toMatchObject({
      title: 'Trier tout',
      notes,
    });
  }
  // À la création, aucun ancien titre à garder.
  expect((await insertTask(db, { title: ' \u200b' }, 't2', NOW)).title).toBe('');
});
