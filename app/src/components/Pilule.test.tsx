import { pairs, touchTarget } from '@cortex/design-tokens';
import { fireEvent, render, screen } from '@testing-library/react-native';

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
