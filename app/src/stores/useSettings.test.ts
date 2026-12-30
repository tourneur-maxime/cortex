import { createStorage } from '../db/storage';
import { openMigrated, slow } from '../db/testing/appDatabase';
import type { NodeDatabase } from '../db/testing/nodeDatabase';
import { createSettingsStore, type JsonValue } from './useSettings';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));

let db: NodeDatabase;

beforeEach(async () => {
  db = await openMigrated();
});

afterEach(() => db.close());

async function loadedStore(source: Pick<NodeDatabase, 'exec' | 'getAll'> = db) {
  const store = createSettingsStore(createStorage(async () => source));
  await store.getState().load();
  return store;
}

const VALUES: JsonValue[] = [
  true,
  false,
  null,
  0,
  1.5,
  '',
  "l'été",
  ['a', 1, null],
  { heure: { debut: 22 } },
];

test.each(VALUES)('aller-retour JSON : %j', async (value) => {
  const store = await loadedStore();
  await store.getState().save('reglage', value);
  expect(store.getState().values).toEqual({ reglage: value });
  expect(await db.getAll('SELECT * FROM settings')).toEqual([
    { key: 'reglage', value: JSON.stringify(value) },
  ]);
  expect((await loadedStore()).getState().values).toEqual({ reglage: value });
});

test('une clé jamais écrite est absente, réécrire une clé ne touche pas les autres', async () => {
  const store = await loadedStore();
  expect(store.getState().loaded).toBe(true);
  expect(store.getState().values).toEqual({});

  await store.getState().save('ai_opt_in', true);
  await store.getState().save('tone_level', 1);
  await store.getState().save('ai_opt_in', false);
  expect(store.getState().values).toEqual({ ai_opt_in: false, tone_level: 1 });
  expect((await loadedStore()).getState().values).toEqual({ ai_opt_in: false, tone_level: 1 });
});

test('une valeur illisible compte comme absente, les autres se chargent, elle reste en base', async () => {
  await db.exec(`INSERT INTO settings VALUES ('ai_opt_in', '{tru'), ('tone_level', '1')`);
  const store = await loadedStore();
  expect(store.getState().values).toEqual({ tone_level: 1 });
  expect(await db.getAll("SELECT value FROM settings WHERE key = 'ai_opt_in'")).toEqual([
    { value: '{tru' },
  ]);

  await store.getState().save('ai_opt_in', true);
  expect((await loadedStore()).getState().values).toEqual({ ai_opt_in: true, tone_level: 1 });
});

test('l’état garde la valeur enregistrée, pas l’objet reçu', async () => {
  const store = await loadedStore();
  const value = { rappels: [1, NaN] };
  await store.getState().save('reglage', value);
  value.rappels.push(3);
  expect(store.getState().values).toEqual({ reglage: { rappels: [1, null] } });
  expect((await loadedStore()).getState().values).toEqual(store.getState().values);
});

test('une écriture refusée laisse l’état inchangé et l’erreur remonte', async () => {
  const store = await loadedStore();
  await store.getState().save('tone_level', 1);
  const before = store.getState();
  await expect(before.save('tone_level', undefined as never)).rejects.toMatchObject({
    reason: 'refused',
    cause: { message: expect.stringContaining('sans équivalent JSON') },
  });
  await db.exec(
    "CREATE TRIGGER refus BEFORE UPDATE ON settings BEGIN SELECT RAISE(ABORT, 'refus'); END",
  );
  await expect(before.save('tone_level', 2)).rejects.toMatchObject({
    reason: 'refused',
    cause: { message: 'refus' },
  });
  expect(store.getState()).toBe(before);
  expect(await db.getAll('SELECT value FROM settings')).toEqual([{ value: '1' }]);
});

test('écrire avant le chargement n’affiche pas un état partiel', async () => {
  await db.exec("INSERT INTO settings VALUES ('tone_level', '1')");
  const store = createSettingsStore(createStorage(async () => db));
  await store.getState().save('ai_opt_in', true);
  expect(store.getState().loaded).toBe(false);
  expect(store.getState().values).toEqual({});
  await store.getState().load();
  expect(store.getState().values).toEqual({ tone_level: 1, ai_opt_in: true });
});

test('des écritures lancées sans attendre s’appliquent toutes, la dernière gagne', async () => {
  const store = await loadedStore(slow(db).db);
  const { save } = store.getState();
  await Promise.all([save('a', 1), save('b', 1), save('a', 2), save('a', 3)]);
  expect(store.getState().values).toEqual({ a: 3, b: 1 });
  expect((await loadedStore()).getState().values).toEqual({ a: 3, b: 1 });
});
