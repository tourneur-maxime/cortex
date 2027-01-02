import { ring as ringTokens } from '@cortex/design-tokens';
import { createNavigationContainerRef, NavigationContext } from '@react-navigation/native';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';

import * as anneau from '../components/Anneau';
import * as bouton from '../components/BoutonDoux';
import type { Database } from '../db/database';
import { insertSteps } from '../db/queries/steps';
import { insertTask } from '../db/queries/tasks';
import { openMigrated } from '../db/testing/appDatabase';
import type { NodeDatabase } from '../db/testing/nodeDatabase';
import { stepsDraft, useNames } from '../lib/useTaskDetail';
import { type Ring, useRing } from '../lib/useTimer';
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
/** Le même bouton, quand l'anneau est là. */
const PAUSE = 'Je fais une pause';
const DISCARD = 'Ne pas le compter';
const DONE = 'C’est fait';
/** Le second, sous l'anneau, tel qu'il est lu. */
const DONE_BELOW = 'C’est fait : Ranger';
const RENAME = 'Renommer cette tâche';
const REMOVE = 'Supprimer cette tâche';
const RUNS = 'Le chrono tourne.';
const RUNS_BACK = 'Le chrono tourne. L’heure du téléphone a reculé.';
const runs = (minutes: number) => `Le chrono tourne : ${minutes} min.`;
const left = (minutes: number, planned = 25) => `Il reste ${minutes} min sur ${planned}.`;
const REACHED = 'La durée prévue est atteinte.';
const reached = (minutes: number) => `${minutes} min passées. ${REACHED}`;
/** Ce qui garde la hauteur de la phrase, invisible. */
const LONGEST = reached(888888);
const NEARLY = 'Tu approches de la durée prévue.';
const NOT_STOPPED = 'Le chrono n’a pas pu s’arrêter. Il tourne toujours.';
const SLOW = 'L’enregistrement prend son temps.';
/** En dur : le changer se voit. */
const SAME_TAP = 500;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

let db: NodeDatabase;
let announce: jest.SpyInstance;
let drawn: jest.SpyInstance;
let appState: (state: AppStateStatus) => void;
let calmChanges: Set<(on: boolean) => void>;
let answerLate = () => {};
/** Un jour par test : ce qui s'est dit d'une séance est retenu par son heure de départ. */
let day = 4;
const unhandled = jest.fn();

beforeEach(async () => {
  jest.useFakeTimers({
    now: Date.UTC(2027, 0, ++day, 9),
    doNotFake: ['nextTick', 'setImmediate', 'performance'],
  });
  db = await openMigrated();
  mockOpen.mockReset().mockImplementation(async () => db);
  forget();
  detailClosed(-Infinity);
  useCaptures.setState({ ...useCaptures.getInitialState(), loaded: true });
  jest.spyOn(console, 'error').mockImplementation(() => {});
  drawn = jest.spyOn(anneau, 'Anneau');
  announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
  // Ceux de React Native sont déjà des `jest.fn`, jamais remis à zéro : tout se pose ici.
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockClear()
    .mockImplementation(async () => false);
  calmChanges = new Set();
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((
    event: string,
    listener: (on: boolean) => void,
  ) => {
    expect(event).toBe('reduceMotionChanged');
    calmChanges.add(listener);
    return { remove: () => calmChanges.delete(listener) };
  }) as never);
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

/** Ce que l'arrêt de l'app efface. */
function forget() {
  useTasks.setState(useTasks.getInitialState(), true);
  useWrites.setState(useWrites.getInitialState(), true);
  useNames.setState({}, true);
  for (const id of ['Ranger', 'Autre'])
    stepsDraft(id).setState(stepsDraft(id).getInitialState(), true);
}

/** « Ranger », sa durée prévue et le temps déjà passé ; « Autre », sans durée. */
async function seed(estimated: number | null, actual: number | null = null) {
  const now = '2027-01-04T08:00:00.000Z';
  for (const id of ['Ranger', 'Autre']) await insertTask(db, { title: id, bucket: 'now' }, id, now);
  // En direct : la base peut garder ce que l'app refuserait.
  await db.getAll("UPDATE tasks SET estimated_min = ?, actual_min = ? WHERE id = 'Ranger'", [
    estimated,
    actual,
  ]);
  await insertSteps(db, 'Ranger', ['Jeter'], () => 'e0', now);
}

const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const button = (name: string) => screen.getByRole('button', { name });
const tapNow = (name: string) => fireEvent.press(button(name));
const tap = async (name: string) => {
  await pass(SAME_TAP);
  await tapNow(name);
};
/** Minute par minute : d'un seul coup, React ne dessinerait que la fin. */
const passBy = async (minutes: number) => {
  for (let minute = 0; minute < minutes; minute++) await pass(MINUTE);
};
const store = () => useTasks.getState();
const plan = (minutes: number | null) =>
  act(async () => void (await store().setEstimate('Ranger', minutes)));

type Node = NonNullable<typeof screen.root>;
function texts(node: Node | string = screen.root!): string[] {
  return typeof node === 'string' ? [node] : node.children.flatMap((child) => texts(child as Node));
}
/** Le bloc du chrono, de haut en bas, jusqu'à la durée prévue. */
const block = () => {
  const all = texts();
  return all.slice(
    all.indexOf('Jeter') + 1,
    all.findIndex((text) => /^(Durée prévue :|Ajouter une durée)/.test(text)),
  );
};
const bar = () => screen.queryByRole('progressbar');
/** Ce que l'anneau a reçu en dernier. */
const shown = (): Parameters<typeof anneau.Anneau>[0] => drawn.mock.lastCall![0];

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
const refuse = () =>
  db.exec("CREATE TRIGGER refus BEFORE UPDATE ON tasks BEGIN SELECT RAISE(ABORT, 'refus'); END");

/** Les minuteries posées pendant `run`. */
async function wakes(run: () => Promise<unknown>) {
  const set = jest.spyOn(globalThis, 'setTimeout');
  set.mockClear();
  await run();
  return set.mock.calls.length;
}

/** L'anneau seul, sans écran ni minuterie du chrono. */
async function hook(ring: Partial<Ring> = {}) {
  const navigation = { isFocused: () => true, addListener: () => () => {} };
  const onClockBack = jest.fn();
  const start = { startedAt: new Date().toISOString(), before: 0, planned: 25, onClockBack };
  const props: Ring = { ...start, ...ring };
  const view = await renderHook((one: Ring) => useRing(one), {
    initialProps: props,
    wrapper: ({ children }: { children: ReactNode }) => (
      <NavigationContext value={navigation as never}>{children}</NavigationContext>
    ),
  });
  return { ...view, props };
}

test('chrono arrêté : aucun anneau, même la durée prévue dépassée', async () => {
  await seed(25, 40);
  await show();
  expect(bar()).toBeNull();
  expect(block()).toEqual([START, 'Le chrono est arrêté.', 'Temps passé : 40 min.']);
});

test('lancé avec une durée prévue : l’anneau et sa phrase à la place du texte du chrono', async () => {
  await seed(25, 12);
  await show();
  await tap(START);
  expect(block()).toEqual([
    ...[PAUSE, '13 min', 'restantes', left(13), LONGEST, DONE],
    'Temps passé avant : 12 min.',
  ]);
  expect(screen.getByText(`Durée prévue : 25 min.`)).toBeOnTheScreen();
  // Lu une seule fois : l'anneau la dit, le texte dessous est caché au lecteur d'écran.
  expect(bar()).toHaveProp('accessibilityLabel', left(13));
  expect(bar()).toHaveAccessibilityValue({ min: 0, max: 100, now: 52 });
  const hidden = { includeHiddenElements: true };
  for (const text of [left(13), LONGEST]) {
    expect(screen.queryByText(text)).toBeNull();
    expect(screen.getByText(text, hidden)).toBeOnTheScreen();
  }
  // La plus longue des deux phrases, invisible, garde la hauteur : à la fin, rien ne bouge dessous.
  expect(screen.getByText(LONGEST, hidden).parent).toHaveStyle({ opacity: 0 });
  expect(screen.getByText(left(13), hidden)).toHaveStyle({ width: '100%' });
  expect(screen.getByText(left(13), hidden).parent).toHaveStyle({ flexDirection: 'row' });
});

test.each([
  // prévu, passé, part restante, teinte, centre, phrase
  [25, 0, 1, false, '25 min', 'restantes', left(25)],
  [25, 12.5, 0.5, false, '12 min', 'restantes', left(12)],
  [25, 19.975, 0.201, false, '5 min', 'restantes', left(5)],
  [25, 20, 0.2, true, '5 min', 'restantes', left(5)],
  [25, 23.5, 0.06, true, '1 min', 'restante', left(1)],
  [25, 24.9, 0.004, true, '1 min', 'restante', left(1)],
  [25, 25, 0, true, '25 min', 'passées', reached(25)],
  [25, 40, -0.6, true, '40 min', 'passées', reached(40)],
  [1, 0, 1, false, '1 min', 'restante', left(1, 1)],
  [1, 1, 0, true, '1 min', 'passée', `1 min passée. ${REACHED}`],
  [1440, 1341, 0.06875, true, '99 min', 'restantes', left(99, 1440)],
  [1440, 1340, 0.06944, true, '100', 'restantes', left(100, 1440)],
  [1440, 440, 0.69444, false, '1000', 'restantes', left(1000, 1440)],
  [25, 99, -2.96, true, '99 min', 'passées', reached(99)],
  [25, 100, -3, true, '100', 'passées', reached(100)],
  [25, 1000, -39, true, '1000', 'passées', reached(1000)],
])(
  'sur %d min, %d passées : reste %d du tour, teinte de fin %s, « %s » « %s »',
  async (planned, actual, progress, ending, title, caption, label) => {
    await seed(planned, actual);
    await show();
    await tap(START);
    const { progress: seen, ...rest } = shown();
    expect(seen).toBeCloseTo(progress, 5);
    expect(rest).toEqual({ ending, title, caption, label });
    expect(block().slice(0, 4)).toEqual([PAUSE, title, caption, label]);
  },
);

test.each([null, 0, -5, 12.5, 1441, 1e9])(
  'durée prévue %s en base : pas d’anneau, le chrono d’aujourd’hui',
  async (planned) => {
    await seed(planned);
    await show();
    await tap(START);
    await pass(3 * MINUTE);
    expect(bar()).toBeNull();
    expect(block()).toEqual([STOP, runs(3)]);
    expect(AccessibilityInfo.isReduceMotionEnabled).not.toHaveBeenCalled();
  },
);

test('départ illisible : pas d’anneau, le texte du chrono reste', async () => {
  await seed(25);
  await db.exec("INSERT INTO timer VALUES (1, 'Ranger', 'abîmé')");
  await show();
  await pass(2 * MINUTE);
  expect(bar()).toBeNull();
  expect(block()).toEqual([STOP, runs(0)]);
});

test('chrono sur une autre tâche : pas d’anneau ici', async () => {
  await seed(25);
  const { open } = await show('Autre');
  await tap(START);
  await open('Ranger');
  expect(bar()).toBeNull();
});

test('horloge reculée : l’anneau part à son réveil suivant, sans jamais montrer une valeur fausse', async () => {
  await seed(25);
  await show();
  await tap(START);
  await pass(10 * MINUTE);
  const before = shown().progress;
  drawn.mockClear();
  jest.setSystemTime(Date.now() - HOUR);
  await pass(2000);
  expect(bar()).toBeNull();
  expect(block()).toEqual([STOP, RUNS_BACK]);
  for (const [{ progress }] of drawn.mock.calls) expect(progress).toBe(before);
  // Parti tout seul : ce qui était dessous est remonté.
  await pass(SAME_TAP - 1);
  await tapNow(REMOVE);
  expect(button(REMOVE)).toBeOnTheScreen();
  // L'heure revient : l'anneau aussi, juste, au réveil du chrono.
  jest.setSystemTime(Date.now() + HOUR);
  await pass(MINUTE);
  expect(shown().label).toBe(left(14));
});

test('horloge reculée avant que le chrono l’ait vu, puis durée fixée : jamais d’anneau', async () => {
  await seed(null);
  await show();
  // La démo, sous le détail, a le sien.
  drawn.mockClear();
  await tap(START);
  await pass(10 * MINUTE + 31_000);
  jest.setSystemTime(Date.now() - HOUR);
  await plan(25);
  expect(block()).toEqual([STOP, RUNS_BACK]);
  await pass(2 * MINUTE);
  expect(drawn).not.toHaveBeenCalled();
});

test('horloge reculée, le réglage du téléphone change avant le réveil : pas d’anneau plein', async () => {
  await seed(25);
  await show();
  await tap(START);
  await pass(10 * MINUTE);
  const before = shown().progress;
  drawn.mockClear();
  jest.setSystemTime(Date.now() - HOUR);
  await act(async () => calmChanges.forEach((tell) => tell(true)));
  expect(bar()).toBeNull();
  for (const [{ progress }] of drawn.mock.calls) expect(progress).toBe(before);
});

test('durée fixée, changée puis effacée pendant que le chrono tourne', async () => {
  await seed(null);
  await show();
  await tap(START);
  await pass(10 * MINUTE);
  expect(block()).toEqual([STOP, runs(10)]);
  await plan(25);
  expect(block().slice(0, 4)).toEqual([PAUSE, '15 min', 'restantes', left(15)]);
  expect(shown().progress).toBeCloseTo(0.6, 2);
  await plan(40);
  expect(shown()).toMatchObject({ title: '30 min', label: left(30, 40) });
  expect(shown().progress).toBeCloseTo(0.75, 2);
  await plan(10);
  expect(shown()).toMatchObject({ title: '10 min', caption: 'passées', label: reached(10) });
  await plan(null);
  expect(bar()).toBeNull();
  expect(block()).toEqual([STOP, runs(10)]);
});

test('une pause : l’anneau s’en va, sans comparaison, et reprend au même point', async () => {
  await seed(25);
  await show();
  await tap(START);
  await pass(12 * MINUTE - SAME_TAP);
  await tap(PAUSE);
  expect(bar()).toBeNull();
  expect(block()).toEqual([
    ...[START, 'Le chrono est arrêté.', 'Temps passé : 12 min.'],
    ...['Temps gardé : 12 min.', DISCARD],
  ]);
  await pass(HOUR);
  await tap(START);
  expect(shown()).toMatchObject({ title: '13 min', progress: 0.52 });
});

test('« Ne pas le compter » pendant que l’anneau tourne : le temps enlevé lui revient', async () => {
  await seed(25);
  await show();
  await tap(START);
  await pass(10 * MINUTE - SAME_TAP);
  await tap(PAUSE);
  await tap(START);
  expect(shown()).toMatchObject({ title: '15 min', progress: 0.6 });
  await tap(DISCARD);
  expect(shown().title).toBe('25 min');
  expect(shown().progress).toBeCloseTo(1, 2);
});

test('app arrêtée puis relancée : l’anneau est juste, comme si elle n’avait pas quitté', async () => {
  await seed(25, 5);
  const first = await show();
  await tap(START);
  await pass(MINUTE);
  await first.unmount();
  forget();
  jest.setSystemTime(Date.now() + 9 * MINUTE);
  await show();
  expect(shown().progress).toBeCloseTo(0.4, 10);
  expect(shown().label).toBe(left(10));
});

test('trente minutes : l’anneau avance, aucune écriture, et le détail ne suit que le chrono', async () => {
  await seed(25);
  await show();
  await tap(START);
  const saved = await db.getAll('SELECT * FROM tasks, timer');
  mockOpen.mockClear();
  const buttons = jest.spyOn(bouton, 'BoutonDoux');
  const seen: number[] = [];
  // Seconde par seconde : chaque pas se dessine.
  for (let second = 0; second < 60; second++) {
    await pass(1000);
    seen.push(shown().progress);
  }
  // Un pas toutes les 1,926 s, et au plus un de plus quand le nombre change.
  expect(new Set(seen).size).toBeGreaterThanOrEqual(30);
  expect(seen).toEqual([...seen].sort((a, b) => b - a));
  expect(seen.at(-1)).toBeCloseTo(0.96, 2);
  // Le réveil du chrono, un par minute, redessinait déjà le détail : l'anneau n'en ajoute aucun.
  const details = () => buttons.mock.calls.filter(([{ label }]) => label === 'Revenir').length;
  expect(details()).toBe(1);
  await pass(29 * MINUTE);
  expect(details()).toBeLessThanOrEqual(30);
  expect(shown().label).toBe(reached(30));
  expect(mockOpen).not.toHaveBeenCalled();
  expect(await db.getAll('SELECT * FROM tasks, timer')).toEqual(saved);
});

// Comptes faits à la main. Un tour : 2π × 62 dp, donc 0,5 dp vaut 1/779 de la durée prévue.
test.each([
  // 77 ms : ramené à 1 s. Le nombre et la teinte changent sur une seconde ronde.
  [1, 1, 60],
  // 1,926 s : 16 pas par demi-minute, le nombre change au milieu de chaque minute.
  [25, 25, 800],
  // 111 s : ramené à 10 s.
  [1440, 10, 60],
])('%i min prévues : sur %i min, %i réveils', async (planned, minutes, expected) => {
  await hook({ planned });
  expect(await wakes(() => pass(minutes * MINUTE))).toBe(expected);
});

// Juste sous une demi-minute, 80 % ou 100 % : le délai jusque-là est minuscule.
test.each([12.49999, 19.99999, 24.99999, 12.3])(
  '%d min déjà passées : jamais deux réveils en moins d’une seconde, horloge reculée comprise',
  async (before) => {
    const { props } = await hook({ before });
    expect(await wakes(() => pass(999))).toBe(0);
    expect(await wakes(() => pass(29_001))).toBeLessThanOrEqual(30);
    jest.setSystemTime(Date.now() - HOUR);
    await pass(10_000);
    expect(props.onClockBack).toHaveBeenCalled();
    // Plus qu'un délai fixe, même si rien n'ôtait l'anneau.
    expect(await wakes(() => pass(5 * MINUTE))).toBe(10);
  },
);

test('durée atteinte : un réveil par minute, plus de pas rapide', async () => {
  const { result } = await hook({ planned: 1 });
  await pass(MINUTE);
  expect(result.current).toEqual({ left: 0, stage: 2, minutes: 1 });
  expect(await wakes(() => pass(10 * MINUTE))).toBe(10);
  expect(result.current.minutes).toBe(11);
});

test.each(['arrière-plan', 'démonté', 'figé par une écriture'])(
  '%s : aucun réveil',
  async (how) => {
    const { unmount, rerender, props, result } = await hook();
    await pass(MINUTE);
    if (how === 'arrière-plan') await act(async () => appState('background'));
    else if (how === 'démonté') await unmount();
    else await rerender({ ...props, end: Date.now() });
    const last = result.current;
    expect(await wakes(() => pass(10 * MINUTE))).toBe(0);
    // Pas même celui qui était déjà posé.
    expect(result.current).toBe(last);
    const back = await wakes(() => act(async () => appState('active')));
    expect(back).toBe(how === 'arrière-plan' ? 1 : 0);
    if (how === 'arrière-plan') expect(result.current.minutes).toBe(14);
    if (how === 'figé par une écriture') expect(result.current.minutes).toBe(24);
  },
);

test.each(['Revenir', PAUSE, 'écran démonté', 'autre tâche ouverte', 'arrière-plan'])(
  '%s : rien de l’anneau ne se réveille, l’écouteur du réglage s’en va avec lui',
  async (how) => {
    await seed(25);
    const { unmount, open } = await show();
    await tap(START);
    await pass(MINUTE);
    expect(calmChanges.size).toBe(1);
    if (how === 'écran démonté') await unmount();
    else if (how === 'autre tâche ouverte') await open('Autre');
    else if (how === 'arrière-plan') await act(async () => appState('background'));
    else await tapNow(how);
    await pass(SAME_TAP);
    expect(await wakes(() => pass(10 * MINUTE))).toBe(0);
    expect(calmChanges.size).toBe(how === 'arrière-plan' ? 1 : 0);
  },
);

describe('réduire les animations', () => {
  const answers: [string, () => Promise<boolean>, number][] = [
    // Le nombre change chaque minute, à la demie.
    ['oui', async () => true, 10],
    ['refusé', () => Promise.reject(new Error('système')), 10],
    ['muet', () => new Promise(() => {}), 10],
    // 16 pas avant la première demie, 32 pour chacune des neuf minutes suivantes, 15 ensuite.
    ['non', async () => false, 319],
  ];
  test.each(answers)('%s : réveils sur 10 min', async (_name, answer, expected) => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockImplementation(answer);
    const { result } = await hook();
    expect(await wakes(() => pass(10 * MINUTE))).toBe(expected);
    expect(result.current.minutes).toBe(15);
  });

  test('oui : la teinte et la fin arrivent à l’heure, pas à la minute d’après', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockImplementation(async () => true);
    const { result } = await hook();
    for (const [minutes, stage] of [
      [20, 1],
      [5, 2],
    ] as const) {
      await pass(minutes * MINUTE - 1);
      expect(result.current.stage).toBe(stage - 1);
      await pass(1);
      expect(result.current.stage).toBe(stage);
    }
  });

  test('changé en cours : suivi dans les deux sens', async () => {
    await hook();
    const change = (on: boolean) => act(async () => calmChanges.forEach((tell) => tell(on)));
    await change(true);
    expect(await wakes(() => pass(10 * MINUTE))).toBe(10);
    await change(false);
    expect(await wakes(() => pass(MINUTE))).toBeGreaterThan(30);
  });

  test('une première réponse plus tardive n’écrase pas un changement, ni un écran démonté', async () => {
    const { promise, resolve } = Promise.withResolvers<boolean>();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(promise);
    const { unmount } = await hook();
    const other = await hook();
    await unmount();
    expect(calmChanges.size).toBe(1);
    await act(async () => calmChanges.forEach((tell) => tell(true)));
    await act(async () => resolve(false));
    expect(await wakes(() => pass(10 * MINUTE))).toBe(10);
    await other.unmount();
    expect(calmChanges.size).toBe(0);
  });
});

test('à voix haute : 80 % puis 100 %, une fois chacune, après « Le chrono tourne. »', async () => {
  await seed(25);
  await show();
  announce.mockClear();
  await tap(START);
  await pass(20 * MINUTE - 1);
  expect(announce.mock.calls).toEqual([[RUNS]]);
  await pass(1);
  expect(announce.mock.calls).toEqual([[RUNS], [NEARLY]]);
  await pass(5 * MINUTE - 1);
  expect(announce).toHaveBeenCalledTimes(2);
  await pass(1);
  expect(announce.mock.calls).toEqual([[RUNS], [NEARLY], [REACHED]]);
  await passBy(30);
  expect(announce).toHaveBeenCalledTimes(3);
});

test.each([
  [21, [REACHED]],
  [26, []],
])('reprise à %i min sur 25 : ce qui est déjà passé ne se dit pas', async (actual, then) => {
  await seed(25, actual);
  await show();
  announce.mockClear();
  await tap(START);
  await passBy(10);
  expect(announce.mock.calls.flat()).toEqual([RUNS, ...then]);
});

test('arrêt refusé en arrière-plan : ce qui est franchi se dit au retour, pas avant', async () => {
  await seed(25);
  await show();
  await tap(START);
  await pass(19 * MINUTE - SAME_TAP);
  await refuse();
  const answer = silence('BEGIN');
  await tap(PAUSE);
  await pass(2000);
  await act(async () => appState('background'));
  await pass(3 * MINUTE);
  await answer();
  const nearly = () => announce.mock.calls.filter(([text]) => text === NEARLY);
  expect(nearly()).toEqual([]);
  await act(async () => appState('active'));
  expect(nearly()).toHaveLength(1);
  expect(shown()).toMatchObject({ title: '3 min', ending: true });
  await passBy(1);
  expect(nearly()).toHaveLength(1);
});

// Jest ne met rien en page : la place est gardée par les mêmes mots, avec un nombre plus long.
test.each([
  [5, 9, 10],
  [1, 1, 2],
  [25, 99, 100],
  [25, 9998, 9999],
])('sur %i min, de %i à %i passées : la phrase garde sa place', async (planned, from, to) => {
  await seed(planned, from);
  await show();
  await tap(START);
  const hidden = { includeHiddenElements: true };
  const words = (text: string) => text.split(' ').map((word) => word.length);
  for (const minutes of [from, to]) {
    const text = minutes === 1 ? `1 min passée. ${REACHED}` : reached(minutes);
    expect(shown().label).toBe(text);
    const [seen, kept] = [text, LONGEST].map((one) => screen.getByText(one, hidden));
    expect(seen!.parent).toBe(kept!.parent!.parent);
    expect(words(text)).toHaveLength(words(LONGEST).length);
    words(text).forEach((length, i) => expect(length).toBeLessThanOrEqual(words(LONGEST)[i]!));
    await pass(MINUTE);
  }
});

test('100 % passé en arrière-plan : au retour, seule la fin se dit', async () => {
  await seed(25);
  await show();
  await tap(START);
  announce.mockClear();
  await act(async () => appState('background'));
  await pass(30 * MINUTE);
  expect(announce).not.toHaveBeenCalled();
  await act(async () => appState('active'));
  expect(announce.mock.calls).toEqual([[REACHED]]);
});

test('écran quitté puis rouvert, durée allongée : rien ne se redit de cette séance, tout de la suivante', async () => {
  await seed(25);
  const { open } = await show();
  await tap(START);
  await pass(25 * MINUTE);
  announce.mockClear();
  await tapNow('Revenir');
  await open('Ranger');
  await plan(50);
  await open('Autre');
  await open('Ranger');
  await passBy(30);
  const crossed = () => announce.mock.calls.flat().filter((text) => /durée prévue/i.test(text));
  expect(shown().label).toMatch(/atteinte/);
  expect(crossed()).toEqual(['Durée prévue : 50 min.']);
  await tap(PAUSE);
  await plan(100);
  announce.mockClear();
  await tap(START);
  await passBy(50);
  expect(crossed()).toEqual([NEARLY, REACHED]);
});

test.each([PAUSE, DONE, DONE_BELOW])(
  '%s muet : l’anneau se fige à l’appui, sans rien annoncer de plus, puis s’en va',
  async (label) => {
    await seed(25);
    await show();
    await tap(START);
    await pass(19 * MINUTE - SAME_TAP);
    const answer = silence();
    await tap(label);
    await pass(999);
    expect(shown()).toMatchObject({ title: '6 min', ending: false });
    announce.mockClear();
    await pass(10 * MINUTE);
    expect(shown()).toMatchObject({ title: '6 min', ending: false });
    expect(shown().progress).toBeCloseTo(0.24, 10);
    expect(announce.mock.calls).toEqual([[SLOW]]);
    await answer();
    expect(bar()).toBeNull();
    const [task] = await db.getAll<{ actual_min: number }>('SELECT actual_min FROM tasks');
    expect(task!.actual_min).toBe(19);
  },
);

test('arrêt muet puis refusé : le refus se dit, puis l’anneau repart à jour avec ce qu’il a franchi', async () => {
  await seed(25);
  await show();
  await tap(START);
  await pass(19 * MINUTE - SAME_TAP);
  await refuse();
  const answer = silence('BEGIN');
  await tap(PAUSE);
  await pass(3 * MINUTE);
  announce.mockClear();
  await answer();
  expect(shown()).toMatchObject({ title: '3 min', ending: true });
  expect(announce.mock.calls).toEqual([[NOT_STOPPED], [NEARLY]]);
  await pass(MINUTE);
  expect(shown().title).toBe('2 min');
});

test('second appui après le lancement : rien ne s’arrête ni ne change sous l’anneau qui arrive', async () => {
  await seed(25, 5);
  await show();
  await tap(START);
  expect(bar()).toBeOnTheScreen();
  await pass(SAME_TAP - 1);
  for (const name of [PAUSE, DONE_BELOW, RENAME, 'Changer la durée prévue', REMOVE])
    await tapNow(name);
  for (const name of [PAUSE, DONE_BELOW, RENAME, 'Changer la durée prévue', REMOVE])
    expect(button(name)).toBeOnTheScreen();
  await pass(1);
  await tapNow(PAUSE);
  expect(bar()).toBeNull();
});

test('l’anneau arrive ou part, chrono en cours : ce qui est dessous attend 500 ms, le chrono répond', async () => {
  await seed(null);
  await show();
  await tap(START);
  await pass(5 * MINUTE);
  await tap(STOP);
  await tap(START);
  const spent = () => store().tasks[0]!.actual_min;
  const before = spent();
  for (const minutes of [25, null]) {
    await pass(SAME_TAP);
    await plan(minutes);
    await pass(SAME_TAP - 1);
    for (const name of [DISCARD, RENAME, REMOVE]) await tapNow(name);
    for (const name of [RENAME, REMOVE]) expect(button(name)).toBeOnTheScreen();
    expect(spent()).toBe(before);
  }
  await plan(25);
  await tapNow(PAUSE);
  expect(button(START)).toBeOnTheScreen();
  expect(spent()).toBeGreaterThan(before!);
});

test('l’anneau avance, change de teinte, atteint la durée, se recalcule : aucun bouton n’attend', async () => {
  await seed(25);
  await show();
  await tap(START);
  for (const minutes of [10, 9, 4]) {
    await pass(minutes * MINUTE);
    await tapNow(REMOVE);
    // Il a répondu à l'instant même du changement.
    await tap('Je la garde');
    await pass(MINUTE - SAME_TAP);
  }
  // Une autre durée prévue : l'anneau se recalcule sur place.
  await plan(60);
  await tapNow(REMOVE);
  expect(button('Je la garde')).toBeOnTheScreen();
  await tap(PAUSE);
  expect(button(START)).toBeOnTheScreen();
});

test('la teinte de fin et la piste viennent des tokens', async () => {
  await seed(25, 20);
  await show();
  await tap(START);
  const native = (hex: string) => parseInt(`ff${hex.slice(1)}`, 16);
  const strokes = (node: Node): number[] => [
    ...(node.props.stroke ? [node.props.stroke.payload] : []),
    ...node.children.flatMap((child) => (typeof child === 'string' ? [] : strokes(child as Node))),
  ];
  expect(strokes(bar()!)).toEqual([native(ringTokens.track), native(ringTokens.arcEnd)]);
  await pass(5 * MINUTE);
  expect(strokes(bar()!)).toEqual([native(ringTokens.track)]);
});

/** docs/copy-tone.md : mots interdits, 15 mots au plus par phrase, ni emoji ni surplus compté. */
test('chaque texte de l’anneau respecte le ton de docs/copy-tone.md', () => {
  for (const text of [left(13), left(1), reached(31), `1 min passée. ${REACHED}`, NEARLY]) {
    expect(text).not.toMatch(
      /échec|échou|rat[ée]|retard|oubli|bris[ée]|devrai|il fa(ut|llait)|erreur|dois|dépass|trop|plus que|\+|!/i,
    );
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
    for (const phrase of text.split(/[.?]/))
      expect(phrase.trim().split(/\s+/).length).toBeLessThan(16);
  }
});
