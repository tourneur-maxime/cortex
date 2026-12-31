import { type NodeDatabase, openNodeDatabase } from './testing/nodeDatabase';

// expo-sqlite n'existe que sur un téléphone : ses appels sont renvoyés vers le SQLite de Node.
const mockOpenDatabaseAsync = jest.fn();
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: (name: string) => mockOpenDatabaseAsync(name),
}));

function connect(db: NodeDatabase) {
  return {
    execAsync: (sql: string) => db.exec(sql),
    getAllAsync: (sql: string) => db.getAll(sql),
    closeAsync: jest.fn(async () => db.close()),
  };
}

/** Un module neuf par test : la connexion partagée vit dans le module. */
function freshOpenDatabase() {
  jest.resetModules();
  return jest.requireActual<typeof import('./open')>('./open').openDatabase;
}

beforeEach(() => mockOpenDatabaseAsync.mockReset());

test('rend une connexion déjà migrée', async () => {
  mockOpenDatabaseAsync.mockResolvedValue(connect(openNodeDatabase()));
  const db = await freshOpenDatabase()();
  expect(mockOpenDatabaseAsync).toHaveBeenCalledWith('cortex.db');
  expect(await db.getAll('PRAGMA user_version')).toEqual([{ user_version: 1 }]);
  expect(await db.getAll('SELECT id FROM tasks')).toEqual([]);
});

test('des appels simultanés partagent une seule ouverture', async () => {
  mockOpenDatabaseAsync.mockResolvedValue(connect(openNodeDatabase()));
  const openDatabase = freshOpenDatabase();
  const [first, second] = await Promise.all([openDatabase(), openDatabase()]);
  expect(first).toBe(second);
  expect(mockOpenDatabaseAsync).toHaveBeenCalledTimes(1);
});

test('après un refus, la connexion est fermée et l’appel suivant réessaie', async () => {
  const tooRecent = openNodeDatabase();
  await tooRecent.exec('PRAGMA user_version = 99');
  const refused = connect(tooRecent);
  mockOpenDatabaseAsync
    .mockRejectedValueOnce(new Error('dossier inaccessible'))
    .mockResolvedValueOnce(refused)
    .mockResolvedValueOnce(connect(openNodeDatabase()));
  const openDatabase = freshOpenDatabase();

  await expect(openDatabase()).rejects.toThrow('dossier inaccessible');
  await expect(openDatabase()).rejects.toThrow('Base en version 99');
  expect(refused.closeAsync).toHaveBeenCalledTimes(1);
  await expect(openDatabase()).resolves.toBeDefined();
});
