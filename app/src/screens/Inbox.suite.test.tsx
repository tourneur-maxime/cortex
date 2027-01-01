import { NavigationContainer } from '@react-navigation/native';
import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';

import { useDraft } from '../lib/capture';
import { useCaptures } from '../stores/useCaptures';
import { Inbox } from './Inbox';

/** Ce que la base répond à l'écriture en cours. */
const mockRun = jest.fn<Promise<unknown>, []>();
jest.mock('../db/open', () => ({ storage: { run: () => mockRun() } }));

const MORE = 'La suite est encore dans le champ.';

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'performance'] });
  useDraft.setState(useDraft.getInitialState(), true);
  useCaptures.setState({ ...useCaptures.getInitialState(), loaded: true });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// PLAN.md, restes de B2a : « C'est capturé ✓ » semblait parler aussi du texte encore dans le champ.
test.each([
  ['un autre texte', 'du lait', true],
  ['rien de visible', ' \n', false],
])(
  'tapé pendant l’écriture, %s : la confirmation dit ce qui n’est pas enregistré',
  async (...row) => {
    const [, typed, more] = row;
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
    const answer = Promise.withResolvers<unknown>();
    mockRun.mockReturnValue(answer.promise);
    await render(
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <NavigationContainer>
          <Inbox />
        </NavigationContainer>
      </SafeAreaProvider>,
    );
    const { write, save } = useDraft.getState();
    await act(async () => {
      write('du pain');
      void save();
      write(typed);
    });
    expect(screen.queryByText(MORE)).toBeNull();
    await act(async () => answer.resolve([]));
    expect(screen.getByText('C’est capturé ✓')).toBeOnTheScreen();
    expect(screen.queryByText(MORE) !== null).toBe(more);
    expect(announce.mock.calls).toEqual(
      more ? [['C’est capturé ✓'], [MORE]] : [['C’est capturé ✓']],
    );
    await act(async () => write('du lait et des œufs'));
    expect(screen.queryByText(MORE)).toBeNull();
  },
);
