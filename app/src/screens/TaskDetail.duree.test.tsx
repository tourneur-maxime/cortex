import { createNavigationContainerRef } from '@react-navigation/native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';

import type { Database } from '../db/database';
import { insertSteps } from '../db/queries/steps';
import { insertTask, setTaskStatus, type Task, type TaskStatus } from '../db/queries/tasks';
import { openMigrated } from '../db/testing/appDatabase';
import type { NodeDatabase } from '../db/testing/nodeDatabase';
import { stepsDraft, useNames } from '../lib/useTaskDetail';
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

const ADD = 'Ajouter une durée prévue';
const CHANGE = 'Changer la durée prévue';
const LABEL = 'Durée prévue, en minutes';
const ACCEPTED = 'De 1 à 1440 minutes, avec des chiffres seulement.';
const SAVE = 'J’enregistre cette durée';
const KEEP = 'Je ne change rien à la durée prévue';
const ERASE = 'J’efface la durée prévue';
const planned = (minutes: number) => `Durée prévue : ${minutes} min.`;
const ERASED = 'Durée prévue effacée.';
const REFUSED = 'Ce changement de durée n’a pas pu s’enregistrer.';
const SLOW = 'L’enregistrement prend son temps.';
const GONE = 'Cette tâche n’est plus ici.';
const NOT_CHANGED =
  'Ce changement n’a pas pu s’enregistrer. Ta tâche n’a pas bougé depuis ton appui.';
const NOT_CHANGED_BUT = 'Un changement n’a pas pu s’enregistrer. Voici ta tâche telle qu’elle est.';
const DONE = 'C’est fait';
const START = 'Je lance le chrono';
/** Le libellé de l'arrêt, avec une durée prévue : l'anneau est là. */
const PAUSE = 'Je fais une pause';
const DISCARD = 'Ne pas le compter';
const STEPS = 'Ajouter des étapes';
const ADD_STEPS = 'J’ajoute ces étapes';
const RENAME = 'Renommer cette tâche';
const SAVE_NAME = 'J’enregistre le nouveau nom de la tâche';
const REMOVE = 'Supprimer cette tâche';
const CONFIRM = 'Je la supprime';
/** En dur : le changer se voit. */
const SAME_TAP = 500;

let db: NodeDatabase;
let log: jest.SpyInstance;
let announce: jest.SpyInstance;
let appState: (state: AppStateStatus) => void;
let answerLate = () => {};
const unhandled = jest.fn();

beforeEach(async () => {
  jest.useFakeTimers({
    now: Date.UTC(2027, 0, 5, 9),
    doNotFake: ['nextTick', 'setImmediate', 'performance'],
  });
  db = await openMigrated();
  mockOpen.mockReset().mockImplementation(async () => db);
  // Ce que l'arrêt de l'app efface.
  useTasks.setState(useTasks.getInitialState(), true);
  useWrites.setState(useWrites.getInitialState(), true);
  useNames.setState({}, true);
  for (const id of ['Ranger', 'Autre'])
    stepsDraft(id).setState(stepsDraft(id).getInitialState(), true);
  detailClosed(-Infinity);
  useCaptures.setState({ ...useCaptures.getInitialState(), loaded: true });
  log = jest.spyOn(console, 'error').mockImplementation(() => {});
  announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
  const listeners = new Set<(state: AppStateStatus) => void>();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    listeners.add(listener);
    return { remove: () => listeners.delete(listener) } as never;
  });
  AppState.currentState = 'active';
  appState = (state) => {
    AppState.currentState = state;
    listeners.forEach((listener) => listener(state));
  };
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

/** « Ranger », avec ou sans durée prévue, et « Autre », prévue 7 minutes, qui ne doit jamais bouger. */
async function seed(estimated: number | null = null, status: TaskStatus = 'open') {
  const now = '2027-01-04T08:00:00.000Z';
  const all = [
    ['Ranger', estimated],
    ['Autre', 7],
  ] as const;
  for (const [id, minutes] of all)
    await insertTask(db, { title: id, bucket: 'now', estimated_min: minutes }, id, now);
  await insertSteps(db, 'Ranger', ['Jeter'], () => 'e0', now);
  if (status !== 'open') await setTaskStatus(db, 'Ranger', status, now);
}

const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const button = (name: string) => screen.getByRole('button', { name });
const tapNow = (name: string) => fireEvent.press(button(name));
const tap = async (name: string) => {
  await pass(SAME_TAP);
  await tapNow(name);
};
/** Des appuis avant que React ait redessiné : ils partent tous des boutons encore affichés. */
async function tapTogether(names: string[], before = () => {}) {
  await pass(SAME_TAP);
  const presses = names.map((name) => button(name).props.onClick);
  await act(async () => {
    before();
    presses.forEach((press) => press({ stopPropagation: () => {}, nativeEvent: {} }));
  });
}
const field = () => screen.queryByLabelText(LABEL);
const type = (text: string) => fireEvent.changeText(field()!, text);
/** Le champ ouvert, et ce texte dedans. */
async function fill(text: string) {
  await tap(screen.queryByRole('button', { name: ADD }) ? ADD : CHANGE);
  await type(text);
}

type Node = NonNullable<typeof screen.root>;
function texts(node: Node | string = screen.root!): string[] {
  return typeof node === 'string' ? [node] : node.children.flatMap((child) => texts(child as Node));
}
const after = (text: string) => texts()[texts().indexOf(text) + 1];

async function show(taskId = 'Ranger') {
  const ref = createNavigationContainerRef<StackParams>();
  await render(
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <Navigation
        ref={ref}
        initialState={{
          routes: [
            { name: 'Onglets', state: { routes: [{ name: 'Reglages' }] } },
            { name: 'TaskDetail', params: { taskId } },
          ],
        }}
      />
    </SafeAreaProvider>,
  );
  return { open: (id: string) => act(async () => ref.navigate('TaskDetail', { taskId: id })) };
}
type View = Awaited<ReturnType<typeof show>>;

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

const refuse = () =>
  db.exec("CREATE TRIGGER refus BEFORE UPDATE ON tasks BEGIN SELECT RAISE(ABORT, 'refus'); END");
const accept = () => db.exec('DROP TRIGGER refus');

const tasks = () => db.getAll<Task>('SELECT * FROM tasks ORDER BY rowid');
/** Les minutes prévues de « Ranger » et de « Autre ». */
const inBase = async () => (await tasks()).map(({ estimated_min }) => estimated_min);

describe.each(['open', 'done', 'dropped'] as const)('tâche %s', (status) => {
  test('fixer : champ vide, vrai après COMMIT seulement, dit à voix haute, rien d’autre ne change', async () => {
    await seed(null, status);
    await show();
    const before = await tasks();
    expect(screen.queryByText(/Durée prévue/)).toBeNull();
    await tap(ADD);
    expect(field()).toHaveDisplayValue('');
    expect(field()!.props).toMatchObject({ keyboardType: 'number-pad', multiline: false });
    expect(after(LABEL)).toBe(ACCEPTED);
    expect(screen.queryByRole('button', { name: ERASE })).toBeNull();
    await type('25');
    announce.mockClear();
    const answer = silence();
    await tap(SAVE);
    expect(button(SAVE)).toBeDisabled();
    await pass(999);
    expect(screen.queryByText(planned(25))).toBeNull();
    expect(screen.queryByText(SLOW)).toBeNull();
    await answer();
    expect(screen.getByText(planned(25))).toBeOnTheScreen();
    expect(field()).toBeNull();
    expect(announce.mock.calls).toEqual([[planned(25)]]);
    const updated_at = new Date().toISOString().slice(0, 10);
    const [ranger, autre] = await tasks();
    expect(ranger).toEqual({
      ...before[0],
      estimated_min: 25,
      updated_at: expect.stringContaining(updated_at),
    });
    expect(autre).toEqual(before[1]);
    expect(log).not.toHaveBeenCalled();
  });

  test('changer, puis effacer : le champ part de la durée gardée', async () => {
    await seed(25, status);
    await show();
    await tap(CHANGE);
    expect(field()).toHaveDisplayValue('25');
    await type('40');
    await tap(SAVE);
    expect(await inBase()).toEqual([40, 7]);
    expect(screen.getByText(planned(40))).toBeOnTheScreen();
    await tap(CHANGE);
    expect(field()).toHaveDisplayValue('40');
    announce.mockClear();
    const answer = silence();
    await tap(ERASE);
    await pass(999);
    expect(announce).not.toHaveBeenCalled();
    await answer();
    expect(announce.mock.calls).toEqual([[ERASED]]);
    expect(await inBase()).toEqual([null, 7]);
    expect(screen.queryByText(/Durée prévue/)).toBeNull();
    expect(field()).toBeNull();
    await tap(ADD);
    expect(field()).toHaveDisplayValue('');
  });
});

test('fixée, effacée, puis fixée de même sans quitter l’écran : chaque fois dite', async () => {
  await seed();
  await show();
  const said = [planned(25), ERASED, planned(25)];
  for (const [index, text] of said.entries()) {
    announce.mockClear();
    if (text === ERASED) {
      await tap(CHANGE);
      await tap(ERASE);
    } else {
      await fill('25');
      await tap(SAVE);
    }
    expect([index, announce.mock.calls]).toEqual([index, [[text]]]);
  }
});

test('tâche sans durée : rien ne dit qu’elle est effacée, ni à l’arrivée, ni après une autre', async () => {
  await seed();
  const view = await show();
  await view.open('Autre');
  expect(screen.getByText(planned(7))).toBeOnTheScreen();
  await view.open('Ranger');
  expect(button(ADD)).toBeOnTheScreen();
  expect(announce).not.toHaveBeenCalledWith(ERASED);
});

test('effacée, l’écran quitté avant la réponse : rien ne se dit, ni alors ni au retour', async () => {
  await seed(25);
  const view = await show();
  await tap(CHANGE);
  const answer = silence();
  await tap(ERASE);
  await view.open('Autre');
  await answer();
  await view.open('Ranger');
  expect(await inBase()).toEqual([null, 7]);
  expect(button(ADD)).toBeOnTheScreen();
  expect(announce).not.toHaveBeenCalledWith(ERASED);
});

describe.each([
  [ADD, null],
  [CHANGE, 25],
])('« %s »', (open, estimated) => {
  test.each([DONE, START, SAVE_NAME, CONFIRM])(
    'inactif pendant « %s », et actif de nouveau après un refus',
    async (other) => {
      await seed(estimated);
      await show();
      await tap(RENAME);
      await fireEvent.changeText(screen.getByLabelText('Nouveau nom de la tâche'), 'Trier');
      await tap(REMOVE);
      await pass(SAME_TAP);
      expect(button(open)).toBeEnabled();
      const { promise, reject } = Promise.withResolvers<Database>();
      answerLate = () => reject(new Error('disque'));
      mockOpen.mockReturnValue(promise);
      await tap(other);
      expect(button(open)).toBeDisabled();
      await tap(open);
      expect(field()).toBeNull();
      await act(async () => {
        answerLate();
        await new Promise((done) => setImmediate(done));
      });
      expect(button(open)).toBeEnabled();
      await tap(open);
      expect(field()).toBeOnTheScreen();
    },
  );
});

test.each(['avant', 'après'])(
  'étape renommée dans le même instant, %s la durée : les deux s’écrivent',
  async (when) => {
    await seed();
    await show();
    await fill('25');
    for (const name of ['Changer les étapes', 'Jeter', 'Renommer']) await tap(name);
    await fireEvent.changeText(screen.getByLabelText('Nouveau nom de l’étape'), 'Trier');
    const SAVE_STEP = 'J’enregistre le nouveau nom de l’étape';
    await tapTogether(when === 'avant' ? [SAVE_STEP, SAVE] : [SAVE, SAVE_STEP]);
    expect(await inBase()).toEqual([25, 7]);
    expect(await db.getAll('SELECT title FROM steps')).toEqual([{ title: 'Trier' }]);
    expect(log).not.toHaveBeenCalled();
  },
);

test('à côté du temps passé, sans rien qui les compare, même dépassée', async () => {
  await seed(25);
  await db.exec("UPDATE tasks SET actual_min = 40 WHERE id = 'Ranger'");
  await show();
  const all = texts();
  expect(all.slice(all.indexOf(START), all.indexOf(STEPS))).toEqual([
    START,
    'Le chrono est arrêté.',
    'Temps passé : 40 min.',
    planned(25),
    CHANGE,
  ]);
  // Le même style que le temps passé : ni couleur ni poids pour le dire.
  expect(screen.getByText(planned(25)).props.style).toEqual(
    screen.getByText('Temps passé : 40 min.').props.style,
  );
  // Déjà là à l'arrivée : pas annoncée.
  expect(announce).not.toHaveBeenCalledWith(planned(25));
});

test.each([
  ['1', 1],
  ['1440', 1440],
  ['030', 30],
])('« %s » est accepté', async (text, minutes) => {
  await seed();
  await show();
  await fill(text);
  await tap(SAVE);
  expect(await inBase()).toEqual([minutes, 7]);
  expect(screen.getByText(planned(minutes))).toBeOnTheScreen();
});

describe.each(['', ' ', '0', '-5', '12,5', '12.5', '25 min', 'dix', '1e2', '1441', ' 25', '٢٥'])(
  'saisie « %s »',
  (text) => {
    test('rien n’est écrit, le texte reste, ce qui est accepté est dit', async () => {
      await seed(20);
      await show();
      const before = await tasks();
      await fill('3');
      mockOpen.mockClear();
      announce.mockClear();
      await type(text);
      expect(button(SAVE)).toBeDisabled();
      await tap(SAVE);
      // Devenu refusé dans l'instant de l'appui, le bouton encore actif.
      await type('3');
      await tapTogether([SAVE], () => useNames.setState({ 'Ranger/estimate': text }));
      expect(mockOpen).not.toHaveBeenCalled();
      expect(await tasks()).toEqual(before);
      expect(field()).toHaveDisplayValue(text);
      expect(after(LABEL)).toBe(ACCEPTED);
      expect(screen.queryByText(REFUSED)).toBeNull();
      // Un champ vide ne se commente pas : la personne n'a encore rien tapé.
      expect(announce.mock.calls).toEqual(text.trim() === '' ? [] : [[ACCEPTED], [ACCEPTED]]);
    });
  },
);

test.each(['25', '025'])(
  'la même durée, « %s » : aucune écriture, un refus affiché s’en va, le champ se ferme',
  async (text) => {
    await seed(25);
    await show();
    const before = await tasks();
    await refuse();
    await fill('30');
    await tap(SAVE);
    expect(screen.getByText(REFUSED)).toBeOnTheScreen();
    await type(text);
    expect(screen.getByText(REFUSED)).toBeOnTheScreen();
    await accept();
    mockOpen.mockClear();
    await tap(SAVE);
    expect(mockOpen).not.toHaveBeenCalled();
    // `updated_at` compris.
    expect(await tasks()).toEqual(before);
    expect(field()).toBeNull();
    expect(screen.queryByText(REFUSED)).toBeNull();
  },
);

test.each([null, 25])('« Je ne change rien », durée %s : aucune écriture', async (estimated) => {
  await seed(estimated);
  await show();
  const before = await tasks();
  await fill('40');
  mockOpen.mockClear();
  await tap(KEEP);
  expect(field()).toBeNull();
  expect(mockOpen).not.toHaveBeenCalled();
  expect(await tasks()).toEqual(before);
  await tap(estimated ? CHANGE : ADD);
  expect(field()).toHaveDisplayValue(estimated ? '25' : '');
});

const WRITES = [
  ['fixer', null, '40', SAVE, 40],
  ['changer', 25, '40', SAVE, 40],
  ['effacer', 25, '40', ERASE, null],
  ['effacer, champ vidé', 25, '', ERASE, null],
] as const;

describe.each(WRITES)('%s', (_name, estimated, text, label, saved) => {
  test.each(['refuse', 'ne s’ouvre pas'])(
    'la base %s, deux fois : dit à chaque fois, rien n’a bougé, le même bouton réessaie',
    async (how) => {
      await seed(estimated);
      await show();
      await fill(text);
      const before = await tasks();
      if (how === 'refuse') await refuse();
      else mockOpen.mockRejectedValue(new Error('disque'));
      for (const count of [1, 2]) {
        await tap(label);
        expect(log).toHaveBeenCalledTimes(count);
        expect(after(estimated ? ERASE : 'Je ne change rien')).toBe(REFUSED);
        expect(announce).toHaveBeenLastCalledWith(REFUSED);
        expect(field()).toHaveDisplayValue(text);
        expect(await tasks()).toEqual(before);
      }
      const erasures = () => announce.mock.calls.filter(([said]) => said === ERASED);
      expect(erasures()).toEqual([]);
      if (how === 'refuse') await accept();
      else mockOpen.mockImplementation(async () => db);
      await pass(SAME_TAP - 1);
      await tapNow(label);
      await tapNow(KEEP);
      expect(await tasks()).toEqual(before);
      expect(field()).toBeOnTheScreen();
      await pass(1);
      await tapNow(label);
      expect(await inBase()).toEqual([saved, 7]);
      expect(erasures()).toHaveLength(saved === null ? 1 : 0);
      expect(field()).toBeNull();
      expect(screen.queryByText(REFUSED)).toBeNull();
    },
  );

  test('base muette : dit après 1 s, rien d’autre ne part, et ce qui se tape reste au champ', async () => {
    await seed(estimated);
    await show();
    await fill(text);
    await fireEvent.changeText(screen.getByLabelText(STEPS), 'Essuyer');
    const answer = silence();
    await tap(label);
    await pass(999);
    expect(screen.queryByText(SLOW)).toBeNull();
    await pass(1);
    expect(after(estimated ? ERASE : 'Je ne change rien')).toBe(SLOW);
    mockOpen.mockClear();
    const others = estimated ? [ERASE] : [];
    for (const name of [SAVE, KEEP, DONE, START, ADD_STEPS, RENAME, REMOVE, ...others]) {
      expect(button(name)).toBeDisabled();
      await tap(name);
    }
    expect(mockOpen).not.toHaveBeenCalled();
    expect(button('Revenir')).toBeEnabled();
    await type('55');
    await answer();
    expect(await inBase()).toEqual([saved, 7]);
    expect(field()).toHaveDisplayValue('55');
    expect(screen.queryByText(SLOW)).toBeNull();
    await tap(SAVE);
    expect(await inBase()).toEqual([55, 7]);
    expect(field()).toBeNull();
  });

  test('écran quitté, autre tâche ouverte : la bonne tâche change, le champ ne suit pas', async () => {
    await seed(estimated);
    const view = await show();
    await fill(text);
    const answer = silence();
    await tap(label);
    await view.open('Autre');
    expect(field()).toBeNull();
    await answer();
    expect(screen.getByText(planned(7))).toBeOnTheScreen();
    expect(button(CHANGE)).toBeEnabled();
    expect(await inBase()).toEqual([saved, 7]);
    await view.open('Ranger');
    expect(field()).toBeNull();
  });

  test.each(['relue', 'pas relue'])(
    'tâche disparue, %s : écran neutre, sans refus',
    async (then) => {
      await seed(estimated);
      await show();
      await fill(text);
      await db.exec("DELETE FROM tasks WHERE id = 'Ranger'");
      mockOpen.mockImplementationOnce(async () => db);
      if (then === 'pas relue') mockOpen.mockRejectedValueOnce(new Error('disque'));
      await tap(label);
      expect(screen.getByText(GONE)).toBeOnTheScreen();
      expect(screen.getAllByRole('button')).toHaveLength(1);
      expect(screen.queryByText(REFUSED)).toBeNull();
      expect(useTasks.getState().tasks).toHaveLength(then === 'relue' ? 1 : 2);
    },
  );

  test('deux appuis dans le même instant : une seule écriture', async () => {
    await seed(estimated);
    await show();
    await fill(text);
    mockOpen.mockClear();
    await tapTogether([label, label, KEEP]);
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(await inBase()).toEqual([saved, 7]);
  });

  // L'un puis l'autre avant que l'écran ne se redessine : seul le premier part.
  test.each(
    [DONE, START, SAVE_NAME, CONFIRM].flatMap((other) => [
      [label, other],
      [other, label],
    ]),
  )('« %s » puis « %s » dans le même instant : seule la première part', async (first, second) => {
    await seed(estimated);
    await show();
    await fill(text);
    await tap(RENAME);
    await fireEvent.changeText(screen.getByLabelText('Nouveau nom de la tâche'), 'Trier');
    await tap(REMOVE);
    mockOpen.mockReset().mockRejectedValue(new Error('disque'));
    await tapTogether([first, second]);
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(screen.queryAllByText(REFUSED)).toHaveLength(first === label ? 1 : 0);
  });
});

test.each([
  ['', '40'],
  ['12,5', '12,5'],
])('refus tardif, « %s » tapé depuis : le champ montre « %s »', async (typed, expected) => {
  await seed(25);
  await show();
  await fill('40');
  await refuse();
  const answer = silence('BEGIN');
  await tap(SAVE);
  await type(typed);
  await answer();
  expect(field()).toHaveDisplayValue(expected);
  expect(screen.getByText(REFUSED)).toBeOnTheScreen();
});

const trips: Record<string, { leave: () => Promise<unknown>; back: (view: View) => unknown }> = {
  'sur l’écran': { leave: () => tapNow('Revenir'), back: ({ open }) => open('Ranger') },
  'dans l’app': {
    leave: () => act(async () => appState('background')),
    back: () => act(async () => appState('active')),
  },
};
test.each(Object.keys(trips))(
  'refus pendant l’absence, retour %s : dit une fois, le texte n’est pas perdu',
  async (trip) => {
    const { leave, back } = trips[trip]!;
    await seed(25);
    const view = await show();
    await fill('40');
    await refuse();
    const answer = silence('BEGIN');
    await tap(SAVE);
    await leave();
    await answer();
    await back(view);
    expect(screen.getByText(REFUSED)).toBeOnTheScreen();
    await leave();
    await back(view);
    expect(screen.queryByText(REFUSED)).toBeNull();
    expect(field()).toHaveDisplayValue('40');
    await accept();
    await tap(SAVE);
    expect(await inBase()).toEqual([40, 7]);
  },
);

test('ce qui arrive sous le doigt attend 500 ms, à l’ouverture comme à la fermeture', async () => {
  await seed(25);
  await show();
  await fireEvent.changeText(screen.getByLabelText(STEPS), 'Essuyer');
  await tap(CHANGE);
  await type('40');
  mockOpen.mockClear();
  const below = async () => {
    for (const name of [ADD_STEPS, RENAME, REMOVE]) await tapNow(name);
    for (const name of [RENAME, REMOVE]) expect(button(name)).toBeOnTheScreen();
    expect(mockOpen).not.toHaveBeenCalled();
  };
  await pass(SAME_TAP - 1);
  for (const name of [SAVE, KEEP, ERASE]) await tapNow(name);
  expect(field()).toHaveDisplayValue('40');
  await below();
  await pass(1);
  await tapNow(KEEP);
  await pass(SAME_TAP - 1);
  await tapNow(CHANGE);
  expect(field()).toBeNull();
  await below();
  // Au-dessus, rien n'a bougé : le chrono répond tout de suite.
  await tapNow(START);
  expect(button(PAUSE)).toBeEnabled();
});

test.each(['enregistrée', 'refusée'])(
  'durée %s : ce qui est dessous a bougé et attend 500 ms',
  async (how) => {
    await seed();
    await show();
    await fill('25');
    const answer = silence(how === 'refusée' ? 'BEGIN' : 'COMMIT');
    if (how === 'refusée') await refuse();
    await tap(SAVE);
    await pass(SAME_TAP);
    await answer();
    await pass(SAME_TAP - 1);
    await tapNow(REMOVE);
    expect(button(REMOVE)).toBeOnTheScreen();
    await pass(1);
    await tapNow(REMOVE);
    expect(button(CONFIRM)).toBeOnTheScreen();
  },
);

test('champ resté ouvert après l’enregistrement : la ligne apparue au-dessus compte aussi', async () => {
  await seed();
  await show();
  await fill('25');
  const answer = silence();
  await tap(SAVE);
  await type('30');
  await pass(SAME_TAP);
  await answer();
  expect(screen.getByText(planned(25))).toBeOnTheScreen();
  expect(field()).toHaveDisplayValue('30');
  await pass(SAME_TAP - 1);
  for (const name of [SAVE, KEEP, ERASE, REMOVE]) await tapNow(name);
  expect(field()).toHaveDisplayValue('30');
  expect(button(REMOVE)).toBeOnTheScreen();
  expect(await inBase()).toEqual([25, 7]);
  await pass(1);
  await tapNow(SAVE);
  expect(await inBase()).toEqual([30, 7]);
});

test('changée ailleurs pendant la saisie : le texte reste, « la même » suit la nouvelle durée', async () => {
  await seed(25);
  await show();
  await fill('40');
  await act(async () => void (await useTasks.getState().setEstimate('Ranger', 40)));
  expect(screen.getByText(planned(40))).toBeOnTheScreen();
  expect(field()).toHaveDisplayValue('40');
  mockOpen.mockClear();
  await tap(SAVE);
  expect(mockOpen).not.toHaveBeenCalled();
  expect(field()).toBeNull();
});

test('tâche faite, champ ouvert : le texte saisi reste et s’enregistre', async () => {
  await seed(25);
  await show();
  await fill('40');
  await tap(DONE);
  expect(field()).toHaveDisplayValue('40');
  await tap(SAVE);
  expect(await inBase()).toEqual([40, 7]);
  expect((await tasks())[0]!.status).toBe('done');
});

test('tâche supprimée : la durée en cours de saisie part avec, pas celle d’une autre', async () => {
  await seed(25);
  useNames.setState({ 'Autre/estimate': '9' });
  await show();
  await fill('40');
  await tap(REMOVE);
  await tap(CONFIRM);
  expect(useNames.getState()).toEqual({ 'Autre/estimate': '9' });
});

test('statut refusé, puis durée fixée : « n’a pas bougé » ne se dit plus', async () => {
  await seed();
  await show();
  await db.exec(
    "CREATE TRIGGER refus BEFORE UPDATE OF status ON tasks WHEN NEW.status <> OLD.status BEGIN SELECT RAISE(ABORT, 'refus'); END",
  );
  await tap(DONE);
  expect(screen.getByText(NOT_CHANGED)).toBeOnTheScreen();
  await fill('25');
  await tap(SAVE);
  expect(screen.queryByText(NOT_CHANGED)).toBeNull();
  expect(screen.getByText(NOT_CHANGED_BUT)).toBeOnTheScreen();
});

test('chrono en cours : la durée prévue ne l’arrête pas, et un arrêt s’enlève encore après elle', async () => {
  await seed();
  await show();
  await tap(START);
  await fill('25');
  await tap(SAVE);
  expect(button(PAUSE)).toBeEnabled();
  await pass(5 * 60_000);
  await tap(PAUSE);
  await tap(CHANGE);
  await type('30');
  await tap(SAVE);
  await tap(DISCARD);
  expect((await tasks())[0]).toMatchObject({ estimated_min: 30, actual_min: null });
});
