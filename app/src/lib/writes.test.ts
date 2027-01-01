import { StorageError } from '../stores/useTasks';
import { found, isWriting, leave, type Mark, SLOW_WRITE_MS, useWrites, write } from './writes';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));

let log: jest.SpyInstance;

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  useWrites.setState(useWrites.getInitialState(), true);
  log = jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const mark = (key = 'a/x') => useWrites.getState().marks[key];

/** Une écriture dont le test choisit l'issue. */
function held() {
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  return { action: jest.fn(() => promise), resolve, reject };
}

test('double appui : une seule écriture par clé, prise avant toute attente', async () => {
  const first = held();
  const other = held();
  const done = write('a/x', first.action);
  expect(mark()).toBe('saving');
  await expect(write('a/x', first.action)).resolves.toBe('ignored');
  jest.advanceTimersByTime(SLOW_WRITE_MS);
  await expect(write('a/x', first.action)).resolves.toBe('ignored');
  expect(first.action).toHaveBeenCalledTimes(1);

  // Une autre clé n'attend pas.
  const otherDone = write('a/y', other.action);
  expect(other.action).toHaveBeenCalledTimes(1);
  first.resolve();
  other.resolve();
  await expect(Promise.all([done, otherDone])).resolves.toEqual(['saved', 'saved']);
  expect([mark(), mark('a/y')]).toEqual([undefined, undefined]);
});

test('ce que la personne voyait au premier appui : un appui ignoré ne le remplace pas', async () => {
  const { action, resolve } = held();
  const done = write('a/x', action, 'avant');
  await write('a/x', action, 'après');
  expect(useWrites.getState().from['a/x']).toBe('avant');
  resolve();
  await done;
});

test('lente après une seconde, pas avant, et la réponse efface la marque', async () => {
  const { action, resolve } = held();
  const done = write('a/x', action);
  jest.advanceTimersByTime(999);
  expect(mark()).toBe('saving');
  jest.advanceTimersByTime(1);
  expect(mark()).toBe('slow');
  resolve();
  await done;
  expect(mark()).toBeUndefined();
});

test.each(['saved', 'refused'])(
  'réponse avant la seconde (%s) : rien ne devient lent',
  async (end) => {
    const { action, resolve, reject } = held();
    const done = write('a/x', action);
    if (end === 'saved') resolve();
    else reject(new StorageError('refused'));
    await expect(done).resolves.toBe(end);
    expect(jest.getTimerCount()).toBe(0);
  },
);

test.each([
  ['refused', new StorageError('refused')],
  ['refused', new StorageError('unavailable')],
  ['missing', new StorageError('missing')],
  ['refused', new Error('autre')],
] as const)('%s : rendu, journalisé, et la même clé réessaie (%s)', async (outcome, error) => {
  await expect(write('a/x', () => Promise.reject(error))).resolves.toBe(outcome);
  expect(mark()).toBe(outcome);
  expect(log.mock.calls).toEqual([['Écriture non faite', error]]);

  const { action, resolve } = held();
  const again = write('a/x', action);
  expect(mark()).toBe('saving');
  resolve();
  await expect(again).resolves.toBe('saved');
});

test('une action qui lève tout de suite ne rejette pas et ne garde pas la clé', async () => {
  const broken = () => {
    throw new Error('avant toute attente');
  };
  await expect(write('a/x', broken)).resolves.toBe('refused');
  expect(isWriting(mark())).toBe(false);
});

test('partir n’efface que les refus de ce qu’on quitte ; relire, que les disparues', () => {
  const marks: Record<string, Mark> = {
    'a/1': 'refused',
    'a/2': 'slow',
    'a/3': 'saving',
    'a/4': 'missing',
    'ab/1': 'refused',
    'ab/2': 'missing',
  };
  useWrites.setState({ marks });
  leave('a/');
  const { 'a/1': _seen, ...left } = marks;
  expect(useWrites.getState().marks).toEqual(left);
  found('a/');
  const { 'a/4': _read, ...rest } = left;
  expect(useWrites.getState().marks).toEqual(rest);
});
