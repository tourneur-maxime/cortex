import { pairs } from '@cortex/design-tokens';
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { Demo } from './Demo';

test('les cases de la démo répondent au toucher', async () => {
  await render(<Demo />);

  const box = screen.getByRole('checkbox', { name: 'Ouvrir le carnet' });
  expect(box).not.toBeChecked();
  await fireEvent.press(box);
  expect(box).toBeChecked();
});

test('la pilule de la démo bascule à chaque toucher : fond et état annoncé', async () => {
  await render(<Demo />);

  const pill = screen.getByRole('button', { name: 'Pilule à toucher' });
  const expectSelected = (selected: boolean) => {
    expect(pill.props.accessibilityState).toEqual({ selected });
    expect(screen.getByText('Pilule à toucher').parent).toHaveStyle({
      backgroundColor: (selected ? pairs.filled : pairs.control).background,
    });
  };
  expectSelected(false);
  for (const selected of [true, false]) {
    await fireEvent.press(pill);
    expectSelected(selected);
  }
});

test('l’anneau de la démo montre une valeur fixe, et son libellé dit le texte central', async () => {
  await render(<Demo />);

  const bar = screen.getByRole('progressbar', { name: 'Minuteur d’exemple, 12 minutes restantes' });
  expect(bar).toHaveAccessibilityValue({ min: 0, max: 100, now: 40 });
  expect(within(bar).getByText('12:00')).toBeOnTheScreen();
  expect(within(bar).getByText('restantes')).toBeOnTheScreen();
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

test('le champ de la démo garde ce qu’on y tape, celui au repos ne répond pas', async () => {
  await render(<Demo />);

  await fireEvent.changeText(screen.getByLabelText('Un champ à remplir'), 'du pain');
  expect(screen.getByLabelText('Un champ à remplir')).toHaveDisplayValue('du pain');
  expect(screen.getByLabelText('Un champ au repos').props.editable).toBe(false);
});
