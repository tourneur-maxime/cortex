import { createNavigationContainerRef } from '@react-navigation/native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { mkdtempSync, rmSync } from 'node:fs';
import { Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';

import type { Database } from '../db/database';
import { insertTask } from '../db/queries/tasks';
import { cutAfter, openMigrated } from '../db/testing/appDatabase';
import type { NodeDatabase } from '../db/testing/nodeDatabase';
import { SLOW_SAVE_MS, useDraft } from '../lib/capture';
import { BATCH } from '../lib/useInbox';
import { SLOW_MS } from '../lib/useReading';
import { detailClosed } from '../lib/useToday';
import { useWrites } from '../lib/writes';
import { Navigation } from '../navigation/Navigation';
import type { StackParams } from '../navigation/routes';
import { useCaptures } from '../stores/useCaptures';
import { useTasks } from '../stores/useTasks';

/** Ce que rend l'ouverture de la base. La vraie file de `storage`, sur un vrai SQLite. */
const mockOpen = jest.fn<Promise<Database>, []>();
jest.mock('../db/open', () => {
  const { createStorage } = jest.requireActual('../db/storage');
  return { storage: createStorage(() => mockOpen()) };
});

/** Compte les dessins de cartes : une par capture affichée. */
let mockCards = 0;
jest.mock('../components/Carte', () => {
  const { Carte } = jest.requireActual('../components/Carte');
  return { Carte: (props: object) => (mockCards++, (<Carte {...props} />)) };
});

const INTRO = 'Tout ce qui te passe par la tête peut se poser ici.';
const FIELD = 'Ce que tu as en tête';
const HINT = 'Une idée par ligne';
const SAVE = 'Je pose ça ici';
const SAVED = 'C’est capturé ✓';
const SAVING_SLOWLY = 'L’enregistrement prend son temps. Voici ton texte en attendant.';
const NOT_SAVED = 'Ton texte n’a pas pu s’enregistrer. Il est revenu dans le champ.';
const WAITING = 'Ta liste arrive.';
const SLOW =
  'Ta liste prend son temps. Tu peux revenir plus tard, elle s’affichera dès que possible.';
const REFUSED = 'Ta liste n’a pas pu s’afficher. Rien n’a été effacé.';
const EMPTY = 'Rien de posé ici pour l’instant.';
const PLAN = 'À faire maintenant';
const PLANNED = 'C’est prévu pour maintenant.';
const PLANNING_SLOWLY = 'L’enregistrement prend son temps.';
const NOT_PLANNED = 'Ce n’est pas enregistré. Ton texte est toujours ici.';
/** Le temps pendant lequel un appui vise encore ce qui était là. En dur : le changer se voit. */
const SAME_TAP = 500;
const TABS = 3;

let folder: string;
let db: NodeDatabase;
let log: jest.SpyInstance;
let announce: jest.SpyInstance;
let network: jest.SpyInstance[];
let appState: (state: AppStateStatus) => void;
const unhandled = jest.fn();

/** Ce que l'arrêt de l'app efface : tout ce qui n'est pas en base. */
function forget() {
  useCaptures.setState(useCaptures.getInitialState(), true);
  useDraft.setState(useDraft.getInitialState(), true);
  useWrites.setState(useWrites.getInitialState(), true);
  detailClosed(-Infinity);
  // Aujourd'hui n'a rien à lire : la base n'est appelée que par l'Inbox.
  useTasks.setState({ ...useTasks.getInitialState(), loaded: true });
}

beforeEach(async () => {
  jest.useFakeTimers({
    now: new Date(2027, 0, 5, 9),
    doNotFake: ['nextTick', 'setImmediate', 'performance'],
  });
  folder = mkdtempSync(join(tmpdir(), 'cortex-inbox-'));
  db = await openMigrated(join(folder, 'cortex.db'));
  mockOpen.mockReset().mockImplementation(async () => db);
  forget();
  log = jest.spyOn(console, 'error').mockImplementation(() => {});
  // Déjà un faux dans le réglage de Jest, que `restoreAllMocks` ne vide pas.
  announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
  const offline = () => {
    throw new Error('hors ligne');
  };
  // XMLHttpRequest n'existe pas sous Jest : restent `fetch` et les connexions de Node.
  network = [
    jest.spyOn(globalThis, 'fetch').mockImplementation(offline),
    jest.spyOn(Socket.prototype, 'connect').mockImplementation(offline),
  ];
  const listeners = new Set<(state: AppStateStatus) => void>();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    listeners.add(listener);
    return { remove: () => listeners.delete(listener) } as never;
  });
  appState = (state) => listeners.forEach((listener) => listener(state));
  process.on('unhandledRejection', unhandled);
});

afterEach(async () => {
  answerLate();
  await new Promise((resolve) => setImmediate(resolve));
  expect(unhandled).not.toHaveBeenCalled();
  process.off('unhandledRejection', unhandled);
  unhandled.mockClear();
  // Hors ligne : aucun test de ce fichier n'a tenté `fetch` ni une connexion TCP.
  for (const way of network) expect(way).not.toHaveBeenCalled();
  jest.useRealTimers();
  jest.restoreAllMocks();
  db.close();
  rmSync(folder, { recursive: true });
});

/** L'app, ouverte sur l'Inbox. */
async function show() {
  const view = await render(
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <Navigation ref={createNavigationContainerRef<StackParams>()} />
    </SafeAreaProvider>,
  );
  await tap('Inbox');
  return view;
}

/** L'app est arrêtée puis relancée : la mémoire est vide, le fichier de la base est relu. */
async function relaunch(view: { unmount: () => Promise<void> }) {
  await view.unmount();
  db.close();
  db = await openMigrated(join(folder, 'cortex.db'));
  mockOpen.mockImplementation(async () => db);
  forget();
  return show();
}

const tap = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const field = () => screen.getByLabelText(FIELD);
const button = () => screen.getByRole('button', { name: SAVE });
const type = (text: string) => fireEvent.changeText(field(), text);
const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const note = async (text: string) => {
  await type(text);
  await tap(SAVE);
};

type Node = NonNullable<typeof screen.root>;
const read = (node: Node | string): string[] =>
  typeof node === 'string' ? [node] : node.children.flatMap((child) => read(child as Node));
/** Chaque texte de l'Inbox, dans l'ordre : Aujourd'hui, resté monté, est avant ; la barre, après. */
function texts() {
  const all = read(screen.root!);
  return all.slice(all.indexOf('Inbox'), -TABS);
}
/** Les captures affichées : ce qui n'est pas un texte de l'écran. */
const ours = [
  ...['Inbox', INTRO, FIELD, SAVE, SAVED, SAVING_SLOWLY, NOT_SAVED, EMPTY],
  ...[PLAN, PLANNED, PLANNING_SLOWLY, NOT_PLANNED],
];
const listed = () => texts().filter((text) => !ours.includes(text));
const inBase = async () =>
  (await db.getAll<{ raw: string }>('SELECT raw FROM captures ORDER BY rowid')).map(
    ({ raw }) => raw,
  );

/** Une base qui se tait jusqu'à `answer()`, ou jusqu'à la fin du test : la file est partagée. */
let answerLate = () => {};
function silence(at = '') {
  let answer = () => {};
  const silent = new Promise<void>((resolve) => (answer = answerLate = resolve));
  mockOpen.mockImplementation(async () => ({
    exec: async (sql) => {
      if (sql.startsWith(at)) await silent;
      return db.exec(sql);
    },
    getAll: (sql, params) => db.getAll(sql, params),
  }));
  return () => act(async () => answer());
}

const refuseWrites = () =>
  db.exec("CREATE TRIGGER refus BEFORE INSERT ON captures BEGIN SELECT RAISE(ABORT, 'refus'); END");

test('au départ : le champ, le bouton au repos, et un texte pour la liste vide', async () => {
  await show();
  expect(texts()).toEqual(['Inbox', INTRO, FIELD, SAVE, EMPTY]);
  expect(screen.getAllByRole('header')).toHaveLength(1);
  expect(field().props.placeholder).toBe(HINT);
  expect(button()).toBeDisabled();
});

test.each([
  ['une ligne', 'du pain', ['du pain']],
  ['trois lignes', 'du pain\nrappeler maman\ntrier le garage', null],
  ['des lignes vides et des espaces', '\n  du pain \n\n \t\nmaman\n', ['du pain', 'maman']],
  ['deux lignes identiques', 'du pain\ndu pain', ['du pain', 'du pain']],
  ['emoji et apostrophes', 'l’été d\'"Ana" 👩🏽‍🚀', ['l’été d\'"Ana" 👩🏽‍🚀']],
])('%s : un appui enregistre, le champ est prêt pour la suite', async (_name, text, expected) => {
  const lines = expected ?? text.split('\n');
  await show();
  await note(text);

  expect(await inBase()).toEqual(lines);
  // La dernière notée en haut, aussi au sein d'un même envoi.
  expect(listed()).toEqual([...lines].reverse());
  // Le même champ, vidé, toujours modifiable : aucun autre geste avant la suivante.
  expect(field()).toHaveDisplayValue('');
  expect(field().props.editable).toBe(true);
  expect(screen.getByText(SAVED)).toBeOnTheScreen();
  expect(screen.queryByText(EMPTY)).toBeNull();
  expect(announce.mock.calls).toEqual([[SAVED]]);
  // Deux passages en base : la lecture, et une seule écriture pour tout le texte.
  expect(mockOpen).toHaveBeenCalledTimes(2);
  expect(await db.getAll('SELECT * FROM tasks')).toEqual([]);
  // Ni refus, ni avertissement de React sur deux lignes identiques.
  expect(log).not.toHaveBeenCalled();
});

test.each(['', '  \n\t\n ', '\u200b\n\u2060'])(
  'rien à noter (%j) : bouton au repos, rien en base',
  async (text) => {
    await show();
    await type(text);
    expect(button()).toBeDisabled();
    await tap(SAVE);
    await act(async () => useDraft.getState().save());
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(SAVED)).toBeNull();
  },
);

test('plusieurs envois, puis l’app relancée : tout est là, le plus récent en haut', async () => {
  const view = await show();
  await note('a\nb');
  await note('c');
  expect(listed()).toEqual(['c', 'b', 'a']);
  await relaunch(view);
  expect(listed()).toEqual(['c', 'b', 'a']);
  expect(screen.queryByText(SAVED)).toBeNull();
});

test('écriture refusée : le texte revient dans le champ, et le même bouton réessaie', async () => {
  await show();
  await refuseWrites();
  const text = '  du pain\n\nrappeler maman ';
  await note(text);

  expect(field()).toHaveDisplayValue(text);
  expect(await inBase()).toEqual([]);
  expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();
  expect(screen.getByText(EMPTY)).toBeOnTheScreen();
  expect(announce.mock.calls).toEqual([[NOT_SAVED]]);
  expect(log.mock.calls).toEqual([
    ['Captures non enregistrées', expect.objectContaining({ reason: 'refused' })],
  ]);

  // Un second refus se dit aussi à voix haute.
  await tap(SAVE);
  expect(announce).toHaveBeenCalledTimes(2);
  await db.exec('DROP TRIGGER refus');
  await tap(SAVE);
  expect(await inBase()).toEqual(['du pain', 'rappeler maman']);
  expect(field()).toHaveDisplayValue('');
  expect(screen.queryByText(NOT_SAVED)).toBeNull();
});

test('le message du refus suit le texte : il reste quand on le complète, part quand on l’efface', async () => {
  await show();
  await refuseWrites();
  await note('du pain');
  await type('du pain et du lait');
  expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();
  await tap('Réglages');
  await tap('Inbox');
  expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();
  await type('');
  expect(screen.queryByText(NOT_SAVED)).toBeNull();
});

// Trois lignes font cinq appels : BEGIN, trois INSERT, COMMIT.
test.each([0, 2, 4, 5])(
  'trois lignes, base coupée après %i appels : toutes ou aucune, et aucune perdue',
  async (limit) => {
    const view = await show();
    mockOpen.mockImplementation(async () => cutAfter(db, limit).db);
    await note('a\nb\nc');
    const saved = limit === 5;
    expect(field()).toHaveDisplayValue(saved ? '' : 'a\nb\nc');
    await relaunch(view);
    expect(listed()).toEqual(saved ? ['c', 'b', 'a'] : []);
  },
);

test('deux appuis dans le même instant, puis un troisième : une seule capture', async () => {
  await show();
  await type('du pain');
  const { onClick } = button().props;
  const event = { stopPropagation: () => {}, nativeEvent: {} };
  await act(async () => [onClick(event), onClick(event)]);
  await tap(SAVE);
  expect(await inBase()).toEqual(['du pain']);
  expect(mockOpen).toHaveBeenCalledTimes(2);
});

test('base muette : après 1 s, le message le dit et montre le texte, un autre appui n’ajoute rien', async () => {
  await show();
  const answer = silence();
  await note('du pain\nmaman');
  // Le champ est libre tout de suite, et reste modifiable : le clavier ne se ferme pas.
  expect(field()).toHaveDisplayValue('');
  expect(field().props.editable).toBe(true);
  await pass(SLOW_SAVE_MS - 1);
  expect(screen.queryByText(SAVING_SLOWLY)).toBeNull();
  // Presque toujours, la base répond avant : la carte ne ferait que clignoter.
  expect(screen.queryByText('du pain\nmaman')).toBeNull();
  await pass(1);
  expect(screen.getByText(SAVING_SLOWLY)).toBeOnTheScreen();
  expect(screen.getByText('du pain\nmaman').props.selectable).toBe(true);

  await type('du lait');
  expect(screen.getByText('du pain\nmaman')).toBeOnTheScreen();
  expect(button()).toBeDisabled();
  await tap(SAVE);
  await act(async () => useDraft.getState().save());

  await answer();
  expect(await inBase()).toEqual(['du pain', 'maman']);
  expect(screen.getByText(SAVED)).toBeOnTheScreen();
  expect(screen.queryByText('du pain\nmaman')).toBeNull();
  expect(mockOpen).toHaveBeenCalledTimes(2);

  // Le second texte attendait dans le champ, entier.
  expect(button()).toBeEnabled();
  await tap(SAVE);
  expect(await inBase()).toEqual(['du pain', 'maman', 'du lait']);
});

test.each(['an', 'rappeler maman', 'rappeler mam', ''])(
  'saisie pendant l’écriture, %j : la capture est le texte vu à l’appui, la saisie reste entière',
  async (typed) => {
    await show();
    const answer = silence();
    await note('rappeler mam');
    await type(typed);
    await answer();
    expect(await inBase()).toEqual(['rappeler mam']);
    expect(field()).toHaveDisplayValue(typed);
  },
);

test.each([
  ['laissé vide', '', 'du pain\nmaman'],
  ['rempli d’espaces', ' \n ', 'du pain\nmaman'],
  ['rempli d’autre chose', 'le garage', 'du pain\nmaman\nle garage'],
  ['avec une seule des lignes', 'maman', 'du pain\nmaman'],
  ['avec le texte et une suite', 'du pain\nmaman\nle garage', 'du pain\nmaman\nle garage'],
  ['avec une ligne avant le texte', 'le garage\ndu pain\nmaman', 'le garage\ndu pain\nmaman'],
])('champ %s pendant une écriture ensuite refusée : rien ne manque', async (_name, typed, left) => {
  await show();
  await refuseWrites();
  const answer = silence();
  await note('du pain\nmaman');
  await type(typed);
  await answer();
  expect(await inBase()).toEqual([]);
  expect(field()).toHaveDisplayValue(left);
  expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();

  await db.exec('DROP TRIGGER refus');
  await tap(SAVE);
  expect(await inBase()).toEqual(left.split('\n'));
});

test('texte en cours : gardé d’un onglet à l’autre et si l’écran est remonté, pas si l’app s’arrête', async () => {
  const view = await show();
  await type('du pain');
  await tap('Aujourd’hui');
  await tap('Inbox');
  expect(field()).toHaveDisplayValue('du pain');

  await view.unmount();
  const again = await show();
  expect(field()).toHaveDisplayValue('du pain');
  // QUESTIONS.md 32 : le brouillon n'est pas enregistré.
  await relaunch(again);
  expect(field()).toHaveDisplayValue('');
});

test('écran quitté pendant l’écriture : elle va au bout, la confirmation attend puis s’efface', async () => {
  await show();
  const answer = silence();
  await note('du pain');
  await tap('Aujourd’hui');
  await answer();
  expect(await inBase()).toEqual(['du pain']);
  await tap('Inbox');
  expect(listed()).toEqual(['du pain']);
  expect(screen.getByText(SAVED)).toBeOnTheScreen();
  await act(async () => appState('background'));
  await act(async () => appState('active'));
  expect(screen.queryByText(SAVED)).toBeNull();
});

test('la confirmation reste, sans message de lenteur après coup, et s’efface dès que la saisie reprend', async () => {
  await show();
  await note('du pain');
  await pass(SLOW_SAVE_MS);
  expect(screen.getByText(SAVED)).toBeOnTheScreen();
  await type('m');
  expect(screen.queryByText(SAVED)).toBeNull();
});

test('10 000 caractères sur une ligne : enregistrés et affichés en entier', async () => {
  await show();
  const long = 'mot '.repeat(2500).trim() + '.';
  await note(long);
  expect(await inBase()).toEqual([long]);
  expect(listed()).toEqual([long]);
  expect(screen.getByText(long).props.numberOfLines).toBeUndefined();
});

test('500 lignes : toutes en base, affichées par lots', async () => {
  await show();
  await note(Array.from({ length: 500 }, (_, i) => `ligne ${i}`).join('\n'));
  expect(await inBase()).toHaveLength(500);
  const shown = () => listed().filter((text) => text.startsWith('ligne '));
  expect(shown()).toHaveLength(BATCH);
  expect(shown()[0]).toBe('ligne 499');
  await tap('Voir la suite');
  expect(shown()).toHaveLength(2 * BATCH);
});

test('plus de deux lots, puis l’app relancée : toutes se relisent', async () => {
  const view = await show();
  const lines = Array.from({ length: 2 * BATCH + 1 }, (_, i) => `ligne ${i}`);
  await note(lines.join('\n'));
  await relaunch(view);
  await tap('Voir la suite');
  await tap('Voir la suite');
  expect(listed()).toEqual([...lines].reverse());
});

test('un lot exact s’affiche sans « Voir la suite »', async () => {
  await show();
  await note(Array.from({ length: BATCH }, (_, i) => `ligne ${i}`).join('\n'));
  expect(listed()).toHaveLength(BATCH);
});

test('taper ne redessine pas la liste', async () => {
  await show();
  await note('a\nb\nc');
  const before = mockCards;
  expect(before).toBeGreaterThan(0);
  await type('d');
  expect(mockCards).toBe(before);
});

test('un appui sur le bouton au repos ne remonte pas à la page, qui fermerait le clavier', async () => {
  await show();
  expect(button().parent!.props.onStartShouldSetResponder()).toBe(true);
  // Aucun envoi ne retire le focus : rien ne démonte le champ ni ne ferme le clavier.
  const before = field();
  await note('du pain');
  expect(field()).toBe(before);
});

test('lecture lente, puis muette : les textes le disent, et noter reste possible', async () => {
  const answer = silence();
  await show();
  expect(screen.getByText(WAITING)).toBeOnTheScreen();
  await pass(SLOW_MS);
  expect(screen.getByText(SLOW)).toBeOnTheScreen();
  await note('du pain');
  await answer();
  expect(listed()).toEqual(['du pain']);
});

test('lecture refusée : texte neutre, noter marche encore, Réessayer montre tout', async () => {
  mockOpen.mockRejectedValueOnce(new Error('disque'));
  await show();
  expect(screen.getByText(REFUSED)).toBeOnTheScreen();
  expect(log.mock.calls).toEqual([
    ['Captures non lues', expect.objectContaining({ reason: 'unavailable' })],
  ]);
  await note('du pain');
  expect(screen.getByText(SAVED)).toBeOnTheScreen();
  expect(screen.getByText(REFUSED)).toBeOnTheScreen();
  await tap('Réessayer');
  expect(listed()).toEqual(['du pain']);
  expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull();
});

test('lecture refusée : revenir sur l’écran réessaie', async () => {
  mockOpen.mockRejectedValueOnce(new Error('disque'));
  await show();
  await tap('Aujourd’hui');
  await tap('Inbox');
  expect(screen.getByText(EMPTY)).toBeOnTheScreen();
});

/** Les cartes, de haut en bas : le texte, puis ce qu'il y a dessous. */
function cards() {
  const found: string[][] = [];
  for (const text of texts().slice(texts().indexOf(SAVE) + 1))
    if (ours.includes(text)) found.at(-1)?.push(text);
    else found.push([text]);
  return found;
}
/** « À faire maintenant » sous ce texte. */
const planButton = (raw: string) => screen.getByRole('button', { name: `${PLAN} : ${raw}` });
const plan = async (raw: string) => {
  await pass(SAME_TAP);
  await fireEvent.press(planButton(raw));
};
/** Les tâches et les captures en base. */
const bothInBase = async () => ({
  tasks: (await db.getAll<{ title: string }>('SELECT title FROM tasks ORDER BY rowid')).map(
    ({ title }) => title,
  ),
  waiting: (
    await db.getAll<{ raw: string }>('SELECT raw FROM captures WHERE processed = 0 ORDER BY rowid')
  ).map(({ raw }) => raw),
});
/** L'Inbox avec « a », « b » et « c », « c » en haut. */
async function showThree() {
  const view = await show();
  await note('a\nb\nc');
  await type('');
  announce.mockClear();
  mockOpen.mockClear();
  return view;
}
const refusePlans = () =>
  db.exec("CREATE TRIGGER refus BEFORE UPDATE ON captures BEGIN SELECT RAISE(ABORT, 'non'); END");

test('« À faire maintenant » : dit après COMMIT seulement, la carte garde sa place', async () => {
  await showThree();
  expect(cards()).toEqual([
    ['c', PLAN],
    ['b', PLAN],
    ['a', PLAN],
  ]);
  const answer = silence('COMMIT');
  await plan('b');
  expect(planButton('b')).toBeDisabled();
  expect(planButton('a')).toBeEnabled();
  // Tout est écrit, sauf le COMMIT : rien n'est encore vrai.
  await pass(999);
  expect(cards()[1]).toEqual(['b', PLAN]);
  await pass(1);
  expect(cards()[1]).toEqual(['b', PLAN, PLANNING_SLOWLY]);
  await answer();

  expect(cards()).toEqual([
    ['c', PLAN],
    ['b', PLANNED],
    ['a', PLAN],
  ]);
  expect(await bothInBase()).toEqual({ tasks: ['b'], waiting: ['a', 'c'] });
  expect(announce.mock.calls).toEqual([[PLANNING_SLOWLY], [PLANNED]]);
  expect(screen.getByText(PLANNED)).toHaveStyle({ minHeight: 48 });
  expect(mockOpen).toHaveBeenCalledTimes(1);
});

test.each(['lues', 'pas encore lues'])(
  'tâches %s : la tâche créée est sur Aujourd’hui, après les autres',
  async (when) => {
    const now = new Date().toISOString();
    for (const id of ['Avant 1', 'Avant 2'])
      await insertTask(db, { title: id, bucket: 'now' }, id, now);
    useTasks.setState(useTasks.getInitialState(), true);
    await show();
    // L'app rouverte sur l'Inbox n'a pas lu les tâches.
    if (when === 'pas encore lues')
      await act(async () => useTasks.setState(useTasks.getInitialState(), true));
    await note('b');
    await plan('b');
    await tap('Aujourd’hui');
    const today = read(screen.root!).filter((text) => ['Avant 1', 'Avant 2', 'b'].includes(text));
    expect(today.slice(0, 3)).toEqual(['Avant 1', 'Avant 2', 'b']);
    expect(screen.getByRole('checkbox', { name: 'b' })).toBeOnTheScreen();
  },
);

test.each(['d’onglet', 'd’app'])(
  'changement %s : la carte prévue s’en va, les autres restent',
  async (way) => {
    await showThree();
    await plan('b');
    await plan('c');
    expect(cards()).toEqual([
      ['c', PLANNED],
      ['b', PLANNED],
      ['a', PLAN],
    ]);
    if (way === 'd’app') {
      await act(async () => appState('background'));
      await act(async () => appState('active'));
    } else {
      await tap('Aujourd’hui');
      await tap('Inbox');
    }
    expect(cards()).toEqual([['a', PLAN]]);
  },
);

test('deux appuis dans le même instant, puis un autre pendant l’écriture : une seule tâche', async () => {
  await showThree();
  const answer = silence('COMMIT');
  await pass(SAME_TAP);
  const { onClick } = planButton('b').props;
  const event = { stopPropagation: () => {}, nativeEvent: {} };
  await act(async () => [onClick(event), onClick(event)]);
  await plan('b');
  await answer();
  expect(await bothInBase()).toEqual({ tasks: ['b'], waiting: ['a', 'c'] });
  expect(mockOpen).toHaveBeenCalledTimes(1);
  expect(log).not.toHaveBeenCalled();
});

test('deux cartes touchées l’une après l’autre, sans attendre : deux tâches', async () => {
  await showThree();
  await plan('b');
  await fireEvent.press(planButton('a'));
  expect(await bothInBase()).toEqual({ tasks: ['b', 'a'], waiting: ['c'] });
});

test('refusée : rien n’a changé en base, le texte le dit, le même bouton réessaie', async () => {
  await showThree();
  await refusePlans();
  await plan('b');
  expect(cards()).toEqual([
    ['c', PLAN],
    ['b', PLAN, NOT_PLANNED],
    ['a', PLAN],
  ]);
  expect(await bothInBase()).toEqual({ tasks: [], waiting: ['a', 'b', 'c'] });
  expect(announce.mock.calls).toEqual([[NOT_PLANNED]]);
  await db.exec('DROP TRIGGER refus');
  await plan('b');
  expect(cards()[1]).toEqual(['b', PLANNED]);
  expect(await bothInBase()).toEqual({ tasks: ['b'], waiting: ['a', 'c'] });
});

test('refus arrivé pendant l’absence : il attend, puis s’efface au départ, sans toucher aux tâches', async () => {
  await showThree();
  await refusePlans();
  const answer = silence('BEGIN');
  await plan('b');
  await tap('Aujourd’hui');
  await answer();
  await act(async () =>
    useWrites.setState(({ marks }) => ({ marks: { ...marks, 't/status': 'refused' } })),
  );
  await tap('Inbox');
  expect(cards()[1]).toEqual(['b', PLAN, NOT_PLANNED]);
  await tap('Aujourd’hui');
  await tap('Inbox');
  expect(cards()[1]).toEqual(['b', PLAN]);
  expect(useWrites.getState().marks['t/status']).toBe('refused');
});

test.each(['après', 'avant'])('écrite %s le retour sur l’Inbox', async (when) => {
  await showThree();
  const answer = silence('COMMIT');
  await plan('b');
  await tap('Aujourd’hui');
  if (when === 'avant') await answer();
  await tap('Inbox');
  await answer();
  // Partie entre-temps, la tâche a pu être faite ou supprimée : « C'est prévu » ne se dit plus.
  expect(cards()).toEqual(
    when === 'avant'
      ? [
          ['c', PLAN],
          ['a', PLAN],
        ]
      : [
          ['c', PLAN],
          ['b', PLANNED],
          ['a', PLAN],
        ],
  );
  expect(await bothInBase()).toEqual({ tasks: ['b'], waiting: ['a', 'c'] });
});

// BEGIN, SELECT, INSERT, UPDATE, COMMIT.
test.each([0, 1, 2, 3, 4, 5])(
  'app arrêtée après %i appels : la capture est ici, ou la tâche existe, jamais les deux',
  async (limit) => {
    const view = await showThree();
    mockOpen.mockImplementation(async () => cutAfter(db, limit).db);
    await plan('b');
    expect(cards()[1]).toEqual(limit === 5 ? ['b', PLANNED] : ['b', PLAN, NOT_PLANNED]);
    await relaunch(view);
    expect(listed()).toEqual(limit === 5 ? ['c', 'a'] : ['c', 'b', 'a']);
    expect((await bothInBase()).tasks).toEqual(limit === 5 ? ['b'] : []);
  },
);

test.each(['relue', 'pas relue'])(
  'capture partie de la base, %s : ni tâche, ni texte faux',
  async (then) => {
    await showThree();
    await plan('c');
    await db.exec("DELETE FROM captures WHERE raw = 'b'");
    mockOpen.mockImplementationOnce(async () => db);
    if (then === 'pas relue') mockOpen.mockRejectedValueOnce(new Error('disque'));
    await plan('b');
    // Relue, la carte s'en va, et avec elle celle déjà prévue.
    expect(cards()).toEqual(
      then === 'relue' ? [['a', PLAN]] : [['c', PLANNED], ['b'], ['a', PLAN]],
    );
    expect((await bothInBase()).tasks).toEqual(['c']);
    expect(log.mock.calls.map(([text]) => text)).toEqual(
      then === 'relue' ? ['Écriture non faite'] : ['Écriture non faite', 'Captures non relues'],
    );
    const marks = Object.values(useWrites.getState().marks).filter(Boolean);
    expect(marks).toEqual(then === 'relue' ? [] : ['missing']);
    if (then === 'pas relue') return;
    // « a » vient de monter sous le doigt.
    await fireEvent.press(planButton('a'));
    expect((await bothInBase()).tasks).toEqual(['c']);
  },
);

test('capture partie, entre la relecture et sa réponse : « C’est prévu » ne se dit pas un instant', async () => {
  await showThree();
  await db.exec("DELETE FROM captures WHERE raw = 'b'");
  const { load } = useCaptures.getState();
  const held = Promise.withResolvers<void>();
  await act(async () =>
    useCaptures.setState({
      load: async () => {
        await load();
        await held.promise;
      },
    }),
  );
  await plan('b');
  // Le store ne l'a plus, la marque dit encore pourquoi.
  expect(useCaptures.getState().captures).toHaveLength(2);
  expect(cards()).toEqual([['c', PLAN], ['b'], ['a', PLAN]]);
  await act(async () => held.resolve());
  expect(cards()).toEqual([
    ['c', PLAN],
    ['a', PLAN],
  ]);
  expect(announce).not.toHaveBeenCalled();
});

test('une capture ajoutée en haut pousse les cartes : les appuis attendent 500 ms', async () => {
  await showThree();
  await note('d');
  await pass(SAME_TAP - 1);
  await fireEvent.press(planButton('c'));
  expect((await bothInBase()).tasks).toEqual([]);
  await pass(1);
  await fireEvent.press(planButton('c'));
  expect((await bothInBase()).tasks).toEqual(['c']);
  // La suivante arrive au-dessus, la carte prévue garde sa place.
  await note('e');
  expect(listed()).toEqual(['e', 'd', 'c', 'b', 'a']);
});

test('« Voir la suite » touché deux fois : la carte arrivée dessous attend', async () => {
  await show();
  await note(Array.from({ length: BATCH + 1 }, (_, i) => `ligne ${i}`).join('\n'));
  await pass(SAME_TAP);
  await tap('Voir la suite');
  await fireEvent.press(planButton('ligne 0'));
  expect((await bothInBase()).tasks).toEqual([]);
});

test('l’horloge du téléphone recule : les cartes répondent toujours', async () => {
  await showThree();
  jest.setSystemTime(new Date(2027, 0, 5, 8));
  await fireEvent.press(planButton('b'));
  expect((await bothInBase()).tasks).toEqual(['b']);
});

/** docs/copy-tone.md : mots interdits, 15 mots au plus par phrase, un emoji au plus par écran. */
function expectTone() {
  const props = ['accessibilityLabel', 'placeholder'].flatMap((name) =>
    screen
      .root!.queryAll((node) => typeof node.props[name] === 'string')
      .map((node) => node.props[name] as string),
  );
  const all = [...texts(), ...props];
  expect(all).toContain(HINT);
  for (const text of all) {
    expect(text).not.toMatch(
      /échec|échou|rat[ée]|retard|oubli|bris[ée]|devrai|il fa(ut|llait)|erreur|dois|!/i,
    );
    // Rien n'annonce un tri qui n'existe pas (QUESTIONS.md 27).
    expect(text).not.toMatch(/tri(e|é|er|ée|ées|és)?\b|cette nuit|\bIA\b/i);
    for (const phrase of text.split(/[.?]/))
      expect(phrase.split(/\s+/).filter((word) => /\p{L}/u.test(word)).length).toBeLessThan(16);
  }
  const marks = all.join('').match(/\p{Extended_Pictographic}|✓/gu) ?? [];
  expect(marks.length).toBeLessThanOrEqual(1);
}

test('chaque état de l’écran respecte le ton de docs/copy-tone.md', async () => {
  const check = (text: string) => {
    expect(screen.getByText(text)).toBeOnTheScreen();
    expectTone();
  };
  mockOpen.mockRejectedValueOnce(new Error('disque'));
  await show();
  check(REFUSED);
  const answer = silence();
  await tap('Réessayer');
  check(WAITING);
  await pass(SLOW_MS);
  check(SLOW);
  await answer();
  check(EMPTY);
  const late = silence();
  await note('du pain');
  await pass(SLOW_SAVE_MS);
  check(SAVING_SLOWLY);
  await late();
  check(SAVED);
  await refuseWrites();
  await note('maman');
  check(NOT_SAVED);
  await db.exec('DROP TRIGGER refus');
  await type('');
  await refusePlans();
  await plan('du pain');
  check(NOT_PLANNED);
  await db.exec('DROP TRIGGER refus');
  const lately = silence('COMMIT');
  await plan('du pain');
  await pass(1000);
  check(PLANNING_SLOWLY);
  await lately();
  check(PLANNED);
  await note(Array.from({ length: BATCH }, (_, i) => `ligne ${i}`).join('\n'));
  check('Voir la suite');
});
