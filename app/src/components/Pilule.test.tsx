import { pairs, touchTarget } from '@cortex/design-tokens';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Pilule } from './Pilule';

test('sans onPress : une étiquette, pas un bouton', async () => {
  await render(<Pilule label="5 min" />);

  expect(screen.getByText('5 min')).toHaveStyle({ color: pairs.control.text });
  expect(screen.queryByRole('button')).toBeNull();
});

test('filled : fond encre, texte blanc', async () => {
  await render(<Pilule label="Maintenant" filled />);

  const label = screen.getByText('Maintenant');
  expect(label).toHaveStyle({ color: pairs.filled.text });
  expect(label.parent).toHaveStyle({ backgroundColor: pairs.filled.background });
});

test('avec onPress : un bouton nommé, à la cible tactile suffisante', async () => {
  const onPress = jest.fn();
  await render(<Pilule label="Idée" onPress={onPress} />);

  const button = screen.getByRole('button', { name: 'Idée' });
  expect(button).toHaveStyle(touchTarget);
  await fireEvent.press(button);
  expect(onPress).toHaveBeenCalledTimes(1);
});

test.each([
  [false, pairs.control, pairs.controlPressed],
  [true, pairs.filled, pairs.filledPressed],
])('bouton, filled = %s : au repos puis pressé', async (filled, rest, pressed) => {
  await render(<Pilule label="Idée" filled={filled} onPress={() => {}} />);
  const label = screen.getByText('Idée');
  expect(label.parent).toHaveStyle({ backgroundColor: rest.background });

  await fireEvent(screen.getByRole('button'), 'responderGrant', {
    persist: () => {},
    nativeEvent: { pageX: 0, pageY: 0 },
  });
  expect(label.parent).toHaveStyle({ backgroundColor: pressed.background });
  expect(label).toHaveStyle({ color: pressed.text });
});

test.each([
  [true, pairs.filled],
  [false, pairs.control],
])('bascule, selected = %s : état annoncé et fond assorti', async (selected, { background }) => {
  await render(<Pilule label="Idée" selected={selected} onPress={() => {}} />);

  expect(screen.getByRole('button').props.accessibilityState).toEqual({ selected });
  expect(screen.getByText('Idée').parent).toHaveStyle({ backgroundColor: background });
});

test('bouton sans selected : aucun état annoncé, même rempli', async () => {
  await render(<Pilule label="Idée" filled onPress={() => {}} />);

  expect(screen.getByRole('button').props.accessibilityState?.selected).toBeUndefined();
});

test.each([{ filled: true }, { selected: true }])(
  'étiquette %j : aucun état annoncé',
  async (props) => {
    await render(<Pilule label="Maintenant" {...props} />);

    // Tout l'arbre rendu, nœud du texte compris.
    const tree = JSON.stringify(screen.toJSON());
    expect(tree).toContain('Maintenant');
    expect(tree).not.toMatch(/accessibilityState|aria-selected/);
  },
);

test('visuel centré dans sa cible, sans imposer l’alignement à la rangée qui la contient', async () => {
  await render(<Pilule label="Idée" onPress={() => {}} />);

  const button = screen.getByRole('button');
  expect(button).toHaveStyle({ alignItems: 'center', justifyContent: 'center' });
  for (const node of [screen.getByText('Idée').parent, button, button.parent])
    expect(StyleSheet.flatten(node?.props.style)).not.toHaveProperty('alignSelf');
});
