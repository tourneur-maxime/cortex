import { touchTarget } from '@cortex/design-tokens';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { Case } from './Case';

test.each([
  [false, true],
  [true, false],
])('cochée = %s : état annoncé, le toucher demande %s', async (checked, next) => {
  const onChange = jest.fn();
  await render(<Case label="Ouvrir le carnet" checked={checked} onChange={onChange} />);

  const box = screen.getByRole('checkbox', { name: 'Ouvrir le carnet' });
  if (checked) expect(box).toBeChecked();
  else expect(box).not.toBeChecked();
  expect(screen.queryAllByText('✓')).toHaveLength(checked ? 1 : 0);

  await fireEvent.press(box);
  expect(onChange.mock.calls).toEqual([[next]]);
});

test('toute la rangée est une cible tactile suffisante', async () => {
  await render(<Case label="Ouvrir le carnet" checked={false} onChange={() => {}} />);

  expect(screen.getByRole('checkbox')).toHaveStyle(touchTarget);
});
