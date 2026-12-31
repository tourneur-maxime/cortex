import { fireEvent, render, screen } from '@testing-library/react-native';

import App from './App';
import { openDatabase } from './src/db/open';

jest.mock('./src/db/open', () => ({ openDatabase: jest.fn(async () => ({})) }));

const dev = globalThis as unknown as { __DEV__: boolean };
const ACCUEIL = 'Ta journée s’affichera ici, une chose à la fois.';

afterEach(() => {
  dev.__DEV__ = true;
  jest.clearAllMocks();
});

test.each([
  [true, 7],
  [false, 1],
])(
  '__DEV__ = %s : accueil, base ouverte une fois, Réglages a %i titres',
  async (flag, headings) => {
    dev.__DEV__ = flag;
    await render(<App />);

    expect(screen.getByText(ACCUEIL)).toBeOnTheScreen();
    expect(screen.getAllByRole('header')).toHaveLength(1);

    // La démo vit dans Réglages : six titres de plus que celui de l'écran, en développement seulement.
    await fireEvent.press(screen.getByRole('button', { name: 'Réglages' }));
    expect(screen.getAllByRole('header')).toHaveLength(headings);
    expect(openDatabase).toHaveBeenCalledTimes(1);
  },
);

test('base refusée : l’accueil s’affiche, le refus est journalisé, aucun rejet non géré', async () => {
  const refusal = new Error('base plus récente');
  const unhandled = jest.fn();
  process.on('unhandledRejection', unhandled);
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.mocked(openDatabase).mockRejectedValueOnce(refusal);

  await render(<App />);
  // Node signale un rejet non géré une fois les microtâches vidées, avant le setImmediate suivant.
  await new Promise((resolve) => setImmediate(resolve));

  expect(screen.getByText(ACCUEIL)).toBeOnTheScreen();
  expect(log.mock.calls).toEqual([['Ouverture de la base refusée', refusal]]);
  expect(unhandled).not.toHaveBeenCalled();
  process.off('unhandledRejection', unhandled);
  log.mockRestore();
});
