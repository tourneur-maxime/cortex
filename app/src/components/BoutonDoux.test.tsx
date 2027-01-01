import { pairs, touchTarget } from '@cortex/design-tokens';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { BoutonDoux } from './BoutonDoux';

test('un toucher appelle onPress, la hauteur suffit au doigt', async () => {
  const onPress = jest.fn();
  await render(<BoutonDoux label="Encore 15 min" onPress={onPress} />);

  const button = screen.getByRole('button', { name: 'Encore 15 min' });
  expect(button).toBeEnabled();
  expect(button).toHaveStyle(touchTarget);
  await fireEvent.press(button);
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('un nom propre pour le lecteur d’écran, le texte affiché ne change pas', async () => {
  await render(
    <BoutonDoux label="Reprendre" accessibilityLabel="Reprendre : a" onPress={() => {}} />,
  );
  const button = screen.getByRole('button', { name: 'Reprendre : a' });
  expect(button).toHaveTextContent('Reprendre', { exact: true });
});

test('désactivé : annoncé comme tel, onPress jamais appelé', async () => {
  const onPress = jest.fn();
  await render(<BoutonDoux label="Au repos" variant="primary" disabled onPress={onPress} />);

  const button = screen.getByRole('button', { name: 'Au repos' });
  expect(button).toBeDisabled();
  expect(button).toHaveStyle({ backgroundColor: pairs.disabled.background });
  expect(screen.getByText('Au repos')).toHaveStyle({ color: pairs.disabled.text });
  await fireEvent.press(button);
  expect(onPress).not.toHaveBeenCalled();
});

test.each([
  ['default', pairs.control, pairs.controlPressed],
  ['primary', pairs.filled, pairs.filledPressed],
  ['secondary', pairs.control, pairs.controlPressed],
] as const)('variante %s : au repos puis pressée', async (variant, rest, pressed) => {
  await render(<BoutonDoux label="On y va" variant={variant} onPress={() => {}} />);

  const button = screen.getByRole('button');
  expect(button).toHaveStyle({ backgroundColor: rest.background });
  expect(screen.getByText('On y va')).toHaveStyle({ color: rest.text });
  if (variant === 'secondary') expect(button).toHaveStyle({ borderStyle: 'dashed' });
  else expect(button).not.toHaveStyle({ borderStyle: 'dashed' });

  await fireEvent(button, 'responderGrant', {
    persist: () => {},
    nativeEvent: { pageX: 0, pageY: 0 },
  });
  expect(button).toHaveStyle({ backgroundColor: pressed.background });
});
