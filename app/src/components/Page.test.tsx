import { render, screen } from '@testing-library/react-native';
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
