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
import { stepsDraft, useNames } from '../lib/useTaskDetail';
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
const NOT_CHANGED =
  'Ce changement n’a pas pu s’enregistrer. Ta tâche n’a pas bougé depuis ton appui.';
const NOT_CHANGED_BUT = 'Un changement n’a pas pu s’enregistrer. Voici ta tâche telle qu’elle est.';
const NOT_REMOVED = 'La suppression n’a pas pu se faire. Ta tâche est toujours là.';
const ASK = 'Supprimer cette tâche et ses 3 étapes ? Ce sera définitif.';
const REMOVE = 'Supprimer cette tâche';
const CONFIRM = 'Je la supprime';
const NO_STEP = 'Pas encore d’étape. La première peut être toute petite.';
const notTicked = (step: string) =>
  `« ${step} » : l’enregistrement n’a pas pu se faire. La case n’a pas changé.`;
const NOT_TICKED = notTicked('Étape 1');
const CHANGE = 'Changer les étapes';
const FINISH = 'J’ai fini de changer';
const CHOOSE = 'Touche une étape pour la changer.';
const UP = 'Monter';
const DOWN = 'Descendre';
const TAKE = 'Retirer';
const TAKE_IT = 'Je la retire';
const KEEP_IT = 'Je la garde';
const ASK_TAKE = 'Retirer cette étape ? Ce sera définitif.';
const NOT_MOVED = 'L’ordre n’a pas pu s’enregistrer. Tes étapes n’ont pas bougé.';
const NOT_TAKEN = 'L’étape n’a pas pu partir. Elle est toujours là.';
/** Le chrono et la durée prévue ont leurs tests : `TaskDetail.chrono.test.tsx`, `TaskDetail.duree.test.tsx`. */
const TIMER = 'Je lance le chrono';
const PLAN = 'Ajouter une durée prévue';
const RENAME = 'Renommer';
const RENAME_TASK = 'Renommer cette tâche';
const FIELD = 'Ajouter des étapes';
const ADD = 'J’ajoute ces étapes';
const ADDED = 'C’est ajouté.';
const ADDED_MORE = 'C’est ajouté. La suite est encore dans le champ.';
const ADDING_SLOWLY = 'L’enregistrement prend son temps. Voici ton texte en attendant.';
const NOT_ADDED = 'Tes étapes n’ont pas pu s’enregistrer. Le texte est revenu dans le champ.';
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
  forgetDrafts();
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

/** Ce que l'arrêt de l'app efface : le texte pas encore ajouté, les noms en cours de saisie. */
function forgetDrafts() {
  useNames.setState({}, true);
  for (const id of ['Ranger', 'Autre'])
    stepsDraft(id).setState(stepsDraft(id).getInitialState(), true);
}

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

const refuse = (what: 'UPDATE' | 'DELETE' | 'INSERT', table = 'tasks') =>
  db.exec(
    `CREATE TRIGGER refus BEFORE ${what} ON ${table} BEGIN SELECT RAISE(ABORT, 'refus'); END`,
  );
const accept = () => db.exec('DROP TRIGGER refus');

test.each(['Reglages', 'Inbox', 'Aujourdhui'] as const)(
  'rouvert au lancement au-dessus de %s : le détail lit lui-même la base, une fois',
  async (tab) => {
    await seed();
    await show('Ranger', tab);
    expect(screen.getByRole('header')).toHaveTextContent('Ranger');
    expect(screen.getByText(OPEN)).toBeOnTheScreen();
    expect(buttons()).toEqual([
      'Revenir',
      'C’est fait',
      'Je la laisse de côté',
      CHANGE,
      TIMER,
      PLAN,
      ADD,
      RENAME_TASK,
      REMOVE,
    ]);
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
        ? [
            'Revenir',
            'C’est fait',
            'Je la laisse de côté',
            CHANGE,
            TIMER,
            PLAN,
            ADD,
            RENAME_TASK,
            REMOVE,
          ]
        : ['Revenir', 'Je la reprends', CHANGE, PLAN, ADD, RENAME_TASK, REMOVE],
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

// Un statut : BEGIN, SELECT du chrono, SELECT, UPDATE, COMMIT. Une suppression : BEGIN, UPDATE, DELETE, COMMIT.
test.each([
  ...[0, 1, 2, 3, 4, 5].map((limit) => ['C’est fait', limit, 5] as const),
  ...[0, 1, 2, 3, 4].map((limit) => [CONFIRM, limit, 4] as const),
])(
  'app arrêtée pendant « %s », après %i appels sur %i : tout ou rien au lancement suivant',
  async (label, limit, length) => {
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
    forgetDrafts();
    await show();
    if (limit < length) {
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

const box = (name: string) => screen.getByRole('checkbox', { name });
const tickNow = (name: string) => fireEvent.press(box(name));
const tickLater = async (name: string) => {
  await pass(SAME_TAP);
  await tickNow(name);
};
/** Les cases affichées, et si elles sont cochées. */
const boxes = () =>
  screen
    .queryAllByRole('checkbox')
    .map((one) => [one.props.accessibilityLabel, one.props.accessibilityState.checked]);
const field = () => screen.getByLabelText(FIELD);
const type = (text: string) => fireEvent.changeText(field(), text);
/** Les étapes de « Ranger » en base : ce qu'un nouveau lancement montrerait. */
const inBase = async () =>
  (
    await db.getAll<{ title: string; status: string }>(
      "SELECT title, status FROM steps WHERE task_id = 'Ranger' ORDER BY position, rowid",
    )
  ).map(({ title, status: one }) => [title, one === 'done']);
const THREE = [
  ['Étape 0', false],
  ['Étape 1', false],
  ['Étape 2', false],
];
const after = (text: string) => texts()[texts().indexOf(text) + 1];

test('les étapes de la tâche, dans leur ordre, cochées comme en base ; sans étape, un texte', async () => {
  await seed();
  await db.exec("UPDATE steps SET status = 'done', position = 9 WHERE id = 'e0'");
  const { open } = await show();
  expect(boxes()).toEqual([
    ['Étape 1', false],
    ['Étape 2', false],
    ['Étape 0', true],
  ]);
  expect(boxes()).toEqual(await inBase());
  expect(screen.queryByText(NO_STEP)).toBeNull();
  await open('Autre');
  expect(boxes()).toEqual([]);
  expect(screen.getByText(NO_STEP)).toBeOnTheScreen();
  expect(field().props.placeholder).toBe('Une étape par ligne');
  expect(announce.mock.calls).toEqual([[OPEN]]);
});

test('ajouter : une étape par ligne, à la fin, dites après COMMIT seulement', async () => {
  await seed('open', 1);
  await show();
  expect(button(ADD)).toBeDisabled();
  await type(' \n\u200b');
  expect(button(ADD)).toBeDisabled();
  await type('  Trier \n\nJeter');
  const answer = silence();
  await tap(ADD);
  // Les INSERT sont passés, pas le COMMIT : rien n'est encore vrai.
  await pass(999);
  expect(boxes()).toEqual([['Étape 0', false]]);
  expect(screen.queryByText(ADDED)).toBeNull();
  await answer();
  const expected = [
    ['Étape 0', false],
    ['Trier', false],
    ['Jeter', false],
  ];
  expect(await inBase()).toEqual(expected);
  expect(boxes()).toEqual(expected);
  expect(field()).toHaveDisplayValue('');
  expect(after(ADD)).toBe(ADDED);
  expect(announce.mock.calls).toEqual([[OPEN], [ADDED]]);
  await type('E');
  expect(screen.queryByText(ADDED)).toBeNull();
});

test('ajout muet : dit après 1 s avec le texte, tout attend sauf Revenir, la suite reste au champ', async () => {
  await seed();
  await show();
  const answer = silence();
  await type('Trier\nJeter');
  await tap(ADD);
  expect(field()).toHaveDisplayValue('');
  expect(field().props.editable).toBe(true);
  await pass(999);
  expect(screen.queryByText(ADDING_SLOWLY)).toBeNull();
  // Presque toujours, la base répond avant : la carte ne ferait que clignoter.
  expect(screen.queryByText('Trier\nJeter')).toBeNull();
  await pass(1);
  expect(after(ADD)).toBe(ADDING_SLOWLY);
  expect(after(ADDING_SLOWLY)).toBe('Trier\nJeter');
  expect(screen.getByText('Trier\nJeter').props.selectable).toBe(true);
  await type('Essuyer');
  mockOpen.mockClear();
  // Supprimer maintenant compterait trois étapes, la base en aurait cinq.
  for (const name of ['C’est fait', 'Je la laisse de côté', ADD, REMOVE]) {
    expect(button(name)).toBeDisabled();
    await tap(name);
  }
  expect(button('Revenir')).toBeEnabled();
  expect(mockOpen).not.toHaveBeenCalled();
  await answer();
  expect(await inBase()).toEqual([...THREE, ['Trier', false], ['Jeter', false]]);
  // « Essuyer » n'est pas en base : la confirmation le dit.
  expect(after(ADD)).toBe(ADDED_MORE);
  expect(screen.queryByText('Trier\nJeter')).toBeNull();
  expect(field()).toHaveDisplayValue('Essuyer');
  await tap(ADD);
  expect((await inBase()).at(-1)).toEqual(['Essuyer', false]);
  expect(after(ADD)).toBe(ADDED);
});

test.each(['refusé à la seconde étape', 'base qui ne s’ouvre pas'])(
  'ajout, %s : rien en base, tout le texte revient, le même bouton réessaie',
  async (kind) => {
    await seed();
    await show();
    const before = await everything();
    const gate = Promise.withResolvers<void>();
    answerLate = gate.resolve;
    if (kind === 'base qui ne s’ouvre pas')
      mockOpen.mockImplementationOnce(async () => {
        await gate.promise;
        throw new Error('disque');
      });
    else {
      mockOpen.mockImplementationOnce(async () => (await gate.promise, db));
      await db.exec(
        "CREATE TRIGGER refus BEFORE INSERT ON steps WHEN NEW.title = 'Jeter' BEGIN SELECT RAISE(ABORT, 'refus'); END",
      );
    }
    await type(' Trier\nJeter');
    await tap(ADD);
    await type('Essuyer');
    await act(async () => {
      gate.resolve();
      await new Promise((resolve) => setImmediate(resolve));
    });
    expect(await everything()).toEqual(before);
    expect(boxes()).toEqual(THREE);
    expect(after(ADD)).toBe(NOT_ADDED);
    expect(field()).toHaveDisplayValue('Trier\nJeter\nEssuyer');
    expect(announce.mock.calls).toEqual([[OPEN], [NOT_ADDED]]);
    expect(log.mock.calls.map(([text]) => text)).toEqual(['Étapes non ajoutées']);

    // Le second d'un double appui ne relance pas l'ajout déjà refusé.
    await pass(SAME_TAP - 1);
    await tapNow(ADD);
    expect(log).toHaveBeenCalledTimes(1);
    if (kind !== 'base qui ne s’ouvre pas') await accept();
    await pass(1);
    await tapNow(ADD);
    expect(await inBase()).toEqual([
      ...THREE,
      ['Trier', false],
      ['Jeter', false],
      ['Essuyer', false],
    ]);
    expect(screen.queryByText(NOT_ADDED)).toBeNull();
  },
);

test('deux appuis sur « J’ajoute » dans le même instant : un seul ajout', async () => {
  await seed();
  await show();
  await type('Trier');
  mockOpen.mockClear();
  await tapTogether(ADD, ADD);
  expect(await inBase()).toEqual([...THREE, ['Trier', false]]);
  expect(mockOpen).toHaveBeenCalledTimes(1);
});

test('après un ajout, la case arrivée sous le doigt et « J’ajoute » attendent 500 ms', async () => {
  await seed();
  await show();
  await type('Trier');
  await tap(ADD);
  await type('Jeter');
  await pass(SAME_TAP - 1);
  await tickNow('Trier');
  await tapNow(ADD);
  expect(await inBase()).toEqual([...THREE, ['Trier', false]]);
  await pass(1);
  await tickNow('Trier');
  await tapNow(ADD);
  expect(await inBase()).toEqual([...THREE, ['Trier', true], ['Jeter', false]]);
});

test('le texte saisi : un par tâche, gardé si on part, jamais en base, perdu si l’app s’arrête', async () => {
  await seed();
  const view = await show();
  const before = await everything();
  await type('Trier');
  await tapNow('Revenir');
  await view.open('Autre');
  expect(field()).toHaveDisplayValue('');
  await type('Appeler');
  await view.open('Ranger');
  expect(field()).toHaveDisplayValue('Trier');
  expect(await everything()).toEqual(before);
  await view.unmount();
  forgetDrafts();
  await show();
  expect(field()).toHaveDisplayValue('');
});

describe.each(Object.keys(trips))('étapes, retour %s', (trip) => {
  const { leave, back } = trips[trip]!;

  test.each([
    [ADDED, false],
    [NOT_ADDED, true],
  ])('ajout fini pendant l’absence : « %s » attend le retour', async (text, refused) => {
    await seed();
    const view = await show();
    if (refused) await refuse('INSERT', 'steps');
    const answer = silence('BEGIN');
    await type('Trier');
    await tap(ADD);
    await leave();
    await answer();
    await back(view);
    expect(after(ADD)).toBe(text);
    expect(await inBase()).toEqual(refused ? THREE : [...THREE, ['Trier', false]]);
    expect(field()).toHaveDisplayValue(refused ? 'Trier' : '');
    await leave();
    await back(view);
    // Le refus reste vrai tant que le texte est là, comme dans l'Inbox.
    expect(screen.queryByText(text) !== null).toBe(refused);
  });

  test('coche refusée pendant l’absence : dite au retour, effacée au départ suivant', async () => {
    await seed();
    const view = await show();
    await refuse('UPDATE', 'steps');
    const answer = silence('BEGIN');
    await tickLater('Étape 1');
    await leave();
    await back(view);
    // Toujours en cours : la case montre ce qui a été demandé.
    expect(boxes()[1]).toEqual(['Étape 1', true]);
    await leave();
    await answer();
    await back(view);
    expect(after('Étape 2')).toBe(NOT_TICKED);
    expect(boxes()).toEqual(THREE);
    await leave();
    await back(view);
    expect(screen.queryByText(NOT_TICKED)).toBeNull();
  });
});

test.each([
  ['cocher', false],
  ['décocher', true],
])('%s : montré aussitôt, lenteur dite sous la liste, écrit une fois', async (_name, from) => {
  await seed();
  if (from) await db.exec("UPDATE steps SET status = 'done'");
  await show();
  const answer = silence();
  const before = await inBase();
  await tickLater('Étape 1');
  const expected = THREE.map(([name], i) => [name, i === 1 ? !from : from]);
  expect(boxes()).toEqual(expected);
  await pass(999);
  expect(screen.queryByText(SLOW)).toBeNull();
  await pass(1);
  expect(after('Étape 2')).toBe(SLOW);
  expect(announce.mock.calls).toEqual([[OPEN], [SLOW]]);
  // Un autre appui, longtemps après, n'écrit rien de plus.
  mockOpen.mockClear();
  await tickLater('Étape 1');
  expect(boxes()).toEqual(expected);
  await answer();
  expect(before).not.toEqual(expected);
  expect(await inBase()).toEqual(expected);
  expect(boxes()).toEqual(expected);
  expect(screen.queryByText(SLOW)).toBeNull();
  expect(mockOpen).not.toHaveBeenCalled();
});

test.each(['refusée', 'qui ne s’ouvre pas'])(
  'coche, base %s : la case revient, dit sous la liste, la toucher réessaie',
  async (kind) => {
    await seed();
    await db.exec("UPDATE steps SET status = 'done' WHERE id = 'e2'");
    await show();
    const before = await everything();
    const shown = boxes();
    if (kind === 'refusée') await refuse('UPDATE', 'steps');
    else mockOpen.mockRejectedValueOnce(new Error('disque'));
    await tickLater('Étape 1');
    expect(await everything()).toEqual(before);
    expect(boxes()).toEqual(shown);
    expect(after('Étape 2')).toBe(NOT_TICKED);
    expect(announce.mock.calls).toEqual([[OPEN], [NOT_TICKED]]);
    expect(screen.getByText(NOT_TICKED)).toHaveStyle({ minHeight: 48 });
    if (kind === 'refusée') await accept();
    // Le texte n'a poussé aucune case : une autre répond aussitôt, la même attend.
    await tickNow('Étape 2');
    await pass(SAME_TAP - 1);
    await tickNow('Étape 1');
    expect(await inBase()).toEqual(THREE);
    expect(log).toHaveBeenCalledTimes(1);
    await pass(1);
    await tickNow('Étape 1');
    expect(await inBase()).toEqual([THREE[0], ['Étape 1', true], THREE[2]]);
    expect(screen.queryByText(NOT_TICKED)).toBeNull();
  },
);

test('double appui sur une case : elle reste cochée, une autre répond aussitôt, puis elle se décoche', async () => {
  await seed();
  await show();
  await pass(SAME_TAP);
  mockOpen.mockClear();
  const { onClick } = box('Étape 1').props;
  const event = { stopPropagation: () => {}, nativeEvent: {} };
  await act(async () => [onClick(event), onClick(event)]);
  await pass(SAME_TAP - 1);
  await tickNow('Étape 1');
  expect(mockOpen).toHaveBeenCalledTimes(1);
  await tickNow('Étape 2');
  expect(await inBase()).toEqual([
    ['Étape 0', false],
    ['Étape 1', true],
    ['Étape 2', true],
  ]);
  await pass(1);
  await tickNow('Étape 1');
  expect((await inBase())[1]).toEqual(['Étape 1', false]);
});

/** Laisse la file de `storage` avancer : plusieurs écritures y attendent leur tour. */
const settle = () => act(async () => void (await new Promise((done) => setImmediate(done))));

// La sonde de la PR 29 : avec une seule garde pour tout l'écran, 11 et 8 cases sur 30 répondaient.
describe.each(['rapide', 'lente', 'qui refuse'])(
  '30 cases, une toutes les 200 ms, base %s',
  (kind) => {
    test.each(['de haut en bas', 'de bas en haut'])('%s : aucune n’est perdue', async (way) => {
      await seed('open', 30);
      await show();
      await pass(SAME_TAP);
      if (kind === 'qui refuse') await refuse('UPDATE', 'steps');
      if (kind === 'lente')
        mockOpen.mockImplementation(async () => {
          await new Promise((resolve) => setTimeout(resolve, 1200));
          return db;
        });
      const names = Array.from({ length: 30 }, (_, i) => `Étape ${i}`);
      for (const name of way === 'de haut en bas' ? names : names.toReversed()) {
        await tickNow(name);
        await pass(200);
        await settle();
      }
      // La file se vide : une écriture lente à la fois.
      for (let i = 0; kind === 'lente' && i < 30; i++) {
        await pass(1200);
        await settle();
      }
      const refused = kind === 'qui refuse';
      expect(await inBase()).toEqual(names.map((name) => [name, !refused]));
      expect(log).toHaveBeenCalledTimes(refused ? 30 : 0);
      for (const name of names) expect(screen.queryByText(notTicked(name)) !== null).toBe(refused);
    });
  },
);

test.each([700, 1200])(
  'case refusée %i ms après l’appui : elle vient de changer sous le doigt, elle attend 500 ms',
  async (late) => {
    await seed();
    await show();
    await refuse('UPDATE', 'steps');
    const answer = silence('BEGIN');
    await tickLater('Étape 1');
    await pass(late);
    await answer();
    expect(screen.getByText(NOT_TICKED)).toBeOnTheScreen();
    await pass(SAME_TAP - 1);
    await tickNow('Étape 1');
    expect(log).toHaveBeenCalledTimes(1);
    await pass(1);
    await tickNow('Étape 1');
    expect(log).toHaveBeenCalledTimes(2);
  },
);

test('coche lente, retouchée dès la réponse de la base : elle reste cochée, puis se décoche à 500 ms', async () => {
  await seed();
  await show();
  const answer = silence();
  await tickLater('Étape 1');
  await pass(1200);
  expect(screen.getByText(SLOW)).toBeOnTheScreen();
  await answer();
  expect(screen.queryByText(SLOW)).toBeNull();
  await pass(50);
  await tickNow('Étape 1');
  expect((await inBase())[1]).toEqual(['Étape 1', true]);
  await pass(SAME_TAP - 50);
  await tickNow('Étape 1');
  expect((await inBase())[1]).toEqual(['Étape 1', false]);
});

test('changement de statut parti, rien d’affiché encore : aucune case n’a bougé, elles répondent', async () => {
  await seed();
  await show();
  const answer = silence();
  await tap('C’est fait');
  await tickNow('Étape 1');
  expect(boxes()[1]).toEqual(['Étape 1', true]);
  await answer();
  expect(await status()).toBe('done');
  expect((await inBase())[1]).toEqual(['Étape 1', true]);
});

test('une coche refusée pousse « Supprimer » et « J’ajoute », pas « C’est fait »', async () => {
  await seed();
  await show();
  await refuse('UPDATE', 'steps');
  await type('Trier');
  await tickLater('Étape 1');
  await pass(SAME_TAP - 1);
  await tapNow(REMOVE);
  await tapNow(ADD);
  expect(buttons()).toContain(REMOVE);
  expect(await inBase()).toEqual(THREE);
  await tapNow('C’est fait');
  expect(await status()).toBe('done');
});

test('une coche lente pousse aussi « Supprimer », à l’arrivée du texte puis à son départ', async () => {
  await seed();
  await show();
  const answer = silence();
  await tickLater('Étape 1');
  await pass(1000);
  await tapNow(REMOVE);
  expect(buttons()).toContain(REMOVE);
  await pass(SAME_TAP);
  await answer();
  await tapNow(REMOVE);
  expect(buttons()).toContain(REMOVE);
  await pass(SAME_TAP);
  await tapNow(REMOVE);
  expect(screen.getByText(ASK)).toBeOnTheScreen();
});

test.each(['lent', 'refusé'])(
  'statut %s : le texte pousse les cases, elles attendent 500 ms',
  async (kind) => {
    await seed();
    await show();
    if (kind === 'refusé') await refuse('UPDATE');
    const answer = kind === 'lent' ? silence() : undefined;
    await tap('C’est fait');
    if (kind === 'lent') await pass(1000);
    expect(screen.getByText(kind === 'lent' ? SLOW : NOT_CHANGED)).toBeOnTheScreen();
    await pass(SAME_TAP - 1);
    await tickNow('Étape 1');
    expect(boxes()).toEqual(THREE);
    await pass(1);
    await tickNow('Étape 1');
    expect(boxes()[1]).toEqual(['Étape 1', true]);
    await answer?.();
  },
);

test('« C’est fait » aboutit : un bouton est parti, les cases sont montées, elles attendent', async () => {
  await seed();
  await show();
  await tap('C’est fait');
  await pass(SAME_TAP - 1);
  await tickNow('Étape 1');
  expect(await inBase()).toEqual(THREE);
  await pass(1);
  await tickNow('Étape 1');
  expect((await inBase())[1]).toEqual(['Étape 1', true]);
});

test('statut refusé, puis cases cochées à la suite : le texte change sans changer de hauteur', async () => {
  await seed();
  await show();
  await refuse('UPDATE');
  await tap('C’est fait');
  const hidden = { includeHiddenElements: true };
  /** L'autre texte tient la place, invisible et muet, posé sur le premier. */
  const expectPlaceOf = (text: string, other: string) => {
    expect(screen.getByText(text)).toHaveStyle({ width: '100%' });
    expect(screen.queryByText(other)).toBeNull();
    const layer = screen.getByText(other, hidden).parent!;
    expect(layer).toHaveStyle({ width: '100%', marginLeft: '-100%', opacity: 0 });
    expect(layer.parent).toHaveStyle({ flexDirection: 'row' });
    expect(layer.parent).toBe(screen.getByText(text).parent);
  };
  expectPlaceOf(NOT_CHANGED, NOT_CHANGED_BUT);
  await pass(SAME_TAP);
  for (const name of ['Étape 0', 'Étape 1', 'Étape 2']) {
    await tickNow(name);
    await pass(200);
  }
  expect(await inBase()).toEqual(THREE.map(([name]) => [name, true]));
  expectPlaceOf(NOT_CHANGED_BUT, NOT_CHANGED);
});

test('première lettre sous « C’est ajouté. » : les cases et « J’ajoute » n’ont pas bougé, « Supprimer » si', async () => {
  await seed();
  await show();
  await type('Trier');
  await tap(ADD);
  await pass(SAME_TAP);
  await type('J');
  expect(screen.queryByText(ADDED)).toBeNull();
  await tickNow('Étape 1');
  expect((await inBase())[1]).toEqual(['Étape 1', true]);
  await tapNow(REMOVE);
  expect(buttons()).toContain(REMOVE);
  await tapNow(ADD);
  expect((await inBase()).at(-1)).toEqual(['J', false]);
});

test('ce qui arrive sous une case ne la retient pas : étape ajoutée, confirmation ouverte', async () => {
  await seed();
  await show();
  await type('Trier');
  await tap(ADD);
  await tickNow('Étape 0');
  await tap(REMOVE);
  await tickNow('Étape 1');
  expect(await inBase()).toEqual([
    ['Étape 0', true],
    ['Étape 1', true],
    ['Étape 2', false],
    ['Trier', false],
  ]);
});

test('étape disparue : la case du dessus n’a pas bougé, elle répond aussitôt', async () => {
  await seed();
  await show();
  await db.exec("DELETE FROM steps WHERE id = 'e1'");
  await tickLater('Étape 1');
  await tickNow('Étape 0');
  expect(await inBase()).toEqual([['Étape 0', true], THREE[2]]);
});

test('la page ne rétrécit pas : défilée en bas, elle glisserait sous le doigt', async () => {
  await seed('open', 0);
  await show();
  const content = screen.getByText(NO_STEP).parent!;
  const measure = (height: number) =>
    fireEvent(content, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height } } });
  await measure(900);
  await measure(700);
  expect(content).toHaveStyle({ minHeight: 900 });
  await measure(950);
  expect(content).toHaveStyle({ minHeight: 950 });
});

test.each(['à l’écran', 'écran quitté avant la réponse'])(
  'tâche supprimée, %s : le texte en cours de saisie part avec elle, pas celui d’une autre',
  async (where) => {
    await seed();
    stepsDraft('Autre').getState().write('Appeler');
    const { ref } = await show();
    await type('Trier');
    await refuse('DELETE');
    await tap(REMOVE);
    await tap(CONFIRM);
    expect(stepsDraft('Ranger').getState().text).toBe('Trier');
    await accept();
    const answer = silence();
    await tap(CONFIRM);
    // Pas encore validé : elle peut encore être refusée.
    expect(stepsDraft('Ranger').getState().text).toBe('Trier');
    if (where !== 'à l’écran') await tapNow('Revenir');
    await answer();
    expect(ref.getCurrentRoute()?.name).toBe('Reglages');
    expect(await status()).toBeUndefined();
    expect(stepsDraft('Ranger').getState().text).toBe('');
    expect(stepsDraft('Autre').getState().text).toBe('Appeler');
  },
);

test('l’horloge du téléphone recule : une case répond toujours', async () => {
  await seed();
  await show();
  await tickLater('Étape 1');
  jest.setSystemTime(new Date(2027, 0, 5, 8));
  await tickNow('Étape 1');
  expect(await inBase()).toEqual(THREE);
});

test('à l’arrivée, l’appui qui a ouvert l’écran ne coche rien', async () => {
  await seed();
  await show();
  await pass(SAME_TAP - 1);
  await tickNow('Étape 1');
  expect(await inBase()).toEqual(THREE);
});

test.each(['relue', 'pas relue'])(
  'étape disparue, %s : elle quitte la liste, sans texte, et la suppression ne la compte pas',
  async (then) => {
    await seed();
    await show();
    await db.exec("DELETE FROM steps WHERE id = 'e1'");
    mockOpen.mockImplementationOnce(async () => db);
    if (then === 'pas relue') mockOpen.mockRejectedValueOnce(new Error('disque'));
    await tickLater('Étape 1');
    expect(boxes()).toEqual(await inBase());
    expect(boxes()).toHaveLength(2);
    expect(screen.queryByText(NOT_TICKED)).toBeNull();
    expect(announce.mock.calls).toEqual([[OPEN]]);
    expect(log.mock.calls.map(([text]) => text)).toEqual(
      then === 'relue' ? ['Écriture non faite'] : ['Écriture non faite', 'Tâches non relues'],
    );
    expect(useTasks.getState().steps.Ranger).toHaveLength(then === 'relue' ? 2 : 3);
    // « Étape 2 » vient de monter sous le doigt.
    await tickNow('Étape 2');
    expect(await inBase()).toEqual([THREE[0], THREE[2]]);
    await tap(REMOVE);
    expect(
      screen.getByText('Supprimer cette tâche et ses 2 étapes ? Ce sera définitif.'),
    ).toBeOnTheScreen();
  },
);

test.each(['relue', 'pas relue'])(
  'tâche disparue pendant un ajout, %s : rien en base, rien de faux à l’écran',
  async (then) => {
    await seed();
    await show();
    await db.getAll('DELETE FROM captures');
    await db.getAll('DELETE FROM tasks WHERE id = ?', ['Ranger']);
    mockOpen.mockImplementationOnce(async () => db);
    if (then === 'pas relue') mockOpen.mockRejectedValueOnce(new Error('disque'));
    await type('Trier');
    await tap(ADD);
    expect(await db.getAll('SELECT * FROM steps')).toEqual([]);
    expect(screen.queryByText(ADDED)).toBeNull();
    if (then === 'relue') {
      expect(screen.getByText(GONE)).toBeOnTheScreen();
      expect(buttons()).toEqual(['Revenir']);
    } else {
      // La base n'a pas répondu : le texte est revenu, et c'est ce qui est dit.
      expect(after(ADD)).toBe(NOT_ADDED);
      expect(field()).toHaveDisplayValue('Trier');
      expect(log).toHaveBeenLastCalledWith('Tâches non relues', expect.anything());
    }
  },
);

test.each(['cochée', 'ajoutée'])(
  'statut refusé, puis étape %s : « n’a pas bougé » ne se dit plus',
  async (what) => {
    await seed();
    await show();
    await refuse('UPDATE');
    await tap('C’est fait');
    expect(screen.getByText(NOT_CHANGED)).toBeOnTheScreen();
    if (what === 'cochée') await tickLater('Étape 1');
    else {
      await type('Trier');
      await tap(ADD);
    }
    expect(await inBase()).not.toEqual(THREE);
    expect(screen.queryByText(NOT_CHANGED)).toBeNull();
    expect(screen.getByText(NOT_CHANGED_BUT)).toBeOnTheScreen();
  },
);

test('confirmation ouverte, puis étapes ajoutées : elle compte celles qui partiront', async () => {
  await seed();
  const { ref } = await show();
  await tap(REMOVE);
  await type('Trier\nJeter');
  const answer = silence();
  await tap(ADD);
  expect(button(CONFIRM)).toBeDisabled();
  expect(screen.getByText(ASK)).toBeOnTheScreen();
  await answer();
  const text = 'Supprimer cette tâche et ses 5 étapes ? Ce sera définitif.';
  expect(screen.getByText(text)).toBeOnTheScreen();
  expect(announce).toHaveBeenCalledWith(text);
  await pass(SAME_TAP - 1);
  await tapNow(CONFIRM);
  expect(await inBase()).toHaveLength(5);
  await pass(1);
  await tapNow(CONFIRM);
  expect(ref.getCurrentRoute()?.name).toBe('Reglages');
  expect((await everything()).steps).toEqual([]);
});

test('étape cochée pendant la suppression : elle part avec la tâche, sans texte faux', async () => {
  await seed();
  const { ref } = await show();
  await tap(REMOVE);
  const answer = silence();
  await tap(CONFIRM);
  await tickLater('Étape 1');
  await answer();
  expect((await everything()).steps).toEqual([]);
  expect(ref.getCurrentRoute()?.name).toBe('Reglages');
  expect(useWrites.getState().marks).toEqual({});
});

/** Les étapes du mode « Changer les étapes », et laquelle est choisie. */
const pills = () =>
  screen
    .getAllByRole('button')
    .filter((one) => one.props.accessibilityState.selected !== undefined)
    .map((one) => [textOf(one), one.props.accessibilityState.selected]);
/** Ouvre le mode et choisit une étape. */
const choose = async (name: string) => {
  await tap(CHANGE);
  // Les boutons viennent d'arriver. Ensuite, choisir puis monter n'attend rien.
  await pass(SAME_TAP);
  await tapNow(name);
};
/** L'ordre affiché, après avoir vérifié que c'est celui de la base. */
const order = async () => {
  const names = (await inBase()).map(([title]) => title);
  expect(pills().map(([title]) => title)).toEqual(names);
  return names.map((name) => String(name).replace('Étape ', '')).join('');
};
/** « Étape 1 » choisie, l'écriture prête à partir du bouton rendu. */
const ready = async (what: string) => {
  await choose('Étape 1');
  if (what === TAKE_IT) await tap(TAKE);
};
const WRITES = [
  [UP, NOT_MOVED, 'UPDATE'],
  [TAKE_IT, NOT_TAKEN, 'DELETE'],
] as const;

test('le mode : il s’ouvre et se ferme, choisir n’écrit rien et ne déplace aucun bouton', async () => {
  await seed();
  await show();
  const before = await everything();
  mockOpen.mockClear();
  await tap(CHANGE);
  expect(announce).toHaveBeenLastCalledWith(CHOOSE);
  // Le second d'un double appui ne referme pas le mode.
  await pass(SAME_TAP - 1);
  await tapNow(FINISH);
  const shown = texts();
  expect(shown.slice(shown.indexOf(FINISH), shown.indexOf(FIELD))).toEqual([
    FINISH,
    CHOOSE,
    'Étape 0',
    'Étape 1',
    'Étape 2',
    UP,
    DOWN,
    RENAME,
    TAKE,
    TIMER,
    'Le chrono est arrêté.',
    PLAN,
  ]);
  expect(boxes()).toEqual([]);
  for (const name of [UP, DOWN, RENAME, TAKE]) {
    expect(button(name)).toBeDisabled();
    await tap(name);
  }
  // Toucher deux fois la même étape la garde choisie.
  for (const name of ['Étape 0', 'Étape 1', 'Étape 1']) await tapNow(name);
  expect(pills()).toEqual([
    ['Étape 0', false],
    ['Étape 1', true],
    ['Étape 2', false],
  ]);
  expect(texts()).toEqual(shown);
  for (const name of [UP, DOWN, TAKE]) expect(button(name)).toBeEnabled();

  await tap(FINISH);
  expect(boxes()).toEqual(THREE);
  expect(screen.queryByText(CHOOSE)).toBeNull();
  // Les cases reviennent, plus haut : elles attendent.
  await pass(SAME_TAP - 1);
  await tickNow('Étape 0');
  await tapNow(CHANGE);
  expect(boxes()).toEqual(THREE);
  // Rouvert : plus rien n'est choisi.
  await tap(CHANGE);
  expect(pills().some(([, selected]) => selected)).toBe(false);
  expect(mockOpen).not.toHaveBeenCalled();
  expect(await everything()).toEqual(before);
});

test('déplacer : dit après COMMIT seulement, et l’étape reste choisie', async () => {
  await seed();
  await show();
  await choose('Étape 2');
  const answer = silence();
  await tapNow(UP);
  await pass(999);
  expect(pills().map(([name]) => name)).toEqual(['Étape 0', 'Étape 1', 'Étape 2']);
  expect(screen.queryByText(SLOW)).toBeNull();
  await answer();
  expect(await order()).toBe('021');
  expect(pills()[1]).toEqual(['Étape 2', true]);
  expect(log).not.toHaveBeenCalled();
});

test('second appui tout de suite : la même étape bouge d’un cran de plus', async () => {
  await seed('open', 5);
  await show();
  await choose('Étape 4');
  await tapNow(UP);
  await tapNow(UP);
  expect(await order()).toBe('01423');
  await tapNow(DOWN);
  expect(await order()).toBe('01243');
  // Une autre étape, sans attendre.
  await tapNow('Étape 0');
  await tapNow(DOWN);
  expect(await order()).toBe('10243');
});

test.each([
  [[UP, UP], '102'],
  [[UP, DOWN], '102'],
  [[DOWN, UP], '021'],
  [[UP, TAKE_IT], '102'],
  [[TAKE_IT, UP], '02'],
  [[TAKE_IT, TAKE_IT], '02'],
])('%j dans le même instant : une seule écriture', async (names, expected) => {
  await seed();
  await show();
  await ready(TAKE_IT);
  mockOpen.mockClear();
  await tapTogether(...names);
  expect(await order()).toBe(expected);
  expect(mockOpen).toHaveBeenCalledTimes(1);
  expect(log).not.toHaveBeenCalled();
});

test.each([
  ['Étape 0', UP, DOWN],
  ['Étape 29', DOWN, UP],
])('30 étapes, %s et « %s » : sans effet, sans écriture, sans texte', async (name, end, other) => {
  await seed('open', 30);
  // Un trou dans les positions : le déplacement renuméroterait.
  await db.exec("DELETE FROM steps WHERE id = 'e7'");
  await show();
  const before = await everything();
  await choose(name);
  const shown = texts();
  mockOpen.mockClear();
  expect(button(end)).toBeDisabled();
  await tap(end);
  expect(mockOpen).not.toHaveBeenCalled();
  expect(await everything()).toEqual(before);
  expect(texts()).toEqual(shown);
  expect(button(other)).toBeEnabled();
});

test('30 étapes : la dernière monte tout en haut, un appui après l’autre, sans attendre', async () => {
  await seed('open', 30);
  await show();
  await choose('Étape 29');
  for (let i = 0; i < 29; i++) await tapNow(UP);
  const names = Array.from({ length: 29 }, (_, i) => i);
  expect(await order()).toBe([29, ...names].join(''));
  expect(button(UP)).toBeDisabled();
  expect(await db.getAll('SELECT position FROM steps ORDER BY position')).toEqual(
    Array.from({ length: 30 }, (_, position) => ({ position })),
  );
});

test.each(
  WRITES.flatMap(([label, text, sql]) =>
    ['refusée', 'qui ne s’ouvre pas'].map((kind) => [label, kind, text, sql] as const),
  ),
)('« %s », base %s : rien n’a changé, dit sous les boutons, le même réessaie', async (...row) => {
  const [label, kind, text, sql] = row;
  await seed();
  await show();
  await ready(label);
  const before = await everything();
  const shown = texts();
  // Le second UPDATE d'un déplacement : le premier doit s'annuler aussi.
  if (kind === 'refusée')
    await db.exec(
      `CREATE TRIGGER refus BEFORE ${sql} ON steps WHEN OLD.id = 'e${label === UP ? 0 : 1}'
       BEGIN SELECT RAISE(ABORT, 'refus'); END`,
    );
  else mockOpen.mockRejectedValueOnce(new Error('disque'));
  await tap(label);
  expect(await everything()).toEqual(before);
  expect(await order()).toBe('012');
  // Tout est resté en place, la confirmation aussi ; le texte est sous le dernier bouton.
  const last = label === UP ? TAKE : TAKE_IT;
  expect(after(last)).toBe(text);
  expect(texts().filter((one) => one !== text)).toEqual(shown);
  expect(screen.getByText(text)).toHaveStyle({ minHeight: 48 });
  expect(announce).toHaveBeenLastCalledWith(text);
  expect(log.mock.calls.map(([one]) => one)).toEqual(['Écriture non faite']);

  await pass(SAME_TAP - 1);
  await tapNow(label);
  expect(log).toHaveBeenCalledTimes(1);
  if (kind === 'refusée') await accept();
  await pass(1);
  await tapNow(label);
  expect(await order()).toBe(label === UP ? '102' : '02');
  expect(screen.queryByText(text)).toBeNull();
});

test.each(WRITES)(
  '« %s », base muette : dit après 1 s, rien d’autre ne s’écrit, choisir et sortir restent possibles',
  async (label) => {
    await seed();
    const { ref } = await show();
    await ready(label);
    const answer = silence();
    await tap(label);
    await pass(999);
    expect(screen.queryByText(SLOW)).toBeNull();
    await pass(1);
    expect(after(label === UP ? TAKE : TAKE_IT)).toBe(SLOW);
    expect(pills()).toHaveLength(3);
    await type('Trier');
    mockOpen.mockClear();
    const waiting = label === UP ? [TAKE] : [KEEP_IT, TAKE_IT];
    for (const name of [UP, DOWN, ...waiting, 'C’est fait', ADD, REMOVE]) {
      expect(button(name)).toBeDisabled();
      await tap(name);
    }
    await tapNow('Étape 2');
    expect(pills()[2]).toEqual(['Étape 2', true]);
    expect(screen.queryByText(ASK_TAKE)).toBeNull();
    await tap(FINISH);
    expect(after('Étape 2')).toBe(SLOW);
    expect(boxes()).toEqual(THREE);
    expect(mockOpen).not.toHaveBeenCalled();
    expect(button('Revenir')).toBeEnabled();
    await answer();
    expect(boxes()).toEqual(await inBase());
    expect(boxes()).toEqual(label === UP ? [THREE[1], THREE[0], THREE[2]] : [THREE[0], THREE[2]]);
    expect(screen.queryByText(SLOW)).toBeNull();
    await tap('Revenir');
    expect(ref.getCurrentRoute()?.name).toBe('Reglages');
  },
);

test.each(WRITES)(
  '« %s », lente : à la réponse, un appui impatient n’écrit rien pendant 500 ms',
  async (label) => {
    await seed();
    await show();
    await choose('Étape 2');
    if (label === TAKE_IT) await tap(TAKE);
    const answer = silence();
    await tap(label);
    await pass(1200);
    await answer();
    const now = await order();
    mockOpen.mockClear();
    await pass(SAME_TAP - 1);
    if (label === UP) await tapNow(UP);
    else await tapNow(REMOVE);
    expect(mockOpen).not.toHaveBeenCalled();
    expect(screen.queryByText(CONFIRM)).toBeNull();
    expect(await order()).toBe(now);
  },
);

test.each(WRITES)(
  '« %s » refusé une fois le mode fermé : dit sous la liste, puis effacé au départ',
  async (label, text, sql) => {
    await seed();
    const { open } = await show();
    await ready(label);
    await refuse(sql, 'steps');
    const answer = silence('BEGIN');
    await tap(label);
    await tap(FINISH);
    await answer();
    expect(boxes()).toEqual(THREE);
    expect(await inBase()).toEqual(THREE);
    expect(after('Étape 2')).toBe(text);
    await tap('Revenir');
    await open('Ranger');
    expect(screen.queryByText(text)).toBeNull();
  },
);

describe.each(Object.keys(trips))('changer les étapes, retour %s', (trip) => {
  const { leave, back } = trips[trip]!;

  test.each(WRITES)('« %s » refusé pendant l’absence : dit au retour', async (label, text, sql) => {
    await seed();
    const view = await show();
    await ready(label);
    await refuse(sql, 'steps');
    const answer = silence('BEGIN');
    await tap(label);
    await leave();
    await answer();
    await back(view);
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(await inBase()).toEqual(THREE);
    await leave();
    await back(view);
    expect(screen.queryByText(text)).toBeNull();
  });
});

test.each(WRITES)('écran quitté pendant « %s » : l’écriture va au bout', async (label) => {
  await seed();
  const { open } = await show();
  await ready(label);
  const answer = silence();
  await tap(label);
  await tapNow('Revenir');
  await open('Ranger');
  // Le mode, le choix et la confirmation ne reviennent pas.
  expect(boxes()).toEqual(THREE);
  expect(button(REMOVE)).toBeDisabled();
  await answer();
  expect(boxes()).toEqual(await inBase());
  expect(boxes()).not.toEqual(THREE);
});

test('retirer : demandé d’abord, puis seule l’étape choisie part, après COMMIT', async () => {
  await seed();
  await show();
  await choose('Étape 1');
  const before = await everything();
  const place = texts().indexOf(TAKE);
  await tap(TAKE);
  expect(texts().slice(place, place + 3)).toEqual([ASK_TAKE, KEEP_IT, TAKE_IT]);
  expect(announce).toHaveBeenLastCalledWith(ASK_TAKE);
  await pass(SAME_TAP - 1);
  await tapNow(KEEP_IT);
  await tapNow(TAKE_IT);
  expect(screen.getByText(ASK_TAKE)).toBeOnTheScreen();
  await pass(1);
  await tapNow(KEEP_IT);
  expect(screen.queryByText(ASK_TAKE)).toBeNull();
  expect(pills()[1]).toEqual(['Étape 1', true]);
  expect(await everything()).toEqual(before);

  await tap(TAKE);
  const answer = silence();
  await tap(TAKE_IT);
  await pass(999);
  expect(pills()).toHaveLength(3);
  await answer();
  expect(await order()).toBe('02');
  expect(pills().some(([, selected]) => selected)).toBe(false);
  for (const name of [UP, DOWN, TAKE]) expect(button(name)).toBeDisabled();
  expect((await everything()).tasks).toEqual(before.tasks);
  // Tout est monté : rien ne répond à l'appui qui suit.
  await type('Trier');
  await pass(SAME_TAP - 1);
  await tapNow(ADD);
  await tapNow(REMOVE);
  expect(await order()).toBe('02');
  expect(buttons()).toContain(REMOVE);
});

test('confirmation ouverte, puis une autre étape choisie : la question se ferme', async () => {
  await seed();
  await show();
  await ready(TAKE_IT);
  await tapNow('Étape 2');
  expect(screen.queryByText(ASK_TAKE)).toBeNull();
  await tap(TAKE);
  await tap(TAKE_IT);
  expect(await order()).toBe('01');
});

test('retirer l’étape choisie pendant qu’elle se déplace : l’appui attend, puis elle part', async () => {
  await seed();
  await show();
  await ready(TAKE_IT);
  const answer = silence();
  await tap(UP);
  await tap(TAKE_IT);
  await answer();
  expect(await order()).toBe('102');
  await tap(TAKE_IT);
  expect(await order()).toBe('02');
  expect(useWrites.getState().marks).toEqual({});
});

test('dernière étape retirée : le mode se ferme, une étape ajoutée ne le rouvre pas', async () => {
  await seed('open', 1);
  await show();
  await choose('Étape 0');
  await tap(TAKE);
  await tap(TAKE_IT);
  expect(await inBase()).toEqual([]);
  expect(screen.getByText(NO_STEP)).toBeOnTheScreen();
  for (const name of [FINISH, CHANGE, UP, TAKE]) expect(buttons()).not.toContain(name);
  await type('Trier');
  await tap(ADD);
  expect(boxes()).toEqual([['Trier', false]]);
  await pass(SAME_TAP - 1);
  await tapNow(CHANGE);
  expect(boxes()).toHaveLength(1);
});

test('l’écran passe à une autre tâche pendant une écriture : le mode ne suit pas, rien ne s’y dit', async () => {
  await seed();
  await insertSteps(db, 'Autre', ['Sortir'], () => 'a0', new Date().toISOString());
  const { open } = await show();
  await ready(TAKE_IT);
  await refuse('DELETE', 'steps');
  const answer = silence('BEGIN');
  await tap(TAKE_IT);
  await open('Autre');
  expect(boxes()).toEqual([['Sortir', false]]);
  expect(button(REMOVE)).toBeEnabled();
  await answer();
  expect(screen.queryByText(NOT_TAKEN)).toBeNull();
  await open('Ranger');
  expect(screen.getByText(NOT_TAKEN)).toBeOnTheScreen();
  expect(boxes()).toEqual(THREE);
});

test.each(
  WRITES.flatMap(([label]) => ['relue', 'pas relue'].map((then) => [label, then] as const)),
)('« %s », étape disparue, %s : elle quitte la liste, sans texte', async (label, then) => {
  await seed();
  await show();
  await ready(label);
  await db.exec("DELETE FROM steps WHERE id = 'e1'");
  mockOpen.mockImplementationOnce(async () => db);
  if (then === 'pas relue') mockOpen.mockRejectedValueOnce(new Error('disque'));
  announce.mockClear();
  await tap(label);
  expect(await order()).toBe('02');
  expect(announce).not.toHaveBeenCalled();
  for (const text of [NOT_MOVED, NOT_TAKEN]) expect(screen.queryByText(text)).toBeNull();
  for (const name of [UP, DOWN, TAKE]) expect(button(name)).toBeDisabled();
  expect(useTasks.getState().steps.Ranger).toHaveLength(then === 'relue' ? 2 : 3);
  // Le store la croit peut-être encore là : le changement suivant ne la fait pas revenir.
  await tapNow('Étape 2');
  await refuse('DELETE', 'steps');
  await tap(TAKE);
  await tap(TAKE_IT);
  expect(screen.getByText(NOT_TAKEN)).toBeOnTheScreen();
  expect(await order()).toBe('02');
});

test.each(WRITES)('« %s », tâche disparue : écran neutre', async (label) => {
  await seed();
  await show();
  await ready(label);
  await db.getAll('DELETE FROM captures');
  await db.getAll('DELETE FROM tasks WHERE id = ?', ['Ranger']);
  await tap(label);
  expect(screen.getByText(GONE)).toBeOnTheScreen();
  expect(buttons()).toEqual(['Revenir']);
  expect(useWrites.getState().marks).toEqual({});
});

test('un seul refus affiché, celui du dernier essai : aucun texte ne devient faux', async () => {
  await seed();
  await show();
  await ready(TAKE_IT);
  await refuse('UPDATE', 'steps');
  await tap(UP);
  expect(screen.getByText(NOT_MOVED)).toBeOnTheScreen();
  await tap(TAKE_IT);
  // Une étape est partie : « Tes étapes n'ont pas bougé » serait faux.
  expect(await order()).toBe('02');
  expect(screen.queryByText(NOT_MOVED)).toBeNull();

  await accept();
  await refuse('DELETE', 'steps');
  await tapNow('Étape 2');
  await tap(TAKE);
  await tap(TAKE_IT);
  expect(screen.getByText(NOT_TAKEN)).toBeOnTheScreen();
  await tap(UP);
  expect(await order()).toBe('20');
  expect(screen.queryByText(NOT_TAKEN)).toBeNull();
});

test('retrait refusé, puis l’étape disparaît : « toujours là » ne se dit plus', async () => {
  await seed();
  await show();
  await ready(TAKE_IT);
  await refuse('DELETE', 'steps');
  await tap(TAKE_IT);
  await tap(FINISH);
  expect(screen.getByText(NOT_TAKEN)).toBeOnTheScreen();
  await accept();
  await db.exec("DELETE FROM steps WHERE id = 'e1'");
  await tickLater('Étape 1');
  expect(boxes()).toEqual(await inBase());
  expect(boxes()).toHaveLength(2);
  expect(screen.queryByText(NOT_TAKEN)).toBeNull();
});

test('coche refusée, puis étape déplacée, puis retirée : le texte reste vrai, puis s’en va', async () => {
  await seed();
  await show();
  await db.exec(
    "CREATE TRIGGER refus BEFORE UPDATE OF status ON steps BEGIN SELECT RAISE(ABORT, 'refus'); END",
  );
  await tickLater('Étape 1');
  await ready(UP);
  await tap(UP);
  expect(await inBase()).toEqual([THREE[1], THREE[0], THREE[2]]);
  // La case, elle, n'a pas changé : la base le confirme, et rien n'est dit de l'étape.
  expect(screen.getByText(NOT_TICKED)).toBeOnTheScreen();
  expect(NOT_TICKED).not.toMatch(/L’étape/);
  await tap(TAKE);
  await tap(TAKE_IT);
  expect(screen.queryByText(NOT_TICKED)).toBeNull();
});

test.each(WRITES)(
  'statut refusé, puis « %s » : « n’a pas bougé » ne se dit plus',
  async (label) => {
    await seed();
    await show();
    await refuse('UPDATE');
    await tap('C’est fait');
    expect(screen.getByText(NOT_CHANGED)).toBeOnTheScreen();
    await ready(label);
    await tap(label);
    expect(await order()).not.toBe('012');
    expect(screen.queryByText(NOT_CHANGED)).toBeNull();
    expect(screen.getByText(NOT_CHANGED_BUT)).toBeOnTheScreen();
  },
);

test('coche lente, puis étape déplacée : la lenteur se dit une fois, les deux s’écrivent', async () => {
  await seed();
  await show();
  const answer = silence();
  await tickLater('Étape 1');
  await choose('Étape 1');
  await tapNow(UP);
  await pass(1000);
  expect(screen.getAllByText(SLOW)).toHaveLength(1);
  await answer();
  expect(await inBase()).toEqual([['Étape 1', true], THREE[0], THREE[2]]);
  expect(await order()).toBe('102');
  await tap(FINISH);
  expect(boxes()).toEqual(await inBase());
});

test('retrait en cours, mode fermé, la même étape cochée : elle part, sans texte', async () => {
  await seed();
  await show();
  await ready(TAKE_IT);
  const answer = silence();
  await tap(TAKE_IT);
  await tap(FINISH);
  await tickLater('Étape 1');
  await answer();
  expect(boxes()).toEqual([THREE[0], THREE[2]]);
  expect(boxes()).toEqual(await inBase());
  expect(screen.queryByText(NOT_TICKED)).toBeNull();
  expect(useWrites.getState().marks).toEqual({});
});

test('suppression pendant un retrait : elle attend, puis compte les étapes restantes', async () => {
  await seed();
  await show();
  await ready(TAKE_IT);
  const answer = silence();
  await tap(TAKE_IT);
  expect(button(REMOVE)).toBeDisabled();
  await tap(REMOVE);
  await answer();
  expect(buttons()).toContain(REMOVE);
  await tap(REMOVE);
  expect(
    screen.getByText('Supprimer cette tâche et ses 2 étapes ? Ce sera définitif.'),
  ).toBeOnTheScreen();
});

test('une seule question à la fois : « Je la garde » ne peut viser que l’une des deux', async () => {
  await seed();
  await show();
  await ready(TAKE_IT);
  await tap(REMOVE);
  expect(screen.queryByText(ASK_TAKE)).toBeNull();
  expect(pills()[1]).toEqual(['Étape 1', true]);
  expect(buttons().filter((name) => name === KEEP_IT)).toHaveLength(1);
  // « Je la supprime » a pu monter sous le doigt.
  await pass(SAME_TAP - 1);
  await tapNow(CONFIRM);
  expect(await status()).toBe('open');
  await tap(TAKE);
  expect(screen.queryByText(ASK)).toBeNull();
  expect(screen.getByText(ASK_TAKE)).toBeOnTheScreen();
  expect(buttons().filter((name) => name === KEEP_IT)).toHaveLength(1);
});

test('étape ajoutée dans le mode : il reste ouvert, le choix aussi', async () => {
  await seed('open', 1);
  await show();
  await choose('Étape 0');
  await type('Trier');
  await tap(ADD);
  expect(pills()).toEqual([
    ['Étape 0', true],
    ['Trier', false],
  ]);
});

test('étape ajoutée dans le mode : « Monter », poussé vers le bas, attend 500 ms', async () => {
  await seed();
  await show();
  await choose('Étape 1');
  await type('Trier');
  await tap(ADD);
  await pass(SAME_TAP - 1);
  await tapNow(UP);
  expect(await order()).toBe('012Trier');
  await pass(1);
  await tapNow(UP);
  expect(await order()).toBe('102Trier');
});

/** « Supprimer cette tâche » vient de bouger : il ignore les appuis, puis répond. */
const expectRemoveWaits = async () => {
  await pass(SAME_TAP - 1);
  await tapNow(REMOVE);
  expect(screen.queryByRole('button', { name: CONFIRM })).toBeNull();
  await pass(1);
  await tapNow(REMOVE);
  expect(button(CONFIRM)).toBeOnTheScreen();
};

test('« Je la garde » referme la question de l’étape : « Supprimer », remonté, attend 500 ms', async () => {
  await seed();
  await show();
  await ready(TAKE_IT);
  await tap(KEEP_IT);
  await expectRemoveWaits();
});

test.each([CHANGE, FINISH])('« %s » déplace « Supprimer », qui attend 500 ms', async (label) => {
  await seed();
  await show();
  if (label === FINISH) await tap(CHANGE);
  await tap(label);
  await expectRemoveWaits();
});

test('« Supprimer » touché trop tôt : la question de l’étape reste ouverte', async () => {
  await seed();
  await show();
  await ready(TAKE_IT);
  await pass(SAME_TAP - 1);
  await tapNow(REMOVE);
  expect(screen.getByText(ASK_TAKE)).toBeOnTheScreen();
  await pass(1);
  await tapNow(REMOVE);
  expect(screen.queryByText(ASK_TAKE)).toBeNull();
});

test('question de l’étape à peine ouverte : « Monter », au-dessus, répond aussitôt', async () => {
  await seed();
  await show();
  await ready(TAKE_IT);
  await tapNow(UP);
  expect(await order()).toBe('102');
  expect(screen.getByText(ASK_TAKE)).toBeOnTheScreen();
});

test('retrait refusé, étape disparue, pas relue : « toujours là » ne se dit plus', async () => {
  await seed();
  await show();
  await ready(TAKE_IT);
  await refuse('DELETE', 'steps');
  await tap(TAKE_IT);
  await tap(FINISH);
  expect(screen.getByText(NOT_TAKEN)).toBeOnTheScreen();
  await accept();
  await db.exec("DELETE FROM steps WHERE id = 'e1'");
  mockOpen.mockImplementationOnce(async () => db).mockRejectedValueOnce(new Error('disque'));
  await tickLater('Étape 1');
  expect(useTasks.getState().steps.Ranger).toHaveLength(3);
  expect(boxes()).toEqual(await inBase());
  expect(screen.queryByText(NOT_TAKEN)).toBeNull();
});

test('dernière étape disparue, pas relue : « Descendre » est inactif pour celle d’avant', async () => {
  await seed();
  await show();
  await choose('Étape 2');
  await db.exec("DELETE FROM steps WHERE id = 'e2'");
  mockOpen.mockImplementationOnce(async () => db).mockRejectedValueOnce(new Error('disque'));
  await tap(UP);
  expect(useTasks.getState().steps.Ranger).toHaveLength(3);
  await tapNow('Étape 0');
  expect(button(DOWN)).toBeEnabled();
  await tapNow('Étape 1');
  expect(button(DOWN)).toBeDisabled();
});

/** Renommer une étape ou la tâche : le même patron, mêmes attentes. */
const NAMES = {
  étape: {
    of: 'l’étape',
    old: 'Étape 1',
    open: async () => {
      await choose('Étape 1');
      await tap(RENAME);
    },
    rename: RENAME,
    table: 'steps',
    refused: '« Étape 1 » : le nouveau nom n’a pas pu s’enregistrer. Ton texte est gardé.',
    under: TAKE,
    /** Ce que l'écran montre. */
    seen: () => pills().map(([title]) => title)[1],
  },
  tâche: {
    of: 'la tâche',
    old: 'Ranger',
    open: () => tap(RENAME_TASK),
    rename: RENAME_TASK,
    table: 'tasks',
    refused: 'Le nom n’a pas pu s’enregistrer. Ton texte est encore dans le champ.',
    under: 'Je garde ce nom',
    seen: () => textOf(screen.getByRole('header')),
  },
} as const;
const KINDS = Object.keys(NAMES) as (keyof typeof NAMES)[];
const nameField = (of: string) => screen.queryByLabelText(`Nouveau nom de ${of}`);
const typeName = (of: string, text: string) => fireEvent.changeText(nameField(of)!, text);
const saveName = (of: string) => `J’enregistre le nouveau nom de ${of}`;
const keepName = (of: string) => `Je garde ce nom pour ${of}`;
const nameInBase = async (kind: keyof typeof NAMES) => {
  const [table, id] = kind === 'étape' ? ['steps', 'e1'] : ['tasks', 'Ranger'];
  return (await db.getAll<{ title: string }>(`SELECT title FROM ${table} WHERE id = ?`, [id]))[0]
    ?.title;
};

describe.each(KINDS)('renommer, %s', (kind) => {
  const { of, old, open, rename, table, refused, under, seen } = NAMES[kind];
  const [SAVE, KEEP] = [saveName(of), keepName(of)];

  test('champ prérempli, nom nettoyé, vrai après COMMIT seulement, rien d’autre ne change', async () => {
    await seed();
    await show();
    const before = await everything();
    await open();
    expect(nameField(of)).toHaveDisplayValue(old);
    expect(screen.queryByRole('button', { name: rename })).toBeNull();
    await typeName(of, '  Trier \n\u200b\n les papiers ');
    const answer = silence();
    await tap(SAVE);
    expect(button(SAVE)).toBeDisabled();
    await pass(999);
    expect(seen()).toBe(old);
    expect(screen.queryByText(SLOW)).toBeNull();
    await answer();
    expect(seen()).toBe('Trier les papiers');
    expect(nameField(of)).toBeNull();
    expect(button(rename)).toBeEnabled();
    const after = await everything();
    const untitled = (rows: unknown[]) =>
      rows.map((row) => ({ ...(row as object), title: '', updated_at: '' }));
    expect(await nameInBase(kind)).toBe('Trier les papiers');
    expect(untitled(after.tasks)).toEqual(untitled(before.tasks));
    expect(untitled(after.steps)).toEqual(untitled(before.steps));
    expect(after[kind === 'étape' ? 'tasks' : 'steps']).toEqual(
      before[kind === 'étape' ? 'tasks' : 'steps'],
    );
    expect(log).not.toHaveBeenCalled();
    // Rouvert : le nouveau nom, pas ce qui avait été tapé.
    await tap(rename);
    expect(nameField(of)).toHaveDisplayValue('Trier les papiers');
  });

  test('« Je garde ce nom », ou rien de visible dans le champ : aucune écriture', async () => {
    await seed();
    await show();
    const before = await everything();
    await open();
    mockOpen.mockClear();
    for (const blank of ['', ' \n\u200b']) {
      await typeName(of, blank);
      expect(button(SAVE)).toBeDisabled();
      await tap(SAVE);
    }
    expect(nameField(of)).toHaveDisplayValue(' \n\u200b');
    await typeName(of, 'Trier');
    await tap(KEEP);
    expect(nameField(of)).toBeNull();
    expect(seen()).toBe(old);
    await tap(rename);
    expect(nameField(of)).toHaveDisplayValue(old);
    expect(mockOpen).not.toHaveBeenCalled();
    expect(await everything()).toEqual(before);
  });

  test.each(['refusée', 'qui ne s’ouvre pas'])(
    'base %s : l’ancien nom reste, le champ garde le texte, le même bouton réessaie',
    async (how) => {
      await seed();
      await show();
      await open();
      await typeName(of, ' Trier');
      const before = await everything();
      if (how === 'refusée') await refuse('UPDATE', table);
      else mockOpen.mockRejectedValueOnce(new Error('disque'));
      await tap(SAVE);
      expect(after(under)).toBe(refused);
      expect(nameField(of)).toHaveDisplayValue(' Trier');
      expect(seen()).toBe(old);
      expect(await everything()).toEqual(before);
      expect(announce).toHaveBeenLastCalledWith(refused);
      await pass(SAME_TAP - 1);
      await tapNow(SAVE);
      await tapNow(KEEP);
      expect(log).toHaveBeenCalledTimes(1);
      expect(nameField(of)).toHaveDisplayValue(' Trier');
      if (how === 'refusée') await accept();
      await pass(1);
      await tapNow(SAVE);
      expect(await nameInBase(kind)).toBe('Trier');
      expect(seen()).toBe('Trier');
      expect(screen.queryByText(refused)).toBeNull();
    },
  );

  test.each(['champ vidé', '« Je garde ce nom »'])(
    'refus, puis %s : « ton texte » ne se dit plus, même en retapant',
    async (how) => {
      await seed();
      await show();
      await open();
      await typeName(of, 'Trier');
      await refuse('UPDATE', table);
      await tap(SAVE);
      await typeName(of, 'Trier tout');
      expect(screen.getByText(refused)).toBeOnTheScreen();
      if (how === 'champ vidé') await typeName(of, ' ');
      else await tap(KEEP);
      expect(screen.queryByText(refused)).toBeNull();
      if (how === 'champ vidé') await typeName(of, 'Jeter');
      else await tap(rename);
      expect(screen.queryByText(refused)).toBeNull();
      expect(nameField(of)).toHaveDisplayValue(how === 'champ vidé' ? 'Jeter' : old);
    },
  );

  test('base muette : dit après 1 s, rien d’autre ne s’écrit, et ce qui se tape reste au champ', async () => {
    await seed();
    await show();
    await open();
    await typeName(of, 'Trier');
    await type('Essuyer');
    const answer = silence();
    await tap(SAVE);
    await pass(1000);
    expect(screen.getAllByText(SLOW)).toHaveLength(1);
    expect(after(under)).toBe(SLOW);
    mockOpen.mockClear();
    const others = kind === 'étape' ? [UP, DOWN, TAKE, RENAME_TASK] : [CHANGE];
    for (const name of [SAVE, KEEP, 'C’est fait', ADD, REMOVE, ...others]) {
      if (name !== CHANGE) expect(button(name)).toBeDisabled();
      await tap(name);
    }
    expect(mockOpen).not.toHaveBeenCalled();
    expect(button('Revenir')).toBeEnabled();
    await typeName(of, 'Trier tout');
    await answer();
    expect(await nameInBase(kind)).toBe('Trier');
    expect(nameField(of)).toHaveDisplayValue('Trier tout');
    await tap(SAVE);
    expect(await nameInBase(kind)).toBe('Trier tout');
    expect(nameField(of)).toBeNull();
  });

  test.each([
    ['', 'Trier'],
    ['Jeter', 'Jeter'],
  ])('refus tardif, « %s » tapé depuis : le champ montre « %s »', async (typed, expected) => {
    await seed();
    await show();
    await open();
    await typeName(of, 'Trier');
    await refuse('UPDATE', table);
    const answer = silence('BEGIN');
    await tap(SAVE);
    await typeName(of, typed);
    await answer();
    expect(nameField(of)).toHaveDisplayValue(expected);
    expect(screen.getByText(refused)).toBeOnTheScreen();
  });

  test('enregistrer et garder dans le même instant : le premier gagne, son refus garde le texte', async () => {
    await seed();
    await show();
    await open();
    await typeName(of, 'Trier');
    await refuse('UPDATE', table);
    await tapTogether(SAVE, KEEP);
    expect(nameField(of)).toHaveDisplayValue('Trier');
    expect(screen.getByText(refused)).toBeOnTheScreen();
    await accept();
    await tapTogether(KEEP, SAVE);
    expect(await nameInBase(kind)).toBe(old);
    expect(nameField(of)).toBeNull();
  });

  test('enregistrer et garder dans le même instant, base muette : le champ reste ouvert', async () => {
    await seed();
    await show();
    await open();
    await typeName(of, 'Trier');
    const answer = silence();
    await tapTogether(SAVE, KEEP);
    expect(nameField(of)).toHaveDisplayValue('Trier');
    await pass(1000);
    expect(nameField(of)).toHaveDisplayValue('Trier');
    await answer();
    expect(await nameInBase(kind)).toBe('Trier');
    expect(nameField(of)).toBeNull();
  });

  test.each(['tel quel', 'avec des bords vides'])(
    'le même nom, %s : aucune écriture, aucun refus, le champ se ferme',
    async (how) => {
      await seed();
      await show();
      const before = await everything();
      await open();
      await refuse('UPDATE', table);
      // Un refus déjà affiché s'en va aussi : il n'y a plus rien à enregistrer.
      await typeName(of, 'Trier');
      await tap(SAVE);
      expect(screen.getByText(refused)).toBeOnTheScreen();
      await typeName(of, how === 'tel quel' ? old : ` \u200b${old} \n`);
      await accept();
      mockOpen.mockClear();
      await tap(SAVE);
      expect(mockOpen).not.toHaveBeenCalled();
      // `updated_at` compris.
      expect(await everything()).toEqual(before);
      expect(nameField(of)).toBeNull();
      expect(screen.queryByText(refused)).toBeNull();
      expect(seen()).toBe(old);
      await tap(rename);
      expect(nameField(of)).toHaveDisplayValue(old);
    },
  );

  test('champ vidé dans l’instant de l’appui : rien n’est écrit', async () => {
    await seed();
    await show();
    await open();
    await pass(SAME_TAP);
    mockOpen.mockClear();
    const press = button(SAVE).props.onClick;
    await act(async () => {
      useNames.setState({ [`Ranger/${kind === 'étape' ? 'steps/e1' : 'name'}`]: ' ' });
      press({ stopPropagation: () => {}, nativeEvent: {} });
    });
    expect(mockOpen).not.toHaveBeenCalled();
    expect(await nameInBase(kind)).toBe(old);
  });

  test('deux appuis sur « J’enregistre » dans le même instant : une seule écriture', async () => {
    await seed();
    await show();
    await open();
    await typeName(of, 'Trier');
    mockOpen.mockClear();
    await tapTogether(SAVE, SAVE);
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(await nameInBase(kind)).toBe('Trier');
    expect(log).not.toHaveBeenCalled();
  });

  test('ce qui arrive sous le doigt attend 500 ms : à l’ouverture, et à la fermeture', async () => {
    await seed();
    await show();
    await open();
    await typeName(of, 'Trier');
    mockOpen.mockClear();
    await pass(SAME_TAP - 1);
    await tapNow(SAVE);
    await tapNow(KEEP);
    await tapNow(REMOVE);
    if (kind === 'étape') await tapNow(TAKE);
    expect(nameField(of)).toHaveDisplayValue('Trier');
    expect(mockOpen).not.toHaveBeenCalled();
    await pass(1);
    await tapNow(KEEP);
    await pass(SAME_TAP - 1);
    await tapNow(rename);
    await tapNow(REMOVE);
    if (kind === 'étape') await tapNow(TAKE);
    expect(nameField(of)).toBeNull();
    for (const text of [ASK, ASK_TAKE]) expect(screen.queryByText(text)).toBeNull();
    await pass(1);
    await tapNow(rename);
    expect(nameField(of)).toBeOnTheScreen();
  });

  test('écran quitté pendant l’écriture, une autre tâche ouverte : le bon nom change', async () => {
    await seed();
    const view = await show();
    await open();
    await typeName(of, 'Trier');
    const answer = silence();
    await tap(SAVE);
    await view.open('Autre');
    expect(nameField(of)).toBeNull();
    await answer();
    expect(screen.getByRole('header')).toHaveTextContent('Autre');
    expect(await nameInBase(kind)).toBe('Trier');
    expect(useNames.getState()[`Ranger/${kind === 'étape' ? 'steps/e1' : 'name'}`]).toBeUndefined();
    expect(await db.getAll("SELECT title FROM tasks WHERE id = 'Autre'")).toEqual([
      { title: 'Autre' },
    ]);
  });

  test.each(Object.keys(trips))(
    'refus pendant l’absence, retour %s : dit une fois, le texte n’est pas perdu',
    async (trip) => {
      await seed();
      const view = await show();
      await open();
      await typeName(of, 'Trier');
      await refuse('UPDATE', table);
      const answer = silence('BEGIN');
      await tap(SAVE);
      await trips[trip]!.leave();
      await answer();
      await trips[trip]!.back(view);
      expect(screen.getByText(refused)).toBeOnTheScreen();
      await trips[trip]!.leave();
      await trips[trip]!.back(view);
      expect(screen.queryByText(refused)).toBeNull();
      // « Revenir » ferme le mode : rechoisir l'étape rouvre son champ.
      if (kind === 'étape' && nameField(of) === null) await choose('Étape 1');
      expect(nameField(of)).toHaveDisplayValue('Trier');
      await accept();
      await tap(SAVE);
      expect(await nameInBase(kind)).toBe('Trier');
    },
  );

  test('statut refusé, puis renommage : « n’a pas bougé » ne se dit plus', async () => {
    await seed();
    await show();
    await db.exec(
      "CREATE TRIGGER refus BEFORE UPDATE OF status ON tasks WHEN NEW.status <> OLD.status BEGIN SELECT RAISE(ABORT, 'refus'); END",
    );
    await tap('C’est fait');
    expect(screen.getByText(NOT_CHANGED)).toBeOnTheScreen();
    await open();
    await typeName(of, 'Trier');
    await tap(SAVE);
    expect(seen()).toBe('Trier');
    expect(screen.queryByText(NOT_CHANGED)).toBeNull();
    expect(screen.getByText(NOT_CHANGED_BUT)).toBeOnTheScreen();
  });

  test('renommage, puis statut refusé : rien ne prétend que le nom n’a pas bougé', async () => {
    await seed();
    await show();
    await open();
    await typeName(of, 'Trier');
    await tap(SAVE);
    await refuse('UPDATE');
    await tap('C’est fait');
    // Vrai : depuis cet appui, et pas depuis toujours.
    expect(screen.getByText(NOT_CHANGED)).toBeOnTheScreen();
    expect(NOT_CHANGED).toMatch(/depuis ton appui/);
    expect(seen()).toBe('Trier');
    expect(await nameInBase(kind)).toBe('Trier');
  });
});

test.each(['avant', 'après'])(
  'étape renommée %s une coche refusée : le texte porte son nom et ne parle que de la case',
  async (when) => {
    await seed();
    await show();
    await db.exec(
      "CREATE TRIGGER refus BEFORE UPDATE OF status ON steps BEGIN SELECT RAISE(ABORT, 'refus'); END",
    );
    const rename = async () => {
      await NAMES.étape.open();
      await typeName('l’étape', 'Trier');
      await tap(saveName('l’étape'));
      await tap(FINISH);
    };
    if (when === 'avant') await rename();
    await tickLater(when === 'avant' ? 'Trier' : 'Étape 1');
    if (when === 'après') await rename();
    expect(screen.getByText(notTicked('Trier'))).toBeOnTheScreen();
    expect(screen.queryByText(NOT_TICKED)).toBeNull();
    expect(NOT_TICKED).not.toMatch(/Elle/);
    expect(await inBase()).toEqual([THREE[0], ['Trier', false], THREE[2]]);
  },
);

test('étape renommée : déplacer, renommer et retirer partagent leur verrou et leur refus', async () => {
  await seed();
  await show();
  await NAMES.étape.open();
  await typeName('l’étape', 'Trier');
  await refuse('UPDATE', 'steps');
  await tap(UP);
  expect(screen.getByText(NOT_MOVED)).toBeOnTheScreen();
  // Le refus de l'ordre n'est pas celui du nom : vider le champ ne l'efface pas.
  await typeName('l’étape', '');
  expect(screen.getByText(NOT_MOVED)).toBeOnTheScreen();
  await typeName('l’étape', 'Trier');
  await tap(saveName('l’étape'));
  expect(screen.queryByText(NOT_MOVED)).toBeNull();
  expect(screen.getByText(NAMES.étape.refused)).toBeOnTheScreen();
  await accept();
  await tap(TAKE);
  mockOpen.mockClear();
  await pass(SAME_TAP);
  await tapTogether(saveName('l’étape'), UP, TAKE_IT);
  expect(mockOpen).toHaveBeenCalledTimes(1);
  expect(await order()).toBe('0Trier2');
  expect(screen.queryByText(NAMES.étape.refused)).toBeNull();
});

test('un nom par étape : en choisir une autre ou fermer le mode ne perd aucun texte', async () => {
  await seed();
  await show();
  await NAMES.étape.open();
  await typeName('l’étape', 'Trier');
  await refuse('UPDATE', 'steps');
  await tap(saveName('l’étape'));
  await tapNow('Étape 2');
  expect(nameField('l’étape')).toBeNull();
  expect(screen.getByText(NAMES.étape.refused)).toBeOnTheScreen();
  await tap(RENAME);
  expect(nameField('l’étape')).toHaveDisplayValue('Étape 2');
  // Le refus parle d'« Étape 1 », dont le texte est toujours gardé.
  await typeName('l’étape', '');
  await tap(keepName('l’étape'));
  expect(screen.getByText(NAMES.étape.refused)).toBeOnTheScreen();
  await tap(FINISH);
  expect(screen.getByText(NAMES.étape.refused)).toBeOnTheScreen();
  await accept();
  await choose('Étape 1');
  expect(nameField('l’étape')).toHaveDisplayValue('Trier');
  // Son champ vient de pousser « Retirer ».
  await tapNow(TAKE);
  expect(screen.queryByText(ASK_TAKE)).toBeNull();
  await tap(saveName('l’étape'));
  expect(await order()).toBe('0Trier2');
});

test('l’étape et la tâche se renomment en même temps : chacune son champ', async () => {
  await seed();
  await show();
  await NAMES.étape.open();
  await tap(RENAME_TASK);
  await typeName('l’étape', 'Trier');
  await typeName('la tâche', 'Bureau');
  await tap(saveName('la tâche'));
  expect(nameField('l’étape')).toHaveDisplayValue('Trier');
  await tap(saveName('l’étape'));
  expect(screen.getByRole('header')).toHaveTextContent('Bureau');
  expect(await order()).toBe('0Trier2');
});

test.each(['relue', 'pas relue'])(
  'renommer une étape disparue, %s : elle quitte la liste et son champ avec, sans texte',
  async (then) => {
    await seed();
    await show();
    await NAMES.étape.open();
    await typeName('l’étape', 'Trier');
    await db.exec("DELETE FROM steps WHERE id = 'e1'");
    mockOpen.mockImplementationOnce(async () => db);
    if (then === 'pas relue') mockOpen.mockRejectedValueOnce(new Error('disque'));
    await tap(saveName('l’étape'));
    expect(await order()).toBe('02');
    expect(nameField('l’étape')).toBeNull();
    expect(button(RENAME)).toBeDisabled();
    expect(screen.queryByText(NAMES.étape.refused)).toBeNull();
  },
);

test.each(['relue', 'pas relue'])(
  'renommer une tâche disparue, %s : écran neutre, sans texte de refus',
  async (then) => {
    await seed();
    await show();
    await NAMES.tâche.open();
    await typeName('la tâche', 'Trier');
    await db.getAll('DELETE FROM captures');
    await db.getAll('DELETE FROM tasks WHERE id = ?', ['Ranger']);
    mockOpen.mockImplementationOnce(async () => db);
    if (then === 'pas relue') mockOpen.mockRejectedValueOnce(new Error('disque'));
    await tap(saveName('la tâche'));
    expect(screen.getByText(GONE)).toBeOnTheScreen();
    expect(buttons()).toEqual(['Revenir']);
    expect(screen.queryByText(NAMES.tâche.refused)).toBeNull();
    // Les autres écrans l'apprennent par la relecture.
    expect(useTasks.getState().tasks).toHaveLength(then === 'relue' ? 1 : 2);
  },
);

test('étape retirée, tâche supprimée : les noms en cours de saisie partent avec, pas ceux d’une autre', async () => {
  await seed();
  useNames.setState({ 'Autre/name': 'Sortir' });
  await show();
  await NAMES.étape.open();
  await typeName('l’étape', 'Trier');
  await refuse('DELETE', 'steps');
  await tap(TAKE);
  await tap(TAKE_IT);
  expect(nameField('l’étape')).toHaveDisplayValue('Trier');
  await accept();
  await tap(TAKE_IT);
  expect(useNames.getState()['Ranger/steps/e1']).toBeUndefined();
  await tap(RENAME_TASK);
  await typeName('la tâche', 'Bureau');
  await refuse('DELETE');
  await tap(REMOVE);
  await tap(CONFIRM);
  expect(nameField('la tâche')).toHaveDisplayValue('Bureau');
  await accept();
  await tap(CONFIRM);
  expect(useNames.getState()).toEqual({ 'Autre/name': 'Sortir' });
});

test.each(KINDS)(
  'nom plus long, %s : tout ce qui est dessous a pu bouger et attend 500 ms',
  async (kind) => {
    await seed();
    await show();
    const answer = silence();
    await NAMES[kind].open();
    await typeName(NAMES[kind].of, 'Trier '.repeat(20));
    await tap(saveName(NAMES[kind].of));
    if (kind === 'étape') await tap(FINISH);
    await pass(SAME_TAP);
    await answer();
    await pass(SAME_TAP - 1);
    await tickNow('Étape 2');
    expect((await inBase())[2]).toEqual(THREE[2]);
    // Au-dessus de l'étape renommée, rien n'a bougé.
    await tickNow('Étape 0');
    expect((await inBase())[0]).toEqual(['Étape 0', kind === 'étape']);
    await pass(1);
    await tickNow('Étape 2');
    expect((await inBase())[2]).toEqual(['Étape 2', true]);
  },
);

test('étape renommée : « Monter », poussé par un nom plus long, attend 500 ms', async () => {
  await seed();
  await show();
  await NAMES.étape.open();
  await typeName('l’étape', 'Trier '.repeat(20));
  await tap(saveName('l’étape'));
  await pass(SAME_TAP - 1);
  await tapNow(UP);
  expect(pills()[0]).toEqual(['Étape 0', false]);
  await pass(1);
  await tapNow(UP);
  expect(pills()[1]).toEqual(['Étape 0', false]);
});

// Ajouter deux étapes : BEGIN, SELECT, deux INSERT, COMMIT. Cocher : BEGIN, UPDATE, COMMIT.
// Déplacer : BEGIN, SELECT, deux UPDATE, COMMIT. Retirer : BEGIN, DELETE, COMMIT.
// Renommer l'étape : BEGIN, UPDATE, COMMIT. La tâche : BEGIN, SELECT, UPDATE, COMMIT.
test.each([
  ...[0, 1, 2, 3, 4, 5].map((limit) => ['ajouter', limit, 5] as const),
  ...[0, 1, 2, 3].map((limit) => ['cocher', limit, 3] as const),
  ...[0, 1, 2, 3, 4, 5].map((limit) => ['déplacer', limit, 5] as const),
  ...[0, 1, 2, 3].map((limit) => ['retirer', limit, 3] as const),
  ...[0, 1, 2, 3].map((limit) => ['renommer', limit, 3] as const),
  ...[0, 1, 2, 3, 4].map((limit) => ['renommer la tâche', limit, 4] as const),
])(
  'app arrêtée pendant « %s », après %i appels sur %i : tout ou rien',
  async (what, limit, all) => {
    const folder = mkdtempSync(join(tmpdir(), 'cortex-'));
    db.close();
    db = await openMigrated(join(folder, 'cortex.db'));
    await seed();
    const first = await show();
    if (what === 'déplacer' || what === 'retirer') await choose('Étape 1');
    if (what === 'retirer') await tap(TAKE);
    if (what === 'renommer') await NAMES.étape.open();
    if (what === 'renommer la tâche') await NAMES.tâche.open();
    const of = what === 'renommer' ? 'l’étape' : 'la tâche';
    if (what.startsWith('renommer')) await typeName(of, 'Trier');
    mockOpen.mockImplementation(async () => cutAfter(db, limit).db);
    if (what === 'cocher') await tickLater('Étape 1');
    else if (what === 'déplacer') await tap(UP);
    else if (what === 'retirer') await tap(TAKE_IT);
    else if (what.startsWith('renommer')) await tap(saveName(of));
    else {
      await type('Trier\nJeter');
      await tap(ADD);
    }
    await first.unmount();
    db.close();

    db = await openMigrated(join(folder, 'cortex.db'));
    mockOpen.mockImplementation(async () => db);
    useTasks.setState(useTasks.getInitialState(), true);
    useWrites.setState(useWrites.getInitialState(), true);
    forgetDrafts();
    await show();
    const done = {
      cocher: [THREE[0], ['Étape 1', true], THREE[2]],
      ajouter: [...THREE, ['Trier', false], ['Jeter', false]],
      déplacer: [THREE[1], THREE[0], THREE[2]],
      retirer: [THREE[0], THREE[2]],
      renommer: [THREE[0], ['Trier', false], THREE[2]],
      'renommer la tâche': THREE,
    }[what];
    const title = what === 'renommer la tâche' && limit === all ? 'Trier' : 'Ranger';
    expect(screen.getByRole('header')).toHaveTextContent(title);
    expect(boxes()).toEqual(limit === all ? done : THREE);
    expect(field()).toHaveDisplayValue('');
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
  await refuse('UPDATE', 'steps');
  await tickLater('Étape 1');
  seen(NOT_TICKED);
  await accept();
  await refuse('UPDATE', 'steps');
  await choose('Étape 1');
  seen(CHOOSE);
  await tap(UP);
  seen(NOT_MOVED);
  await tap(RENAME);
  await typeName('l’étape', 'Trier');
  await tap(saveName('l’étape'));
  seen(NAMES.étape.refused);
  await tap(keepName('l’étape'));
  await accept();
  await refuse('UPDATE');
  await tap(RENAME_TASK);
  await typeName('la tâche', 'Bureau');
  await tap(saveName('la tâche'));
  seen(NAMES.tâche.refused);
  await accept();
  await refuse('DELETE', 'steps');
  await tap(TAKE);
  seen(ASK_TAKE);
  await tap(TAKE_IT);
  seen(NOT_TAKEN);
  await accept();
  await tap(FINISH);
  await refuse('INSERT', 'steps');
  await type('Trier');
  await tap(ADD);
  seen(NOT_ADDED);
  await accept();
  const adding = silence();
  await tap(ADD);
  await pass(1000);
  seen(ADDING_SLOWLY);
  await type('Jeter');
  await adding();
  seen(ADDED_MORE);
  await tap(ADD);
  seen(ADDED);
  await open('Autre');
  seen(NO_STEP);
  await open('Ranger');
  await tap(REMOVE);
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
