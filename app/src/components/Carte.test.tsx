import { borderWidth, pairs } from '@cortex/design-tokens';
import { render, screen } from '@testing-library/react-native';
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
