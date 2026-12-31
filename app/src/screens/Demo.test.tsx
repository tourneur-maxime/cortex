import { fireEvent, render, screen } from '@testing-library/react-native';

import { Demo } from './Demo';

test('les cases de la démo répondent au toucher', async () => {
  await render(<Demo />);

  const box = screen.getByRole('checkbox', { name: 'Ouvrir le carnet' });
  expect(box).not.toBeChecked();
  await fireEvent.press(box);
  expect(box).toBeChecked();
});
