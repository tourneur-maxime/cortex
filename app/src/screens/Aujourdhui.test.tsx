import { createNavigationContainerRef } from '@react-navigation/native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AccessibilityInfo, AppState, type AppStateStatus, StyleSheet } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';

import type { Database } from '../db/database';
import { insertTask, type NewTask, setTaskStatus, type TaskStatus } from '../db/queries/tasks';
import { cutAfter, openMigrated, slow } from '../db/testing/appDatabase';
import type { NodeDatabase } from '../db/testing/nodeDatabase';
import { taskRow } from '../db/testing/tasks';
import { SLOW_MS } from '../lib/useReading';
import { detailClosed, SAME_TAP_MS } from '../lib/useToday';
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

const WAITING = 'Ta liste arrive.';
const SLOW =
  'Ta liste prend son temps. Tu peux revenir plus tard, elle s’affichera dès que possible.';
const REFUSED = 'Ta liste n’a pas pu s’afficher. Rien n’a été effacé.';
const DAY = 'Une seule chose à la fois. Le reste attend sagement.';
const EMPTY = 'Rien ne t’attend ici pour l’instant. Tu peux refermer l’app tranquillement.';
const ALL_DONE = 'C’est tout pour aujourd’hui. Tu peux en rester là.';
const NOT_SAVED = 'La case n’a pas pu s’enregistrer. Ta tâche est toujours là.';
const MAIN = 'Je m’y mets →';
const TICKED = 'Tu as coché :';
const UNDO = 'Je la remets';
const UNDOING_SLOWLY = 'L’enregistrement prend son temps.';
const NOT_BACK = 'Ta tâche n’a pas pu revenir. Elle est toujours cochée.';

let db: NodeDatabase;
let log: jest.SpyInstance;
let announce: jest.SpyInstance;
let appState: (state: AppStateStatus) => void;
let watching: () => number;
const unhandled = jest.fn();

beforeEach(async () => {
  // Mardi 5 janvier, 9 h, à l'heure locale de la machine, quel que soit son fuseau.
  jest.useFakeTimers({
    now: new Date(2027, 0, 5, 9),
    doNotFake: ['nextTick', 'setImmediate', 'performance'],
  });
  db = await openMigrated();
  mockOpen.mockReset().mockImplementation(async () => db);
  useTasks.setState(useTasks.getInitialState(), true);
  useWrites.setState(useWrites.getInitialState(), true);
  detailClosed(-Infinity);
  // L'Inbox, où ces tests font un détour, n'a rien à lire : les appels à la base sont ceux d'ici.
  useCaptures.setState({ ...useCaptures.getInitialState(), loaded: true });
  log = jest.spyOn(console, 'error').mockImplementation(() => {});
  // Déjà un faux dans le réglage de Jest, que `restoreAllMocks` ne vide pas.
  announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
  // React Navigation n'écoute pas AppState : les abonnés sont ceux de l'écran.
  const listeners = new Set<(state: AppStateStatus) => void>();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    listeners.add(listener);
    return { remove: () => listeners.delete(listener) } as never;
  });
  watching = () => listeners.size;
  appState = (state) => listeners.forEach((listener) => listener(state));
  process.on('unhandledRejection', unhandled);
});

afterEach(async () => {
  answerLate();
  await new Promise((resolve) => setImmediate(resolve));
  expect(unhandled).not.toHaveBeenCalled();
  process.off('unhandledRejection', unhandled);
  unhandled.mockClear();
  jest.useRealTimers();
  jest.restoreAllMocks();
  db.close();
});

/** Insère une tâche du jour, telle que B2 le fera. */
async function add(title: string, changes: Partial<NewTask> = {}, status: TaskStatus = 'open') {
  const now = new Date().toISOString();
  await insertTask(db, { title, bucket: 'now', ...changes }, title, now);
  if (status !== 'open') await setTaskStatus(db, title, status, now);
}
async function addMany(count: number) {
  for (let i = 1; i <= count; i++) await add(`Tâche ${i}`);
}

async function show() {
  const ref = createNavigationContainerRef<StackParams>();
  const view = await render(
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <Navigation ref={ref} />
    </SafeAreaProvider>,
  );
  return { ref, ...view };
}

const tap = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const box = (name: string) => screen.getByRole('checkbox', { name });
const tick = (name: string) => fireEvent.press(box(name));
const boxes = () => screen.queryAllByRole('checkbox').map((one) => one.props.accessibilityLabel);
const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
/** Une tâche cochée garde sa place jusque-là ; ensuite, une case déplacée attend autant. */
const pause = () => pass(SAME_TAP_MS);
const title = () => screen.getByRole('header').props.children;
const status = async (id: string) =>
  (await db.getAll<{ status: string }>('SELECT status FROM tasks WHERE id = ?', [id]))[0]?.status;

/** Chaque texte affiché, dans l'ordre de l'écran. */
type Node = NonNullable<typeof screen.root>;
function texts(node: Node | string = screen.root!): string[] {
  return typeof node === 'string' ? [node] : node.children.flatMap((child) => texts(child as Node));
}
/** Les tâches de la liste, sans celle de la ligne « Tu as coché : ». */
const visible = () => {
  const all = texts();
  const end = all.indexOf(TICKED);
  return all.slice(0, end < 0 ? undefined : end).filter((text) => text.startsWith('Tâche '));
};
/** La ligne sous la liste : le titre, puis ce qu'il y a dessous. Vide si elle n'y est pas. */
const line = () => {
  const all = texts();
  const from = all.indexOf(TICKED) + 1;
  const below = all.slice(from + 1, from + 3);
  return from
    ? [all[from], ...below.filter((text) => [UNDO, UNDOING_SLOWLY, NOT_BACK].includes(text))]
    : [];
};
const named = (from: number, to: number) =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => `Tâche ${from + i}`);

/** Le minuteur d'attente de la dernière lecture, et s'il a été annulé. */
function slowTimer() {
  const clear = jest.spyOn(globalThis, 'clearTimeout');
  const set = jest.spyOn(globalThis, 'setTimeout');
  return () => {
    const limit = set.mock.calls.findLastIndex(([, delay]) => delay === SLOW_MS);
    expect(limit).toBeGreaterThanOrEqual(0);
    return clear.mock.calls.some(([timer]) => timer === set.mock.results[limit]!.value);
  };
}

/** Une base qui se tait jusqu'à `answer()`, ou jusqu'à la fin du test : la file est partagée. */
let answerLate = () => {};
function silence() {
  let answer = () => {};
  const silent = new Promise<void>((resolve) => (answer = answerLate = resolve));
  mockOpen.mockImplementation(async () => ({
    exec: async (sql) => (await silent, db.exec(sql)),
    getAll: (sql, params) => db.getAll(sql, params),
  }));
  return () => act(async () => answer());
}

const refuseWrites = () =>
  db.exec("CREATE TRIGGER refus BEFORE UPDATE ON tasks BEGIN SELECT RAISE(ABORT, 'refus'); END");

test.each([
  [0, null, null],
  [1, null, null],
  [2, null, null],
  [3, null, null],
  [4, '+ 1 chose cachée', 'Replier'],
  [5, '+ 2 choses cachées', '+ 1 chose cachée · Replier'],
  [12, '+ 9 choses cachées', '+ 8 choses cachées · Replier'],
])('%i tâches du jour : 3 visibles au plus, 4 une fois déplié', async (count, closed, opened) => {
  await addMany(count);
  await show();

  expect(title()).toBe('Mardi 5 janvier');
  expect(screen.getByText(count ? DAY : EMPTY)).toBeOnTheScreen();
  expect(screen.queryAllByText('LA chose du moment')).toHaveLength(count ? 1 : 0);
  expect(screen.queryAllByRole('button', { name: MAIN })).toHaveLength(count ? 1 : 0);
  expect(visible()).toEqual(named(1, Math.min(count, 3)));
  expect(boxes()).toEqual(named(2, Math.min(count, 3)));
  if (!closed || !opened) {
    expect(screen.queryByText(/cachée|Replier/)).toBeNull();
    return;
  }

  // Un seul toucher ouvre ; le suivant referme.
  expect(screen.getByRole('button', { name: closed, expanded: false })).toBeOnTheScreen();
  await tap(closed);
  expect(visible()).toEqual(named(1, 4));
  expect(screen.getByRole('button', { name: opened, expanded: true })).toBeOnTheScreen();
  await tap(opened);
  expect(visible()).toEqual(named(1, 3));
  expect(screen.getByRole('button', { name: closed, expanded: false })).toBeOnTheScreen();
});

test('déplié, la 4e tâche est sous le repli : un second appui au même endroit ne coche rien', async () => {
  await addMany(5);
  await show();
  await tap('+ 2 choses cachées');
  const shown = texts();
  expect(shown.indexOf('Tâche 4')).toBe(shown.indexOf('+ 1 chose cachée · Replier') + 1);
});

test('le repli n’est pas mémorisé : refermé à l’ouverture suivante', async () => {
  await addMany(5);
  const first = await show();
  await tap('+ 2 choses cachées');
  await first.unmount();

  await show();
  expect(screen.getByRole('button', { name: '+ 2 choses cachées', expanded: false })).toBeTruthy();
  expect(await db.getAll('SELECT * FROM settings')).toEqual([]);
});

test('plus rien à replier : la prochaine tâche cachée reste repliée', async () => {
  await addMany(4);
  await show();
  await tap('+ 1 chose cachée');
  await tick('Tâche 2');
  await pause();
  expect(visible()).toEqual(['Tâche 1', 'Tâche 3', 'Tâche 4']);
  expect(screen.queryByText('Replier')).toBeNull();

  await act(async () => {
    await useTasks.getState().create({ title: 'Tâche 5', bucket: 'now' });
  });
  expect(visible()).toEqual(['Tâche 1', 'Tâche 3', 'Tâche 4']);
  expect(screen.getByText('+ 1 chose cachée')).toBeOnTheScreen();
});

test('les autres emplacements et statuts ne se voient pas, et une échéance passée ne se dit pas', async () => {
  for (const bucket of ['inbox', 'week', 'someday', 'idea'] as const)
    await add(`Tâche ${bucket}`, { bucket });
  await add('Tâche faite', {}, 'done');
  await add('Tâche abandonnée', {}, 'dropped');
  await add('Tâche du jour', { due_at: '2026-12-01T08:00:00.000Z', estimated_min: 25 });
  await show();

  const tabs = ['Aujourd’hui', 'Inbox', 'Réglages'];
  const main = ['LA chose du moment', 'Tâche du jour', '25 min', MAIN];
  expect(texts()).toEqual(['Mardi 5 janvier', DAY, ...main, ...tabs]);
});

test.each([null, 0])('durée estimée %s : aucune pilule', async (estimated_min) => {
  await add('Tâche 1', { estimated_min });
  await show();
  expect(screen.queryByText(/min$/)).toBeNull();
});

test('titre long, gros caractères, petit écran : rien n’est coupé, la durée passe dessous', async () => {
  // Jest ne met rien en page : ceci fixe les réglages, pas le rendu.
  const long = 'Tâche au titre très long, '.repeat(6);
  for (const name of [long, `${long}2`]) await add(name, { estimated_min: 90 });
  await show();
  expect(screen.getByText(long).parent).toHaveStyle({ flexDirection: 'row', flexWrap: 'wrap' });
  for (const name of [long, `${long}2`, '90 min', DAY]) {
    const { style, ...props } = screen.getByText(name).props;
    expect([props.numberOfLines, props.maxFontSizeMultiplier]).toEqual([undefined, undefined]);
    expect(props.allowFontScaling).not.toBe(false);
    expect(StyleSheet.flatten(style)).not.toHaveProperty('height');
  }
  expect(screen.getByText(long)).toHaveStyle({ flexShrink: 1 });
});

test('« Je m’y mets » ouvre le détail de la chose du moment ; au retour, la liste est là', async () => {
  await addMany(3);
  const { ref } = await show();
  await tap(MAIN);
  expect(ref.getCurrentRoute()).toMatchObject({
    name: 'TaskDetail',
    params: { taskId: 'Tâche 1' },
  });
  await tap('Revenir');
  expect(visible()).toEqual(named(1, 3));
});

test('cocher : faite en base, la suivante prend la place, et de quoi la remettre, sans plus', async () => {
  await addMany(5);
  await show();
  const before = texts();
  await tick('Tâche 2');

  expect(await status('Tâche 2')).toBe('done');
  expect(line()).toEqual([]);
  await pause();
  expect(visible()).toEqual(['Tâche 1', 'Tâche 3', 'Tâche 4']);
  expect(line()).toEqual(['Tâche 2', UNDO]);
  expect(screen.getByText('+ 1 chose cachée')).toBeOnTheScreen();
  // Rien d'autre à l'écran : ni félicitation, ni compteur de tâches faites.
  expect(texts()).toHaveLength(before.length + 3);
  expect(announce).not.toHaveBeenCalled();
});

test('la 4e tâche se coche aussi, la 5e prend sa place', async () => {
  await addMany(6);
  await show();
  await tap('+ 3 choses cachées');
  await tick('Tâche 4');
  await pause();
  expect(visible()).toEqual(['Tâche 1', 'Tâche 2', 'Tâche 3', 'Tâche 5']);
});

test('base lente : la case reste cochée jusqu’à l’écriture, et un second appui n’écrit rien', async () => {
  await addMany(3);
  await show();
  const answer = silence();
  await tick('Tâche 2');
  await pause();
  await tick('Tâche 2');
  expect(box('Tâche 2')).toBeChecked();
  expect(box('Tâche 3')).not.toBeChecked();

  await answer();
  await pause();
  expect(visible()).toEqual(['Tâche 1', 'Tâche 3']);
  // Deux passages en base : la lecture, et une seule écriture.
  await act(async () => new Promise((resolve) => setImmediate(resolve)));
  expect(mockOpen).toHaveBeenCalledTimes(2);
});

/** Deux appuis avant que React ait redessiné : le second part de la même case. */
test('deux appuis dans le même instant n’écrivent qu’une fois', async () => {
  await addMany(3);
  await show();
  const { onClick } = box('Tâche 2').props;
  const event = { stopPropagation: () => {}, nativeEvent: {} };
  await act(async () => [onClick(event), onClick(event)]);
  expect(mockOpen).toHaveBeenCalledTimes(2);
});

test('double appui : la tâche cochée garde sa place, rien d’autre n’est coché', async () => {
  await addMany(4);
  await show();
  await tick('Tâche 2');
  await pass(SAME_TAP_MS - 1);
  // Déjà écrite, toujours là : le second appui tombe sur elle.
  expect(await status('Tâche 2')).toBe('done');
  expect(box('Tâche 2')).toBeChecked();
  await tick('Tâche 2');
  expect(mockOpen).toHaveBeenCalledTimes(2);
  await pass(1);
  expect(visible()).toEqual(['Tâche 1', 'Tâche 3', 'Tâche 4']);
});

test.each(['rapide', 'muette'])(
  'deux tâches cochées à 300 ms d’écart, base %s : les deux s’enregistrent, la liste bouge après',
  async (base) => {
    await addMany(5);
    await show();
    const answer = base === 'muette' ? silence() : async () => {};
    await tick('Tâche 2');
    await pass(300);
    await tick('Tâche 3');
    await pass(SAME_TAP_MS - 1);
    expect(boxes()).toEqual(['Tâche 2', 'Tâche 3']);
    for (const name of boxes()) expect(box(name)).toBeChecked();

    await answer();
    await pause();
    expect([await status('Tâche 2'), await status('Tâche 3')]).toEqual(['done', 'done']);
    expect(visible()).toEqual(['Tâche 1', 'Tâche 4', 'Tâche 5']);
  },
);

test('la liste vient de bouger : une case arrivée sous le doigt attend, les autres non', async () => {
  await addMany(4);
  await show();
  await tick('Tâche 3');
  await pause();
  // La 4 a remplacé la 3. La 2 n'a pas bougé.
  await pass(SAME_TAP_MS - 1);
  await tick('Tâche 4');
  expect(await status('Tâche 4')).toBe('open');
  await tick('Tâche 2');
  expect(await status('Tâche 2')).toBe('done');
  await pass(1);
  await tick('Tâche 4');
  expect(await status('Tâche 4')).toBe('done');
});

test('dépliée, la 5e tâche arrivée sous le doigt ignore les appuis pendant 500 ms', async () => {
  await addMany(6);
  await show();
  await tap('+ 3 choses cachées');
  await tick('Tâche 4');
  await pause();
  await pass(SAME_TAP_MS - 1);
  await tick('Tâche 5');
  expect(await status('Tâche 5')).toBe('open');
  await pass(1);
  await tick('Tâche 5');
  expect(await status('Tâche 5')).toBe('done');
});

test.each(['d’onglet', 'dans l’app'])('retour %s : une case répond aussitôt', async (trip) => {
  const { leave, back } = trips[trip]!;
  await addMany(3);
  await show();
  await leave();
  await back();
  await tick('Tâche 3');
  expect(await status('Tâche 3')).toBe('done');
});

test('l’horloge du téléphone recule : les cases répondent toujours', async () => {
  await addMany(4);
  await show();
  await tick('Tâche 2');
  await pause();
  jest.setSystemTime(new Date(2027, 0, 5, 8));
  await tick('Tâche 3');
  expect(await status('Tâche 3')).toBe('done');
});

test('écriture refusée : la case se décoche, un texte le dit, la toucher réessaie', async () => {
  await addMany(3);
  await show();
  await refuseWrites();
  await tick('Tâche 2');

  expect(box('Tâche 2')).not.toBeChecked();
  expect(visible()).toEqual(named(1, 3));
  const shown = texts();
  expect(shown.indexOf(NOT_SAVED)).toBe(shown.indexOf('Tâche 2') + 1);
  expect(announce.mock.calls).toEqual([[NOT_SAVED]]);
  expect(log.mock.calls).toEqual([
    ['Tâche non cochée', expect.objectContaining({ reason: 'refused' })],
  ]);

  // Réessayer n'attend pas : la liste n'a pas bougé.
  await db.exec('DROP TRIGGER refus');
  await tick('Tâche 2');
  expect(await status('Tâche 2')).toBe('done');
  expect(screen.queryByText(NOT_SAVED)).toBeNull();
  await pause();
  expect(visible()).toEqual(['Tâche 1', 'Tâche 3']);
});

test.each(['retour sur l’écran', 'retour dans l’app', 'coche le lendemain'])(
  'coche refusée, puis %s : le texte s’efface',
  async (way) => {
    await addMany(3);
    await show();
    await refuseWrites();
    await tick('Tâche 2');
    await db.exec('DROP TRIGGER refus');
    await pass(1000);
    expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();

    if (way === 'retour dans l’app') {
      await act(async () => appState('background'));
      await act(async () => appState('active'));
    } else if (way === 'retour sur l’écran') {
      await tap('Inbox');
      await tap('Aujourd’hui');
    } else {
      jest.setSystemTime(new Date(2027, 0, 6, 8));
      await tick('Tâche 3');
    }
    expect(screen.queryByText(NOT_SAVED)).toBeNull();
    expect(box('Tâche 2')).not.toBeChecked();
  },
);

/** Partir puis revenir, par les onglets ou en quittant l'app (iOS passe d'abord par « inactive »). */
const trips: Record<string, { leave: () => Promise<unknown>; back: () => Promise<unknown> }> = {
  'd’onglet': { leave: () => tap('Inbox'), back: () => tap('Aujourd’hui') },
  'dans l’app': {
    leave: () => act(async () => appState('inactive')),
    back: () => act(async () => appState('active')),
  },
};

test.each(Object.keys(trips))(
  'refus arrivé pendant l’absence, retour %s : le texte attend, puis s’efface au départ suivant',
  async (trip) => {
    const { leave, back } = trips[trip]!;
    await addMany(3);
    await show();
    await refuseWrites();
    const answer = silence();
    await tick('Tâche 2');
    await leave();
    await answer();
    if (trip === 'dans l’app') await act(async () => appState('background'));
    await back();
    expect(box('Tâche 2')).not.toBeChecked();
    expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();

    await leave();
    await back();
    expect(screen.queryByText(NOT_SAVED)).toBeNull();
  },
);

test.each(Object.keys(trips))(
  'écriture en cours, retour %s : la case reste cochée',
  async (trip) => {
    const { leave, back } = trips[trip]!;
    await addMany(3);
    await show();
    const answer = silence();
    await tick('Tâche 2');
    await leave();
    await back();
    expect(box('Tâche 2')).toBeChecked();
    await answer();
    await pause();
    expect(visible()).toEqual(['Tâche 1', 'Tâche 3']);
  },
);

test('un refus ne déclenche aucune lecture', async () => {
  await addMany(3);
  await show();
  await refuseWrites();
  const load = jest.fn(useTasks.getState().load);
  await act(async () => useTasks.setState({ load }));
  await tick('Tâche 2');
  expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();
  expect(load).not.toHaveBeenCalled();
  // La lecture du départ, puis l'écriture refusée.
  expect(mockOpen).toHaveBeenCalledTimes(2);
});

test('coche refusée, puis une autre tâche cochée le même jour : le texte reste', async () => {
  await addMany(3);
  await show();
  await refuseWrites();
  await tick('Tâche 2');
  await db.exec('DROP TRIGGER refus');
  await tick('Tâche 3');
  expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();
});

test('tâche disparue de la base : elle quitte l’écran, sans texte faux', async () => {
  await addMany(3);
  await show();
  await db.getAll('DELETE FROM tasks WHERE id = ?', ['Tâche 2']);
  await tick('Tâche 2');

  expect(visible()).toEqual(['Tâche 1', 'Tâche 3']);
  expect(screen.queryByText(NOT_SAVED)).toBeNull();
  expect(announce).not.toHaveBeenCalled();
  expect(log.mock.calls).toEqual([
    ['Tâche non cochée', expect.objectContaining({ reason: 'missing' })],
  ]);
});

test('tâche disparue et liste non relue : journalisé, la case se décoche, aucun texte faux', async () => {
  await addMany(3);
  await show();
  await db.getAll('DELETE FROM tasks WHERE id = ?', ['Tâche 2']);
  mockOpen.mockImplementationOnce(async () => db).mockRejectedValueOnce(new Error('disque'));
  await tick('Tâche 2');

  expect(box('Tâche 2')).not.toBeChecked();
  expect(screen.queryByText(NOT_SAVED)).toBeNull();
  expect(log.mock.calls.map(([text]) => text)).toEqual(['Tâche non cochée', 'Tâches non relues']);
});

// Une coche fait cinq appels : BEGIN, SELECT du chrono, SELECT, UPDATE, COMMIT.
test.each([
  [0, 'avant BEGIN', 'open'],
  [3, 'avant UPDATE', 'open'],
  [4, 'avant COMMIT', 'open'],
  [5, 'après COMMIT', 'done'],
])(
  'app fermée après %i appels, %s : au lancement suivant, la tâche est « %s »',
  async (limit, _when, expected) => {
    const folder = mkdtempSync(join(tmpdir(), 'cortex-'));
    db.close();
    db = await openMigrated(join(folder, 'cortex.db'));
    await addMany(3);
    const first = await show();
    mockOpen.mockImplementation(async () => cutAfter(db, limit).db);
    await tick('Tâche 2');
    await first.unmount();
    db.close();

    db = await openMigrated(join(folder, 'cortex.db'));
    mockOpen.mockImplementation(async () => db);
    useTasks.setState(useTasks.getInitialState(), true);
    await show();
    expect(await status('Tâche 2')).toBe(expected);
    expect(visible()).toEqual(expected === 'open' ? named(1, 3) : ['Tâche 1', 'Tâche 3']);
    rmSync(folder, { recursive: true });
  },
);

test('lecture refusée : texte neutre, et Réessayer affiche la liste', async () => {
  await addMany(2);
  mockOpen.mockRejectedValue(new Error('disque'));
  await show();
  expect(title()).toBe('Mardi 5 janvier');
  expect(screen.getByText(REFUSED)).toBeOnTheScreen();
  expect(log.mock.calls).toEqual([
    ['Tâches non lues', expect.objectContaining({ reason: 'unavailable' })],
  ]);

  // Encore refusée : le bouton revient.
  await tap('Réessayer');
  expect(mockOpen).toHaveBeenCalledTimes(2);
  mockOpen.mockImplementation(async () => db);
  await tap('Réessayer');
  expect(visible()).toEqual(named(1, 2));
  expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull();
});

test.each(['sur l’écran', 'dans l’app'])('lecture refusée : revenir %s réessaie', async (where) => {
  await addMany(2);
  mockOpen.mockRejectedValueOnce(new Error('disque'));
  await show();
  expect(screen.getByText(REFUSED)).toBeOnTheScreen();

  if (where === 'dans l’app') await act(async () => appState('active'));
  else {
    await tap('Inbox');
    await tap('Aujourd’hui');
  }
  expect(visible()).toEqual(named(1, 2));
});

test('base muette : attente, puis le texte le dit, les onglets marchent, la réponse s’affiche', async () => {
  await addMany(2);
  const answer = silence();
  await show();
  expect(screen.getByText(WAITING)).toBeOnTheScreen();
  await pass(SLOW_MS - 1);
  expect(screen.getByText(WAITING)).toBeOnTheScreen();
  await pass(1);
  expect(screen.getByText(SLOW)).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull();

  await tap('Inbox');
  expect(title()).toBe('Inbox');
  await tap('Aujourd’hui');
  expect(screen.getByText(WAITING)).toBeOnTheScreen();

  await answer();
  expect(visible()).toEqual(named(1, 2));
  await act(async () => new Promise((resolve) => setImmediate(resolve)));
  expect(mockOpen).toHaveBeenCalledTimes(2);
});

/** Des lectures dont le test choisit l'issue, l'une après l'autre. */
function heldReads() {
  const reads: PromiseWithResolvers<void>[] = [];
  useTasks.setState({
    load: () => {
      reads.push(Promise.withResolvers<void>());
      return reads.at(-1)!.promise;
    },
  });
  return {
    count: () => reads.length,
    accept: (i: number) =>
      act(async () => {
        useTasks.setState({ tasks: [taskRow('Tâche 1')], loaded: true });
        reads[i]!.resolve();
      }),
    refuse: (i: number) => act(async () => reads[i]!.reject(new Error(`lecture ${i}`))),
  };
}

test.each(['sur l’écran', 'dans l’app'])(
  'attente longue, puis retour %s : une autre lecture part, jamais avant la limite',
  async (where) => {
    const reads = heldReads();
    await show();
    const back = async () => {
      if (where === 'dans l’app') return act(async () => appState('active'));
      await tap('Inbox');
      await tap('Aujourd’hui');
    };
    await pass(SLOW_MS - 1);
    await back();
    expect(reads.count()).toBe(1);
    await pass(1);
    await back();
    expect(reads.count()).toBe(2);
    expect(screen.getByText(WAITING)).toBeOnTheScreen();

    // L'ancienne est refusée trop tard : journalisée, c'est la nouvelle qui décide.
    await reads.refuse(0);
    expect(log.mock.calls).toEqual([['Tâches non lues', new Error('lecture 0')]]);
    expect(screen.getByText(WAITING)).toBeOnTheScreen();
    await back();
    expect(reads.count()).toBe(2);
    await pass(SLOW_MS);
    expect(screen.getByText(SLOW)).toBeOnTheScreen();
    await reads.accept(1);
    expect(visible()).toEqual(['Tâche 1']);
  },
);

test('Réessayer sur une base lente : l’attente remplace le refus, sans bouton', async () => {
  const reads = heldReads();
  await show();
  await reads.refuse(0);
  expect(screen.getByText(REFUSED)).toBeOnTheScreen();
  await tap('Réessayer');
  expect(screen.getByText(WAITING)).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull();
  await reads.refuse(1);
  expect(screen.getByText(REFUSED)).toBeOnTheScreen();
});

test('aller et venir n’accumule pas d’abonnés, quitter l’app n’en laisse aucun', async () => {
  const { unmount } = await show();
  for (let i = 0; i < 3; i++) {
    expect(watching()).toBe(1);
    // L'Inbox a le sien, Réglages n'en a pas : celui d'Aujourd'hui est bien parti.
    await tap('Inbox');
    expect(watching()).toBe(1);
    await tap('Réglages');
    expect(watching()).toBe(0);
    await tap('Aujourd’hui');
  }
  await unmount();
  expect(watching()).toBe(0);
});

test('« LA chose du moment » se lit sans épeler ses capitales', async () => {
  await addMany(1);
  await show();
  expect(screen.getByLabelText('La chose du moment')).toHaveTextContent('LA chose du moment');
});

test('réponse avant la limite : le minuteur est annulé', async () => {
  const cancelled = slowTimer();
  await show();
  expect(cancelled()).toBe(true);
});

test('écran démonté pendant la lecture : minuteur annulé, la réponse remplit le store', async () => {
  await addMany(2);
  const answer = silence();
  const cancelled = slowTimer();
  const { unmount } = await show();
  expect(cancelled()).toBe(false);
  await unmount();
  expect(cancelled()).toBe(true);

  await answer();
  expect(useTasks.getState().tasks).toHaveLength(2);
  expect(log).not.toHaveBeenCalled();
});

test('changement fait ailleurs : visible au retour, sans relire la base', async () => {
  await addMany(2);
  await show();
  await tap('Inbox');
  await act(async () => {
    await useTasks.getState().create({ title: 'Tâche 3', bucket: 'now' });
    await useTasks.getState().update('Tâche 1', { bucket: 'week' });
  });
  mockOpen.mockClear();
  await tap('Aujourd’hui');
  expect(visible()).toEqual(['Tâche 2', 'Tâche 3']);
  expect(mockOpen).not.toHaveBeenCalled();
});

test('minuit, app ouverte : la date suit au retour sur l’écran, dans l’app, ou en cochant', async () => {
  await addMany(3);
  const { ref } = await show();
  jest.setSystemTime(new Date(2027, 0, 6, 0, 1));
  await act(async () => appState('background'));
  expect(title()).toBe('Mardi 5 janvier');
  await act(async () => appState('active'));
  expect(title()).toBe('Mercredi 6 janvier');

  jest.setSystemTime(new Date(2027, 0, 7, 8));
  await act(async () => ref.navigate('TaskDetail', { taskId: 'Tâche 1' }));
  await tap('Revenir');
  expect(title()).toBe('Jeudi 7 janvier');

  jest.setSystemTime(new Date(2027, 0, 8, 8));
  await tick('Tâche 2');
  expect(title()).toBe('Vendredi 8 janvier');
});

test('tout est fait : le texte le dit le jour même, et le lendemain ne montre rien d’hier', async () => {
  await add('Tâche 1', {}, 'done');
  await show();
  expect(screen.getByText(ALL_DONE)).toBeOnTheScreen();
  jest.setSystemTime(new Date(2027, 0, 6, 7));
  await act(async () => appState('active'));
  expect(screen.getByText(EMPTY)).toBeOnTheScreen();
});

const refuseUndo = () =>
  db.exec(`CREATE TRIGGER refus BEFORE UPDATE ON tasks WHEN NEW.status = 'open'
    BEGIN SELECT RAISE(ABORT, 'refus'); END`);
/** Coche, puis attend que la ligne soit là et réponde. */
const tickAndWait = async (name: string) => {
  await tick(name);
  await pause();
  await pause();
};

test('« Je la remets » : ouverte en base, à son ancienne place, la ligne s’en va', async () => {
  await addMany(5);
  await show();
  const before = texts();
  await tickAndWait('Tâche 2');
  // Sans minuteur : la ligne attend.
  await pass(3_600_000);
  await tap(UNDO);
  expect(
    await db.getAll("SELECT * FROM tasks WHERE status <> 'open' OR done_at IS NOT NULL"),
  ).toEqual([]);
  expect(texts()).toEqual(before);
  expect(box('Tâche 2')).not.toBeChecked();
});

test('plusieurs coches se remontent une à une, et un double appui n’en remet qu’une', async () => {
  await addMany(5);
  await show();
  await tickAndWait('Tâche 2');
  await tickAndWait('Tâche 3');
  expect(line()).toEqual(['Tâche 3', UNDO]);
  await tap(UNDO);
  expect(line()).toEqual(['Tâche 2', UNDO]);
  await pass(SAME_TAP_MS - 1);
  await tap(UNDO);
  expect([await status('Tâche 2'), await status('Tâche 3')]).toEqual(['done', 'open']);
  await pass(1);
  await tap(UNDO);
  expect(await status('Tâche 2')).toBe('open');
  expect(line()).toEqual([]);
});

test('la ligne vient d’apparaître : un appui dans les 500 ms est ignoré', async () => {
  await addMany(3);
  await show();
  await tick('Tâche 2');
  await pause();
  await pass(499);
  await tap(UNDO);
  expect(await status('Tâche 2')).toBe('done');
  await pass(1);
  await tap(UNDO);
  expect(await status('Tâche 2')).toBe('open');
});

test('la ligne monte sous le doigt quand la liste raccourcit : elle attend aussi', async () => {
  await addMany(3);
  await show();
  await tickAndWait('Tâche 2');
  await db.getAll('DELETE FROM tasks WHERE id = ?', ['Tâche 3']);
  await tick('Tâche 3');
  expect(visible()).toEqual(['Tâche 1']);
  await tap(UNDO);
  expect(await status('Tâche 2')).toBe('done');
});

test('la case revenue là où était le bouton ignore le second appui', async () => {
  await addMany(2);
  await show();
  await tickAndWait('Tâche 2');
  await tap(UNDO);
  await pass(SAME_TAP_MS - 1);
  await tick('Tâche 2');
  expect(await status('Tâche 2')).toBe('open');
  await pass(1);
  await tick('Tâche 2');
  expect(await status('Tâche 2')).toBe('done');
  await pause();
  expect(line()).toEqual(['Tâche 2', UNDO]);
});

test('l’horloge recule : « Je la remets », puis la case, répondent toujours', async () => {
  await addMany(3);
  await show();
  await tick('Tâche 2');
  await pause();
  jest.setSystemTime(new Date(2027, 0, 5, 8));
  await tap(UNDO);
  expect(await status('Tâche 2')).toBe('open');
  jest.setSystemTime(new Date(2027, 0, 5, 7));
  await tick('Tâche 2');
  expect(await status('Tâche 2')).toBe('done');
});

test.each(Object.keys(trips))('départ %s : la ligne n’est plus là au retour', async (trip) => {
  const { leave, back } = trips[trip]!;
  await addMany(4);
  await show();
  await tickAndWait('Tâche 2');
  await tickAndWait('Tâche 3');
  await leave();
  await back();
  expect(line()).toEqual([]);
  expect([await status('Tâche 2'), await status('Tâche 3')]).toEqual(['done', 'done']);
});

test('remise refusée : toujours cochée en base, le texte le dit, le même bouton réessaie', async () => {
  await addMany(3);
  await show();
  await tickAndWait('Tâche 2');
  await refuseUndo();
  await tap(UNDO);
  expect(line()).toEqual(['Tâche 2', UNDO, NOT_BACK]);
  expect(await status('Tâche 2')).toBe('done');
  expect(announce.mock.calls).toEqual([[NOT_BACK]]);
  await db.exec('DROP TRIGGER refus');
  await tap(UNDO);
  expect(await status('Tâche 2')).toBe('open');
  expect(line()).toEqual([]);
});

test('remise muette : dit après 1 s, un second appui n’écrit rien, revenue après COMMIT', async () => {
  await addMany(3);
  await show();
  await tickAndWait('Tâche 2');
  mockOpen.mockClear();
  const answer = silence();
  await tap(UNDO);
  await pass(999);
  expect(line()).toEqual(['Tâche 2', UNDO]);
  await pass(1);
  expect(line()).toEqual(['Tâche 2', UNDO, UNDOING_SLOWLY]);
  expect(screen.getByRole('button', { name: UNDO })).toBeDisabled();
  await tap(UNDO);
  expect(visible()).toEqual(['Tâche 1', 'Tâche 3']);
  await answer();
  expect(visible()).toEqual(named(1, 3));
  expect(line()).toEqual([]);
  expect(mockOpen).toHaveBeenCalledTimes(1);
});

test.each(['le jour même', 'le lendemain'])(
  'remise refusée pendant l’absence, retour %s : dite au retour, effacée au départ suivant',
  async (day) => {
    await addMany(4);
    await show();
    await tickAndWait('Tâche 2');
    await tickAndWait('Tâche 3');
    await refuseUndo();
    const answer = silence();
    await tap(UNDO);
    await tap('Inbox');
    await answer();
    if (day === 'le lendemain') jest.setSystemTime(new Date(2027, 0, 6, 8));
    await tap('Aujourd’hui');
    expect(line()).toEqual(['Tâche 3', UNDO, NOT_BACK]);
    expect(await status('Tâche 3')).toBe('done');
    await tap('Inbox');
    await tap('Aujourd’hui');
    expect(line()).toEqual([]);
    expect(Object.values(useWrites.getState().marks).filter(Boolean)).toEqual([]);
  },
);

test('retour pendant la remise : sa ligne, seule gardée, dit encore où elle en est', async () => {
  await addMany(4);
  await show();
  await tickAndWait('Tâche 2');
  await tickAndWait('Tâche 3');
  const answer = silence();
  await tap(UNDO);
  await tap('Inbox');
  await pass(1000);
  await tap('Aujourd’hui');
  expect(line()).toEqual(['Tâche 3', UNDO, UNDOING_SLOWLY]);
  await answer();
  expect(await status('Tâche 3')).toBe('open');
  expect(line()).toEqual([]);
});

test.each([
  ['le jour même', ['Tâche 2', UNDO]],
  ['le lendemain', []],
])('coche enregistrée pendant l’absence, retour %s', async (day, expected) => {
  await addMany(3);
  await show();
  const answer = silence();
  await tick('Tâche 2');
  await tap('Inbox');
  await answer();
  await pause();
  if (day === 'le lendemain') jest.setSystemTime(new Date(2027, 0, 6, 8));
  await tap('Aujourd’hui');
  expect(line()).toEqual(expected);
});

test('remise refusée, puis tâche rouverte ailleurs : « toujours cochée » ne se dit plus', async () => {
  await addMany(3);
  await show();
  await tickAndWait('Tâche 2');
  await refuseUndo();
  await tap(UNDO);
  await db.exec('DROP TRIGGER refus');
  await act(async () => useTasks.getState().setStatus('Tâche 2', 'open'));
  expect(line()).toEqual([]);
});

test('une tâche revenue derrière le repli ne bouge pas la liste : le second appui attend', async () => {
  await addMany(6);
  await show();
  await tickAndWait('Tâche 2');
  await tap('+ 2 choses cachées');
  await tickAndWait('Tâche 5');
  await tap('Replier');
  await pause();
  await tap(UNDO);
  expect(visible()).toEqual(['Tâche 1', 'Tâche 3', 'Tâche 4']);
  expect(line()).toEqual(['Tâche 2', UNDO]);
  await tap(UNDO);
  expect([await status('Tâche 2'), await status('Tâche 5')]).toEqual(['done', 'open']);
});

test.each([
  ['acceptée', ['Tâche 3', UNDO]],
  ['refusée', ['Tâche 2', UNDO, NOT_BACK]],
])(
  'remise %s, lancée juste après une autre coche : sa ligne reste jusqu’à la réponse',
  async (then, after) => {
    await addMany(4);
    await show();
    await tickAndWait('Tâche 2');
    if (then === 'refusée') await refuseUndo();
    await tick('Tâche 3');
    const answer = silence();
    await tap(UNDO);
    await pause();
    expect(visible()).toEqual(['Tâche 1', 'Tâche 4']);
    expect(line()).toEqual(['Tâche 2', UNDO]);
    await answer();
    expect(line()).toEqual(after);
  },
);

test.each([
  ['acceptée', ['Tâche 3', UNDO]],
  ['refusée', ['Tâche 2', UNDO, NOT_BACK]],
])('autre tâche cochée pendant une remise %s : aucune réponse ne se perd', async (then, after) => {
  await addMany(4);
  await show();
  await tickAndWait('Tâche 2');
  if (then === 'refusée') await refuseUndo();
  // La remise se tait à BEGIN ; la coche suivante attend derrière, puis les deux répondent.
  const answer = silence();
  await tap(UNDO);
  await tick('Tâche 3');
  await pass(1000);
  expect(line()).toEqual(['Tâche 2', UNDO, UNDOING_SLOWLY]);
  await answer();
  await pause();
  expect(await status('Tâche 3')).toBe('done');
  expect(await status('Tâche 2')).toBe(then === 'refusée' ? 'done' : 'open');
  expect(line()).toEqual(after);
  if (then === 'acceptée') return;
  // Le refus reste lisible ; l'essai réussi laisse la place à la coche qui attendait.
  await pass(60_000);
  expect(line()).toEqual(after);
  await db.exec('DROP TRIGGER refus');
  await tap(UNDO);
  expect(await status('Tâche 2')).toBe('open');
  expect(line()).toEqual(['Tâche 3', UNDO]);
});

test.each(['à l’écran', 'pendant l’absence'])(
  'remise refusée %s, puis une autre coche : le refus reste devant jusqu’au départ',
  async (where) => {
    await addMany(4);
    await show();
    await tickAndWait('Tâche 2');
    await refuseUndo();
    const answer = where === 'à l’écran' ? async () => {} : silence();
    await tap(UNDO);
    if (where !== 'à l’écran') await tap('Inbox');
    await answer();
    if (where !== 'à l’écran') await tap('Aujourd’hui');
    expect(line()).toEqual(['Tâche 2', UNDO, NOT_BACK]);
    await tickAndWait('Tâche 3');
    expect([await status('Tâche 2'), await status('Tâche 3')]).toEqual(['done', 'done']);
    expect(line()).toEqual(['Tâche 2', UNDO, NOT_BACK]);
    await tap('Inbox');
    await tap('Aujourd’hui');
    expect(line()).toEqual([]);
  },
);

test('plus rien dans la liste : la ligne d’une coche s’affiche encore, et remet la tâche', async () => {
  await addMany(2);
  await show();
  const answer = silence();
  await tick('Tâche 2');
  await tap(MAIN);
  await answer();
  await pause();
  await tap('C’est fait');
  await tap('Revenir');
  expect(screen.getByText(ALL_DONE)).toBeOnTheScreen();
  expect(line()).toEqual(['Tâche 2', UNDO]);
  await pause();
  await tap(UNDO);
  expect(await status('Tâche 2')).toBe('open');
  expect(screen.queryByText(ALL_DONE)).toBeNull();
});

test.each(['relue', 'pas relue'])(
  'tâche à remettre disparue, liste %s : la ligne part',
  async (then) => {
    await addMany(3);
    await show();
    await tickAndWait('Tâche 2');
    await db.getAll('DELETE FROM tasks WHERE id = ?', ['Tâche 2']);
    mockOpen.mockImplementationOnce(async () => db);
    if (then === 'pas relue') mockOpen.mockRejectedValueOnce(new Error('disque'));
    await tap(UNDO);
    expect(line()).toEqual([]);
    expect(visible()).toEqual(['Tâche 1', 'Tâche 3']);
    expect(announce).not.toHaveBeenCalled();
    expect(useTasks.getState().tasks).toHaveLength(then === 'relue' ? 2 : 3);
    const marks = Object.values(useWrites.getState().marks).filter(Boolean);
    expect(marks).toEqual(then === 'relue' ? [] : ['missing']);
    expect(log.mock.calls.map(([text]) => text)).toEqual(
      then === 'relue' ? ['Écriture non faite'] : ['Écriture non faite', 'Tâches non relues'],
    );
  },
);

// BEGIN, SELECT du chrono, SELECT, UPDATE, COMMIT.
test.each([0, 1, 2, 3, 4, 5])(
  'app arrêtée pendant la remise, après %i appels : faite ou ouverte au lancement suivant',
  async (limit) => {
    const folder = mkdtempSync(join(tmpdir(), 'cortex-'));
    db.close();
    db = await openMigrated(join(folder, 'cortex.db'));
    await addMany(3);
    const first = await show();
    await tickAndWait('Tâche 2');
    mockOpen.mockImplementation(async () => cutAfter(db, limit).db);
    await tap(UNDO);
    expect(line()).toEqual(limit === 5 ? [] : ['Tâche 2', UNDO, NOT_BACK]);
    await first.unmount();
    db.close();

    db = await openMigrated(join(folder, 'cortex.db'));
    mockOpen.mockImplementation(async () => db);
    useTasks.setState(useTasks.getInitialState(), true);
    await show();
    expect(await status('Tâche 2')).toBe(limit === 5 ? 'open' : 'done');
    expect(visible()).toEqual(limit === 5 ? named(1, 3) : ['Tâche 1', 'Tâche 3']);
    expect(line()).toEqual([]);
    rmSync(folder, { recursive: true });
  },
);

/** docs/copy-tone.md : mots interdits, 15 mots au plus par phrase, un emoji au plus par écran. */
function expectTone() {
  const labels = screen
    .root!.queryAll((node) => typeof node.props.accessibilityLabel === 'string')
    .map((node) => node.props.accessibilityLabel as string);
  const all = [...texts(), ...labels];
  for (const text of all) {
    expect(text).not.toMatch(
      /échec|échou|rat[ée]|retard|oubli|bris[ée]|devrai|il fa(ut|llait)|erreur|dois|!/i,
    );
    for (const phrase of text.split(/[.?]/))
      expect(phrase.split(/\s+/).filter((word) => /\p{L}/u.test(word)).length).toBeLessThan(16);
  }
  expect(all.join('').match(/\p{Extended_Pictographic}/gu) ?? []).toHaveLength(0);
}

test('chaque état de l’écran respecte le ton de docs/copy-tone.md', async () => {
  const answer = silence();
  const { unmount } = await show();
  for (const text of [WAITING, SLOW]) {
    expect(screen.getByText(text)).toBeOnTheScreen();
    expectTone();
    await pass(SLOW_MS);
  }
  await answer();
  expect(screen.getByText(EMPTY)).toBeOnTheScreen();
  expectTone();
  await unmount();

  await addMany(5);
  useTasks.setState(useTasks.getInitialState(), true);
  mockOpen.mockRejectedValueOnce(new Error('disque')).mockImplementation(async () => slow(db).db);
  await show();
  expect(screen.getByText(REFUSED)).toBeOnTheScreen();
  expectTone();
  await tap('Réessayer');
  await screen.findByText(DAY);
  expectTone();
  await tap('+ 2 choses cachées');
  expectTone();
  await refuseWrites();
  await tick('Tâche 2');
  await screen.findByText(NOT_SAVED);
  expectTone();

  const { tasks } = useTasks.getState();
  await act(async () => useTasks.setState({ tasks: tasks.slice(0, 4) }));
  expect(screen.getByText('Replier')).toBeOnTheScreen();
  expectTone();
  const done = { status: 'done', done_at: new Date().toISOString() } as const;
  await act(async () => useTasks.setState({ tasks: [{ ...tasks[0]!, ...done }] }));
  expect(screen.getByText(ALL_DONE)).toBeOnTheScreen();
  expectTone();
});

test('la ligne d’une coche respecte le ton de docs/copy-tone.md', async () => {
  await addMany(3);
  await show();
  await tickAndWait('Tâche 3');
  await refuseUndo();
  await tap(UNDO);
  expect(line()).toEqual(['Tâche 3', UNDO, NOT_BACK]);
  expectTone();
  const late = silence();
  await tap(UNDO);
  await pass(1000);
  expect(line()).toEqual(['Tâche 3', UNDO, UNDOING_SLOWLY]);
  expectTone();
  await late();
});
