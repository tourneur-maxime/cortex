import { createNavigationContainerRef, type InitialState } from '@react-navigation/native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';

import type { Database } from '../db/database';
import { insertSteps } from '../db/queries/steps';
import { insertTask, setTaskStatus, type TaskStatus } from '../db/queries/tasks';
import { cutAfter, openMigrated } from '../db/testing/appDatabase';
import type { NodeDatabase } from '../db/testing/nodeDatabase';
import { detailClosed } from '../lib/useToday';
import { useWrites } from '../lib/writes';
import { Navigation } from '../navigation/Navigation';
import type { StackParams, TabName } from '../navigation/routes';
import { useCaptures } from '../stores/useCaptures';
import { useTasks } from '../stores/useTasks';

/** Ce que rend l'ouverture de la base. La vraie file de `storage`, sur un vrai SQLite. */
const mockOpen = jest.fn<Promise<Database>, []>();
jest.mock('../db/open', () => {
  const { createStorage } = jest.requireActual('../db/storage');
  return { storage: createStorage(() => mockOpen()) };
});

const WAITING = 'Ta tâche arrive.';
const SLOW_READ = 'Ta tâche prend son temps. Tu peux revenir plus tard.';
const REFUSED_READ = 'Ta tâche n’a pas pu s’afficher. Rien n’a été effacé.';
const GONE = 'Cette tâche n’est plus ici.';
const OPEN = 'Tu peux t’arrêter quand tu veux.';
const DONE = 'Tu l’as faite.';
const DROPPED = 'Tu l’as laissée de côté.';
const SLOW = 'L’enregistrement prend son temps.';
const NOT_CHANGED = 'Ce changement n’a pas pu s’enregistrer. Ta tâche n’a pas bougé.';
const NOT_CHANGED_BUT = 'Un changement n’a pas pu s’enregistrer. Voici ta tâche telle qu’elle est.';
const NOT_REMOVED = 'La suppression n’a pas pu se faire. Ta tâche est toujours là.';
const ASK = 'Supprimer cette tâche et ses 3 étapes ? Ce sera définitif.';
const REMOVE = 'Supprimer cette tâche';
const CONFIRM = 'Je la supprime';
/** Le temps pendant lequel un second appui vise encore l'ancien bouton. En dur : le changer se voit. */
const SAME_TAP = 500;

let db: NodeDatabase;
let log: jest.SpyInstance;
let announce: jest.SpyInstance;
let appState: (state: AppStateStatus) => void;
let answerLate = () => {};
const unhandled = jest.fn();

beforeEach(async () => {
  jest.useFakeTimers({
    now: new Date(2027, 0, 5, 9),
    doNotFake: ['nextTick', 'setImmediate', 'performance'],
  });
  db = await openMigrated();
  mockOpen.mockReset().mockImplementation(async () => db);
  useTasks.setState(useTasks.getInitialState(), true);
  useWrites.setState(useWrites.getInitialState(), true);
  detailClosed(-Infinity);
  useCaptures.setState({ ...useCaptures.getInitialState(), loaded: true });
  log = jest.spyOn(console, 'error').mockImplementation(() => {});
  announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
  const listeners = new Set<(state: AppStateStatus) => void>();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    listeners.add(listener);
    return { remove: () => listeners.delete(listener) } as never;
  });
  appState = (state) => listeners.forEach((listener) => listener(state));
  process.on('unhandledRejection', unhandled);
});

afterEach(async () => {
  // La file de `storage` est partagée : rien ne doit y attendre au test suivant.
  answerLate();
  await new Promise((resolve) => setImmediate(resolve));
  expect(unhandled).not.toHaveBeenCalled();
  process.off('unhandledRejection', unhandled);
  unhandled.mockClear();
  jest.useRealTimers();
  jest.restoreAllMocks();
  db.close();
});

/** « Ranger », née d'une capture, avec des étapes, et « Autre », qui ne doit jamais bouger. */
async function seed(status: TaskStatus = 'open', steps = 3) {
  const now = new Date().toISOString();
  for (const id of ['Ranger', 'Autre']) await insertTask(db, { title: id, bucket: 'now' }, id, now);
  let step = 0;
  const titles = Array.from({ length: steps }, (_, i) => `Étape ${i}`);
  await insertSteps(db, 'Ranger', titles, () => `e${step++}`, now);
  await db.getAll(
    "INSERT INTO captures (id, raw, source, processed, task_id, created_at) VALUES ('c', 'ranger', 'keyboard', 1, 'Ranger', ?)",
    [now],
  );
  if (status !== 'open') await setTaskStatus(db, 'Ranger', status, now);
}

/** Tout ce que la base garde, pour dire que rien n'a bougé. */
const everything = async () => ({
  tasks: await db.getAll('SELECT * FROM tasks ORDER BY rowid'),
  steps: await db.getAll('SELECT * FROM steps ORDER BY rowid'),
  captures: await db.getAll('SELECT * FROM captures'),
});
const status = async (id = 'Ranger') =>
  (await db.getAll<{ status: string }>('SELECT status FROM tasks WHERE id = ?', [id]))[0]?.status;

const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const button = (name: string) => screen.getByRole('button', { name });
/** Un appui tout de suite, puis un appui une fois le doigt levé depuis longtemps. */
const tapNow = (name: string) => fireEvent.press(button(name));
const tap = async (name: string) => {
  await pass(SAME_TAP);
  await tapNow(name);
};
const buttons = () =>
  screen.getAllByRole('button').map((one) => screen.getByText(textOf(one)).props.children);

type Node = NonNullable<typeof screen.root>;
function texts(node: Node | string = screen.root!): string[] {
  return typeof node === 'string' ? [node] : node.children.flatMap((child) => texts(child as Node));
}
const textOf = (node: Node) => texts(node).join('');

/** L'app rouverte sur le détail, comme après un arrêt : l'onglet dessous n'a pas été visité. */
async function show(taskId = 'Ranger', tab: TabName = 'Reglages') {
  const ref = createNavigationContainerRef<StackParams>();
  const initialState: InitialState = {
    routes: [
      { name: 'Onglets', state: { routes: [{ name: tab }] } },
      { name: 'TaskDetail', params: { taskId } },
    ],
  };
  const view = await render(
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <Navigation ref={ref} initialState={initialState} />
    </SafeAreaProvider>,
  );
  return {
    ref,
    ...view,
    open: (id: string) => act(async () => ref.navigate('TaskDetail', { taskId: id })),
  };
}

/** La base se tait à cette instruction, jusqu'à `answer()` ou la fin du test. */
function silence(at: 'BEGIN' | 'COMMIT' = 'COMMIT') {
  const { promise, resolve } = Promise.withResolvers<void>();
  answerLate = resolve;
  mockOpen.mockImplementation(async () => ({
    exec: async (sql) => {
      if (sql.startsWith(at)) await promise;
      return db.exec(sql);
    },
    getAll: (sql, params) => db.getAll(sql, params),
  }));
  return () =>
    act(async () => {
      resolve();
      await new Promise((done) => setImmediate(done));
    });
}

const refuse = (what: 'UPDATE' | 'DELETE') =>
  db.exec(`CREATE TRIGGER refus BEFORE ${what} ON tasks BEGIN SELECT RAISE(ABORT, 'refus'); END`);
const accept = () => db.exec('DROP TRIGGER refus');

test.each(['Reglages', 'Inbox', 'Aujourdhui'] as const)(
  'rouvert au lancement au-dessus de %s : le détail lit lui-même la base, une fois',
  async (tab) => {
    await seed();
    await show('Ranger', tab);
    expect(screen.getByRole('header')).toHaveTextContent('Ranger');
    expect(screen.getByText(OPEN)).toBeOnTheScreen();
    expect(buttons()).toEqual(['Revenir', 'C’est fait', 'Je la laisse de côté', REMOVE]);
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(log).not.toHaveBeenCalled();
  },
);

test('base muette : attente, puis lenteur, jamais « plus ici », puis la tâche s’affiche', async () => {
  await seed();
  const answer = silence('BEGIN');
  await show();
  expect(screen.getByText(WAITING)).toBeOnTheScreen();
  expect(buttons()).toEqual(['Revenir']);
  await pass(5000);
  expect(screen.getByText(SLOW_READ)).toBeOnTheScreen();
  expect(screen.queryByText(GONE)).toBeNull();
  await answer();
  expect(screen.getByRole('header')).toHaveTextContent('Ranger');
});

test('base muette : Revenir marche', async () => {
  silence('BEGIN');
  const { ref } = await show();
  await tapNow('Revenir');
  expect(ref.getCurrentRoute()?.name).toBe('Reglages');
});

test('lecture refusée : rien n’est effacé, Réessayer l’affiche, sans « plus ici »', async () => {
  await seed();
  const before = await everything();
  mockOpen.mockRejectedValue(new Error('disque'));
  await show();
  expect(screen.getByText(REFUSED_READ)).toBeOnTheScreen();
  expect(screen.queryByText(GONE)).toBeNull();
  expect(buttons()).toEqual(['Revenir', 'Réessayer']);
  expect(await everything()).toEqual(before);
  expect(log.mock.calls.map(([text]) => text)).toEqual(['Tâche non lue']);

  mockOpen.mockImplementation(async () => db);
  await tap('Réessayer');
  expect(screen.getByRole('header')).toHaveTextContent('Ranger');
  // « C'est fait » vient d'arriver sous le doigt qui a touché Réessayer.
  await pass(SAME_TAP - 1);
  await tapNow('C’est fait');
  expect(await status()).toBe('open');
});

test('tâche absente : écran neutre une fois la base lue, et Revenir', async () => {
  await seed();
  const { ref } = await show('inconnue');
  expect(await db.getAll('SELECT id FROM tasks WHERE id = ?', ['inconnue'])).toEqual([]);
  expect(screen.getByRole('header')).toHaveTextContent('Une tâche');
  expect(screen.getByText(GONE)).toBeOnTheScreen();
  expect(buttons()).toEqual(['Revenir']);
  await tapNow('Revenir');
  expect(ref.getCurrentRoute()?.name).toBe('Reglages');
});

const CHANGES = [
  ['open', OPEN, 'C’est fait', 'done', DONE],
  ['open', OPEN, 'Je la laisse de côté', 'dropped', DROPPED],
  ['done', DONE, 'Je la reprends', 'open', OPEN],
  ['dropped', DROPPED, 'Je la reprends', 'open', OPEN],
] as const;

test.each(CHANGES)(
  '%s (« %s »), « %s » : %s en base, dit après COMMIT seulement, et lu à voix haute',
  async (from, before, label, to, text) => {
    await seed(from);
    await show();
    const answer = silence();
    await tap(label);
    expect(button(label)).toBeDisabled();
    // L'UPDATE est passé, pas le COMMIT : rien n'est encore vrai.
    expect(screen.queryByText(text)).toBeNull();
    await pass(1000);
    expect(screen.queryByText(text)).toBeNull();
    await answer();

    expect(await status()).toBe(to);
    expect(await status('Autre')).toBe('open');
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(screen.queryByText(SLOW)).toBeNull();
    expect(announce.mock.calls).toEqual([[before], [SLOW], [text]]);
    expect(buttons()).toEqual(
      to === 'open'
        ? ['Revenir', 'C’est fait', 'Je la laisse de côté', REMOVE]
        : ['Revenir', 'Je la reprends', REMOVE],
    );
  },
);

test('double appui sur « C’est fait » : « Je la reprends », arrivé sous le doigt, attend 500 ms', async () => {
  await seed();
  await show();
  await tap('C’est fait');
  await pass(SAME_TAP - 1);
  await tapNow('Je la reprends');
  expect(await status()).toBe('done');
  await pass(1);
  await tapNow('Je la reprends');
  expect(await status()).toBe('open');
});

/** Des appuis avant que React ait redessiné : ils partent tous des boutons encore affichés. */
async function tapTogether(...names: string[]) {
  await pass(SAME_TAP);
  const presses = names.map((name) => button(name).props.onClick);
  await act(async () =>
    presses.forEach((press) => press({ stopPropagation: () => {}, nativeEvent: {} })),
  );
}

test.each([
  ['C’est fait', 'C’est fait'],
  ['C’est fait', 'Je la laisse de côté'],
])('%s et %s dans le même instant : une seule écriture', async (first, second) => {
  await seed();
  await show();
  mockOpen.mockClear();
  await tapTogether(first, second);
  expect(await status()).toBe('done');
  expect(mockOpen).toHaveBeenCalledTimes(1);
});

test('à l’arrivée sur l’écran, l’appui qui l’a ouvert ne touche à rien', async () => {
  await seed();
  await useTasks.getState().load();
  const { ref, open } = await show('Autre', 'Aujourdhui');
  await tapNow('Revenir');
  await pass(SAME_TAP);
  await open('Ranger');
  await pass(SAME_TAP - 1);
  await tapNow('C’est fait');
  await tapNow(REMOVE);
  expect(await status()).toBe('open');
  expect(buttons()).toContain(REMOVE);
  expect(ref.getCurrentRoute()?.name).toBe('TaskDetail');
});

test('l’horloge du téléphone recule : les boutons répondent toujours', async () => {
  await seed();
  await show();
  jest.setSystemTime(new Date(2027, 0, 5, 8));
  await tapNow('C’est fait');
  expect(await status()).toBe('done');
});

test('écriture muette : dit après 1 s, aucun second essai, Revenir marche, elle va au bout', async () => {
  await seed();
  const { ref, open } = await show();
  const answer = silence();
  await tap('C’est fait');
  for (const name of ['C’est fait', 'Je la laisse de côté', REMOVE])
    expect(button(name)).toBeDisabled();
  await pass(999);
  expect(screen.queryByText(SLOW)).toBeNull();
  await pass(1);
  const shown = texts();
  expect(shown.indexOf(SLOW)).toBe(shown.indexOf('Je la laisse de côté') + 1);

  expect(button('Revenir')).toBeEnabled();
  await tapNow('Revenir');
  expect(ref.getCurrentRoute()?.name).toBe('Reglages');
  // De retour avant la réponse : toujours en cours, toujours dit.
  await open('Ranger');
  expect(screen.getByText(SLOW)).toBeOnTheScreen();
  expect(button('C’est fait')).toBeDisabled();
  await answer();
  expect(await status()).toBe('done');
  expect(screen.getByText(DONE)).toBeOnTheScreen();
  // La lecture, puis une seule écriture.
  expect(mockOpen).toHaveBeenCalledTimes(2);
});

test.each(['refusée', 'qui ne s’ouvre pas'])(
  'statut, base %s : dit sous le bouton, rien n’a bougé, le même bouton réessaie',
  async (kind) => {
    await seed();
    await show();
    const before = await everything();
    if (kind === 'refusée') await refuse('UPDATE');
    else mockOpen.mockRejectedValueOnce(new Error('disque'));
    await tap('Je la laisse de côté');

    const shown = texts();
    expect(shown.indexOf(NOT_CHANGED)).toBe(shown.indexOf('Je la laisse de côté') + 1);
    expect(screen.getByText(OPEN)).toBeOnTheScreen();
    expect(await everything()).toEqual(before);
    expect(announce).toHaveBeenLastCalledWith(NOT_CHANGED);
    expect(log.mock.calls.map(([text]) => text)).toEqual(['Écriture non faite']);

    // Le second d'un double appui ne relance pas l'écriture déjà refusée.
    await tapNow('Je la laisse de côté');
    expect(log).toHaveBeenCalledTimes(1);
    if (kind === 'refusée') await accept();
    await tap('Je la laisse de côté');
    expect(await status()).toBe('dropped');
    expect(screen.queryByText(NOT_CHANGED)).toBeNull();
  },
);

type View = Awaited<ReturnType<typeof show>>;
/** Partir puis revenir, par Revenir ou en quittant l'app. */
const trips: Record<
  string,
  { leave: () => Promise<unknown>; back: (view: View) => Promise<void> }
> = {
  'sur l’écran': { leave: () => tapNow('Revenir'), back: ({ open }) => open('Ranger') },
  'dans l’app': {
    leave: () => act(async () => appState('background')),
    back: () => act(async () => appState('active')),
  },
};

describe.each(Object.keys(trips))('retour %s', (trip) => {
  const { leave, back } = trips[trip]!;

  test('un refus arrivé pendant l’absence attend, puis s’efface au départ suivant', async () => {
    await seed();
    const view = await show();
    await refuse('UPDATE');
    const answer = silence('BEGIN');
    await tap('C’est fait');
    await leave();
    await answer();
    await back(view);
    expect(screen.getByText(NOT_CHANGED)).toBeOnTheScreen();
    expect(await status()).toBe('open');

    await leave();
    await back(view);
    expect(screen.queryByText(NOT_CHANGED)).toBeNull();
    expect(button('C’est fait')).toBeEnabled();
  });

  test('une suppression refusée pendant l’absence se dit aussi', async () => {
    await seed();
    const view = await show();
    await refuse('DELETE');
    const answer = silence('BEGIN');
    await tap(REMOVE);
    await tap(CONFIRM);
    await leave();
    await answer();
    await back(view);
    expect(screen.getByText(NOT_REMOVED)).toBeOnTheScreen();
    await leave();
    await back(view);
    expect(screen.queryByText(NOT_REMOVED)).toBeNull();
  });
});

test('refus arrivé pendant l’absence, puis tâche faite ailleurs : le refus se dit sans rien de faux', async () => {
  await seed();
  const { open } = await show();
  await refuse('UPDATE');
  const answer = silence('BEGIN');
  await tap('Je la laisse de côté');
  await tapNow('Revenir');
  await answer();
  await accept();
  await pass(1);
  await act(async () => void (await useTasks.getState().setStatus('Ranger', 'done')));
  await open('Ranger');
  expect(screen.getByText(DONE)).toBeOnTheScreen();
  // Pas encore vu, donc dit, sans prétendre que rien n'a bougé. Puis il s'efface au départ.
  expect(screen.queryByText(NOT_CHANGED)).toBeNull();
  expect(screen.getByText(NOT_CHANGED_BUT)).toBeOnTheScreen();
  await tapNow('Revenir');
  await open('Ranger');
  expect(screen.queryByText(NOT_CHANGED_BUT)).toBeNull();
});

test.each(['store relu', 'autre tâche changée'])(
  'refus arrivé pendant l’absence, puis %s : il attend toujours, tel quel',
  async (what) => {
    await seed();
    const { open } = await show();
    await refuse('UPDATE');
    const answer = silence('BEGIN');
    await tap('C’est fait');
    await tapNow('Revenir');
    await answer();
    await accept();
    await pass(1);
    await act(async () => {
      if (what === 'store relu') await useTasks.getState().load();
      else await useTasks.getState().setStatus('Autre', 'done');
    });
    await open('Ranger');
    expect(screen.getByText(NOT_CHANGED)).toBeOnTheScreen();
  },
);

test('un autre changement passé devant : les boutons attendent toujours, et le refus se dit', async () => {
  await seed();
  await show();
  await db.exec(
    "CREATE TRIGGER refus BEFORE UPDATE OF status ON tasks BEGIN SELECT RAISE(ABORT, 'refus'); END",
  );
  // La première écriture répond, la seconde se tait.
  const turn = Promise.withResolvers<void>();
  answerLate = turn.resolve;
  mockOpen
    .mockImplementationOnce(async () => db)
    .mockImplementationOnce(async () => (await turn.promise, db));
  await pass(SAME_TAP);
  await act(async () => {
    void useTasks.getState().update('Ranger', { title: 'Ranger le bureau' });
    button('C’est fait').props.onClick({ stopPropagation: () => {}, nativeEvent: {} });
    await new Promise((resolve) => setImmediate(resolve));
  });
  expect(screen.getByRole('header')).toHaveTextContent('Ranger le bureau');
  expect(button('C’est fait')).toBeDisabled();
  await pass(1000);
  expect(screen.getByText(SLOW)).toBeOnTheScreen();

  await act(async () => {
    turn.resolve();
    await new Promise((resolve) => setImmediate(resolve));
  });
  expect(await status()).toBe('open');
  // Le titre a bougé depuis l'appui : « n'a pas bougé » serait faux.
  expect(screen.queryByText(NOT_CHANGED)).toBeNull();
  expect(screen.getByText(NOT_CHANGED_BUT)).toBeOnTheScreen();
});

test('quitter une tâche n’efface pas le refus qui attend sur une autre', async () => {
  await seed();
  const { open } = await show();
  await refuse('UPDATE');
  const answer = silence('BEGIN');
  await tap('C’est fait');
  await tapNow('Revenir');
  await answer();
  await open('Autre');
  expect(screen.queryByText(NOT_CHANGED)).toBeNull();
  await tapNow('Revenir');
  await open('Ranger');
  expect(screen.getByText(NOT_CHANGED)).toBeOnTheScreen();
});

test('tâche disparue de la base : écran neutre sans texte de refus, et le store est relu', async () => {
  await seed();
  await show();
  await db.getAll('DELETE FROM captures');
  await db.getAll('DELETE FROM tasks WHERE id = ?', ['Ranger']);
  await tap('C’est fait');
  expect(screen.getByText(GONE)).toBeOnTheScreen();
  expect(screen.getByRole('header')).toHaveTextContent('Une tâche');
  expect(screen.queryByText(NOT_CHANGED)).toBeNull();
  expect(buttons()).toEqual(['Revenir']);
  expect(useTasks.getState().tasks.map(({ id }) => id)).toEqual(['Autre']);
  expect(useWrites.getState().marks).toEqual({});
  expect(announce.mock.calls).toEqual([[OPEN], [GONE]]);
});

test.each(['refusée', 'muette'])(
  'tâche disparue, relecture %s : l’écran reste neutre',
  async (kind) => {
    await seed();
    const { open } = await show();
    await db.getAll('DELETE FROM captures');
    await db.getAll('DELETE FROM tasks WHERE id = ?', ['Ranger']);
    mockOpen.mockImplementationOnce(async () => db);
    if (kind === 'refusée') mockOpen.mockRejectedValueOnce(new Error('disque'));
    else
      mockOpen.mockImplementationOnce(
        () => new Promise((resolve) => (answerLate = () => resolve(db))),
      );
    await tap('C’est fait');
    expect(screen.getByText(GONE)).toBeOnTheScreen();
    // Le store la croit encore là : elle ne réapparaît pas pour autant.
    await tapNow('Revenir');
    await open('Ranger');
    expect(screen.getByText(GONE)).toBeOnTheScreen();
    expect(log.mock.calls.map(([text]) => text)).toEqual(
      kind === 'refusée' ? ['Écriture non faite', 'Tâches non relues'] : ['Écriture non faite'],
    );
  },
);

test.each([
  [0, 'Supprimer cette tâche ? Ce sera définitif.'],
  [1, 'Supprimer cette tâche et son étape ? Ce sera définitif.'],
  [3, ASK],
])('tâche à %i étape(s) : « %s »', async (count, text) => {
  await seed('open', count);
  await show();
  const before = await everything();
  const place = texts().indexOf(REMOVE);
  await tap(REMOVE);
  // La phrase, qui ne se touche pas, est à la place du bouton ; elle est aussi haute que lui.
  expect(texts().slice(place, place + 3)).toEqual([text, 'Je la garde', CONFIRM]);
  expect(screen.getByText(text)).toHaveStyle({ minHeight: 48 });
  expect(announce).toHaveBeenLastCalledWith(text);

  await pass(SAME_TAP - 1);
  await tapNow(CONFIRM);
  await tapNow('Je la garde');
  expect(screen.getByText(text)).toBeOnTheScreen();
  await pass(1);
  await tapNow('Je la garde');
  expect(screen.queryByText(text)).toBeNull();
  expect(buttons()).toContain(REMOVE);
  expect(await everything()).toEqual(before);
});

test('supprimer : la tâche et ses étapes partent, la capture reste détachée, retour à l’onglet', async () => {
  await seed();
  const { ref } = await show();
  await tap(REMOVE);
  const answer = silence();
  await tap(CONFIRM);
  await pass(1000);
  // Pas encore validé : rien ne dit qu'elle est partie.
  expect(screen.queryByText(GONE)).toBeNull();
  const shown = texts();
  expect(shown.indexOf(SLOW)).toBe(shown.indexOf(CONFIRM) + 1);
  for (const name of ['Je la garde', CONFIRM, 'C’est fait']) expect(button(name)).toBeDisabled();
  expect(ref.getCurrentRoute()?.name).toBe('TaskDetail');

  await answer();
  expect(ref.getCurrentRoute()?.name).toBe('Reglages');
  const { tasks, steps, captures } = await everything();
  expect(tasks).toEqual([expect.objectContaining({ id: 'Autre', status: 'open' })]);
  expect(steps).toEqual([]);
  expect(captures).toEqual([
    expect.objectContaining({ raw: 'ranger', processed: 1, task_id: null }),
  ]);
  expect(useTasks.getState().tasks.map(({ id }) => id)).toEqual(['Autre']);
  expect(useTasks.getState().steps).toEqual({ Autre: [] });
});

test('suppression refusée : tâche, étapes et capture intactes, le même bouton réessaie', async () => {
  await seed();
  const { ref } = await show();
  const before = await everything();
  await refuse('DELETE');
  await tap(REMOVE);
  await tap(CONFIRM);
  const shown = texts();
  expect(shown.indexOf(NOT_REMOVED)).toBe(shown.indexOf(CONFIRM) + 1);
  expect(await everything()).toEqual(before);
  expect(ref.getCurrentRoute()?.name).toBe('TaskDetail');

  // Le second d'un double appui ne relance pas la suppression déjà refusée.
  await pass(SAME_TAP - 1);
  await tapNow(CONFIRM);
  expect(log).toHaveBeenCalledTimes(1);
  // Changer le statut n'efface pas ce refus : il reste vrai.
  await tap('C’est fait');
  expect(screen.getByText(DONE)).toBeOnTheScreen();
  expect(screen.getByText(NOT_REMOVED)).toBeOnTheScreen();

  await accept();
  await tap(CONFIRM);
  expect(ref.getCurrentRoute()?.name).toBe('Reglages');
  expect(await status()).toBeUndefined();
});

test('double appui sur « Je la supprime » : une écriture, un seul retour', async () => {
  await seed();
  const { ref } = await show('Ranger', 'Inbox');
  await tap(REMOVE);
  await pass(SAME_TAP);
  mockOpen.mockClear();
  await tapTogether(CONFIRM, CONFIRM);
  expect(mockOpen).toHaveBeenCalledTimes(1);
  expect(ref.getCurrentRoute()?.name).toBe('Inbox');
});

test('« Je la supprime » et « C’est fait » dans le même instant : supprimée, sans texte faux', async () => {
  await seed();
  const { ref } = await show();
  await tap(REMOVE);
  await tapTogether(CONFIRM, 'C’est fait');
  expect(await status()).toBeUndefined();
  expect(ref.getCurrentRoute()?.name).toBe('Reglages');
  expect(useWrites.getState().marks).toEqual({});
});

test('suppression aboutie une fois l’écran quitté : elle ne ferme pas l’écran ouvert depuis', async () => {
  await seed();
  const { ref, open } = await show();
  await tap(REMOVE);
  const answer = silence();
  await tap(CONFIRM);
  await tapNow('Revenir');
  await open('Autre');
  await answer();
  expect(await status()).toBeUndefined();
  expect(ref.getCurrentRoute()).toMatchObject({ params: { taskId: 'Autre' } });
  expect(screen.getByRole('header')).toHaveTextContent('Autre');
});

test('suppression en cours, tâche rouverte : elle devient neutre à la réponse', async () => {
  await seed();
  const { open } = await show();
  await tap(REMOVE);
  const answer = silence();
  await tap(CONFIRM);
  await pass(1000);
  await tapNow('Revenir');
  await open('Ranger');
  expect(button(REMOVE)).toBeDisabled();
  expect(screen.getByText(SLOW)).toBeOnTheScreen();
  await answer();
  expect(screen.getByText(GONE)).toBeOnTheScreen();
});

test('l’écran passe à une autre tâche : la confirmation se ferme, rien n’est supprimé', async () => {
  await seed();
  const { ref, open } = await show();
  await tap(REMOVE);
  await open('Autre');
  expect(ref.getState().routes).toHaveLength(2);
  expect(screen.getByRole('header')).toHaveTextContent('Autre');
  expect(screen.queryByRole('button', { name: CONFIRM })).toBeNull();
  expect(button(REMOVE)).toBeEnabled();
});

test('l’écran passe à une autre tâche pendant une suppression : la réponse ne le ferme pas', async () => {
  await seed();
  const { ref, open } = await show();
  await tap(REMOVE);
  const answer = silence();
  await tap(CONFIRM);
  await open('Autre');
  await answer();
  expect(await status()).toBeUndefined();
  expect(ref.getCurrentRoute()).toMatchObject({ params: { taskId: 'Autre' } });
});

const tick = (name: string) => fireEvent.press(screen.getByRole('checkbox', { name }));

test.each([
  ['C’est fait', 'suppression', 'D'],
  ['Je la laisse de côté', 'suppression', 'D'],
  // Rien n'est parti : la 2e case est encore « C ».
  [null, 'Revenir', 'C'],
])(
  'sortie du détail (« %s », puis %s) : l’appui suivant, trop proche, ne coche rien',
  async (label, exit, box) => {
    await seed();
    for (const id of ['C', 'D'])
      await insertTask(db, { title: id, bucket: 'now' }, id, new Date().toISOString());
    const { ref } = await show('Ranger', 'Aujourdhui');
    if (label) await tap(label);
    if (exit === 'suppression') {
      await tap(REMOVE);
      await tap(CONFIRM);
    } else await tap('Revenir');
    expect(ref.getCurrentRoute()?.name).toBe('Aujourdhui');

    await pass(50);
    await tick(box);
    await pass(SAME_TAP - 51);
    await tick(box);
    expect(await status(box)).toBe('open');
    await pass(1);
    await tick(box);
    expect(await status(box)).toBe('done');
  },
);

test('sortie du détail par le geste : aucun appui ne visait le détail, une case répond aussitôt', async () => {
  await seed();
  const { ref } = await show('Ranger', 'Aujourdhui');
  // Le natif a déjà fermé l'écran et prévient React Navigation.
  let node = screen.getByRole('header').parent;
  while (node && node.type !== 'RNSScreen') node = node.parent;
  await fireEvent(node!, 'dismissed', { nativeEvent: { dismissCount: 1 } });
  expect(ref.getCurrentRoute()?.name).toBe('Aujourdhui');
  await tick('Autre');
  expect(await status('Autre')).toBe('done');
});

test('l’horloge du téléphone recule juste après « Revenir » : les cases répondent toujours', async () => {
  await seed();
  await show('Ranger', 'Aujourdhui');
  await tap('Revenir');
  jest.setSystemTime(new Date(2027, 0, 5, 8));
  await tick('Autre');
  expect(await status('Autre')).toBe('done');
});

test('détail fermé au-dessus de l’Inbox : « À faire maintenant » attend aussi 500 ms', async () => {
  await seed();
  const capture = { id: 'c2', raw: 'du pain', source: 'keyboard', processed: 0 } as const;
  const row = { ...capture, task_id: null, created_at: new Date().toISOString() };
  await db.getAll(
    "INSERT INTO captures (id, raw, source, created_at) VALUES ('c2', 'du pain', 'keyboard', ?)",
    [row.created_at],
  );
  useCaptures.setState({ captures: [row], loaded: true });
  await show('Ranger', 'Inbox');
  await tap('Revenir');
  await pass(SAME_TAP - 1);
  await tapNow('À faire maintenant : du pain');
  expect(await db.getAll('SELECT id FROM tasks')).toHaveLength(2);
  await pass(1);
  await tapNow('À faire maintenant : du pain');
  expect(await db.getAll('SELECT id FROM tasks')).toHaveLength(3);
});

// Un statut : BEGIN, SELECT, UPDATE, COMMIT. Une suppression : BEGIN, UPDATE, DELETE, COMMIT.
test.each(
  ['C’est fait', CONFIRM].flatMap((label) =>
    [0, 1, 2, 3, 4].map((limit) => [label, limit] as const),
  ),
)(
  'app arrêtée pendant « %s », après %i appels : tout ou rien au lancement suivant',
  async (label, limit) => {
    const folder = mkdtempSync(join(tmpdir(), 'cortex-'));
    db.close();
    db = await openMigrated(join(folder, 'cortex.db'));
    await seed();
    const before = await everything();
    const first = await show();
    if (label === CONFIRM) await tap(REMOVE);
    mockOpen.mockImplementation(async () => cutAfter(db, limit).db);
    await tap(label);
    await first.unmount();
    db.close();

    db = await openMigrated(join(folder, 'cortex.db'));
    mockOpen.mockImplementation(async () => db);
    useTasks.setState(useTasks.getInitialState(), true);
    useWrites.setState(useWrites.getInitialState(), true);
    await show();
    if (limit < 4) {
      expect(await everything()).toEqual(before);
      expect(screen.getByText(OPEN)).toBeOnTheScreen();
    } else if (label === CONFIRM) {
      expect((await everything()).steps).toEqual([]);
      expect(screen.getByText(GONE)).toBeOnTheScreen();
    } else {
      expect(await status()).toBe('done');
      expect(screen.getByText(DONE)).toBeOnTheScreen();
    }
    rmSync(folder, { recursive: true });
  },
);

/** docs/copy-tone.md : mots interdits, 15 mots au plus par phrase, aucun emoji ici. */
function expectTone() {
  for (const text of texts()) {
    expect(text).not.toMatch(
      /échec|échou|rat[ée]|retard|oubli|bris[ée]|devrai|il fa(ut|llait)|erreur|dois|retrouve|!/i,
    );
    for (const phrase of text.split(/[.?]/))
      expect(phrase.split(/\s+/).filter((word) => /\p{L}/u.test(word)).length).toBeLessThan(16);
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
  }
}

test('chaque état de l’écran respecte le ton de docs/copy-tone.md', async () => {
  const seen = (text: string) => {
    expect(screen.getByText(text)).toBeOnTheScreen();
    expectTone();
  };
  await seed();
  const answer = silence('BEGIN');
  const { open } = await show();
  seen(WAITING);
  await pass(5000);
  seen(SLOW_READ);
  await answer();
  seen(OPEN);
  await refuse('UPDATE');
  await tap('C’est fait');
  seen(NOT_CHANGED);
  await act(async () => void (await useTasks.getState().load()));
  await accept();
  await act(async () => void (await useTasks.getState().update('Ranger', { notes: 'x' })));
  seen(NOT_CHANGED_BUT);
  await tap('C’est fait');
  seen(DONE);
  await tap('Je la reprends');
  await tap('Je la laisse de côté');
  seen(DROPPED);
  await refuse('DELETE');
  await tap(REMOVE);
  seen(ASK);
  await tap(CONFIRM);
  seen(NOT_REMOVED);
  await accept();
  const late = silence();
  await tap(CONFIRM);
  await pass(1000);
  seen(SLOW);
  await late();
  await open('inconnue');
  seen(GONE);
  await tapNow('Revenir');
  await act(async () => useTasks.setState(useTasks.getInitialState(), true));
  mockOpen.mockRejectedValue(new Error('disque'));
  await open('Ranger');
  seen(REFUSED_READ);
});
