import type { NavigationState } from '@react-navigation/native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BackHandler } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';

import type { Database } from '../db/database';
import { createStorage } from '../db/storage';
import { cutAfter, openMigrated, slow } from '../db/testing/appDatabase';
import type { NodeDatabase } from '../db/testing/nodeDatabase';
import { taskRow } from '../db/testing/tasks';
import { useCaptures } from '../stores/useCaptures';
import { createSettingsStore, type SettingsState } from '../stores/useSettings';
import { useTasks } from '../stores/useTasks';
import { NavigationRestauree } from './NavigationRestauree';
import { createPositionMemory, LOAD_LIMIT_MS, POSITION_KEY, TASK_ID_MAX } from './position';
import type { StackProps, TabProps } from './routes';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));

/** Les tâches dont le détail plante au rendu. Vide : le vrai écran. */
const mockBroken = new Set<string>();
jest.mock('../screens/TaskDetail', () => {
  const { TaskDetail } = jest.requireActual('../screens/TaskDetail');
  return {
    TaskDetail: (props: StackProps<'TaskDetail'>) => {
      if (mockBroken.has(props.route.params.taskId)) throw new Error('écran cassé');
      return <TaskDetail {...props} />;
    },
  };
});

/** De quoi ouvrir un détail depuis l'écran affiché : seul Aujourd'hui a un bouton pour cela. */
let mockOpenTask: (taskId: string) => void;
jest.mock('../screens/Inbox', () => {
  const { Inbox } = jest.requireActual('../screens/Inbox');
  return {
    Inbox: (props: TabProps<'Inbox'>) => {
      mockOpenTask = (taskId) => props.navigation.navigate('TaskDetail', { taskId });
      return <Inbox />;
    },
  };
});
jest.mock('../screens/Reglages', () => {
  const { Reglages } = jest.requireActual('../screens/Reglages');
  return {
    Reglages: (props: TabProps<'Reglages'>) => {
      mockOpenTask = (taskId) => props.navigation.navigate('TaskDetail', { taskId });
      return <Reglages />;
    },
  };
});

let folder: string;
let path: string;
let pressBack: () => boolean | null | undefined;
let log: jest.SpyInstance;
const unhandled = jest.fn();
const opened: NodeDatabase[] = [];

beforeEach(async () => {
  // La limite de lecture ne court que si un test l'avance : une machine lente ne change rien.
  jest.useFakeTimers({
    now: new Date(2027, 0, 5, 9),
    doNotFake: ['nextTick', 'setImmediate', 'performance'],
  });
  // Les tâches et les captures sont déjà lues : seuls les réglages passent par la base de ces tests.
  useTasks.setState({ ...useTasks.getInitialState(), tasks: [taskRow('exemple')], loaded: true });
  useCaptures.setState({ ...useCaptures.getInitialState(), loaded: true });
  folder = mkdtempSync(join(tmpdir(), 'cortex-'));
  path = join(folder, 'cortex.db');
  // L'accueil du premier lancement est déjà passé : ses tests sont dans Accueil.test.tsx.
  const db = await openMigrated(path);
  await db.exec("INSERT INTO settings VALUES ('onboarding_done', 'true')");
  db.close();
  log = jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    pressBack = () => handler({} as never);
    return { remove: () => {} };
  });
  process.on('unhandledRejection', unhandled);
});

afterEach(async () => {
  // Node signale un rejet non géré une fois les microtâches vidées, avant le setImmediate suivant.
  await new Promise((resolve) => setImmediate(resolve));
  expect(unhandled).not.toHaveBeenCalled();
  process.off('unhandledRejection', unhandled);
  unhandled.mockClear();
  mockBroken.clear();
  jest.useRealTimers();
  jest.restoreAllMocks();
  opened.splice(0).forEach((db) => db.close());
  rmSync(folder, { recursive: true });
});

const show = (settings: { getState: () => SettingsState }) =>
  render(
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <NavigationRestauree settings={settings} />
    </SafeAreaProvider>,
  );

/** Un lancement : connexion neuve sur le fichier, store neuf. Rien ne survit que la base. */
async function launch(wrap: (db: NodeDatabase) => Database = (db) => db) {
  const db = await openMigrated(path);
  opened.push(db);
  const connection = wrap(db);
  const storage = createStorage(async () => connection);
  const settings = createSettingsStore(storage);
  const save = jest.spyOn(settings.getState(), 'save');
  const view = await show(settings);
  return {
    db,
    settings,
    save,
    /** Attend que la file soit vide : une opération de plus passe après toutes les autres. */
    settled: () =>
      act(async () => {
        await storage.run(
          async () => {},
          () => {},
        );
      }),
    /** L'app est fermée : l'écran disparaît, la connexion aussi. */
    quit: async () => {
      await view.unmount();
      opened.splice(opened.indexOf(db), 1);
      db.close();
    },
  };
}

/** Écrit la position telle quelle, comme l'aurait laissée un lancement précédent. */
async function stored(raw: string) {
  const db = await openMigrated(path);
  await db.getAll('INSERT INTO settings VALUES (?, ?)', [POSITION_KEY, raw]);
  db.close();
}

const inBase = async (db: NodeDatabase) =>
  (
    await db.getAll<{ value: string }>('SELECT value FROM settings WHERE key = ?', [POSITION_KEY])
  ).map(({ value }) => JSON.parse(value) as unknown);

/** Un bouton ou un onglet : sous Jest, comme sur iOS, un onglet a le rôle « button ». */
const tap = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const at = (tab: string, taskId: string | null = null) => ({ version: 1, tab, taskId });
const position = (tab: string, taskId: string | null = null) => JSON.stringify(at(tab, taskId));

function expectTab(name: string) {
  // Le titre de l'écran Aujourd'hui est la date.
  const heading = name === 'Aujourd’hui' ? 'Mardi 5 janvier' : name;
  expect(screen.getByRole('header', { name: heading })).toBeOnTheScreen();
  expect(screen.getByRole('button', { selected: true })).toHaveAccessibleName(name);
}

/** Sans titre donné : une tâche absente, donc l'écran neutre. */
function expectDetail(title = 'Une tâche') {
  expect(screen.getByRole('header')).toHaveTextContent(title);
  expect(screen.queryByRole('button', { name: 'Inbox' })).toBeNull();
}

test.each([
  ['Inbox', 'Inbox'],
  ['Réglages', 'Reglages'],
])('onglet %s : écrit en base, rouvert au lancement suivant', async (name, tab) => {
  const first = await launch();
  expectTab('Aujourd’hui');
  await tap(name);
  expect(await inBase(first.db)).toEqual([at(tab)]);
  await first.quit();

  const second = await launch();
  expectTab(name);
  // Le retour reste prévisible après une reprise : Aujourd'hui, puis la sortie.
  await act(async () => expect(pressBack()).toBe(true));
  expectTab('Aujourd’hui');
  expect(pressBack()).toBe(false);
  expect(await inBase(second.db)).toEqual([at('Aujourdhui')]);
  await second.quit();

  await launch();
  expectTab('Aujourd’hui');
  expect(log).not.toHaveBeenCalled();
});

test('détail ouvert : rouvert au lancement suivant, et Revenir retrouve son onglet', async () => {
  const first = await launch();
  await tap('Je m’y mets →');
  expect(await inBase(first.db)).toEqual([at('Aujourdhui', 'exemple')]);
  await first.quit();

  const second = await launch();
  expectDetail('exemple');
  await tap('Revenir');
  expectTab('Aujourd’hui');
  expect(await inBase(second.db)).toEqual([at('Aujourdhui')]);
});

test.each([
  ['Inbox', 'Inbox'],
  ['Réglages', 'Reglages'],
])('détail ouvert depuis %s : cet onglet est gardé avec lui, et retrouvé', async (name, tab) => {
  const first = await launch();
  await tap(name);
  await act(async () => mockOpenTask('a'));
  expectDetail();
  expect(await inBase(first.db)).toEqual([at(tab, 'a')]);
  await first.quit();

  await launch();
  expectDetail();
  await tap('Revenir');
  expectTab(name);
});

test.each(['bouton', 'matériel'])(
  'tâche disparue : écran neutre, et le retour %s ramène à l’onglet d’origine',
  async (way) => {
    await stored(position('Inbox', 'tache-supprimee'));
    const { db } = await launch();

    expect(await db.getAll('SELECT id FROM tasks')).toEqual([]);
    expectDetail();
    expect(screen.getByText('Cette tâche n’est plus ici.')).toBeOnTheScreen();
    if (way === 'bouton') await tap('Revenir');
    else await act(async () => expect(pressBack()).toBe(true));
    expectTab('Inbox');
    expect(log).not.toHaveBeenCalled();
  },
);

test.each([
  ['JSON coupé', '{"version":1,"tab":"Inb'],
  ['rien', 'null'],
  ['un nombre', '3'],
  ['un texte', '"Inbox"'],
  ['une liste', '[{"version":1,"tab":"Inbox","taskId":null}]'],
  ['un objet vide', '{}'],
  ['sans version', '{"tab":"Inbox","taskId":null}'],
  ['version antérieure', '{"version":0,"tab":"Inbox","taskId":null}'],
  ['version suivante', '{"version":2,"tab":"Inbox","taskId":null}'],
  ['onglet retiré', position('Jardin')],
  ['onglet retiré, tâche ouverte', position('Jardin', 'tache')],
  ['onglet absent', '{"version":1,"taskId":null}'],
  ['onglet d’un autre type', '{"version":1,"tab":["Inbox"],"taskId":null}'],
  ['tâche absente', '{"version":1,"tab":"Inbox"}'],
  ['tâche d’un autre type', '{"version":1,"tab":"Inbox","taskId":7}'],
  ['tâche vide', position('Inbox', '')],
  ['tâche faite d’espaces', position('Inbox', '  \t ')],
  ['tâche trop longue', position('Inbox', 'a'.repeat(TASK_ID_MAX + 1))],
  ['état brut de React Navigation', '{"index":0,"routes":[{"name":"Inbox"}]}'],
])('position inutilisable, %s : départ sur Aujourd’hui, puis remplacée', async (_name, raw) => {
  await stored(raw);
  const { db } = await launch();

  expectTab('Aujourd’hui');
  expect(log).not.toHaveBeenCalled();
  await tap('Réglages');
  expect(await inBase(db)).toEqual([at('Reglages')]);
});

test('un UUID, le format des identifiants de tâche, est accepté', async () => {
  await stored(position('Inbox', '3f2b8c1e-9d47-4a60-8b15-c0d2e7f4a981'));
  await launch();
  expectDetail();
});

test('lecture refusée : Aujourd’hui, le refus est journalisé, la navigation marche', async () => {
  await stored(position('Inbox'));
  await launch((db) => ({
    exec: (sql) => db.exec(sql),
    getAll: async (sql, params) => {
      if (sql.startsWith('SELECT')) throw new Error('disk I/O error');
      return db.getAll(sql, params);
    },
  }));

  expectTab('Aujourd’hui');
  expect(log.mock.calls).toEqual([
    ['Réglages non lus', expect.objectContaining({ reason: 'refused' })],
  ]);
  await tap('Réglages');
  expectTab('Réglages');
});

/** Une base qui se tait jusqu'à `answer()`. */
function silent() {
  let answer = () => {};
  const silence = new Promise<void>((resolve) => (answer = resolve));
  const wrap = (db: NodeDatabase): Database => ({
    exec: async (sql) => (await silence, db.exec(sql)),
    getAll: (sql, params) => db.getAll(sql, params),
  });
  return { wrap, answer: () => answer() };
}

test('lecture muette : fond uni, puis Aujourd’hui à la limite, et la navigation marche', async () => {
  await stored(position('Inbox'));
  const { wrap, answer } = silent();
  const { db, settled } = await launch(wrap);

  await act(async () => jest.advanceTimersByTime(LOAD_LIMIT_MS - 1));
  expect(screen.queryAllByRole('header')).toHaveLength(0);
  await act(async () => jest.advanceTimersByTime(1));
  expectTab('Aujourd’hui');

  // La base ne répond toujours pas : la navigation n'attend pas ses écritures.
  await tap('Réglages');
  expectTab('Réglages');

  answer();
  await settled();
  expectTab('Réglages');
  expect(await inBase(db)).toEqual([at('Reglages')]);
});

test('réponse tardive, sans que l’utilisateur ait bougé : rien ne bouge, sa place est gardée', async () => {
  await stored(position('Inbox', 'a'));
  const { wrap, answer } = silent();
  const first = await launch(wrap);
  await act(async () => jest.advanceTimersByTime(LOAD_LIMIT_MS));
  expectTab('Aujourd’hui');

  answer();
  await first.settled();
  // La réponse est bien arrivée, et l'écran n'a pas suivi.
  expect(first.settings.getState().values).toEqual({
    onboarding_done: true,
    [POSITION_KEY]: at('Inbox', 'a'),
  });
  expectTab('Aujourd’hui');
  expect(await inBase(first.db)).toEqual([at('Inbox', 'a')]);
  await first.quit();

  await launch();
  expectDetail();
});

test('lecture refusée une fois : la place est rouverte au lancement suivant', async () => {
  await stored(position('Inbox', 'a'));
  const first = await launch((db) => ({
    exec: (sql) => db.exec(sql),
    getAll: async () => {
      throw new Error('disk I/O error');
    },
  }));
  expectTab('Aujourd’hui');
  expect(first.save).not.toHaveBeenCalled();
  await first.quit();

  await launch();
  expectDetail();
});

test('lecture normale : aucun minuteur ne court après elle', async () => {
  const clear = jest.spyOn(globalThis, 'clearTimeout');
  const set = jest.spyOn(globalThis, 'setTimeout');
  await launch();
  expectTab('Aujourd’hui');
  const limit = set.mock.calls.findIndex(([, delay]) => delay === LOAD_LIMIT_MS);
  expect(clear).toHaveBeenCalledWith(set.mock.results[limit]!.value);
});

test('app démontée pendant la lecture : minuteur annulé, réponse et limite sans effet', async () => {
  let answer = () => {};
  const load = () => new Promise<void>((resolve) => (answer = resolve));
  const getState = () => ({ load, values: {} }) as unknown as SettingsState;
  const ready = jest.fn();
  const before = jest.getTimerCount();

  const stop = createPositionMemory({ getState }).load(ready);
  expect(jest.getTimerCount()).toBe(before + 1);
  stop();
  expect(jest.getTimerCount()).toBe(before);
  answer();
  await new Promise((resolve) => setImmediate(resolve));
  jest.advanceTimersByTime(LOAD_LIMIT_MS);
  expect(ready).not.toHaveBeenCalled();
});

test('l’écran démonté pendant la lecture abandonne l’attente', async () => {
  const set = jest.spyOn(globalThis, 'setTimeout');
  const clear = jest.spyOn(globalThis, 'clearTimeout');
  const { wrap, answer } = silent();
  const { quit, settled } = await launch(wrap);
  const limit = set.mock.calls.findIndex(([, delay]) => delay === LOAD_LIMIT_MS);
  const timer = set.mock.results[limit]!.value;
  expect(clear).not.toHaveBeenCalledWith(timer);

  await screen.unmount();
  expect(clear).toHaveBeenCalledWith(timer);
  answer();
  await settled();
  await quit();
});

test('écriture refusée : journalisée, la navigation continue, le changement suivant s’écrit', async () => {
  const { db } = await launch();
  await db.exec(
    "CREATE TRIGGER refus BEFORE INSERT ON settings BEGIN SELECT RAISE(ABORT, 'refus'); END",
  );
  await tap('Inbox');
  expectTab('Inbox');
  expect(log.mock.calls).toEqual([
    ['Position non enregistrée', expect.objectContaining({ reason: 'refused' })],
  ]);
  expect(await inBase(db)).toEqual([]);

  await db.exec('DROP TRIGGER refus');
  await tap('Réglages');
  expect(await inBase(db)).toEqual([at('Reglages')]);
});

test('une écriture par changement : aucune au démarrage, ni au rendu, ni sur l’onglet ouvert', async () => {
  await stored(position('Inbox'));
  const { save, settings } = await launch();
  expect(save).not.toHaveBeenCalled();

  await tap('Inbox');
  await act(async () => settings.setState({ values: {} }));
  expect(save).not.toHaveBeenCalled();

  await tap('Aujourd’hui');
  await tap('Je m’y mets →');
  await tap('Revenir');
  expect(save.mock.calls).toEqual([
    [POSITION_KEY, at('Aujourdhui')],
    [POSITION_KEY, at('Aujourdhui', 'exemple')],
    [POSITION_KEY, at('Aujourdhui')],
  ]);
});

test('un changement interne qui laisse la position en place n’écrit rien', async () => {
  const save = jest.fn(async () => {});
  const memory = createPositionMemory({ getState: () => ({ save }) as unknown as SettingsState });
  const inbox = { index: 1, routes: [{ name: 'Aujourdhui' }, { name: 'Inbox' }] };
  const state = { routes: [{ name: 'Onglets', state: inbox }] } as unknown as NavigationState;

  memory.save(state);
  memory.save({ ...state, key: 'autre' });
  memory.save(undefined);
  expect(save.mock.calls).toEqual([[POSITION_KEY, at('Inbox')]]);
});

test('après un oubli, la même position s’écrit de nouveau', () => {
  const save = jest.fn(async () => {});
  const memory = createPositionMemory({ getState: () => ({ save }) as unknown as SettingsState });
  const open = (index: number) =>
    ({
      routes: [
        { name: 'Onglets', state: { index, routes: [{ name: 'Aujourdhui' }, { name: 'Inbox' }] } },
      ],
    }) as unknown as NavigationState;

  memory.save(open(1));
  memory.forget();
  // Oublier ramène à Aujourd'hui : y être n'est pas un changement, retourner sur Inbox en est un.
  memory.save(open(0));
  memory.save(open(1));
  expect(save.mock.calls).toEqual([
    [POSITION_KEY, at('Inbox')],
    [POSITION_KEY, null],
    [POSITION_KEY, at('Inbox')],
  ]);
});

test('rafale de changements sur une base lente : le dernier gagne, en base et dans le store', async () => {
  const { db, settings, save, settled } = await launch((db) => slow(db).db);
  await settled();
  for (const name of ['Inbox', 'Réglages', 'Aujourd’hui', 'Inbox', 'Réglages']) await tap(name);
  await settled();

  expect(save).toHaveBeenCalledTimes(5);
  expect(settings.getState().values).toEqual({
    onboarding_done: true,
    [POSITION_KEY]: at('Reglages'),
  });
  expect(await inBase(db)).toEqual([at('Reglages')]);
});

test('lancement sans rien toucher, accueil déjà passé : aucune écriture', async () => {
  const { save, db } = await launch();
  expect(save).not.toHaveBeenCalled();
  expect(await inBase(db)).toEqual([]);
});

// Lecture : BEGIN, SELECT, COMMIT. Écriture : BEGIN, INSERT, COMMIT, soit les appels 4 à 6.
test.each([
  [3, 'avant BEGIN', 'Inbox'],
  [4, 'avant INSERT', 'Inbox'],
  [5, 'avant COMMIT', 'Inbox'],
  [6, 'après COMMIT', 'Réglages'],
])('app fermée après %i appels, %s : le lancement suivant ouvre %s', async (limit, _when, name) => {
  await stored(position('Inbox'));
  const first = await launch((db) => cutAfter(db, limit).db);
  expectTab('Inbox');
  await tap('Réglages');
  await first.quit();

  await launch();
  expectTab(name);
});

test('position dont le rendu plante : effacée, départ sur Aujourd’hui, et au lancement suivant', async () => {
  mockBroken.add('casse');
  await stored(position('Inbox', 'casse'));
  const first = await launch();

  expectTab('Aujourd’hui');
  expect(await inBase(first.db)).toEqual([null]);
  await tap('Réglages');
  expect(await inBase(first.db)).toEqual([at('Reglages')]);
  await tap('Aujourd’hui');
  await first.quit();

  await launch();
  expectTab('Aujourd’hui');
});

test('un second plantage montre une page neutre, sans boucle, avec un retour', async () => {
  mockBroken.add('casse').add('exemple');
  await stored(position('Inbox', 'casse'));
  const { db } = await launch();
  expectTab('Aujourd’hui');

  for (let i = 0; i < 2; i++) {
    await tap('Je m’y mets →');
    expect(screen.getByRole('header')).toHaveTextContent('Petite pause');
    expect(await inBase(db)).toEqual([null]);
    await tap('Revenir à Aujourd’hui');
    expectTab('Aujourd’hui');
  }
});

test('effacement refusé après un plantage : l’app repart quand même', async () => {
  mockBroken.add('casse');
  await stored(position('Inbox', 'casse'));
  const setup = await openMigrated(path);
  await setup.exec(
    "CREATE TRIGGER refus BEFORE INSERT ON settings BEGIN SELECT RAISE(ABORT, 'refus'); END",
  );
  setup.close();

  await launch();
  expectTab('Aujourd’hui');
  expect(log).toHaveBeenCalledWith(
    'Position non enregistrée',
    expect.objectContaining({ reason: 'refused' }),
  );
});
