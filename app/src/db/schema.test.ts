import { prepareDatabase } from './migrate';
import { migrations } from './migrations';
import { type NodeDatabase, openNodeDatabase } from './testing/nodeDatabase';

const NOW = '2027-01-04T08:00:00.000Z';

// Recopié de docs/architecture.md (4.1 à 4.7, et 4.9), pas du SQL : [colonne, type, NOT NULL, défaut].
type Column = [name: string, type: string, notNull: boolean, defaultValue: string | null];
const COLUMNS: Record<string, Column[]> = {
  tasks: [
    ['id', 'TEXT', false, null],
    ['title', 'TEXT', true, null],
    ['bucket', 'TEXT', true, "'inbox'"],
    ['status', 'TEXT', true, "'open'"],
    ['estimated_min', 'INTEGER', false, null],
    ['actual_min', 'REAL', false, null],
    ['energy_cost', 'INTEGER', false, null],
    ['due_at', 'TEXT', false, null],
    ['recurrence_rule', 'TEXT', false, null],
    ['notes', 'TEXT', false, null],
    ['created_at', 'TEXT', true, null],
    ['updated_at', 'TEXT', true, null],
    ['done_at', 'TEXT', false, null],
  ],
  steps: [
    ['id', 'TEXT', false, null],
    ['task_id', 'TEXT', true, null],
    ['title', 'TEXT', true, null],
    ['position', 'INTEGER', true, null],
    ['estimated_min', 'INTEGER', false, null],
    ['actual_min', 'REAL', false, null],
    ['status', 'TEXT', true, "'open'"],
    ['generated_by', 'TEXT', true, "'user'"],
    ['created_at', 'TEXT', true, null],
  ],
  captures: [
    ['id', 'TEXT', false, null],
    ['raw', 'TEXT', true, null],
    ['source', 'TEXT', true, null],
    ['processed', 'INTEGER', true, '0'],
    ['task_id', 'TEXT', false, null],
    ['created_at', 'TEXT', true, null],
  ],
  energy_logs: [
    ['id', 'TEXT', false, null],
    ['level', 'INTEGER', true, null],
    ['logged_at', 'TEXT', true, null],
  ],
  memories: [
    ['id', 'TEXT', false, null],
    ['kind', 'TEXT', true, null],
    ['content', 'TEXT', true, null],
    ['embedding', 'BLOB', false, null],
    ['created_at', 'TEXT', true, null],
    ['updated_at', 'TEXT', true, null],
  ],
  rewards: [
    ['id', 'TEXT', false, null],
    ['label', 'TEXT', true, null],
    ['cost_tasks', 'INTEGER', true, '3'],
    ['progress_tasks', 'INTEGER', true, '0'],
    ['claimed_at', 'TEXT', false, null],
    ['week_key', 'TEXT', true, null],
  ],
  settings: [
    ['key', 'TEXT', false, null],
    ['value', 'TEXT', true, null],
  ],
  timer: [
    ['id', 'INTEGER', false, null],
    ['task_id', 'TEXT', true, null],
    ['started_at', 'TEXT', true, null],
  ],
};

const INDEXES: Record<string, Record<string, string[]>> = {
  tasks: { idx_tasks_bucket_status: ['bucket', 'status'], idx_tasks_done_at: ['done_at'] },
  steps: { idx_steps_task: ['task_id', 'position'] },
  captures: { idx_captures_processed: ['processed'] },
  energy_logs: { idx_energy_logged: ['logged_at'] },
  memories: { idx_memories_kind: ['kind'] },
  rewards: {},
  settings: {},
  timer: {},
};

let db: NodeDatabase;

beforeEach(async () => {
  db = openNodeDatabase();
  await prepareDatabase(db, migrations);
});

afterEach(() => db.close());

/** Insère une ligne valide, avec les valeurs SQL données en plus ou à la place. */
function insert(table: string, values: Record<string, string> = {}): Promise<void> {
  const valid: Record<string, Record<string, string>> = {
    tasks: { id: "'t1'", title: "'Appeler'", created_at: `'${NOW}'`, updated_at: `'${NOW}'` },
    steps: {
      id: "'s1'",
      task_id: "'t1'",
      title: "'Chercher le numéro'",
      position: '0',
      created_at: `'${NOW}'`,
    },
    captures: { id: "'c1'", raw: "'appeler'", source: "'voice'", created_at: `'${NOW}'` },
    energy_logs: { id: "'e1'", level: '3', logged_at: `'${NOW}'` },
    memories: {
      id: "'m1'",
      kind: "'note'",
      content: "'Clés dans le tiroir'",
      created_at: `'${NOW}'`,
      updated_at: `'${NOW}'`,
    },
    rewards: { id: "'r1'", label: "'15 min de jeu'", week_key: "'2027-W01'" },
    settings: { key: "'tone_level'", value: "'1'" },
    timer: { id: '1', task_id: "'t1'", started_at: `'${NOW}'` },
  };
  const row = { ...valid[table], ...values };
  return db.exec(
    `INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.values(row).join(', ')})`,
  );
}

test('v0 → v2 crée exactement les 8 tables et passe la version à 2', async () => {
  const tables = await db.getAll<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
  );
  expect(tables.map((table) => table.name)).toEqual(Object.keys(COLUMNS).sort());
  expect(await db.getAll('PRAGMA user_version')).toEqual([{ user_version: 2 }]);
});

test.each(Object.keys(COLUMNS))(
  '%s a les colonnes, la clé et les index du document',
  async (table) => {
    const columns = await db.getAll<{
      name: string;
      type: string;
      notnull: number;
      dflt_value: string | null;
      pk: number;
    }>(`PRAGMA table_info(${table})`);
    expect(columns.map((c) => [c.name, c.type, c.notnull === 1, c.dflt_value])).toEqual(
      COLUMNS[table],
    );
    expect(columns.filter((c) => c.pk > 0).map((c) => c.name)).toEqual([
      table === 'settings' ? 'key' : 'id',
    ]);

    // origin « c » : créé par CREATE INDEX, par opposition à l'index implicite de la clé primaire
    const indexes = await db.getAll<{ name: string; origin: string; unique: number }>(
      `PRAGMA index_list(${table})`,
    );
    const found: Record<string, string[]> = {};
    for (const index of indexes.filter((i) => i.origin === 'c')) {
      expect(index.unique).toBe(0);
      const parts = await db.getAll<{ name: string }>(`PRAGMA index_info(${index.name})`);
      found[index.name] = parts.map((part) => part.name);
    }
    expect(found).toEqual(INDEXES[table]);
  },
);

test('les clés étrangères sont celles du document', async () => {
  const keys = await db.getAll(
    `SELECT m.name AS source, k."from" AS via, k."table" AS target, k."to" AS "column", k.on_delete
     FROM sqlite_master m JOIN pragma_foreign_key_list(m.name) k
     WHERE m.type = 'table' ORDER BY m.name`,
  );
  expect(keys).toEqual([
    { source: 'captures', via: 'task_id', target: 'tasks', column: 'id', on_delete: 'NO ACTION' },
    { source: 'steps', via: 'task_id', target: 'tasks', column: 'id', on_delete: 'CASCADE' },
    { source: 'timer', via: 'task_id', target: 'tasks', column: 'id', on_delete: 'CASCADE' },
  ]);
});

const ALLOWED: [table: string, column: string, accepted: string[], refused: string[]][] = [
  ['tasks', 'bucket', ["'inbox'", "'now'", "'week'", "'someday'", "'idea'"], ["'today'"]],
  ['tasks', 'status', ["'open'", "'done'", "'dropped'"], ["'deleted'"]],
  ['tasks', 'energy_cost', ['NULL', '1', '5'], ['0', '6']],
  ['steps', 'status', ["'open'", "'done'"], ["'dropped'"]],
  ['steps', 'generated_by', ["'user'", "'ai'"], ["'system'"]],
  ['captures', 'source', ["'voice'", "'keyboard'", "'share'", "'emergency'"], ["'email'"]],
  ['energy_logs', 'level', ['1', '5'], ['0', '6']],
  ['memories', 'kind', ["'object'", "'person'", "'procedure'", "'note'"], ["'place'"]],
  ['timer', 'id', ['1'], ['0', '2', '-1']],
];

test.each(ALLOWED)('%s.%s : valeurs acceptées et refusées', async (table, column, ok, refused) => {
  if (table === 'steps' || table === 'timer') await insert('tasks');
  for (const value of refused) {
    await expect(insert(table, { [column]: value })).rejects.toThrow('CHECK constraint failed');
  }
  for (const [index, value] of ok.entries()) {
    await insert(table, { ...(column !== 'id' && { id: `'ok${index}'` }), [column]: value });
  }
  expect(await db.getAll(`SELECT id FROM ${table}`)).toHaveLength(ok.length);
});

test('les CHECK du schéma sont exactement ceux du document, valeur par valeur', async () => {
  const tables = await db.getAll<{ name: string; sql: string }>(
    "SELECT name, sql FROM sqlite_master WHERE type = 'table'",
  );
  const found: Record<string, string[]> = {};
  for (const { name, sql } of tables) {
    const checks = [...sql.matchAll(/CHECK \((\w+) (?:IN \(([^)]*)\)|BETWEEN (\d+) AND (\d+))\)/g)];
    // Un CHECK d'une autre forme échapperait à la lecture : le compte doit tomber juste.
    expect(checks).toHaveLength(sql.split('CHECK').length - 1);
    for (const [, column, list, min, max] of checks) {
      found[`${name}.${column}`] = list?.split(', ') ?? [`${min}`, `${max}`];
    }
  }
  expect(found).toEqual(
    Object.fromEntries(
      ALLOWED.map(([table, column, ok]) => [
        `${table}.${column}`,
        ok.filter((value) => value !== 'NULL'),
      ]),
    ),
  );
});

test('les valeurs par défaut s’appliquent', async () => {
  for (const table of ['tasks', 'steps', 'captures', 'rewards']) await insert(table);
  expect(await db.getAll('SELECT bucket, status FROM tasks')).toEqual([
    { bucket: 'inbox', status: 'open' },
  ]);
  expect(await db.getAll('SELECT status, generated_by FROM steps')).toEqual([
    { status: 'open', generated_by: 'user' },
  ]);
  expect(await db.getAll('SELECT processed FROM captures')).toEqual([{ processed: 0 }]);
  expect(await db.getAll('SELECT cost_tasks, progress_tasks FROM rewards')).toEqual([
    { cost_tasks: 3, progress_tasks: 0 },
  ]);
});

test('une étape sans tâche est refusée', async () => {
  await expect(insert('steps')).rejects.toThrow('FOREIGN KEY constraint failed');
});

test('supprimer une tâche supprime ses étapes, et seulement les siennes', async () => {
  await insert('tasks');
  await insert('tasks', { id: "'t2'" });
  await insert('steps');
  await insert('steps', { id: "'s2'", task_id: "'t2'" });
  await db.exec("DELETE FROM tasks WHERE id = 't1'");
  expect(await db.getAll('SELECT id FROM steps')).toEqual([{ id: 's2' }]);
});

test('un seul chrono : la base refuse une seconde ligne, avec ou sans identifiant', async () => {
  await insert('tasks');
  await insert('tasks', { id: "'t2'" });
  await expect(insert('timer', { task_id: "'absente'" })).rejects.toThrow('FOREIGN KEY');
  await insert('timer');
  await expect(insert('timer', { task_id: "'t2'" })).rejects.toThrow('UNIQUE constraint failed');
  for (const id of ['2', 'NULL'])
    await expect(insert('timer', { id, task_id: "'t2'" })).rejects.toThrow('CHECK constraint');
  expect(await db.getAll('SELECT * FROM timer')).toEqual([
    { id: 1, task_id: 't1', started_at: NOW },
  ]);
});

test('supprimer une tâche retire son chrono, pas celui d’une autre', async () => {
  await insert('tasks');
  await insert('tasks', { id: "'t2'" });
  await insert('timer');
  await db.exec("DELETE FROM tasks WHERE id = 't2'");
  expect(await db.getAll('SELECT task_id FROM timer')).toEqual([{ task_id: 't1' }]);
  await db.exec("DELETE FROM tasks WHERE id = 't1'");
  expect(await db.getAll('SELECT * FROM timer')).toEqual([]);
});

// Comportement du document tel quel (captures.task_id sans ON DELETE) : voir QUESTIONS.md 4.
test('supprimer une tâche née d’une capture est refusé tant que la capture la référence', async () => {
  await insert('tasks');
  await insert('captures', { task_id: "'t1'" });
  const remove = () => db.exec("DELETE FROM tasks WHERE id = 't1'");
  await expect(remove()).rejects.toThrow('FOREIGN KEY constraint failed');

  await db.exec("UPDATE captures SET task_id = NULL WHERE task_id = 't1'");
  await remove();
  expect(await db.getAll('SELECT id, task_id FROM captures')).toEqual([
    { id: 'c1', task_id: null },
  ]);
});

// Particularité de SQLite, conservée car le document dit PRIMARY KEY seul : voir QUESTIONS.md 7.
test('une clé primaire TEXT accepte NULL', async () => {
  await insert('tasks', { id: 'NULL' });
  expect(await db.getAll('SELECT id FROM tasks')).toEqual([{ id: null }]);
});
