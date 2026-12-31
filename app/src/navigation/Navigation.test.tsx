import { createNavigationContainerRef } from '@react-navigation/native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { BackHandler, Linking, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Navigation } from './Navigation';
import type { StackParams, TabParams } from './routes';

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
  // Le bouton d'Android : React Navigation s'y abonne, le test appelle ce qu'il a abonné.
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    pressBack = () => handler({} as never);
    return { remove: () => {} };
  });
});

afterEach(() => jest.restoreAllMocks());

async function start() {
  const ref = createNavigationContainerRef<StackParams>();
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <Navigation ref={ref} />
    </SafeAreaProvider>,
  );
  return ref;
}

const press = (name: string) => fireEvent.press(screen.getByRole('tab', { name }));

/** La barre n'est pas un élément focalisable : le lecteur d'écran s'arrête sur ses onglets. */
const bar = () => screen.getByRole('tab', { name: 'Inbox' }).parent!;

/** Le titre du seul écran visible, et l'onglet annoncé comme sélectionné. */
function expectTab(name: string) {
  expect(screen.getByRole('header', { name })).toBeOnTheScreen();
  expect(screen.getAllByRole('tab').map((tab) => tab.props.accessibilityState)).toEqual(
    TABS.map((tab) => ({ selected: tab === name })),
  );
}

function expectDetail() {
  expect(screen.getByRole('header')).toHaveTextContent('Une tâche');
  expect(screen.queryAllByRole('tab')).toHaveLength(0);
}

test('trois onglets dans l’ordre, le premier ouvert', async () => {
  await start();

  expect(bar().props.accessibilityRole).toBe('tablist');
  expect(within(bar()).getAllByRole('tab')).toHaveLength(3);
  TABS.forEach((name, i) => expect(screen.getAllByRole('tab')[i]).toHaveAccessibleName(name));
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

test('sans barre dessous, le détail évite lui-même la barre système du bas', async () => {
  const ref = await start();
  const page = () => {
    let node = screen.getByRole('header').parent;
    while (node && !('paddingTop' in (StyleSheet.flatten(node.props.style) ?? {})))
      node = node.parent;
    return node;
  };
  expect(page()).toHaveStyle({ paddingTop: 41, paddingBottom: 0 });
  await act(async () => ref.navigate('TaskDetail', { taskId: 'a' }));
  expect(page()).toHaveStyle({ paddingTop: 41, paddingBottom: 22 });
});

test('le bouton d’exemple ouvre le détail, sans barre d’onglets, avec son identifiant', async () => {
  const ref = await start();
  await fireEvent.press(screen.getByRole('button', { name: 'Ouvrir une tâche d’exemple' }));

  expectDetail();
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

test('deux touchers rapides sur Revenir ne changent pas d’onglet', async () => {
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  const ref = await start();
  await press('Inbox');
  await act(async () => ref.navigate('TaskDetail', { taskId: 'a' }));

  // Le second toucher part avant que React ait retiré l'écran.
  let button = screen.getByText('Revenir').parent;
  while (button && !button.props.onClick) button = button.parent;
  const event = { stopPropagation: () => {}, nativeEvent: {} };
  await act(async () => {
    button!.props.onClick(event);
    button!.props.onClick(event);
  });
  expectTab('Inbox');
  expect(log).not.toHaveBeenCalled();
});

test('deux touchers rapides sur l’exemple n’empilent pas deux détails', async () => {
  const ref = await start();
  await act(async () => {
    ref.navigate('TaskDetail', { taskId: 'a' });
    ref.navigate('TaskDetail', { taskId: 'a' });
  });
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
