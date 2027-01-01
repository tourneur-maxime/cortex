import { borderWidth, pairs, touchTarget } from '@cortex/design-tokens';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { Carte } from './Carte';

test.each([
  [undefined, 'dashed', pairs.card.background],
  ['solid', 'solid', pairs.cardSolid.background],
  ['dotted', 'dotted', pairs.card.background],
] as const)('variante %s : bord %s, fond %s', async (variant, borderStyle, backgroundColor) => {
  await render(
    <Carte variant={variant}>
      <Text>Arroser la plante</Text>
    </Carte>,
  );

  const card = screen.getByText('Arroser la plante').parent;
  expect(card).toHaveStyle({ borderStyle, backgroundColor, borderWidth });
});

test('sans onPress, la carte n’est pas un bouton', async () => {
  await render(
    <Carte>
      <Text>Arroser la plante</Text>
    </Carte>,
  );
  expect(screen.queryByRole('button')).toBeNull();
});

test.each([false, true])('repli, ouvert = %s : bouton à 48 qui annonce son état', async (open) => {
  const onPress = jest.fn();
  await render(
    <Carte variant="dotted" onPress={onPress} expanded={open}>
      <Text>+ 2 choses cachées</Text>
    </Carte>,
  );

  const card = screen.getByRole('button', { name: '+ 2 choses cachées', expanded: open });
  expect(card).toHaveStyle({ ...touchTarget, borderStyle: 'dotted', borderWidth });
  expect(card).toHaveStyle({ backgroundColor: pairs.card.background });
  await fireEvent.press(card);
  expect(onPress).toHaveBeenCalledTimes(1);

  await fireEvent(card, 'responderGrant', {
    persist: () => {},
    nativeEvent: { pageX: 0, pageY: 0 },
  });
  expect(card).toHaveStyle({ backgroundColor: pairs.controlPressed.background });
});
