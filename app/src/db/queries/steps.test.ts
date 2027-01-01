import { openMigrated } from '../testing/appDatabase';
import type { NodeDatabase } from '../testing/nodeDatabase';
import {
  insertSteps,
  listSteps,
  moveStep,
  renameStep,
  setStepStatus,
  type Step,
  STEP_STATUSES,
} from './steps';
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

test('déplacer à positions égales : l’ordre de création tranche, pas l’identifiant', async () => {
  // Créées dans l'ordre d, b, c, a : aucun tri par identifiant, montant ou descendant, ne le donne.
  for (const [id, direction, expected] of [
    ['c', 'up', 'dcba'],
    ['b', 'down', 'dcba'],
    ['d', 'up', 'dbca'],
  ] as const) {
    await db.exec('DELETE FROM steps');
    await seed('t1', { d: 2, b: 2, c: 2, a: 2 });
    await moveStep(db, id, direction);
    expect(await places('t1')).toEqual([...expected].map((step, position) => [step, position]));
  }
});

test('renommer, cocher et déplacer gardent les durées, la provenance et la date', async () => {
  await db.exec(`INSERT INTO steps
    (id, task_id, title, position, estimated_min, actual_min, status, generated_by, created_at)
    VALUES ('s0', 't1', 'Avant', 0, NULL, NULL, 'open', 'user', '${NOW}'),
      ('s1', 't1', 'Trier', 1, 15, 22.5, 'open', 'ai', '${NOW}')`);
  const full: Step = {
    id: 's1',
    task_id: 't1',
    title: 'Trier',
    position: 1,
    estimated_min: 15,
    actual_min: 22.5,
    status: 'open',
    generated_by: 'ai',
    created_at: NOW,
  };
  const stored = async () => (await listSteps(db)).find(({ id }) => id === 's1');
  expect(await stored()).toEqual(full);
  for (const [write, changes] of [
    [() => renameStep(db, 's1', 'Jeter'), { title: 'Jeter' }],
    [() => setStepStatus(db, 's1', 'done'), { status: 'done' }],
    [() => setStepStatus(db, 's1', 'open'), { status: 'open' }],
    [() => moveStep(db, 's1', 'up'), { position: 0 }],
  ] as const) {
    await write();
    Object.assign(full, changes);
    expect(await stored()).toEqual(full);
  }
});

test('ajouter : bords retirés, lignes vides ou invisibles ignorées, une étape par ligne', async () => {
  let ids = 0;
  const titles = ['  Trier\t', '', ' \n ', '\u200b', 'Jeter\n\n Essuyer ', 'l’été ❤️', 'Trier'];
  const created = await insertSteps(db, 't1', titles, () => `s${++ids}`, NOW);
  expect(created.map(({ title, position }) => [title, position])).toEqual([
    ['Trier', 0],
    ['Jeter', 1],
    ['Essuyer', 2],
    ['l’été ❤️', 3],
    ['Trier', 4],
  ]);
  expect(await listSteps(db)).toEqual(created);
});

test('renommer : bords retirés, plusieurs lignes en font une', async () => {
  await seed('t1', { a: 0 });
  expect(await renameStep(db, 'a', '  Trier \n\n le tiroir\u200b ')).toMatchObject({
    title: 'Trier le tiroir',
  });
  expect(await listSteps(db)).toMatchObject([{ title: 'Trier le tiroir' }]);
});

test('déplacer la seule étape d’une tâche : elle reste, en position 0', async () => {
  await seed('t1', { a: 6 });
  expect(await moveStep(db, 'a', 'down')).toMatchObject([{ id: 'a', position: 0 }]);
  expect(await places('t1')).toEqual([['a', 0]]);
});
