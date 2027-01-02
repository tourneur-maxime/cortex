import { createNavigationContainerRef } from '@react-navigation/native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';

import type { Database } from '../db/database';
import { insertSteps } from '../db/queries/steps';
import { insertTask } from '../db/queries/tasks';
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

const START = 'Je lance le chrono';
const STOP = 'J’arrête le chrono';
const PAUSE = 'Je fais une pause';
const DISCARD = 'Ne pas le compter';
/** Celui du haut, puis celui sous l'anneau, tel qu'il est lu. */
const DONE = 'C’est fait';
const DONE_BELOW = 'C’est fait : Ranger';
const DROP = 'Je la laisse de côté';
const BACK = 'Je la reprends';
const PLAN = 'Changer la durée prévue';
const RENAME = 'Renommer cette tâche';
const REMOVE = 'Supprimer cette tâche';
const IDLE = 'Le chrono est arrêté.';
const WAS_DONE = 'Tu l’as faite.';
const GONE = 'Cette tâche n’est plus ici.';
const SLOW = 'L’enregistrement prend son temps.';
const NOT_STOPPED = 'Le chrono n’a pas pu s’arrêter. Il tourne toujours.';
const SAME = 'Ce changement n’a pas pu s’enregistrer. Ta tâche n’a pas bougé depuis ton appui.';
const MOVED = 'Un changement n’a pas pu s’enregistrer. Voici ta tâche telle qu’elle est.';
const LONGEST = '888888 min passées. La durée prévue est atteinte.';
const left = (minutes: number) => `Il reste ${minutes} min sur 25.`;
const spent = (minutes: number) => `Temps passé : ${minutes} min.`;
const kept = (minutes: number) => `Temps gardé : ${minutes} min.`;
/** L'anneau et ses deux boutons, tels qu'ils se voient. */
const ringed = (minutes: number) => [
  ...[PAUSE, `${minutes} min`, 'restantes', left(minutes), LONGEST, DONE],
];
/** En dur : le changer se voit. */
const SAME_TAP = 500;
const MINUTE = 60_000;

let db: NodeDatabase;
let announce: jest.SpyInstance;
let answerLate = () => {};
/** Un jour par test : ce qui s'est dit d'une séance est retenu par son heure de départ. */
let day = 4;
const unhandled = jest.fn();

beforeEach(async () => {
  jest.useFakeTimers({
    now: Date.UTC(2027, 1, ++day, 9),
    doNotFake: ['nextTick', 'setImmediate', 'performance'],
  });
  db = await openMigrated();
  mockOpen.mockReset().mockImplementation(async () => db);
  forget();
  detailClosed(-Infinity);
  useCaptures.setState({ ...useCaptures.getInitialState(), loaded: true });
  jest.spyOn(console, 'error').mockImplementation(() => {});
  announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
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

const pass = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const button = (name: string) => screen.getByRole('button', { name });
const gone = (name: string) => expect(screen.queryByRole('button', { name })).toBeNull();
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
/** Ce qui se voit au-dessus des étapes. */
const top = () => texts().slice(0, texts().indexOf('Changer les étapes'));
const bar = () => screen.queryByRole('progressbar');
const said = (text: string) => announce.mock.calls.filter(([one]) => one === text).length;

/** Ce que la base retient de « Ranger », et la tâche chronométrée. */
const inBase = async () => {
  const [task] = await db.getAll<{ status: string; actual_min: number | null }>(
    "SELECT status, actual_min FROM tasks WHERE id = 'Ranger'",
  );
  const [timer] = await db.getAll<{ task_id: string }>('SELECT task_id FROM timer');
  return [task?.status, task?.actual_min, timer?.task_id ?? null];
};

/** « Ranger », ouverte, sa durée prévue et le temps déjà passé. */
async function show(estimated: number | null = 25, actual: number | null = null) {
  const now = '2027-01-04T08:00:00.000Z';
  for (const id of ['Ranger', 'Autre']) await insertTask(db, { title: id, bucket: 'now' }, id, now);
  await db.getAll("UPDATE tasks SET estimated_min = ?, actual_min = ? WHERE id = 'Ranger'", [
    estimated,
    actual,
  ]);
  await insertSteps(db, 'Ranger', ['Jeter'], () => 'e0', now);
  return draw();
}
async function draw() {
  const ref = createNavigationContainerRef<StackParams>();
  const view = await render(
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <Navigation
        ref={ref}
        initialState={{
          routes: [
            { name: 'Onglets', state: { routes: [{ name: 'Reglages' }] } },
            { name: 'TaskDetail', params: { taskId: 'Ranger' } },
          ],
        }}
      />
    </SafeAreaProvider>,
  );
  const open = (id: string) => act(async () => ref.navigate('TaskDetail', { taskId: id }));
  return { ...view, open };
}
/** L'anneau tourne depuis `minutes` au prochain `tap`. */
async function run(minutes: number) {
  await tap(START);
  await pass(minutes * MINUTE - SAME_TAP);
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
/** Les transactions lancées, une ligne par instruction qui en ouvre ou en ferme une. */
function watchTransactions() {
  const seen: string[] = [];
  mockOpen.mockImplementation(async () => ({
    exec: async (sql) => {
      seen.push(sql.split(' ')[0]!);
      return db.exec(sql);
    },
    getAll: (sql, params) => db.getAll(sql, params),
  }));
  return seen;
}
const refuse = (table = 'tasks') =>
  db.exec(`CREATE TRIGGER refus BEFORE UPDATE ON ${table} BEGIN SELECT RAISE(ABORT, 'refus'); END`);
const accept = () => db.exec('DROP TRIGGER refus');

test('sans anneau : « J’arrête le chrono », et un seul « C’est fait »', async () => {
  await show(null);
  await tap(START);
  expect(block()).toEqual([STOP, 'Le chrono tourne : 0 min.']);
  gone(PAUSE);
  expect(screen.getAllByText(DONE)).toHaveLength(1);
});

test('avec l’anneau : « Je fais une pause » au-dessus, un second « C’est fait » dessous', async () => {
  await show(25, 12);
  gone(DONE_BELOW);
  await tap(START);
  expect(block()).toEqual([...ringed(13), 'Temps passé avant : 12 min.']);
  gone(STOP);
  // Même libellé à l'œil ; à l'oreille, le second commence par lui et nomme la tâche.
  expect(screen.getAllByText(DONE)).toHaveLength(2);
  expect(within(button(DONE_BELOW)).getByText(DONE)).toBeOnTheScreen();
  for (const name of [PAUSE, DONE, DONE_BELOW])
    expect(button(name).props.accessibilityState).toEqual({ disabled: false });
  await act(async () => void (await store().update('Ranger', { title: 'Bureau' })));
  expect(button('C’est fait : Bureau')).toBeEnabled();
});

test('les deux « C’est fait » ont la même allure, pas celle de la pause', async () => {
  await show();
  await tap(START);
  const look = (name: string, label = DONE) => [
    button(name).props.style,
    within(button(name)).getByText(label).props.style,
  ];
  expect(look(DONE_BELOW)).toEqual(look(DONE));
  expect(look(DONE)).not.toEqual(look(PAUSE, PAUSE));
});

test.each(['durée effacée', 'horloge reculée'])(
  '%s : le bouton d’arrêt reprend son nom, le second « C’est fait » s’en va, le chrono s’arrête',
  async (how) => {
    await show(null);
    await tap(START);
    await plan(25);
    expect(block()).toEqual(ringed(25));
    await pass(3 * MINUTE);
    if (how === 'durée effacée') await plan(null);
    else jest.setSystemTime(Date.now() - 60 * MINUTE);
    await pass(10_000);
    expect(bar()).toBeNull();
    expect(block()[0]).toBe(STOP);
    gone(DONE_BELOW);
    await tap(STOP);
    expect((await inBase())[2]).toBeNull();
  },
);

test('une pause : une écriture, le temps exact gardé ; relancé, l’anneau reprend au même point', async () => {
  const first = await show();
  await run(12);
  const seen = watchTransactions();
  announce.mockClear();
  await tap(PAUSE);
  expect(seen).toEqual(['BEGIN', 'COMMIT']);
  expect(await inBase()).toEqual(['open', 12, null]);
  expect(bar()).toBeNull();
  expect(block()).toEqual([START, IDLE, spent(12), kept(12), DISCARD]);
  expect(announce.mock.calls).toEqual([[kept(12)]]);

  // Même chose si le téléphone a fermé l'app entre-temps.
  await pass(60 * MINUTE);
  await first.unmount();
  forget();
  await draw();
  expect(block()).toEqual([START, IDLE, spent(12)]);
  await run(3);
  expect(block().slice(0, 6)).toEqual(ringed(10));
  await tap(PAUSE);
  expect(await inBase()).toEqual(['open', 15, null]);
});

test.each([DONE, DONE_BELOW])(
  '« %s » pendant l’anneau : une transaction, le temps compté une fois, l’anneau parti',
  async (label) => {
    await show(25, 5);
    await run(7);
    const seen = watchTransactions();
    announce.mockClear();
    await tap(label);
    expect(seen).toEqual(['BEGIN', 'COMMIT']);
    expect(await inBase()).toEqual(['done', 12, null]);
    expect(bar()).toBeNull();
    for (const name of [PAUSE, DONE, DONE_BELOW]) gone(name);
    expect(screen.getByText(WAS_DONE)).toBeOnTheScreen();
    expect(block()).toEqual([spent(12), kept(7), DISCARD]);
    expect(announce.mock.calls.flat().sort()).toEqual([kept(7), WAS_DONE]);
  },
);

test.each([
  [PAUSE, DONE_BELOW, 'open'],
  [PAUSE, DONE, 'open'],
  [DONE_BELOW, PAUSE, 'done'],
  [DONE_BELOW, DONE, 'done'],
  [DONE, DONE_BELOW, 'done'],
  [DONE_BELOW, DONE_BELOW, 'done'],
  [DROP, DONE_BELOW, 'dropped'],
])(
  '« %s » et « %s » dans le même instant : une écriture, un seul temps',
  async (first, second, to) => {
    await show();
    await run(5);
    const seen = watchTransactions();
    await tapTogether(first, second);
    expect(seen).toEqual(['BEGIN', 'COMMIT']);
    expect(await inBase()).toEqual([to, 5, null]);
    expect(console.error).not.toHaveBeenCalled();
  },
);

test('double appui sur « Je lance le chrono » : ni pause ni « C’est fait » avant 500 ms', async () => {
  await show();
  await tap(START);
  await pass(SAME_TAP - 1);
  for (const name of [PAUSE, DONE_BELOW]) await tapNow(name);
  expect(await inBase()).toEqual(['open', null, 'Ranger']);
  await pass(1);
  await tapNow(DONE_BELOW);
  expect((await inBase())[0]).toBe('done');
});

test('l’anneau arrive pendant que le chrono tourne : le second « C’est fait » attend, l’arrêt répond', async () => {
  await show(null);
  await tap(START);
  await pass(SAME_TAP);
  await plan(25);
  await pass(SAME_TAP - 1);
  await tapNow(DONE_BELOW);
  expect((await inBase())[0]).toBe('open');
  await tapNow(PAUSE);
  expect((await inBase())[2]).toBeNull();
});

test.each([DONE_BELOW, DONE, PAUSE])(
  '« %s » réussi : ce qui remonte sous le doigt attend 500 ms, puis répond',
  async (label) => {
    await show();
    await run(5);
    await tap(label);
    const wanted = [label === PAUSE ? 'open' : 'done', 5, null];
    await pass(SAME_TAP - 1);
    for (const name of [DISCARD, PLAN, RENAME, REMOVE, label === PAUSE ? START : BACK]) {
      await tapNow(name);
      expect(button(name)).toBeOnTheScreen();
    }
    expect(await inBase()).toEqual(wanted);
    await pass(1);
    await tapNow(DISCARD);
    expect((await inBase())[1]).toBeNull();
  },
);

test('une étape refusée pousse le second « C’est fait » : il attend 500 ms', async () => {
  await show();
  await run(5);
  await pass(SAME_TAP);
  await refuse('steps');
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Jeter' }));
  await accept();
  await pass(SAME_TAP - 1);
  await tapNow(DONE_BELOW);
  expect((await inBase())[0]).toBe('open');
  await pass(1);
  await tapNow(DONE_BELOW);
  expect((await inBase())[0]).toBe('done');
});

test('ce qui change sous le second « C’est fait » ne le retient pas', async () => {
  await show();
  await run(5);
  await tap(PAUSE);
  await run(5);
  // « Arrêt précédent » s'en va : plus bas.
  await tap(DISCARD);
  await refuse();
  await tap(PAUSE);
  expect(block().at(-1)).toBe(NOT_STOPPED);
  await accept();
  await tapNow(DONE_BELOW);
  expect((await inBase())[0]).toBe('done');
});

test.each([DONE_BELOW, DONE, DROP])(
  '« %s » refusé : dit en haut et sous l’anneau, annoncé une fois, et il se réessaie',
  async (label) => {
    await show();
    await run(5);
    await refuse();
    announce.mockClear();
    await tap(label);
    expect(await inBase()).toEqual(['open', null, 'Ranger']);
    // Chaque texte est suivi, invisible, de celui qui peut le remplacer.
    expect(top().slice(-2)).toEqual([SAME, MOVED]);
    expect(block()).toEqual([...ringed(20), SAME, MOVED]);
    expect(announce.mock.calls).toEqual([[SAME]]);
    // L'anneau repart.
    await pass(MINUTE);
    expect(block()[1]).toBe('19 min');
    expect(said(SAME)).toBe(1);
    await accept();
    await tap(label);
    expect(await inBase()).toEqual([label === DROP ? 'dropped' : 'done', expect.any(Number), null]);
    expect((await inBase())[1]).toBeCloseTo(6, 1);
    expect(screen.queryByText(SAME)).toBeNull();
  },
);

test.each([DONE_BELOW, PAUSE])(
  '« %s » refusé, second appui aussitôt : il n’écrit rien, le suivant réessaie',
  async (label) => {
    await show();
    await run(5);
    await refuse();
    await tap(label);
    const seen = watchTransactions();
    await pass(SAME_TAP - 1);
    await tapNow(label);
    expect(seen).toEqual([]);
    await pass(1);
    await tapNow(label);
    expect(seen).toEqual(['BEGIN', 'ROLLBACK']);
  },
);

test('« C’est fait » refusé, puis la tâche change : les deux textes changent ensemble, sans changer de hauteur', async () => {
  await show();
  await run(5);
  await refuse();
  await tap(DONE_BELOW);
  await accept();
  announce.mockClear();
  await act(async () => void (await store().update('Ranger', { notes: 'x' })));
  expect(top().slice(-2)).toEqual([MOVED, SAME]);
  expect(block()).toEqual([...ringed(20), MOVED, SAME]);
  // Le second de chaque paire, caché au lecteur d'écran, ne fait que garder la place.
  expect(screen.getAllByText(MOVED)).toHaveLength(2);
  expect(screen.queryByText(SAME)).toBeNull();
  expect(announce.mock.calls).toEqual([[MOVED]]);
  // L'anneau parti, le texte répété part avec lui ; celui du haut reste.
  await tap(PAUSE);
  expect(screen.getAllByText(MOVED)).toHaveLength(1);
  expect(top()).toContain(MOVED);
});

test.each([DONE_BELOW, DONE, PAUSE])(
  '« %s » muet : tout est inactif, l’anneau figé, la lenteur dite près de lui et annoncée une fois',
  async (label) => {
    await show();
    await run(5);
    const answer = silence();
    announce.mockClear();
    await tap(label);
    for (const name of [PAUSE, DONE, DONE_BELOW, DROP]) {
      expect(button(name)).toBeDisabled();
      expect(button(name).props.accessibilityState).toEqual({ disabled: true });
    }
    await pass(999);
    expect(screen.queryByText(SLOW)).toBeNull();
    await pass(1);
    await pass(3 * MINUTE);
    expect(block()).toEqual([...ringed(20), SLOW]);
    expect(top().includes(SLOW)).toBe(label !== PAUSE);
    expect(announce.mock.calls).toEqual([[SLOW]]);
    mockOpen.mockClear();
    for (const name of [PAUSE, DONE, DONE_BELOW]) await tap(name);
    expect(mockOpen).not.toHaveBeenCalled();
    await answer();
    expect(await inBase()).toEqual([label === PAUSE ? 'open' : 'done', 5, null]);
    expect(screen.queryByText(SLOW)).toBeNull();
    expect(bar()).toBeNull();
  },
);

test.each([DONE_BELOW, PAUSE])(
  '« %s » muet, écran quitté, puis refusé : dit au retour, annoncé une fois, effacé au départ',
  async (label) => {
    const { open } = await show();
    await run(5);
    await refuse();
    const answer = silence('BEGIN');
    await tap(label);
    await pass(2000);
    await tapNow('Revenir');
    await answer();
    announce.mockClear();
    await open('Ranger');
    const text = label === PAUSE ? NOT_STOPPED : SAME;
    expect(block().slice(0, 7)).toEqual([...ringed(20), text]);
    expect(top().includes(text)).toBe(label !== PAUSE);
    expect(said(text)).toBe(1);
    expect(await inBase()).toEqual(['open', null, 'Ranger']);
    await tapNow('Revenir');
    await open('Ranger');
    expect(screen.queryByText(text)).toBeNull();
  },
);

test('« C’est fait » sous l’anneau, écran quitté pendant l’écriture : elle va au bout', async () => {
  const { open } = await show();
  await run(5);
  const answer = silence();
  await tap(DONE_BELOW);
  await tapNow('Revenir');
  await pass(MINUTE);
  await answer();
  expect(await inBase()).toEqual(['done', 5, null]);
  await open('Ranger');
  expect(screen.getByText(WAS_DONE)).toBeOnTheScreen();
  expect(bar()).toBeNull();
});

test('pause refusée : dite une fois, près de l’anneau ; réessayée, elle compte jusqu’au nouvel appui', async () => {
  await show();
  await run(5);
  await refuse();
  announce.mockClear();
  await tap(PAUSE);
  expect(block()).toEqual([...ringed(20), NOT_STOPPED]);
  expect(top()).not.toContain(NOT_STOPPED);
  expect(announce.mock.calls).toEqual([[NOT_STOPPED]]);
  for (const name of [PAUSE, DONE, DONE_BELOW]) expect(button(name)).toBeEnabled();
  await accept();
  await pass(2 * MINUTE - SAME_TAP);
  expect(block()[1]).toBe('18 min');
  await tap(PAUSE);
  expect(await inBase()).toEqual(['open', 7, null]);
  expect(block()).toEqual([START, IDLE, spent(7), kept(7), DISCARD]);
});

test.each(['aboutie', 'refusée'])(
  'tâche disparue, second « C’est fait », relecture %s : écran neutre',
  async (reading) => {
    await show();
    await run(5);
    await db.exec("DELETE FROM tasks WHERE id = 'Ranger'");
    mockOpen.mockImplementationOnce(async () => db);
    if (reading === 'refusée') mockOpen.mockRejectedValueOnce(new Error('disque'));
    await tap(DONE_BELOW);
    expect(screen.getByText(GONE)).toBeOnTheScreen();
    for (const name of [PAUSE, DONE, DONE_BELOW]) gone(name);
    expect(bar()).toBeNull();
  },
);

/** docs/copy-tone.md : mots interdits, 15 mots au plus par phrase, ni emoji ni injonction. */
test('chaque texte nouveau respecte le ton de docs/copy-tone.md', () => {
  for (const text of [PAUSE, DONE_BELOW]) {
    expect(text).not.toMatch(
      /échec|échou|rat[ée]|retard|oubli|bris[ée]|devrai|il fa(ut|llait)|erreur|dois|réessa|!/i,
    );
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(text.split(/\s+/).length).toBeLessThan(16);
  }
});
