import { fireEvent, render, screen } from '@testing-library/react-native';

import { Demo } from './Demo';

test('les cases de la démo répondent au toucher', async () => {
  await render(<Demo />);

  const box = screen.getByRole('checkbox', { name: 'Ouvrir le carnet' });
  expect(box).not.toBeChecked();
  await fireEvent.press(box);
  expect(box).toBeChecked();
});

test('la jauge de la démo démarre vide, puis suit le dernier toucher', async () => {
  await render(<Demo />);

  const checked = () => screen.queryAllByRole('radio', { checked: true });
  expect(screen.getAllByRole('radio')).toHaveLength(5);
  expect(checked()).toHaveLength(0);
  for (const name of ['Niveau 2 sur 5', 'Niveau 4 sur 5']) {
    await fireEvent.press(screen.getByRole('radio', { name }));
    expect(checked()).toEqual([screen.getByRole('radio', { name })]);
  }
});
