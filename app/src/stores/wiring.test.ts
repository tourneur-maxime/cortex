import type { SqlValue } from '../db/database';
import { openNodeDatabase } from '../db/testing/nodeDatabase';
import { slow } from '../db/testing/appDatabase';
import { useCaptures } from './useCaptures';
import { useSettings } from './useSettings';
import { useTasks } from './useTasks';

const mockOpenDatabaseAsync = jest.fn();
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: (name: string) => mockOpenDatabaseAsync(name),
}));

const NOW = '2027-01-04T08:00:00.000Z';

afterEach(() => jest.useRealTimers());

// Les vrais stores, tels que les écrans les importent : seul expo-sqlite est remplacé.
test('useTasks, useSettings et useCaptures partagent une connexion migrée et une seule file', async () => {
  jest.useFakeTimers({ now: new Date(NOW), doNotFake: ['nextTick', 'setImmediate'] });
  const node = openNodeDatabase();
  const { db, log } = slow(node);
  mockOpenDatabaseAsync.mockResolvedValue({
    execAsync: (sql: string) => db.exec(sql),
    getAllAsync: (sql: string, params: SqlValue[]) => db.getAll(sql, params),
    closeAsync: async () => node.close(),
  });

  const [, , first, , second, , [capture]] = await Promise.all([
    useTasks.getState().load(),
    useSettings.getState().load(),
    useTasks.getState().create({ title: 'Appeler' }),
    useSettings.getState().save('tone_level', 1),
    useTasks.getState().create({ title: 'Ranger' }),
    useCaptures.getState().load(),
    useCaptures.getState().add(['du pain']),
  ]);

  expect(mockOpenDatabaseAsync.mock.calls).toEqual([['cortex.db']]);
  expect(useTasks.getState().tasks).toEqual([first, second]);
  expect(useSettings.getState().values).toEqual({ tone_level: 1 });
  expect(await node.getAll('SELECT * FROM tasks ORDER BY rowid')).toEqual([first, second]);
  // Les deux premières transactions sont celles des migrations 001 et 002.
  const bounds = log.filter((word) => ['BEGIN', 'COMMIT', 'ROLLBACK'].includes(word));
  expect(bounds).toEqual(Array(9).fill(['BEGIN', 'COMMIT']).flat());

  expect(first.created_at).toBe(NOW);
  expect(first.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(await node.getAll('SELECT * FROM captures')).toEqual([capture]);
  expect(useCaptures.getState().captures).toEqual([capture]);
  expect(capture).toMatchObject({ raw: 'du pain', created_at: NOW });
  expect(capture!.id).toMatch(/^[0-9a-f-]{36}$/);
  expect(second.id).not.toBe(first.id);
  node.close();
});
