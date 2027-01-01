import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { type Database, withTransaction } from './database';
import { DatabaseTooRecentError, prepareDatabase } from './migrate';
import { migrations } from './migrations';
import { type NodeDatabase, openNodeDatabase } from './testing/nodeDatabase';

const V1 = ['captures', 'energy_logs', 'memories', 'rewards', 'settings', 'steps', 'tasks'];
const TABLES = [...V1, 'timer'];
/** Les seuls états permis : un nombre entier de migrations appliquées. */
const STATES = [
  { version: 0, tables: [] as string[] },
  { version: 1, tables: V1 },
  { version: 2, tables: TABLES },
];
const ADD_TAGS = 'CREATE TABLE tags (id TEXT PRIMARY KEY);';

let directory: string;
let file: string;
let connections: NodeDatabase[];

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'cortex-db-'));
  file = join(directory, 'cortex.db');
  connections = [];
});

afterEach(() => {
  for (const connection of connections) connection.close();
  rmSync(directory, { recursive: true, force: true });
});

function open(path = file): NodeDatabase {
  const connection = openNodeDatabase(path);
  connections.push(connection);
  return connection;
}

async function state(db: Database) {
  const [version] = await db.getAll<{ user_version: number }>('PRAGMA user_version');
  const tables = await db.getAll<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
  );
  return { version: version?.user_version, tables: tables.map((table) => table.name) };
}

test('active WAL et les clés étrangères à chaque ouverture', async () => {
  for (let opening = 0; opening < 2; opening++) {
    const db = open();
    expect(await db.getAll('PRAGMA foreign_keys')).toEqual([{ foreign_keys: 0 }]);
    await prepareDatabase(db, migrations);
    expect(await db.getAll('PRAGMA foreign_keys')).toEqual([{ foreign_keys: 1 }]);
    expect(await db.getAll('PRAGMA journal_mode')).toEqual([{ journal_mode: 'wal' }]);
  }
});

test('refuse la connexion si les clés étrangères restent inactives', async () => {
  const db = open();
  // Un PRAGMA foreign_keys émis dans une transaction est ignoré sans erreur.
  const mute: Database = {
    exec: async (sql) => (sql.includes('foreign_keys') ? undefined : db.exec(sql)),
    getAll: (sql) => db.getAll(sql),
  };
  await expect(prepareDatabase(mute, migrations)).rejects.toThrow('Clés étrangères inactives.');
  expect(await state(db)).toEqual({ version: 0, tables: [] });
});

test('relancer ne change ni le schéma, ni la version, ni les données', async () => {
  await prepareDatabase(open(), migrations);
  const db = open();
  await db.exec("INSERT INTO settings VALUES ('tone_level', '1')");
  const before = await db.getAll('SELECT * FROM sqlite_master');

  await prepareDatabase(db, migrations);

  expect(await db.getAll('SELECT * FROM sqlite_master')).toEqual(before);
  expect(await db.getAll('SELECT * FROM settings')).toEqual([{ key: 'tone_level', value: '1' }]);
  expect(await state(db)).toEqual(STATES[2]);
});

test('n’applique que les migrations manquantes, dans l’ordre', async () => {
  const db = open();
  await prepareDatabase(db, migrations);
  await db.exec("INSERT INTO settings VALUES ('tone_level', '1')");

  await prepareDatabase(db, [...migrations, ADD_TAGS, 'ALTER TABLE tags ADD COLUMN label TEXT;']);

  expect(await state(db)).toEqual({ version: 4, tables: [...TABLES, 'tags'].sort() });
  expect(await db.getAll('SELECT label FROM tags')).toEqual([]);
  expect(await db.getAll('SELECT key FROM settings')).toEqual([{ key: 'tone_level' }]);
});

test('une migration refusée au milieu est annulée en entier, les précédentes restent', async () => {
  const db = open();
  const broken = `${ADD_TAGS} INSERT INTO tags VALUES ('a'); INSERT INTO absente VALUES (1);`;
  await expect(prepareDatabase(db, [...migrations, broken])).rejects.toThrow('absente');
  expect(await state(db)).toEqual(STATES[2]);

  // La connexion n'est pas restée dans une transaction : la version corrigée passe.
  await prepareDatabase(db, [...migrations, ADD_TAGS]);
  expect((await state(db)).version).toBe(3);
});

test('disque plein : rien n’est appliqué, la cause est remontée, la relance aboutit', async () => {
  const db = open();
  await db.exec('PRAGMA max_page_count = 5');
  await expect(prepareDatabase(db, migrations)).rejects.toThrow('database or disk is full');
  expect(await state(db)).toEqual({ version: 0, tables: [] });

  await db.exec('PRAGMA max_page_count = 1000');
  await prepareDatabase(db, migrations);
  expect(await state(db)).toEqual(STATES[2]);
});

test('si SQLite a déjà annulé de lui-même, la cause d’origine est remontée', async () => {
  const db = open();
  const task = async () => {
    await db.exec('ROLLBACK');
    throw new Error('cause');
  };
  await expect(withTransaction(db, task)).rejects.toThrow('cause');
});

test('base verrouillée par une autre connexion : refus immédiat, la relance aboutit', async () => {
  const other = open();
  await other.exec('PRAGMA journal_mode = WAL; BEGIN IMMEDIATE;');
  const db = open();
  await expect(prepareDatabase(db, migrations)).rejects.toThrow('database is locked');
  await other.exec('ROLLBACK');
  await prepareDatabase(db, migrations);
  expect(await state(db)).toEqual(STATES[2]);

  // Une base déjà à jour ne prend aucun verrou : elle s'ouvre même pendant une écriture.
  await other.exec('BEGIN IMMEDIATE');
  await prepareDatabase(open(), migrations);
});

test('une autre connexion migre entre la lecture de version et le verrou : appliquée une fois', async () => {
  const raiseCost = 'UPDATE rewards SET cost_tasks = cost_tasks + 1;';
  const db = open();
  const other = open();
  await prepareDatabase(other, migrations);
  await other.exec("INSERT INTO rewards (id, label, week_key) VALUES ('r1', 'Jeu', '2027-W01')");
  const overtaken: Database = {
    exec: async (sql) => {
      if (sql === 'BEGIN IMMEDIATE') await prepareDatabase(other, [...migrations, raiseCost]);
      await db.exec(sql);
    },
    getAll: (sql) => db.getAll(sql),
  };
  await prepareDatabase(overtaken, [...migrations, raiseCost]);
  expect(await db.getAll('SELECT cost_tasks FROM rewards')).toEqual([{ cost_tasks: 4 }]);
  expect(await state(db)).toEqual({ version: 3, tables: TABLES });
});

test('fichier illisible : refusé et laissé intact', async () => {
  const content = 'Ceci n’est pas une base SQLite. '.repeat(200);
  writeFileSync(file, content);
  await expect(prepareDatabase(open(), migrations)).rejects.toThrow('file is not a database');
  expect(readFileSync(file, 'utf8')).toBe(content);
});

test('base plus récente que l’app : refusée, fichier inchangé à l’octet près', async () => {
  const newer = open();
  await prepareDatabase(newer, [...migrations, ADD_TAGS]);
  // Hors WAL : un passage en WAL avant le contrôle de version modifierait le fichier.
  await newer.exec("INSERT INTO tags VALUES ('a'); PRAGMA journal_mode = DELETE;");
  const before = readFileSync(file);

  const db = open();
  await expect(prepareDatabase(db, migrations)).rejects.toThrow(DatabaseTooRecentError);

  expect(readFileSync(file).equals(before)).toBe(true);
  expect(await db.getAll('PRAGMA journal_mode')).toEqual([{ journal_mode: 'delete' }]);
  expect(await db.getAll('SELECT id FROM tags')).toEqual([{ id: 'a' }]);
});

test('coupure à n’importe quelle étape : chaque migration entière ou absente, et la relance aboutit', async () => {
  /** À partir de l'appel numéro `limit`, plus rien ne répond, pas même ROLLBACK. */
  const cutAfter = (db: Database, limit: number) => {
    let calls = 0;
    const guard = () => {
      if (calls++ >= limit) throw new Error('coupure');
    };
    const cut: Database = {
      exec: async (sql) => (guard(), db.exec(sql)),
      getAll: async (sql) => (guard(), db.getAll(sql)),
    };
    return { cut, calls: () => calls };
  };

  const full = cutAfter(open(join(directory, 'full.db')), Infinity);
  await prepareDatabase(full.cut, migrations);
  expect(full.calls()).toBeGreaterThan(5);

  const seen = new Set<number>();
  for (let limit = 0; limit < full.calls(); limit++) {
    const path = join(directory, `cut-${limit}.db`);
    const interrupted = openNodeDatabase(path);
    await expect(prepareDatabase(cutAfter(interrupted, limit).cut, migrations)).rejects.toThrow(
      'coupure',
    );
    interrupted.close();

    const db = open(path);
    const found = await state(db);
    expect(found).toEqual(STATES[found.version ?? -1]);
    seen.add(found.version ?? -1);
    await prepareDatabase(db, migrations);
    expect(await state(db)).toEqual(STATES[2]);
  }
  expect([...seen]).toEqual([0, 1]);
});

test('v1 → v2 : une base déjà remplie garde tout, et reçoit un chrono vide', async () => {
  const old = open();
  await prepareDatabase(old, migrations.slice(0, 1));
  expect(await state(old)).toEqual(STATES[1]);
  const now = '2027-01-04T08:00:00.000Z';
  await old.exec(`
    INSERT INTO tasks VALUES ('t1', 'Ranger', 'now', 'open', 20, 32.5, 3, NULL, NULL, 'note', '${now}', '${now}', NULL);
    INSERT INTO steps VALUES ('s1', 't1', 'Trier', 0, 5, 6.5, 'done', 'ai', '${now}');
    INSERT INTO captures VALUES ('c1', 'ranger', 'voice', 1, 't1', '${now}');
    INSERT INTO energy_logs VALUES ('e1', 3, '${now}');
    INSERT INTO memories VALUES ('m1', 'note', 'Clés', x'0102', '${now}', '${now}');
    INSERT INTO rewards VALUES ('r1', 'Jeu', 3, 1, NULL, '2027-W01');
    INSERT INTO settings VALUES ('tone_level', '1');
  `);
  const content = async (db: Database) => ({
    schema: await db.getAll("SELECT * FROM sqlite_master WHERE tbl_name <> 'timer' ORDER BY name"),
    rows: await Promise.all(V1.map((table) => db.getAll(`SELECT rowid, * FROM ${table}`))),
  });
  const before = await content(old);
  expect(before.rows.map((rows) => rows.length)).toEqual(V1.map(() => 1));

  // Une nouvelle connexion, comme au lancement qui suit la mise à jour. Puis le lancement d'après.
  for (let launch = 0; launch < 2; launch++) {
    const db = open();
    await prepareDatabase(db, migrations);
    expect(await state(db)).toEqual(STATES[2]);
    expect(await content(db)).toEqual(before);
    expect(await db.getAll('SELECT * FROM timer')).toEqual(
      launch === 0 ? [] : [{ id: 1, task_id: 't1', started_at: now }],
    );
    if (launch === 0) await db.exec(`INSERT INTO timer VALUES (1, 't1', '${now}')`);
  }
});

test('app tuée juste avant COMMIT : rien n’est appliqué, la relance aboutit', async () => {
  const script = `
    const { DatabaseSync } = require('node:sqlite');
    const [path, sql] = process.argv.slice(1);
    const db = new DatabaseSync(path);
    db.exec('PRAGMA journal_mode = WAL; PRAGMA cache_size = 1; BEGIN IMMEDIATE;' + sql + 'PRAGMA user_version = 1;');
    process.kill(process.pid, 'SIGKILL');
  `;
  const killed = spawnSync(process.execPath, ['-e', script, file, migrations.join('')]);
  expect(killed.signal).toBe('SIGKILL');

  const db = open();
  expect(await state(db)).toEqual({ version: 0, tables: [] });
  await prepareDatabase(db, migrations);
  expect(await state(db)).toEqual(STATES[2]);
});

// Une base déjà créée ne rejoue pas la 001 : la changer ici la ferait diverger. Seule exception, avant le
// premier APK distribué et sur décision du propriétaire : QUESTIONS.md 4 et 7.
test('la migration 001 est celle publiée, à l’octet près', () => {
  const bytes = readFileSync(join(__dirname, 'migrations', '001_initial_schema.ts'));
  const checksum = bytes.reduce((sum, byte) => (sum * 31 + byte) % 1_000_003, 0);
  expect([bytes.length, checksum]).toEqual([2206, 276928]);
});

test('aucune migration ne gère elle-même sa transaction ni sa version', () => {
  for (const sql of migrations) {
    expect(sql).not.toMatch(/\b(BEGIN|COMMIT|ROLLBACK|SAVEPOINT|PRAGMA)\b/i);
  }
});
