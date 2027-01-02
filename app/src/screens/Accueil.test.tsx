import { pairs } from '@cortex/design-tokens';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';

import type { Database } from '../db/database';
import { createStorage } from '../db/storage';
import { cutAfter, openMigrated } from '../db/testing/appDatabase';
import type { NodeDatabase } from '../db/testing/nodeDatabase';
import { SAME_TAP_MS } from '../lib/useToday';
import { NavigationRestauree } from '../navigation/NavigationRestauree';
import { LOAD_LIMIT_MS } from '../navigation/position';
import { useCaptures } from '../stores/useCaptures';
import { createSettingsStore } from '../stores/useSettings';
import { useTasks } from '../stores/useTasks';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));

let mockBroken = false;
jest.mock('./Accueil', () => {
  const { Accueil } = jest.requireActual('./Accueil');
  return {
    Accueil: (props: object) => {
      if (mockBroken) throw new Error('écran cassé');
      return <Accueil {...props} />;
    },
  };
});

const QUESTION = 'Qu’est-ce qui te coûte le plus ?';
const LABELS = [
  'Commencer une tâche',
  'Sentir le temps passer',
  'Retrouver mes affaires',
  'Gérer trop de choses à la fois',
] as const;
const PASS = 'Je passe cette question';
const DONE = { onboarding_done: true };
const PASSED = { ...DONE, onboarding_answers: null };
const INBOX = { version: 1, tab: 'Inbox', taskId: null };

let folder: string;
let path: string;
let log: jest.SpyInstance;
const unhandled = jest.fn();
const opened: NodeDatabase[] = [];

beforeEach(() => {
  // Aucune limite ne court si un test ne l'avance pas : une machine lente ne change rien.
  jest.useFakeTimers({
    now: new Date(2027, 0, 5, 9),
    doNotFake: ['nextTick', 'setImmediate', 'performance'],
  });
  // Seuls les réglages passent par la base de ces tests.
  useTasks.setState({ ...useTasks.getInitialState(), loaded: true });
  useCaptures.setState({ ...useCaptures.getInitialState(), loaded: true });
  folder = mkdtempSync(join(tmpdir(), 'cortex-'));
  path = join(folder, 'cortex.db');
  log = jest.spyOn(console, 'error').mockImplementation(() => {});
  process.on('unhandledRejection', unhandled);
});

afterEach(async () => {
  // Node signale un rejet non géré une fois les microtâches vidées, avant le setImmediate suivant.
  await new Promise((resolve) => setImmediate(resolve));
  expect(unhandled).not.toHaveBeenCalled();
  process.off('unhandledRejection', unhandled);
  unhandled.mockClear();
  mockBroken = false;
  jest.useRealTimers();
  jest.restoreAllMocks();
  opened.splice(0).forEach((db) => db.close());
  rmSync(folder, { recursive: true });
});

/** Un lancement : connexion et store neufs. Rien ne survit que la base. */
async function launch(wrap: (db: NodeDatabase) => Database = (db) => db) {
  const db = await openMigrated(path);
  opened.push(db);
  const connection = wrap(db);
  const storage = createStorage(async () => connection);
  const settings = createSettingsStore(storage);
  const save = jest.spyOn(settings.getState(), 'saveAll');
  const show = () =>
    render(
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <NavigationRestauree settings={settings} />
      </SafeAreaProvider>,
    );
  const view = await show();
  return {
    db,
    settings,
    save,
    unmount: view.unmount,
    /** L'app rouverte sans que le téléphone l'ait arrêtée : même store, même connexion. */
    show,
    /** Attend que la file soit vide : une opération de plus passe après toutes les autres. */
    settled: () =>
      act(async () => {
        await storage.run(
          async () => {},
          () => {},
        );
      }),
    quit: async () => {
      await view.unmount();
      opened.splice(opened.indexOf(db), 1);
      db.close();
    },
  };
}

async function inBase(db: NodeDatabase) {
  const rows = await db.getAll<{ key: string; value: string }>('SELECT * FROM settings');
  return Object.fromEntries(rows.map(({ key, value }) => [key, JSON.parse(value) as unknown]));
}

/** Un lancement précédent a laissé l'Inbox ouverte. */
async function keepInbox() {
  const db = await openMigrated(path);
  await db.getAll('INSERT INTO settings VALUES (?, ?)', ['navigation', JSON.stringify(INBOX)]);
  db.close();
}

/** La base refuse toute écriture de réglage. */
const refuse = (db: NodeDatabase) =>
  db.exec("CREATE TRIGGER refus BEFORE INSERT ON settings BEGIN SELECT RAISE(ABORT, 'refus'); END");

const tap = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const tick = (name: string) => fireEvent.press(screen.getByRole('checkbox', { name }));
const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const checked = () =>
  screen.getAllByRole('checkbox').map((box) => box.props.accessibilityState.checked as boolean);

const expectWelcome = () => expect(screen.getByRole('header')).toHaveAccessibleName(QUESTION);
/** L'app, ouverte sur Aujourd'hui, sans rien de l'accueil. */
function expectApp() {
  expect(screen.getByRole('header')).toHaveAccessibleName('Mardi 5 janvier');
  expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
}

/** L'accueil est-il là au lancement suivant ? */
async function expectNext(welcome: boolean) {
  const next = await launch();
  if (welcome) {
    expectWelcome();
    expect(checked()).toEqual([false, false, false, false]);
  } else expectApp();
  await next.quit();
}

test('premier lancement : la question, rien de coché, rien d’écrit', async () => {
  const { save, db, quit } = await launch();

  expectWelcome();
  expect(checked()).toEqual([false, false, false, false]);
  expect(screen.queryByRole('button', { name: 'Inbox' })).toBeNull();
  expect(save).not.toHaveBeenCalled();
  expect(await inBase(db)).toEqual({});
  await quit();
  await expectNext(true);
});

test.each([
  ['passer sans rien cocher', [], PASS, PASSED],
  ['passer après avoir coché : la coche n’est pas gardée', [0], PASS, PASSED],
  ['continuer sans rien cocher', [], 'Continuer', { ...DONE, onboarding_answers: [] }],
  ['une case', [2], 'Continuer', { ...DONE, onboarding_answers: ['belongings'] }],
  ['cochée puis décochée', [1, 3, 1], 'Continuer', { ...DONE, onboarding_answers: ['overload'] }],
  [
    'quatre cases, dans le désordre',
    [3, 1, 0, 2],
    'Continuer',
    { ...DONE, onboarding_answers: ['start', 'time', 'belongings', 'overload'] },
  ],
])('%s : l’app s’ouvre, et l’accueil ne revient pas', async (_name, boxes, button, kept) => {
  const { db, save, settings, quit } = await launch();
  for (const box of boxes) await tick(LABELS[box]!);
  await tap(button);

  expectApp();
  expect(await inBase(db)).toEqual(kept);
  expect(settings.getState().values).toEqual(kept);
  expect(save).toHaveBeenCalledTimes(1);
  expect(log).not.toHaveBeenCalled();
  await quit();
  await expectNext(false);
});

test('seconde touche dans la demi-seconde : elle n’atteint pas l’app, la suivante oui', async () => {
  await launch();
  await tap('Continuer');
  await pass(SAME_TAP_MS - 1);
  await tap('Inbox');
  expectApp();

  await pass(1);
  await tap('Inbox');
  expect(screen.getByRole('header')).toHaveAccessibleName('Inbox');
});

test.each([
  ['Continuer', PASS, { ...DONE, onboarding_answers: ['start'] }],
  [PASS, 'Continuer', PASSED],
])('« %s » puis « %s » dans le même instant : le premier compte', async (one, two, kept) => {
  const { db, save } = await launch();
  await tick(LABELS[0]);
  const press = (name: string) =>
    screen.getByRole('button', { name }).props.onClick({ stopPropagation: () => {} });
  const both = [one, two, one].map((name) => () => press(name));
  await act(async () => both.forEach((go) => go()));

  expectApp();
  expect(save).toHaveBeenCalledTimes(1);
  expect(await inBase(db)).toEqual(kept);
});

test.each([
  ['vrai', 'true', false],
  ['faux', 'false', true],
  ['illisible', '{tru', true],
  ['"0"', '"0"', true],
  ['"false"', '"false"', true],
  ['1', '1', true],
  ['"true"', '"true"', true],
  ['null', 'null', true],
  ['chaîne vide', '""', true],
])('drapeau %s en base', async (_name, raw, welcome) => {
  const db = await openMigrated(path);
  await db.getAll('INSERT INTO settings VALUES (?, ?)', ['onboarding_done', raw]);
  db.close();
  await expectNext(welcome);
});

test('base déjà utilisée, sans drapeau : l’accueil une fois, puis l’onglet gardé', async () => {
  await keepInbox();

  const { db } = await launch();
  expectWelcome();
  await tap(PASS);
  expect(screen.getByRole('header')).toHaveAccessibleName('Inbox');
  expect(await inBase(db)).toEqual({ navigation: INBOX, ...PASSED });
});

test('lecture refusée : l’app s’ouvre sans accueil, qui vient au lancement suivant', async () => {
  const { save, quit } = await launch((db) => ({
    exec: (sql) => db.exec(sql),
    getAll: async () => {
      throw new Error('disk I/O error');
    },
  }));
  expectApp();
  expect(save).not.toHaveBeenCalled();
  await quit();
  await expectNext(true);
});

/** La base se tait à partir de `hush()`, jusqu'à `answer()`. */
function silence() {
  let wait = Promise.resolve();
  let answer = () => {};
  const hush = () => {
    wait = new Promise((resolve) => (answer = resolve));
  };
  const wrap = (db: NodeDatabase): Database => ({
    exec: async (sql) => (await wait, db.exec(sql)),
    getAll: (sql, params) => db.getAll(sql, params),
  });
  return { wrap, hush, answer: () => answer() };
}

test('lecture abandonnée : l’app s’ouvre, et une réponse tardive ne fait pas surgir l’accueil', async () => {
  const { wrap, hush, answer } = silence();
  hush();
  const { settings, settled, save, quit } = await launch(wrap);
  await pass(LOAD_LIMIT_MS);
  expectApp();

  answer();
  await settled();
  expect(settings.getState().loaded).toBe(true);
  expectApp();
  expect(save).not.toHaveBeenCalled();
  await quit();
  await expectNext(true);
});

test('écriture refusée : l’app s’ouvre, le refus est journalisé, l’accueil revient', async () => {
  const { db, quit } = await launch();
  await refuse(db);
  await tick(LABELS[0]);
  await tap('Continuer');

  expectApp();
  expect(log.mock.calls).toEqual([
    ['Accueil non enregistré', expect.objectContaining({ reason: 'refused' })],
  ]);
  expect(await inBase(db)).toEqual({});
  await pass(SAME_TAP_MS);
  await tap('Inbox');
  expect(screen.getByRole('header')).toHaveAccessibleName('Inbox');
  await db.exec('DROP TRIGGER refus');
  await quit();
  await expectNext(true);
});

test('écriture lente : l’app est déjà ouverte, rien ne change quand la base répond', async () => {
  const { wrap, hush, answer } = silence();
  const { db, settled, quit } = await launch(wrap);
  hush();
  await tap(PASS);
  expectApp();
  await pass(60_000);
  expectApp();
  expect(await inBase(db)).toEqual({});

  answer();
  await settled();
  expectApp();
  expect(await inBase(db)).toEqual(PASSED);
  await quit();
  await expectNext(false);
});

test('app démontée pendant l’écriture : elle va au bout, et son minuteur est annulé', async () => {
  const { wrap, hush, answer } = silence();
  const { db, settled, unmount, quit } = await launch(wrap);
  hush();
  const set = jest.spyOn(globalThis, 'setTimeout');
  const clear = jest.spyOn(globalThis, 'clearTimeout');
  await tap(PASS);
  const guard = set.mock.calls.findIndex(([, delay]) => delay === SAME_TAP_MS);
  const timer = set.mock.results[guard]!.value;
  expect(clear).not.toHaveBeenCalledWith(timer);
  await unmount();
  expect(clear).toHaveBeenCalledWith(timer);
  answer();
  await settled();
  expect(await inBase(db)).toEqual(PASSED);
  expect(log).not.toHaveBeenCalled();
  await quit();
  await expectNext(false);
});

// Lecture : BEGIN, SELECT, COMMIT. Écriture : BEGIN, deux INSERT, COMMIT, soit les appels 4 à 7.
test.each([
  [3, 'avant BEGIN', true],
  [4, 'avant les réponses', true],
  [5, 'entre les réponses et le drapeau', true],
  [6, 'avant COMMIT', true],
  [7, 'après COMMIT', false],
])('app arrêtée après %i appels, %s : l’accueil revient = %s', async (limit, _when, welcome) => {
  const first = await launch((db) => cutAfter(db, limit).db);
  await tick(LABELS[1]);
  await tap('Continuer');
  expectApp();
  await first.quit();

  const db = await openMigrated(path);
  expect(await inBase(db)).toEqual(welcome ? {} : { ...DONE, onboarding_answers: ['time'] });
  db.close();
  await expectNext(welcome);
});

test('app quittée au milieu : l’accueil revient, cases vides', async () => {
  const { db, quit } = await launch();
  await tick(LABELS[0]);
  await tick(LABELS[1]);
  expect(await inBase(db)).toEqual({});
  await quit();
  await expectNext(true);
});

test('mise en page : hors de la barre système, « Continuer » mis en avant, puis l’app en entier', async () => {
  await launch();
  const safe = screen.root!.queryAll(
    ({ props }) => StyleSheet.flatten(props.style)?.paddingBottom === 34,
  );
  expect(safe).toHaveLength(1);
  const main = { backgroundColor: pairs.filled.background };
  expect(screen.getByRole('button', { name: 'Continuer' })).toHaveStyle(main);
  expect(screen.getByRole('button', { name: PASS })).not.toHaveStyle(main);

  await tap(PASS);
  const [app] = screen.root!.queryAll(({ props }) => props.pointerEvents === 'none');
  expect(app).toHaveStyle({ flex: 1 });
});

test('accueil qui plante : l’app s’ouvre à la place gardée, rien n’est effacé, il est retenté', async () => {
  await keepInbox();
  mockBroken = true;
  for (let i = 0; i < 2; i++) {
    const { db, save, quit } = await launch();
    expect(screen.getByRole('header')).toHaveAccessibleName('Inbox');
    expect(save).not.toHaveBeenCalled();
    expect(await inBase(db)).toEqual({ navigation: INBOX });
    // Personne n'a touché l'accueil : aucun appui n'est retenu.
    await tap('Aujourd’hui');
    expectApp();
    await tap('Inbox');
    expect(save).toHaveBeenCalledTimes(2);
    expect(await inBase(db)).toEqual({ navigation: INBOX });
    await quit();
  }
  mockBroken = false;
  await expectNext(true);
});

test('app rouverte pendant une écriture muette : la question revient, la dernière réponse gagne', async () => {
  const { wrap, hush, answer } = silence();
  const { db, settled, unmount, show } = await launch(wrap);
  hush();
  await tick(LABELS[0]);
  await tap('Continuer');
  await unmount();
  await show();
  await pass(LOAD_LIMIT_MS);
  expectWelcome();
  await tap(PASS);

  answer();
  await settled();
  expect(await inBase(db)).toEqual(PASSED);
});

test('lecteur d’écran : titre, cases cochées ou non, boutons, et aucune annonce ajoutée', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await launch();
  await tick(LABELS[1]);

  expect(screen.getAllByRole('checkbox').map((box) => box.props.accessibilityLabel)).toEqual(
    LABELS,
  );
  expect(checked()).toEqual([false, true, false, false]);
  expect(screen.getAllByRole('button')).toHaveLength(2);
  // Le téléphone dit lui-même qu'une case est cochée : rien d'autre ne parle.
  const live = screen.root!.queryAll((node) => node.props.accessibilityLiveRegion !== undefined);
  expect(live).toHaveLength(0);
  await tap('Continuer');
  expect(announce).not.toHaveBeenCalled();
});

/** docs/copy-tone.md, AGENTS.md (5 et 8) : mots interdits, 15 mots au plus, ni emoji, ni soin, ni promesse. */
test('les textes de l’accueil respectent le ton', async () => {
  await launch();
  const texts = screen
    .root!.queryAll((node) => node.children.some((child) => typeof child === 'string'))
    .map((node) => node.children.join(''));

  expect(texts).toEqual([
    QUESTION,
    'Tu peux cocher ce qui te parle, ou passer.',
    ...LABELS,
    'Continuer',
    PASS,
  ]);
  for (const text of texts) {
    expect(text).not.toMatch(
      /échec|échou|rat[ée]|retard|oubli|bris[ée]|devrai|il fa(ut|llait)|erreur|dois|!/i,
    );
    expect(text).not.toMatch(
      /tdah|trouble|sympt|diagnos|trait|soin|rappel|régl|adapt|enregistr|skip|onboarding/i,
    );
    expect(text.split(/\s+/).filter((word) => /\p{L}/u.test(word)).length).toBeLessThan(16);
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
  }
});
