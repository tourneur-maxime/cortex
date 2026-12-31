import { render, screen } from '@testing-library/react-native';

import App from './App';
import { openDatabase } from './src/db/open';

jest.mock('./src/db/open', () => ({ openDatabase: jest.fn(async () => ({})) }));

const dev = globalThis as unknown as { __DEV__: boolean };

afterEach(() => {
  dev.__DEV__ = true;
  jest.clearAllMocks();
});

test.each([
  [true, 4],
  [false, 0],
])('__DEV__ = %s : accueil, base ouverte une fois, %i titres de démo', async (flag, headings) => {
  dev.__DEV__ = flag;
  await render(<App />);

  expect(screen.getByText('Bienvenue dans Cortex.')).toBeOnTheScreen();
  expect(screen.queryAllByRole('header')).toHaveLength(headings);
  expect(openDatabase).toHaveBeenCalledTimes(1);
});
