import { act, fireEvent, render, screen } from '@testing-library/react-native';

import App from './App';
import type { SqlValue } from './src/db/database';
import { openNodeDatabase } from './src/db/testing/nodeDatabase';
import { useDraft } from './src/lib/capture';
import { useCaptures } from './src/stores/useCaptures';
import { useSettings } from './src/stores/useSettings';
import { useTasks } from './src/stores/useTasks';

const mockOpenDatabaseAsync = jest.fn();
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: (name: string) => mockOpenDatabaseAsync(name),
}));

// La limite de lecture de la position ne court pas : une machine lente ne change rien.
beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
});

afterEach(() => jest.useRealTimers());

// L'app telle qu'elle est branchée : seul expo-sqlite est remplacé, par le moteur SQLite de Node.
// NavigationRestauree.test.tsx rouvre en plus la base à chaque lancement.
test('premier lancement : accueil passé, puis App garde l’onglet et la capture, et les retrouve', async () => {
  const db = openNodeDatabase();
  mockOpenDatabaseAsync.mockResolvedValue({
    execAsync: (sql: string) => db.exec(sql),
    getAllAsync: (sql: string, params: SqlValue[]) => db.getAll(sql, params),
    closeAsync: async () => db.close(),
  });

  const first = await render(<App />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Je passe cette question' }));
  // Un appui trop proche de la fin de l'accueil est ignoré.
  await act(async () => jest.advanceTimersByTime(500));
  await fireEvent.press(await screen.findByRole('button', { name: 'Inbox' }));
  await fireEvent.changeText(screen.getByLabelText('Ce que tu as en tête'), 'du pain');
  await fireEvent.press(screen.getByRole('button', { name: 'Je pose ça ici' }));
  await screen.findByText('du pain');
  await first.unmount();
  expect(await db.getAll('SELECT * FROM settings')).toEqual([
    { key: 'onboarding_answers', value: 'null' },
    { key: 'onboarding_done', value: 'true' },
    { key: 'navigation', value: '{"version":1,"tab":"Inbox","taskId":null}' },
  ]);

  useSettings.setState(useSettings.getInitialState(), true);
  useTasks.setState(useTasks.getInitialState(), true);
  useCaptures.setState(useCaptures.getInitialState(), true);
  useDraft.setState(useDraft.getInitialState(), true);
  await render(<App />);
  expect(await screen.findByRole('header', { name: 'Inbox' })).toBeOnTheScreen();
  expect(await screen.findByText('du pain')).toBeOnTheScreen();
  expect(mockOpenDatabaseAsync.mock.calls).toEqual([['cortex.db']]);
  db.close();
});
