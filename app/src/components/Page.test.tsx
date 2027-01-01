import { act, render, screen } from '@testing-library/react-native';
import { Keyboard, Platform, StyleSheet } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { Page } from './Page';

const insets = { top: 41, bottom: 22, left: 13, right: 7 };

test.each([
  [true, 22],
  [false, 0],
])('zones sûres, plein écran = %s : le bas garde %i', async (fullScreen, paddingBottom) => {
  await render(
    <SafeAreaInsetsContext.Provider value={insets}>
      <Page title="Titre" text="Une phrase." fullScreen={fullScreen} />
    </SafeAreaInsetsContext.Provider>,
  );

  expect(screen.getByRole('header', { name: 'Titre' })).toBeOnTheScreen();
  expect(screen.getByText('Une phrase.')).toBeOnTheScreen();
  // Sur le cadre, pas dans le contenu qui défile : le texte ne passe jamais sous l'encoche.
  expect(screen.root).toHaveStyle({
    paddingTop: 41,
    paddingBottom,
    paddingLeft: 13,
    paddingRight: 7,
  });
});

afterEach(() => jest.restoreAllMocks());

const show = () =>
  render(
    <SafeAreaInsetsContext.Provider value={insets}>
      <Page title="Titre" text="Une phrase." />
    </SafeAreaInsetsContext.Provider>,
  );

/** L'élément du type donné, sous la page. */
const host = (type: string) => screen.root!.queryAll((node) => node.type === type)[0]!;

test('clavier ouvert : un appui sur un bouton compte du premier coup', async () => {
  await show();
  // Le réglage donné au natif ; l'effet s'essaie sur un téléphone.
  expect(host('RCTScrollView').props).toMatchObject({
    keyboardShouldPersistTaps: 'handled',
    automaticallyAdjustKeyboardInsets: true,
  });
});

test.each([
  ['android', 240],
  ['ios', 0],
] as const)('%s, clavier ouvert : le cadre se réduit de %i', async (os, paddingBottom) => {
  jest.replaceProperty(Platform, 'OS', os);
  const listeners: Record<string, (event: unknown) => void> = {};
  jest.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
    listeners[name] = listener as (event: unknown) => void;
    return { remove: () => {} } as never;
  });
  await show();
  const frame = screen.root!.children[0] as typeof screen.root;
  const shown = os === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
  await act(async () => {
    frame!.props.onLayout({
      persist: () => {},
      nativeEvent: { layout: { x: 0, y: 40, width: 320, height: 560 } },
    });
    listeners[shown]!({ endCoordinates: { screenY: 360, height: 280 } });
  });
  expect(StyleSheet.flatten(frame!.props.style)).toMatchObject({ flex: 1, paddingBottom });
});
