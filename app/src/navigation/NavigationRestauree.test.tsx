import type { NavigationState } from '@react-navigation/native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BackHandler } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';

import type { Database } from '../db/database';
import { createStorage } from '../db/storage';
import { cutAfter, openMigrated } from '../db/testing/appDatabase';
import type { NodeDatabase } from '../db/testing/nodeDatabase';
import { createSettingsStore, type SettingsState } from '../stores/useSettings';
import { NavigationRestauree } from './NavigationRestauree';
import { createPositionMemory, LOAD_LIMIT_MS, POSITION_KEY } from './position';
import type { StackProps } from './routes';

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

let folder: string;
let path: string;
let pressBack: () => boolean | null | undefined;
let log: jest.SpyInstance;
const unhandled = jest.fn();
const opened: NodeDatabase[] = [];

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'cortex-'));
  path = join(folder, 'cortex.db');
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
  const settings = createSettingsStore(createStorage(async () => connection));
  const save = jest.spyOn(settings.getState(), 'save');
  const view = await show(settings);
  return {
    db,
    settings,
    save,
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

const press = (name: string) => fireEvent.press(screen.getByRole('tab', { name }));
const tap = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const at = (tab: string, taskId: string | null = null) => ({ version: 1, tab, taskId });
const position = (tab: string, taskId: string | null = null) => JSON.stringify(at(tab, taskId));

function expectTab(name: string) {
  expect(screen.getByRole('header', { name })).toBeOnTheScreen();
  expect(screen.getByRole('tab', { selected: true })).toHaveAccessibleName(name);
}

function expectDetail() {
  expect(screen.getByRole('header')).toHaveTextContent('Une tâche');
  expect(screen.queryAllByRole('tab')).toHaveLength(0);
}

test.each([
  ['Inbox', 'Inbox'],
  ['Réglages', 'Reglages'],
])('onglet %s : écrit en base, rouvert au lancement suivant', async (name, tab) => {
  const first = await launch();
  expectTab('Aujourd’hui');
  await press(name);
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
  await tap('Ouvrir une tâche d’exemple');
  expect(await inBase(first.db)).toEqual([at('Aujourdhui', 'exemple')]);
  await first.quit();

  const second = await launch();
  expectDetail();
  await tap('Revenir');
  expectTab('Aujourd’hui');
  expect(await inBase(second.db)).toEqual([at('Aujourdhui')]);
});

test.each(['bouton', 'matériel'])(
  'tâche disparue : écran neutre, et le retour %s ramène à l’onglet d’origine',
  async (way) => {
    await stored(position('Inbox', 'tache-supprimee'));
    const { db } = await launch();

    expect(await db.getAll('SELECT id FROM tasks')).toEqual([]);
    expectDetail();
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
  ['état brut de React Navigation', '{"index":0,"routes":[{"name":"Inbox"}]}'],
])('position inutilisable, %s : départ sur Aujourd’hui, puis remplacée', async (_name, raw) => {
  await stored(raw);
  const { db } = await launch();

  expectTab('Aujourd’hui');
  expect(log).not.toHaveBeenCalled();
  await press('Réglages');
  expect(await inBase(db)).toEqual([at('Reglages')]);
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
  await press('Réglages');
  expectTab('Réglages');
});

test('lecture muette : fond uni, puis Aujourd’hui à la limite ; la réponse tardive ne déplace rien', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  await stored(position('Inbox'));
  let answer = () => {};
  const silence = new Promise<void>((resolve) => (answer = resolve));
  const { db } = await launch((db) => ({
    exec: async (sql) => (await silence, db.exec(sql)),
    getAll: (sql, params) => db.getAll(sql, params),
  }));

  await act(async () => jest.advanceTimersByTime(LOAD_LIMIT_MS - 1));
  expect(screen.queryAllByRole('header')).toHaveLength(0);
  await act(async () => jest.advanceTimersByTime(1));
  expectTab('Aujourd’hui');

  // La base ne répond toujours pas : la navigation n'attend pas ses écritures.
  await press('Réglages');
  expectTab('Réglages');

  await act(async () => {
    answer();
    await new Promise((resolve) => setImmediate(resolve));
  });
  expectTab('Réglages');
  expect(await inBase(db)).toEqual([at('Reglages')]);
});

test('lecture normale : rien n’attend la limite, aucun minuteur ne reste', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  const clear = jest.spyOn(globalThis, 'clearTimeout');
  await stored(position('Inbox'));
  await launch();
  expectTab('Inbox');
  expect(clear).toHaveBeenCalled();
});

test('écriture refusée : journalisée, la navigation continue, le changement suivant s’écrit', async () => {
  const { db } = await launch();
  await db.exec(
    "CREATE TRIGGER refus BEFORE INSERT ON settings BEGIN SELECT RAISE(ABORT, 'refus'); END",
  );
  await press('Inbox');
  expectTab('Inbox');
  expect(log.mock.calls).toEqual([
    ['Position non enregistrée', expect.objectContaining({ reason: 'refused' })],
  ]);
  expect(await inBase(db)).toEqual([]);

  await db.exec('DROP TRIGGER refus');
  await press('Réglages');
  expect(await inBase(db)).toEqual([at('Reglages')]);
});

test('une écriture par changement : aucune au démarrage, ni au rendu, ni sur l’onglet ouvert', async () => {
  await stored(position('Inbox'));
  const { save, settings } = await launch();
  expect(save).not.toHaveBeenCalled();

  await press('Inbox');
  await act(async () => settings.setState({ values: {} }));
  expect(save).not.toHaveBeenCalled();

  await press('Aujourd’hui');
  await tap('Ouvrir une tâche d’exemple');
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

test('premier lancement sans rien toucher : aucune écriture', async () => {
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
  await press('Réglages');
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
  await press('Réglages');
  expect(await inBase(first.db)).toEqual([at('Reglages')]);
  await press('Aujourd’hui');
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
    await tap('Ouvrir une tâche d’exemple');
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
