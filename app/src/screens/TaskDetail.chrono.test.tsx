import { createNavigationContainerRef, NavigationContext } from '@react-navigation/native';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { type ReactNode, useLayoutEffect } from 'react';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';

import type { Database } from '../db/database';
import { insertSteps } from '../db/queries/steps';
import { insertTask } from '../db/queries/tasks';
import { openMigrated } from '../db/testing/appDatabase';
import type { NodeDatabase } from '../db/testing/nodeDatabase';
import { stepsDraft, useNames } from '../lib/useTaskDetail';
import { useTimer } from '../lib/useTimer';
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

const START = 'Je lance le chrono';
const STOP = 'J’arrête le chrono';
const DISCARD = 'Ne pas le compter';
const DONE = 'C’est fait';
const DROP = 'Je la laisse de côté';
const BACK = 'Je la reprends';
const IDLE = 'Le chrono est arrêté.';
const runs = (minutes: number) => `Le chrono tourne : ${minutes} min.`;
const RUNS_BACK = 'Le chrono tourne. L’heure du téléphone a reculé.';
const kept = (minutes: number) => `Temps gardé : ${minutes} min.`;
const spent = (minutes: number) => `Temps passé : ${minutes} min.`;
const before = (minutes: number) => `Temps passé avant : ${minutes} min.`;
const RUNS_ON = 'Le chrono tourne sur « Ranger ». Lancé ici, il s’arrête là-bas.';
const keptOn = (minutes: number) => `Le chrono de « Ranger » est arrêté. ${kept(minutes)}`;
const NOT_COUNTED = 'L’heure du téléphone a reculé. Ce temps n’est pas compté.';
const DISCARDED = 'Le temps de cet arrêt ne compte plus.';
const NOT_STARTED = 'Le chrono n’a pas pu démarrer sur cette tâche.';
const NOT_STOPPED = 'Le chrono n’a pas pu s’arrêter. Il tourne toujours.';
const NOT_DISCARDED = 'Le temps de cet arrêt n’a pas pu s’enlever. Il compte toujours.';
const SLOW = 'L’enregistrement prend son temps.';
const GONE = 'Cette tâche n’est plus ici.';
/** En dur : le changer se voit. */
const SAME_TAP = 500;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const T0 = Date.UTC(2027, 0, 5, 9);

let db: NodeDatabase;
let log: jest.SpyInstance;
let announce: jest.SpyInstance;
let appState: (state: AppStateStatus) => void;
let answerLate = () => {};
const unhandled = jest.fn();

beforeEach(async () => {
  jest.useFakeTimers({ now: T0, doNotFake: ['nextTick', 'setImmediate', 'performance'] });
  db = await openMigrated();
  mockOpen.mockReset().mockImplementation(async () => db);
  forget();
  detailClosed(-Infinity);
  useCaptures.setState({ ...useCaptures.getInitialState(), loaded: true });
  log = jest.spyOn(console, 'error').mockImplementation(() => {});
  announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
  const listeners = new Set<(state: AppStateStatus) => void>();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    listeners.add(listener);
    return { remove: () => listeners.delete(listener) } as never;
  });
  // Comme React Native : `currentState` d'abord, puis ceux qui écoutent.
  AppState.currentState = 'active';
  appState = (state) => {
    AppState.currentState = state;
    listeners.forEach((listener) => listener(state));
  };
  process.on('unhandledRejection', unhandled);
  const now = new Date().toISOString();
  for (const id of ['Ranger', 'Autre']) await insertTask(db, { title: id, bucket: 'now' }, id, now);
  let step = 0;
  await insertSteps(db, 'Ranger', ['Trier', 'Jeter'], () => `e${step++}`, now);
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

/** Ce que l'arrêt de l'app efface. */
function forget() {
  useTasks.setState(useTasks.getInitialState(), true);
  useWrites.setState(useWrites.getInitialState(), true);
  useNames.setState({}, true);
  for (const id of ['Ranger', 'Autre'])
    stepsDraft(id).setState(stepsDraft(id).getInitialState(), true);
}

const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const button = (name: string) => screen.getByRole('button', { name });
const tapNow = (name: string) => fireEvent.press(button(name));
const tap = async (name: string) => {
  await pass(SAME_TAP);
  await tapNow(name);
};
/** Des appuis avant que React ait redessiné : ils partent tous des boutons encore affichés. */
async function tapTogether(...names: string[]) {
  await pass(SAME_TAP);
  const presses = names.map((name) => button(name).props.onClick);
  await act(async () =>
    presses.forEach((press) => press({ stopPropagation: () => {}, nativeEvent: {} })),
  );
}
type Node = NonNullable<typeof screen.root>;
function texts(node: Node | string = screen.root!): string[] {
  return typeof node === 'string' ? [node] : node.children.flatMap((child) => texts(child as Node));
}
/** Le bloc du chrono, de haut en bas, jusqu'à la durée prévue. */
const block = () => {
  const all = texts();
  return all.slice(all.indexOf('Jeter') + 1, all.indexOf('Ajouter une durée prévue'));
};

async function show(taskId = 'Ranger') {
  const ref = createNavigationContainerRef<StackParams>();
  const view = await render(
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
  return {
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

const refuse = (what: 'UPDATE ON tasks' | 'INSERT ON timer' | 'DELETE ON timer') =>
  db.exec(`CREATE TRIGGER refus BEFORE ${what} BEGIN SELECT RAISE(ABORT, 'refus'); END`);
const accept = () => db.exec('DROP TRIGGER refus');

/** La tâche chronométrée en base, et les minutes de « Ranger » et de « Autre ». */
const inBase = async () => {
  const [timer] = await db.getAll<{ task_id: string }>('SELECT task_id FROM timer');
  const tasks = await db.getAll<{ actual_min: number | null }>(
    'SELECT actual_min FROM tasks ORDER BY rowid',
  );
  return [timer?.task_id ?? null, ...tasks.map(({ actual_min }) => actual_min)];
};
const store = () => useTasks.getState();
/** Les minuteries du chrono en attente : les seules de plus de cinq secondes, une fois la tâche lue. */
function watchTimers() {
  const waiting = new Set<unknown>();
  const { setTimeout: set, clearTimeout: clear } = globalThis;
  const made = jest.spyOn(globalThis, 'setTimeout').mockImplementation(((
    call: () => void,
    ms = 0,
  ) => {
    const id = set(() => {
      waiting.delete(id);
      call();
    }, ms);
    if (ms > 5000) waiting.add(id);
    return id;
  }) as typeof setTimeout);
  jest.spyOn(globalThis, 'clearTimeout').mockImplementation((id) => {
    waiting.delete(id);
    clear(id);
  });
  return { waiting: () => waiting.size, made: () => made.mock.calls.length };
}
/** Lancé sur « Ranger », puis arrêté `ms` après. */
const session = async (ms: number) => {
  await tap(START);
  await pass(ms - SAME_TAP);
  await tap(STOP);
};

test('lancer puis arrêter : dit après COMMIT, compté depuis l’appui, annoncé une fois', async () => {
  await show();
  expect(block()).toEqual([START, IDLE]);
  const starting = silence();
  await tap(START);
  expect(button(START)).toBeDisabled();
  expect(block()).toEqual([START, IDLE]);
  await pass(MINUTE);
  await starting();
  // La base a mis une minute : elle compte, l'appui avait déjà eu lieu.
  expect(block()).toEqual([STOP, runs(1)]);
  expect(await inBase()).toEqual(['Ranger', null, null]);

  await pass(2 * MINUTE - SAME_TAP);
  await tap(STOP);
  expect(await inBase()).toEqual([null, 3, null]);
  expect(block()).toEqual([START, IDLE, spent(3), kept(3), DISCARD]);
  expect(announce.mock.calls.slice(1)).toEqual([[SLOW], ['Le chrono tourne.'], [kept(3)]]);
});

test('le temps avance de minute en minute, sans écriture, sans annonce, sans retenir un bouton', async () => {
  await show();
  await tap(START);
  expect(screen.getByText(runs(0))).toBeOnTheScreen();
  mockOpen.mockClear();
  announce.mockClear();
  const saved = await inBase();
  await pass(MINUTE / 2 - 1);
  expect(screen.getByText(runs(0))).toBeOnTheScreen();
  await pass(1);
  expect(screen.getByText(runs(1))).toBeOnTheScreen();
  for (let minute = 2; minute <= 10; minute++) {
    await pass(MINUTE);
    expect(screen.getByText(runs(minute))).toBeOnTheScreen();
  }
  expect(mockOpen).not.toHaveBeenCalled();
  expect(await inBase()).toEqual(saved);
  expect(announce).not.toHaveBeenCalled();
  expect(screen.getByText(runs(10)).props.accessibilityLiveRegion).toBeUndefined();
  // Le nombre vient de changer : rien n'a bougé, tout répond tout de suite.
  await tapNow('Supprimer cette tâche');
  expect(button('Je la supprime')).toBeOnTheScreen();
  await tapNow(STOP);
  expect(await inBase()).toEqual([null, 9.5, null]);
  // La minuterie : ce qu'elle a affiché est ce qui est gardé.
  expect(screen.getByText(kept(10))).toBeOnTheScreen();
});

test('un seul réveil par minute, même après des allers et retours', async () => {
  await show();
  const { waiting, made } = watchTimers();
  await tap(START);
  expect(waiting()).toBe(1);
  for (let i = 0; i < 3; i++) await act(async () => appState('active'));
  await pass(MINUTE);
  expect(waiting()).toBe(1);
  const already = made();
  await pass(10 * MINUTE);
  expect(made() - already).toBe(10);
});

test.each(['démonté', 'quitté', 'app en arrière-plan', 'chrono arrêté', 'autre tâche ouverte'])(
  '%s : aucune minuterie ne reste',
  async (how) => {
    const { unmount, open } = await show();
    const { waiting } = watchTimers();
    await tap(START);
    await pass(SAME_TAP);
    expect(waiting()).toBe(1);
    if (how === 'démonté') await unmount();
    else if (how === 'quitté') await tapNow('Revenir');
    else if (how === 'chrono arrêté') await tapNow(STOP);
    else if (how === 'autre tâche ouverte') await open('Autre');
    else await act(async () => appState('background'));
    expect(waiting()).toBe(0);
    await pass(3 * MINUTE);
    expect(waiting()).toBe(0);
    // L'app revient : un écran parti, ou un chrono arrêté, n'en relance pas.
    await act(async () => appState('active'));
    expect(waiting()).toBe(how === 'app en arrière-plan' ? 1 : 0);
  },
);

test('réveil posé à une fraction de minute : un seul, à l’instant où le nombre change', async () => {
  await show();
  const { made } = watchTimers();
  await tap(START);
  await pass(1000);
  await act(async () => appState('active'));
  const already = made();
  await pass(29_000);
  expect(screen.getByText(runs(1))).toBeOnTheScreen();
  expect(made() - already).toBe(1);
});

test.each(['lancement abouti', 'arrêt refusé'])(
  '%s en arrière-plan : aucun réveil avant le retour, puis le temps est juste',
  async (what) => {
    await show();
    const { waiting, made } = watchTimers();
    if (what === 'arrêt refusé') {
      await tap(START);
      await pass(MINUTE - SAME_TAP);
      await refuse('UPDATE ON tasks');
    }
    const answer = silence('BEGIN');
    await tap(what === 'arrêt refusé' ? STOP : START);
    await pass(2000);
    await act(async () => appState('background'));
    await answer();
    expect((await inBase())[0]).toBe('Ranger');
    expect(waiting()).toBe(0);
    const already = made();
    await pass(10 * MINUTE);
    expect(made() - already).toBe(0);
    await act(async () => appState('active'));
    expect(screen.getByText(runs(what === 'arrêt refusé' ? 11 : 10))).toBeOnTheScreen();
    expect(waiting()).toBe(1);
  },
);

test.each(['app', 'écran'])(
  '%s quitté trois jours : le temps est juste au retour',
  async (what) => {
    const { open } = await show();
    await tap(START);
    if (what === 'app') await act(async () => appState('background'));
    else await tap('Revenir');
    jest.setSystemTime(T0 + SAME_TAP + 72 * HOUR);
    if (what === 'app') {
      expect(screen.getByText(runs(0))).toBeOnTheScreen();
      await act(async () => appState('active'));
    } else await open('Ranger');
    expect(screen.getByText(runs(72 * 60))).toBeOnTheScreen();
    // Et il avance encore.
    await pass(MINUTE);
    expect(screen.getByText(runs(72 * 60 + 1))).toBeOnTheScreen();
  },
);

test('app arrêtée puis relancée : le chrono tourne encore, le dernier arrêt ne s’annule plus', async () => {
  const first = await show();
  await session(5 * MINUTE);
  await tap(START);
  await first.unmount();
  forget();
  jest.setSystemTime(Date.now() + HOUR);
  await show();
  expect(block()).toEqual([STOP, runs(60), before(5)]);
  await tap(STOP);
  expect(screen.getByText(kept(60))).toBeOnTheScreen();
});

test('une autre tâche : dit avant, puis après ; son temps s’enlève d’ici', async () => {
  const { open } = await show();
  await tap(START);
  await open('Autre');
  expect(screen.getByText(RUNS_ON)).toBeOnTheScreen();
  expect(screen.queryByText(/Le chrono tourne :/)).toBeNull();
  await pass(22 * MINUTE - SAME_TAP);
  announce.mockClear();
  await tap(START);
  expect(await inBase()).toEqual(['Autre', 22, null]);
  for (const text of [runs(0), keptOn(22)]) expect(screen.getByText(text)).toBeOnTheScreen();
  expect(screen.queryByText(RUNS_ON)).toBeNull();
  expect(announce.mock.calls).toEqual([[`Le chrono tourne. ${keptOn(22)}`]]);

  await tap(DISCARD);
  expect(await inBase()).toEqual(['Autre', null, null]);
  expect(screen.getByText(DISCARDED)).toBeOnTheScreen();
  expect(screen.queryByText(keptOn(22))).toBeNull();
  expect(screen.queryByRole('button', { name: DISCARD })).toBeNull();
  expect(screen.getByText(runs(0))).toBeOnTheScreen();
});

test('une autre tâche : son temps s’enlève aussi de chez elle', async () => {
  const { open } = await show('Autre');
  await open('Ranger');
  await tap(START);
  await open('Autre');
  await pass(5 * MINUTE - SAME_TAP);
  await tap(START);
  await open('Ranger');
  expect(block()).toEqual([START, RUNS_ON.replace('Ranger', 'Autre'), spent(5), kept(5), DISCARD]);
  await tap(DISCARD);
  expect(await inBase()).toEqual(['Autre', null, null]);
  expect(block()).toEqual([START, RUNS_ON.replace('Ranger', 'Autre'), DISCARDED]);
});

test('le dernier arrêt d’une autre tâche ne se dit pas ici tant que le chrono n’y tourne pas', async () => {
  const { open } = await show();
  await session(5 * MINUTE);
  await open('Autre');
  expect(screen.queryByText(/Temps gardé/)).toBeNull();
  expect(screen.queryByRole('button', { name: DISCARD })).toBeNull();
});

test('une autre tâche arrêtée à la main, puis le chrono lancé ici : son temps s’enlève encore', async () => {
  const { open } = await show();
  await session(5 * MINUTE);
  await open('Autre');
  await tap(START);
  expect(screen.getByText(keptOn(5))).toBeOnTheScreen();
  await tap(DISCARD);
  expect(await inBase()).toEqual(['Autre', null, null]);
});

test('lancement refusé, puis l’autre chrono s’arrête ailleurs : le refus ne se dit plus', async () => {
  const { open } = await show();
  await tap(START);
  await open('Autre');
  await pass(MINUTE);
  await refuse('INSERT ON timer');
  await tap(START);
  expect(screen.getByText(NOT_STARTED)).toBeOnTheScreen();
  expect(screen.getByText(RUNS_ON)).toBeOnTheScreen();
  await act(async () => void (await store().setStatus('Ranger', 'done')));
  expect(screen.queryByText(NOT_STARTED)).toBeNull();
  expect(screen.getByText(IDLE)).toBeOnTheScreen();
});

test.each([DONE, DROP])(
  '%s, puis « Je la reprends » : le chrono se montre arrêté',
  async (label) => {
    await show();
    await tap(START);
    await pass(5 * MINUTE - SAME_TAP);
    await tap(label);
    expect(await inBase()).toEqual([null, 5, null]);
    expect(block()).toEqual([spent(5), kept(5), DISCARD]);
    await tap(BACK);
    expect(block()).toEqual([START, IDLE, spent(5), kept(5), DISCARD]);
    expect(await inBase()).toEqual([null, 5, null]);
    await tap(DISCARD);
    expect(await inBase()).toEqual([null, null, null]);
    expect(block()).toEqual([START, IDLE, DISCARDED]);
    // Relancé : « cet arrêt » ne veut plus rien dire.
    await tap(START);
    expect(block()).toEqual([STOP, runs(0)]);
  },
);

test('cochée ailleurs pendant qu’on regarde : le chrono se montre arrêté', async () => {
  await show();
  await tap(START);
  await pass(5 * MINUTE);
  await act(async () => void (await store().setStatus('Ranger', 'done')));
  expect(block()).toEqual([spent(5), kept(5), DISCARD]);
});

test('« Ne pas le compter » : rend la durée d’avant, et s’en va quand il ne peut plus', async () => {
  await show();
  await session(5 * MINUTE);
  await session(3 * MINUTE);
  expect(block()).toEqual([START, IDLE, spent(8), kept(3), DISCARD]);
  await tap(START);
  expect(block()).toEqual([STOP, runs(0), before(8), `Arrêt précédent. ${kept(3)}`, DISCARD]);
  await tap(DISCARD);
  expect(await inBase()).toEqual(['Ranger', 5, null]);
  expect(block()).toEqual([STOP, runs(0), before(5), DISCARDED]);

  await tap(STOP);
  expect(screen.getByRole('button', { name: DISCARD })).toBeOnTheScreen();
  // La durée change autrement : annuler cet arrêt la fausserait.
  await act(async () => void (await store().update('Ranger', { actual_min: 40 })));
  expect(block()).toEqual([START, IDLE, spent(40)]);
});

test('la durée change pendant « Ne pas le compter » : rien ne prétend que c’est enlevé', async () => {
  await show();
  await session(5 * MINUTE);
  await pass(SAME_TAP);
  await act(async () => {
    void store().update('Ranger', { actual_min: 40 });
    button(DISCARD).props.onClick({ stopPropagation: () => {}, nativeEvent: {} });
  });
  expect(await inBase()).toEqual([null, 40, null]);
  expect(block()).toEqual([START, IDLE, spent(40)]);
});

test('moins d’une demi-minute : 0 min affiché, le temps exact gardé, et il s’enlève', async () => {
  await show();
  await session(20_000);
  expect(block()).toEqual([START, IDLE, spent(0), kept(0), DISCARD]);
  expect((await inBase())[1]).toBeCloseTo(1 / 3);
  await session(20_000);
  expect(block()).toContain(spent(1));
});

test('horloge reculée : dit pendant, puis à l’arrêt ; rien à enlever', async () => {
  const { open } = await show();
  await tap(START);
  jest.setSystemTime(T0 - HOUR);
  await pass(MINUTE);
  expect(block()).toEqual([STOP, RUNS_BACK]);
  await tap(STOP);
  expect(await inBase()).toEqual([null, null, null]);
  expect(block()).toEqual([START, IDLE, NOT_COUNTED]);
  expect(announce).toHaveBeenLastCalledWith(NOT_COUNTED);

  await tap(START);
  jest.setSystemTime(T0 - 2 * HOUR);
  await open('Autre');
  await tap(START);
  expect(screen.getByText(`Le chrono de « Ranger » est arrêté. ${NOT_COUNTED}`)).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: DISCARD })).toBeNull();
});

test('horloge reculée, arrêt refusé puis abouti : rien ne dit que ce temps compte', async () => {
  await show();
  await tap(START);
  jest.setSystemTime(T0 - HOUR);
  await pass(MINUTE);
  // Un temps nul ne touche pas à la tâche : c'est la fin du chrono qui est refusée.
  await refuse('DELETE ON timer');
  await tap(STOP);
  expect(block()).toEqual([STOP, RUNS_BACK, NOT_STOPPED]);
  expect(block().join()).not.toMatch(/compt/);
  await accept();
  await tap(STOP);
  expect(block()).toEqual([START, IDLE, NOT_COUNTED]);
});

test('horloge reculée, chrono sur une autre tâche : rien ne promet que son temps sera gardé', async () => {
  const { open } = await show();
  await tap(START);
  jest.setSystemTime(T0 - HOUR);
  await open('Autre');
  await pass(MINUTE);
  expect(screen.getByText(RUNS_ON)).toBeOnTheScreen();
  expect(
    texts()
      .filter((text) => /chrono/.test(text))
      .join(),
  ).not.toMatch(/gard|compt/);
  await tap(START);
  expect(screen.getByText(`Le chrono de « Ranger » est arrêté. ${NOT_COUNTED}`)).toBeOnTheScreen();
});

test('relancé : le temps de la séance d’avant ne s’affiche jamais, pas même un instant', async () => {
  await store().load();
  const drawn: [boolean, number][] = [];
  const navigation = { isFocused: () => true, addListener: () => () => {} };
  await renderHook(
    () => {
      const { running, minutes } = useTimer('Ranger');
      useLayoutEffect(() => void drawn.push([running, minutes]));
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <NavigationContext value={navigation as never}>{children}</NavigationContext>
      ),
    },
  );
  const change = (action: () => Promise<unknown>) => act(async () => void (await action()));
  await change(() => store().startTimer('Ranger'));
  await pass(5 * MINUTE);
  expect(drawn.at(-1)).toEqual([true, 5]);
  await change(() => store().stopTimer('Ranger'));
  drawn.length = 0;
  await change(() => store().startTimer('Ranger'));
  expect(drawn.length).toBeGreaterThan(0);
  for (const one of drawn) expect(one).toEqual([true, 0]);
});

test('départ illisible : 0 min, la minuterie ne s’emballe pas, l’arrêt marche', async () => {
  await db.exec("INSERT INTO timer VALUES (1, 'Ranger', 'abîmé')");
  await show();
  const set = jest.spyOn(globalThis, 'setTimeout');
  await pass(2 * MINUTE);
  expect(set.mock.calls.length).toBeLessThan(10);
  expect(block()).toEqual([STOP, runs(0)]);
  await tap(STOP);
  expect(await inBase()).toEqual([null, null, null]);
});

/** Chaque geste : ce qui le précède, ce que la base refuse, le texte, l'état intact, puis l'état voulu. */
const ACTIONS = [
  [
    START,
    async () => {},
    'INSERT ON timer',
    NOT_STARTED,
    [null, null, null],
    ['Ranger', null, null],
  ],
  [STOP, () => tap(START), 'UPDATE ON tasks', NOT_STOPPED, ['Ranger', null, null], [null, 2, null]],
  [
    DISCARD,
    () => session(MINUTE),
    'UPDATE ON tasks',
    NOT_DISCARDED,
    [null, 1, null],
    [null, null, null],
  ],
] as const;

test.each(ACTIONS)(
  '« %s » refusé : dit en bas du bloc, rien n’a bougé, le même bouton réessaie',
  async (label, prepare, what, text, intact, wanted) => {
    await show();
    await prepare();
    await refuse(what);
    await pass(MINUTE - SAME_TAP);
    const shown = block();
    await tap(label);
    expect(await inBase()).toEqual(intact);
    expect(block()).toEqual([...shown.map((one) => (one === runs(0) ? runs(1) : one)), text]);
    expect(announce).toHaveBeenLastCalledWith(text);
    expect(button(DONE)).toBeEnabled();
    // Le second d'un double appui ne relance rien.
    await pass(SAME_TAP - 1);
    await tapNow(label);
    expect(log).toHaveBeenCalledTimes(1);
    await accept();
    if (label === STOP) await pass(MINUTE - 2 * SAME_TAP + 1);
    await tap(label);
    expect(await inBase()).toEqual(wanted);
    expect(screen.queryByText(text)).toBeNull();
  },
);

test.each(ACTIONS)(
  '« %s » muet : dit après 1 s, rien d’autre ne part, et un refus attend le retour',
  async (label, prepare, what, text, intact) => {
    const { open } = await show();
    await prepare();
    await refuse(what);
    const answer = silence('BEGIN');
    await tap(label);
    await pass(999);
    expect(screen.queryByText(SLOW)).toBeNull();
    await pass(1);
    expect(block().at(-1)).toBe(SLOW);
    mockOpen.mockClear();
    for (const name of [label, DONE, DROP, 'Supprimer cette tâche']) {
      expect(button(name)).toBeDisabled();
      expect(button(name).props.accessibilityState).toEqual({ disabled: true });
      await tap(name);
    }
    expect(mockOpen).not.toHaveBeenCalled();
    await tapNow('Revenir');
    await answer();
    await open('Autre');
    expect(screen.queryByText(text)).toBeNull();
    await open('Ranger');
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(await inBase()).toEqual(intact);
    await tapNow('Revenir');
    await open('Ranger');
    expect(screen.queryByText(text)).toBeNull();
  },
);

test.each([STOP, DONE])('%s muet : le temps affiché est celui qui sera gardé', async (label) => {
  await show();
  await tap(START);
  await pass(5 * MINUTE - SAME_TAP);
  const answer = silence();
  await tap(label);
  await pass(10 * MINUTE);
  expect(screen.getByText(runs(5))).toBeOnTheScreen();
  await answer();
  expect(screen.getByText(kept(5))).toBeOnTheScreen();
  expect(await inBase()).toEqual([null, 5, null]);
});

test.each([STOP, DONE])(
  '%s muet, écran quitté puis rouvert : le temps reste celui de l’appui',
  async (label) => {
    const { open } = await show();
    await tap(START);
    await pass(5 * MINUTE - SAME_TAP);
    const answer = silence();
    await tap(label);
    await pass(2000);
    await tapNow('Revenir');
    await pass(10 * MINUTE);
    await open('Ranger');
    expect(screen.getByText(runs(5))).toBeOnTheScreen();
    await pass(10 * MINUTE);
    expect(screen.getByText(runs(5))).toBeOnTheScreen();
    await answer();
    expect(screen.getByText(kept(5))).toBeOnTheScreen();
  },
);

test.each([STOP, DONE])(
  '%s : le temps se fige dès l’appui, sans attendre la lenteur',
  async (label) => {
    await show();
    await tap(START);
    await pass(MINUTE / 2 - SAME_TAP - 1);
    const answer = silence();
    await tap(label);
    // Une milliseconde de plus ferait 1 min, et rien ne dit encore que la base tarde.
    await pass(999);
    expect(screen.queryByText(SLOW)).toBeNull();
    expect(screen.getByText(runs(0))).toBeOnTheScreen();
    await answer();
    expect(screen.getByText(kept(0))).toBeOnTheScreen();
  },
);

test('« Ne pas le compter » muet pendant que le chrono tourne : le temps avance', async () => {
  await show();
  await session(5 * MINUTE);
  await tap(START);
  const answer = silence();
  await tap(DISCARD);
  for (const minute of [1, 2, 3]) {
    await pass(MINUTE);
    expect(screen.getByText(runs(minute))).toBeOnTheScreen();
  }
  await answer();
  expect(block()).toEqual([STOP, runs(3), DISCARDED]);
});

test('arrêt muet puis refusé : le temps repart, à jour', async () => {
  await show();
  await tap(START);
  await refuse('UPDATE ON tasks');
  await pass(5 * MINUTE - SAME_TAP);
  const answer = silence('BEGIN');
  await tap(STOP);
  await pass(10 * MINUTE);
  await answer();
  expect(block()).toEqual([STOP, runs(15), NOT_STOPPED]);
  await pass(MINUTE);
  expect(screen.getByText(runs(16))).toBeOnTheScreen();
});

test('refus, puis la tâche change ailleurs : le texte ne devient jamais faux', async () => {
  await show();
  await refuse('INSERT ON timer');
  await tap(START);
  await act(async () => void (await store().setStatus('Ranger', 'done')));
  expect(screen.queryByText(NOT_STARTED)).toBeNull();
  await accept();
  await tap(BACK);
  await tap(START);
  await pass(MINUTE);
  await refuse('UPDATE ON tasks');
  await tap(STOP);
  expect(screen.getByText(NOT_STOPPED)).toBeOnTheScreen();
  await accept();
  await act(async () => void (await store().stopTimer('Ranger')));
  expect(screen.queryByText(NOT_STOPPED)).toBeNull();
  // Un autre départ : le refus visait le précédent.
  await pass(1);
  await act(async () => void (await store().startTimer('Ranger')));
  expect(block()).not.toContain(NOT_STOPPED);

  await pass(MINUTE);
  await tap(STOP);
  await refuse('UPDATE ON tasks');
  await tap(DISCARD);
  expect(screen.getByText(NOT_DISCARDED)).toBeOnTheScreen();
  await accept();
  await act(async () => void (await store().startTimer('Ranger')));
  await pass(MINUTE);
  await act(async () => void (await store().stopTimer('Ranger')));
  expect(screen.queryByText(NOT_DISCARDED)).toBeNull();
  // Ni place vide, ni annonce vide à la place du refus.
  expect(announce).not.toHaveBeenCalledWith('');
});

test.each(['renommée', 'laissée de côté puis reprise'])(
  'lancement refusé, puis tâche %s : le refus s’en va, et ne s’annonce qu’une fois',
  async (how) => {
    await show();
    await refuse('INSERT ON timer');
    await tap(START);
    expect(screen.getByText(NOT_STARTED)).toBeOnTheScreen();
    await accept();
    if (how === 'renommée') {
      await pass(1);
      await act(async () => void (await store().update('Ranger', { title: 'Bureau' })));
    } else {
      await tap(DROP);
      expect(screen.queryByText(NOT_STARTED)).toBeNull();
      await tap(BACK);
    }
    expect(block()).toEqual([START, IDLE]);
    expect(announce.mock.calls.filter(([text]) => text === NOT_STARTED)).toHaveLength(1);
  },
);

test('tâche faite ailleurs, devant dans la file : le lancement est refusé, sans texte faux', async () => {
  await show();
  await pass(SAME_TAP);
  await act(async () => {
    void store().setStatus('Ranger', 'done');
    button(START).props.onClick({ stopPropagation: () => {}, nativeEvent: {} });
    await new Promise((resolve) => setImmediate(resolve));
  });
  expect(await inBase()).toEqual([null, null, null]);
  expect(block()).toEqual([]);
});

test.each([
  [STOP, DONE, 'open'],
  [DONE, STOP, 'done'],
  [STOP, STOP, 'open'],
])('%s et %s dans le même instant : une écriture, un seul temps', async (first, second, status) => {
  await show();
  await tap(START);
  await pass(5 * MINUTE - SAME_TAP);
  mockOpen.mockClear();
  await tapTogether(first, second);
  expect(mockOpen).toHaveBeenCalledTimes(1);
  expect(await inBase()).toEqual([null, 5, null]);
  expect(store().tasks[0]?.status).toBe(status);
  expect(log).not.toHaveBeenCalled();
});

test.each(['aboutie', 'refusée'])(
  'le chrono n’est plus en base, relecture %s : il se montre arrêté, la tâche reste',
  async (reading) => {
    await show();
    await tap(START);
    await db.exec('DELETE FROM timer');
    mockOpen.mockImplementationOnce(async () => db);
    if (reading === 'refusée') mockOpen.mockRejectedValueOnce(new Error('disque'));
    await tap(STOP);
    expect(block()).toEqual([START, IDLE]);
    expect(screen.queryByText(GONE)).toBeNull();
    await tap(START);
    expect(block()).toEqual([STOP, runs(0)]);
    expect(await inBase()).toEqual(['Ranger', null, null]);
  },
);

test.each([
  [START, 'aboutie'],
  [START, 'refusée'],
  [STOP, 'aboutie'],
  [DISCARD, 'aboutie'],
])('tâche disparue, « %s », relecture %s : écran neutre', async (label, reading) => {
  await show();
  if (label === STOP) await tap(START);
  if (label === DISCARD) await session(MINUTE);
  await db.exec("DELETE FROM tasks WHERE id = 'Ranger'");
  mockOpen.mockImplementationOnce(async () => db);
  if (reading === 'refusée') mockOpen.mockRejectedValueOnce(new Error('disque'));
  await tap(label);
  expect(screen.getByText(GONE)).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: START })).toBeNull();
});

test('temps d’une tâche disparue, à enlever depuis une autre : rien ne reste, la tâche ouverte si', async () => {
  const { open } = await show();
  await tap(START);
  await open('Autre');
  await pass(MINUTE);
  await tap(START);
  await db.exec("DELETE FROM tasks WHERE id = 'Ranger'");
  mockOpen.mockImplementationOnce(async () => db).mockRejectedValueOnce(new Error('disque'));
  await tap(DISCARD);
  expect(screen.getByRole('header')).toHaveTextContent('Autre');
  expect(screen.queryByText(/Ranger/)).toBeNull();
  // Le chrono d'ici, lui, tourne toujours.
  expect(texts()).toEqual(expect.arrayContaining([STOP, runs(0)]));
  expect(screen.queryByRole('button', { name: DISCARD })).toBeNull();
});

test('ce qui arrive sous le doigt attend 500 ms ; les cases, au-dessus, jamais', async () => {
  await show();
  await tap(START);
  // Le second d'un double appui n'arrête pas ce qui vient d'être lancé.
  await pass(SAME_TAP - 1);
  await tapNow(STOP);
  expect((await inBase())[0]).toBe('Ranger');
  await fireEvent.changeText(screen.getByLabelText('Ajouter des étapes'), 'Essuyer');
  await pass(MINUTE);
  await tap(STOP);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Trier' }));
  expect(screen.getByRole('checkbox', { name: 'Trier' })).toBeChecked();
  await pass(SAME_TAP - 1);
  await tapNow(DISCARD);
  await tapNow(START);
  await tapNow('J’ajoute ces étapes');
  await tapNow('Supprimer cette tâche');
  await tapNow('Renommer cette tâche');
  expect((await inBase())[1]).toBeGreaterThan(1);
  expect(block().slice(0, 2)).toEqual([START, IDLE]);
  expect(button('Supprimer cette tâche')).toBeOnTheScreen();
  expect(button('Renommer cette tâche')).toBeOnTheScreen();
  expect(screen.queryByRole('checkbox', { name: 'Essuyer' })).toBeNull();
  await pass(1);
  await tapNow(DISCARD);
  expect((await inBase())[1]).toBeNull();
});

test('un texte arrivé au-dessus pousse le bouton du chrono : il attend 500 ms', async () => {
  await show();
  await pass(SAME_TAP);
  await db.exec(
    "CREATE TRIGGER refus BEFORE UPDATE ON steps BEGIN SELECT RAISE(ABORT, 'refus'); END",
  );
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Trier' }));
  expect(screen.getByText(/La case n’a pas changé/)).toBeOnTheScreen();
  await pass(SAME_TAP - 1);
  await tapNow(START);
  expect((await inBase())[0]).toBeNull();
  await pass(1);
  await tapNow(START);
  expect((await inBase())[0]).toBe('Ranger');
});

test('statut refusé, puis chrono lancé : « n’a pas bougé » ne se dit plus', async () => {
  await show();
  await refuse('UPDATE ON tasks');
  await tap(DONE);
  const same = 'Ce changement n’a pas pu s’enregistrer. Ta tâche n’a pas bougé depuis ton appui.';
  const moved = 'Un changement n’a pas pu s’enregistrer. Voici ta tâche telle qu’elle est.';
  expect(screen.getByText(same)).toBeOnTheScreen();
  await accept();
  await tap(START);
  expect(screen.queryByText(same)).toBeNull();
  expect(screen.getByText(moved)).toBeOnTheScreen();
  expect(block()).toEqual([STOP, runs(0)]);
});

/** docs/copy-tone.md : mots interdits, 15 mots au plus par phrase, ni emoji ni comparaison. */
test('chaque texte du chrono respecte le ton de docs/copy-tone.md', () => {
  const all = [
    ...[START, STOP, DISCARD, IDLE, runs(12), RUNS_BACK, kept(22), spent(22), before(22)],
    ...[RUNS_ON, keptOn(22), NOT_COUNTED, DISCARDED, NOT_STARTED, NOT_STOPPED, NOT_DISCARDED],
  ];
  for (const text of all) {
    expect(text).not.toMatch(
      /échec|échou|rat[ée]|retard|oubli|bris[ée]|devrai|il fa(ut|llait)|erreur|dois|dépass|réessa|!/i,
    );
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
    for (const phrase of text.split(/[.?]/))
      expect(phrase.split(/\s+/).filter((word) => /\p{L}/u.test(word)).length).toBeLessThan(16);
  }
});
