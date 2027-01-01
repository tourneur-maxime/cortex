import { openMigrated } from '../testing/appDatabase';
import type { NodeDatabase } from '../testing/nodeDatabase';
import { insertSteps, listSteps, moveStep, type Step, STEP_STATUSES } from './steps';
import { insertTask } from './tasks';

const NOW = '2027-01-04T08:00:00.000Z';

let db: NodeDatabase;

beforeEach(async () => {
  db = await openMigrated();
  await insertTask(db, { title: 'Ranger' }, 't1', NOW);
  await insertTask(db, { title: 'Appeler' }, 't2', NOW);
});

afterEach(() => db.close());

/** Insère des étapes à la position voulue, doublons et trous compris. */
async function seed(taskId: string, positions: Record<string, number>) {
  for (const [id, position] of Object.entries(positions))
    await db.getAll(
      'INSERT INTO steps (id, task_id, title, position, created_at) VALUES (?, ?, ?, ?, ?)',
      [id, taskId, id, position, NOW],
    );
}

const places = async (taskId: string) =>
  (await listSteps(db))
    .filter((step) => step.task_id === taskId)
    .map(({ id, position }) => [id, position]);

test('le type est celui du schéma : mêmes colonnes, mêmes statuts permis', async () => {
  const [step] = await insertSteps(db, 't1', ['Trier'], () => 's1', NOW);
  // Exhaustif dans les deux sens : une colonne en plus ou en moins ne compile pas ou échoue ici.
  const expected: Record<keyof Step, unknown> = {
    id: 's1',
    task_id: 't1',
    title: 'Trier',
    position: 0,
    estimated_min: null,
    actual_min: null,
    status: 'open',
    generated_by: 'user',
    created_at: NOW,
  };
  expect(step).toEqual(expected);

  const [table] = await db.getAll<{ sql: string }>(
    "SELECT sql FROM sqlite_master WHERE name = 'steps'",
  );
  const allowed = table?.sql.match(/status IN \(([^)]*)\)/)?.[1];
  expect(allowed).toBe(STEP_STATUSES.map((status) => `'${status}'`).join(', '));
});

test('ajouter : après la dernière de la tâche, même avec un trou, un doublon ou une autre tâche', async () => {
  await seed('t1', { a: 2, b: 2, c: 7 });
  await seed('t2', { x: 40 });
  let ids = 0;
  await insertSteps(db, 't1', ['Un', 'Deux'], () => `n${++ids}`, NOW);
  expect(await places('t1')).toEqual([
    ['a', 2],
    ['b', 2],
    ['c', 7],
    ['n1', 8],
    ['n2', 9],
  ]);
});

test('à position égale, l’ordre de création tranche, à chaque lecture', async () => {
  // Identifiants à rebours et dates égales : seul l'ordre d'insertion peut donner ce résultat.
  await seed('t1', { z: 1, y: 1, x: 1, w: 0 });
  for (let read = 0; read < 3; read++)
    expect((await places('t1')).map(([id]) => id)).toEqual(['w', 'z', 'y', 'x']);
});

test.each([
  ['b', 'up', 'bacd'],
  ['b', 'down', 'acbd'],
  ['a', 'up', 'abcd'],
  ['a', 'down', 'bacd'],
  ['d', 'up', 'abdc'],
  ['d', 'down', 'abcd'],
] as const)(
  'déplacer %s (%s) donne %s, numérotée depuis 0, quelles que soient les positions en base',
  async (id, direction, expected) => {
    const numbered = [...expected].map((step, position) => [step, position]);
    await seed('t2', { x: 3, y: 3 });
    for (const positions of [
      { a: 0, b: 1, c: 2, d: 3 },
      { a: 0, b: 0, c: 0, d: 0 },
      { a: 1, b: 1, c: 4, d: 4 },
      { a: -5, b: 2, c: 30, d: 31 },
    ]) {
      await db.exec("DELETE FROM steps WHERE task_id = 't1'");
      await seed('t1', positions);
      const moved = await moveStep(db, id, direction);
      expect(moved.map((step) => [step.id, step.position])).toEqual(numbered);
      expect(moved).toEqual((await listSteps(db)).filter((step) => step.task_id === 't1'));
    }
    // L'autre tâche garde ses positions, doublon compris.
    expect(await places('t2')).toEqual([
      ['x', 3],
      ['y', 3],
    ]);
  },
);

test('déplacer la seule étape d’une tâche : elle reste, en position 0', async () => {
  await seed('t1', { a: 6 });
  expect(await moveStep(db, 'a', 'down')).toMatchObject([{ id: 'a', position: 0 }]);
  expect(await places('t1')).toEqual([['a', 0]]);
});
