import { createNavigationContainerRef } from '@react-navigation/native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { BackHandler, Linking, Platform, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { taskRow } from '../db/testing/tasks';
import { useCaptures } from '../stores/useCaptures';
import { useTasks } from '../stores/useTasks';
import { Navigation } from './Navigation';
import type { StackParams, TabParams } from './routes';

// Les tâches et les captures sont déjà lues : la navigation seule est à l'essai, la base n'est pas ouverte.
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));

const OPEN_TASK = 'Je m’y mets →';
/** Le titre de l'écran Aujourd'hui est la date ; les autres portent le nom de leur onglet. */
const heading = (tab: string) => (tab === 'Aujourd’hui' ? 'Mardi 5 janvier' : tab);
const TABS = ['Aujourd’hui', 'Inbox', 'Réglages'];
const ROUTES: [keyof TabParams, string][] = [
  ['Aujourdhui', 'Aujourd’hui'],
  ['Inbox', 'Inbox'],
  ['Reglages', 'Réglages'],
];
const metrics = {
  frame: { x: 0, y: 0, width: 640, height: 320 },
  insets: { top: 41, bottom: 22, left: 13, right: 7 },
};

let pressBack: () => boolean | null | undefined;

beforeEach(() => {
  jest.useFakeTimers({
    now: new Date(2027, 0, 5, 9),
    doNotFake: ['nextTick', 'setImmediate', 'performance'],
  });
  useTasks.setState({ ...useTasks.getInitialState(), tasks: [taskRow('exemple')], loaded: true });
  useCaptures.setState({ ...useCaptures.getInitialState(), loaded: true });
  // Le bouton d'Android : React Navigation s'y abonne, le test appelle ce qu'il a abonné.
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    pressBack = () => handler({} as never);
    return { remove: () => {} };
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function start() {
  const ref = createNavigationContainerRef<StackParams>();
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <Navigation ref={ref} />
    </SafeAreaProvider>,
  );
  return ref;
}

// Jest rend l'app comme sur iOS : un onglet y a le rôle « button » (un test dédié couvre Android).
const tab = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => fireEvent.press(tab(name));

/** La barre n'est pas un élément focalisable : le lecteur d'écran s'arrête sur ses onglets. */
const bar = () => tab('Inbox').parent!;
const tabs = () => within(bar()).getAllByRole('button');

/** Le titre du seul écran visible, et l'onglet annoncé comme sélectionné. */
function expectTab(name: string) {
  expect(screen.getByRole('header', { name: heading(name) })).toBeOnTheScreen();
  expect(tabs().map((one) => one.props.accessibilityState)).toEqual(
    TABS.map((one) => ({ selected: one === name })),
  );
}

/** Le cadre de l'écran visible, qui porte les zones sûres. */
function page() {
  let node = screen.getAllByRole('header')[0]!.parent;
  while (node && !('paddingTop' in (StyleSheet.flatten(node.props.style) ?? {})))
    node = node.parent;
  return node;
}

const ofType = (type: string) => screen.root!.queryAll((node) => node.type === type);

/** Sans titre donné : une tâche absente, donc l'écran neutre. */
function expectDetail(title = 'Une tâche') {
  expect(screen.getByRole('header')).toHaveTextContent(title);
  for (const name of TABS) expect(screen.queryByRole('button', { name })).toBeNull();
}

test('trois onglets dans l’ordre, le premier ouvert', async () => {
  await start();

  expect(bar().props.accessibilityRole).toBe('tablist');
  expect(tabs()).toHaveLength(3);
  TABS.forEach((name, i) => expect(tabs()[i]).toHaveAccessibleName(name));
  expectTab('Aujourd’hui');
});

test('un lien venu d’ailleurs ne mène à aucun écran, au départ comme app ouverte', async () => {
  // React Navigation s'abonne même sans `linking` : la preuve est que le lien reste sans effet.
  const listen = jest.spyOn(Linking, 'addEventListener');
  const initial = jest.spyOn(Linking, 'getInitialURL').mockResolvedValue('cortex://Inbox');
  await start();
  expectTab('Aujourd’hui');

  await act(async () => listen.mock.calls.forEach(([, open]) => open({ url: 'cortex://Inbox' })));
  expectTab('Aujourd’hui');
  expect(initial).not.toHaveBeenCalled();
});

test('chaque onglet ouvre son écran et s’annonce sélectionné', async () => {
  await start();
  for (const name of ['Inbox', 'Réglages', 'Aujourd’hui']) {
    await press(name);
    expectTab(name);
  }
});

test('la barre d’onglets reste hors des zones du système, le haut revient à la page', async () => {
  await start();
  expect(bar()).toHaveStyle({ paddingBottom: 22, paddingLeft: 13, paddingRight: 7 });
  expect(bar()).not.toHaveStyle({ paddingTop: 41 });
});

test('le bas de l’écran est évité une fois : par la barre sous un onglet, par le détail sinon', async () => {
  const ref = await start();
  for (const name of TABS) {
    await press(name);
    expect(page()).toHaveStyle({ paddingTop: 41, paddingBottom: 0 });
  }
  await act(async () => ref.navigate('TaskDetail', { taskId: 'a' }));
  expect(page()).toHaveStyle({ paddingTop: 41, paddingBottom: 22 });
});

test.each([
  ['ios', 'button'],
  ['android', 'tab'],
] as const)('%s : un onglet a le rôle %s, et dit s’il est sélectionné', async (os, role) => {
  jest.replaceProperty(Platform, 'OS', os);
  await start();
  await fireEvent.press(screen.getByRole(role, { name: 'Inbox' }));

  const all = TABS.map((name) => screen.getByRole(role, { name }));
  expect(all.map((one) => one.props.accessibilityState)).toEqual(
    TABS.map((name) => ({ selected: name === 'Inbox' })),
  );
});

test('gros caractères : la barre autorise deux lignes, les libellés suivent le réglage', async () => {
  // Jest ne met rien en page : ceci fixe les réglages, pas le rendu.
  await start();
  expect(bar()).toHaveStyle({ flexWrap: 'wrap' });
  for (const name of TABS) {
    const { allowFontScaling, maxFontSizeMultiplier, numberOfLines } = within(tab(name)).getByText(
      name,
    ).props;
    expect(allowFontScaling).not.toBe(false);
    expect([maxFontSizeMultiplier, numberOfLines]).toEqual([undefined, undefined]);
  }
});

test('aucun en-tête natif en plus du titre, et le geste de retour reste actif', async () => {
  const ref = await start();
  await act(async () => ref.navigate('TaskDetail', { taskId: 'a' }));

  const headers = ofType('RNSScreenStackHeaderConfig');
  expect(headers).toHaveLength(2);
  for (const { props } of headers) expect(props.hidden).toBe(true);
  // Le réglage donné au natif ; le geste lui-même s'essaie sur un téléphone.
  for (const { props } of ofType('RNSScreen')) expect(props.gestureEnabled).not.toBe(false);
});

test('« Je m’y mets » ouvre le détail, sans barre d’onglets, avec son identifiant', async () => {
  const ref = await start();
  await fireEvent.press(screen.getByRole('button', { name: OPEN_TASK }));

  expectDetail('exemple');
  expect(ref.getCurrentRoute()).toMatchObject({
    name: 'TaskDetail',
    params: { taskId: 'exemple' },
  });
});

describe.each(ROUTES)('depuis %s', (_route, name) => {
  test.each(['bouton Revenir', 'retour matériel', 'geste du système'])(
    'détail puis %s : même onglet',
    async (way) => {
      const ref = await start();
      if (name !== 'Aujourd’hui') await press(name);
      await act(async () => ref.navigate('TaskDetail', { taskId: 'a' }));
      expectDetail();

      if (way === 'bouton Revenir')
        await fireEvent.press(screen.getByRole('button', { name: 'Revenir' }));
      else if (way === 'retour matériel') await act(async () => expect(pressBack()).toBe(true));
      else {
        // Le natif a déjà fermé l'écran et prévient React Navigation.
        const top = screen.getByRole('header').parent;
        let node = top;
        while (node && node.type !== 'RNSScreen') node = node.parent;
        await fireEvent(node!, 'dismissed', { nativeEvent: { dismissCount: 1 } });
      }
      expectTab(name);
    },
  );
});

/** Deux touchers avant que React ait changé d'écran : le second part de l'écran déjà quitté. */
async function tapTwice(name: string) {
  let button = screen.getByText(name).parent;
  while (button && !button.props.onClick) button = button.parent;
  const { onClick } = button!.props;
  await act(async () => {
    onClick({ stopPropagation: () => {}, nativeEvent: {} });
    onClick({ stopPropagation: () => {}, nativeEvent: {} });
  });
}

test('deux touchers rapides sur Revenir ne changent pas d’onglet', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  const ref = await start();
  await press('Inbox');
  await act(async () => ref.navigate('TaskDetail', { taskId: 'a' }));

  await tapTwice('Revenir');
  expectTab('Inbox');
  expect(log).not.toHaveBeenCalled();
});

test('deux touchers rapides sur « Je m’y mets » n’empilent pas deux détails', async () => {
  await start();
  await tapTwice(OPEN_TASK);
  expectDetail('exemple');
  await fireEvent.press(screen.getByRole('button', { name: 'Revenir' }));
  expectTab('Aujourd’hui');
});

test.each(['Inbox', 'Réglages'])(
  'retour matériel sur %s : Aujourd’hui, puis la sortie est laissée à Android',
  async (name) => {
    await start();
    await press('Inbox');
    await press(name);

    await act(async () => expect(pressBack()).toBe(true));
    expectTab('Aujourd’hui');
    expect(pressBack()).toBe(false);
  },
);
