import { fireEvent, render, screen } from '@testing-library/react-native';
import { get } from 'node:http';
import { Socket } from 'node:net';
import { StatusBar, useColorScheme } from 'react-native';

import App from './App';
import { takeNetworkAttempts } from './jest.network';
import { openDatabase } from './src/db/open';
import { openMigrated } from './src/db/testing/appDatabase';
import type { NodeDatabase } from './src/db/testing/nodeDatabase';
import { useCaptures } from './src/stores/useCaptures';
import { useSettings } from './src/stores/useSettings';
import { useTasks } from './src/stores/useTasks';

// La vraie file, sur une base neuve par test. App.restart.test.tsx prend aussi la vraie ouverture.
let mockDb: NodeDatabase;
jest.mock('./src/db/open', () => {
  const openDatabase = jest.fn(async () => mockDb);
  const { createStorage } = jest.requireActual('./src/db/storage');
  return { openDatabase, storage: createStorage(() => openDatabase()) };
});

const dev = globalThis as unknown as { __DEV__: boolean };
const ACCUEIL = 'Rien ne t’attend ici pour l’instant. Tu peux refermer l’app tranquillement.';

beforeEach(async () => {
  // La limite de lecture de la position ne court pas : une machine lente ne change rien.
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  mockDb = await openMigrated();
  // L'accueil du premier lancement est déjà passé : ses tests sont dans Accueil.test.tsx.
  await mockDb.exec("INSERT INTO settings VALUES ('onboarding_done', 'true')");
  useSettings.setState(useSettings.getInitialState(), true);
  useTasks.setState(useTasks.getInitialState(), true);
  useCaptures.setState(useCaptures.getInitialState(), true);
});

afterEach(() => {
  jest.useRealTimers();
  mockDb.close();
  dev.__DEV__ = true;
  jest.clearAllMocks();
  jest.mocked(useColorScheme).mockReturnValue('light');
});

test.each([
  [true, 8],
  [false, 1],
])('__DEV__ = %s : accueil, Réglages a %i titres', async (flag, headings) => {
  dev.__DEV__ = flag;
  await render(<App />);

  expect(screen.getByText(ACCUEIL)).toBeOnTheScreen();
  expect(screen.getAllByRole('header')).toHaveLength(1);

  // La démo vit dans Réglages : sept titres de plus que celui de l'écran, en développement seulement.
  await fireEvent.press(screen.getByRole('button', { name: 'Réglages' }));
  expect(screen.getAllByRole('header')).toHaveLength(headings);
});

test('dans les tests, chaque sortie réseau échoue et reste notée (jest.network.ts)', async () => {
  await expect(fetch('http://localhost')).rejects.toThrow('Connexion coupée');
  expect(() => new Socket().connect(80)).toThrow('Connexion coupée');
  expect(() => get('http://localhost')).toThrow('Connexion coupée');
  expect(() => new XMLHttpRequest()).toThrow('Connexion coupée');
  // Relevé vidé ici, exprès : sans cela, ce test tomberait après coup.
  expect(takeNetworkAttempts()).toEqual([
    expect.stringMatching(/: fetch \(http:\/\/localhost\)$/),
    expect.stringMatching(/: net\.Socket\.connect$/),
    expect.stringMatching(/: net\.Socket\.connect$/),
    expect.stringMatching(/: XMLHttpRequest$/),
  ]);
});

test('téléphone en mode sombre : les icônes de la barre d’état restent sombres', async () => {
  // Le réglage de Jest pour React Native remplace déjà ce hook, qui répond « light ».
  jest.mocked(useColorScheme).mockReturnValue('dark');
  const push = jest.spyOn(StatusBar, 'pushStackEntry');

  await render(<App />);

  expect(push.mock.calls).toEqual([[expect.objectContaining({ barStyle: 'dark-content' })]]);
  push.mockRestore();
});

test('base refusée : l’accueil s’affiche, le refus est journalisé, aucun rejet non géré', async () => {
  const refusal = new Error('base plus récente');
  const unhandled = jest.fn();
  process.on('unhandledRejection', unhandled);
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  // Trois demandes : l'ouverture au démarrage, les réglages, puis les tâches.
  for (let i = 0; i < 3; i++) jest.mocked(openDatabase).mockRejectedValueOnce(refusal);

  await render(<App />);
  // Node signale un rejet non géré une fois les microtâches vidées, avant le setImmediate suivant.
  await new Promise((resolve) => setImmediate(resolve));

  expect(screen.getByText('Ta liste n’a pas pu s’afficher. Rien n’a été effacé.')).toBeTruthy();
  expect(log.mock.calls).toEqual([
    ['Ouverture de la base refusée', refusal],
    ['Réglages non lus', expect.objectContaining({ reason: 'unavailable', cause: refusal })],
    ['Tâches non lues', expect.objectContaining({ reason: 'unavailable', cause: refusal })],
  ]);
  expect(unhandled).not.toHaveBeenCalled();
  process.off('unhandledRejection', unhandled);
  log.mockRestore();

  // La base répond de nouveau : la personne n'a pas à relancer l'app.
  await fireEvent.press(screen.getByRole('button', { name: 'Réessayer' }));
  expect(screen.getByText(ACCUEIL)).toBeOnTheScreen();
});

test.each([
  ['Aujourdhui', ['tâches, réglages lus : true']],
  ['Inbox', ['captures, réglages lus : true']],
  ['Reglages', []],
])(
  'reprise sur %s : seul l’écran ouvert lit sa liste, et après les réglages',
  async (tab, reads) => {
    const value = JSON.stringify({ version: 1, tab, taskId: null });
    await mockDb.getAll('INSERT INTO settings VALUES (?, ?)', ['navigation', value]);
    const seen: string[] = [];
    const load = (list: string) => async () =>
      void seen.push(`${list}, réglages lus : ${useSettings.getState().loaded}`);
    useTasks.setState({ load: load('tâches') });
    useCaptures.setState({ load: load('captures') });
    await render(<App />);
    expect(seen).toEqual(reads);
  },
);
