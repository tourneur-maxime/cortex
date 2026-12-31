import { borderWidth, gauge, pairs, touchTarget } from '@cortex/design-tokens';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Jauge } from './Jauge';

const label = 'Ton énergie, là, maintenant';
const levels = [1, 2, 3, 4, 5];
const names = levels.map((level) => `Niveau ${level} sur 5`);

type Node = NonNullable<typeof screen.root>;
const child = (node: Node) => node.children[0] as Node;
const cells = () => screen.getAllByRole('radio').map(child);
const styleOf = (node: Node) => StyleSheet.flatten(node.props.style);

test('un groupe nommé, au libellé visible, de cinq boutons radio nommés dans l’ordre', async () => {
  await render(<Jauge label={label} value={null} onChange={() => {}} />);

  const group = screen.getByLabelText(label);
  expect(group).toHaveProp('accessibilityRole', 'radiogroup');
  // Regroupé, iOS ne laisserait plus atteindre les niveaux un par un.
  expect(group).not.toHaveProp('accessible', true);
  expect(screen.getByText(label)).toBeOnTheScreen();
  expect(screen.getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual(names);
});

test.each(levels)('valeur %i : seul ce niveau est coché, et seul son bord est épais', async (n) => {
  await render(<Jauge label={label} value={n} onChange={() => {}} />);

  const states = screen.getAllByRole('radio').map((r) => r.props.accessibilityState);
  expect(states).toEqual(levels.map((level) => ({ checked: level === n })));
  expect(screen.getByRole('radio', { name: `Niveau ${n} sur 5` })).toBeChecked();
  expect(gauge.selectedBorderWidth).toBeGreaterThan(borderWidth);
  expect(cells().map((cell) => styleOf(cell).borderWidth)).toEqual(
    levels.map((level) => (level === n ? gauge.selectedBorderWidth : borderWidth)),
  );
});

test.each([null, 0, 6, -1, 2.5, NaN])('valeur %s : rien de coché, aucune erreur', async (value) => {
  await render(<Jauge label={label} value={value} onChange={() => {}} />);

  const radios = screen.getAllByRole('radio');
  expect(radios).toHaveLength(5);
  for (const radio of radios) expect(radio).not.toBeChecked();
  for (const cell of cells()) expect(cell).toHaveStyle({ borderWidth });
});

test('chaque toucher transmet son niveau, y compris celui déjà choisi', async () => {
  const onChange = jest.fn();
  await render(<Jauge label={label} value={3} onChange={onChange} />);

  for (const name of names) await fireEvent.press(screen.getByRole('radio', { name }));
  expect(onChange.mock.calls).toEqual([[1], [2], [3], [4], [5]]);
});

test.each([null, ...levels])('valeur %s : remplies par le bas, selon leur rang', async (value) => {
  await render(<Jauge label={label} value={value} onChange={() => {}} />);

  for (const cell of cells()) expect(cell).toHaveStyle({ justifyContent: 'flex-end' });
  // Style exact : une largeur nulle ou une opacité ajoutée cacherait le remplissage.
  expect(cells().map((cell) => styleOf(child(cell)))).toEqual(
    ['20%', '40%', '60%', '80%', '100%'].map((height) => ({
      height,
      backgroundColor: gauge.fill,
    })),
  );
});

test('chaque cible suffit au doigt, sa cellule fonce sous le doigt sans paraître choisie', async () => {
  await render(<Jauge label={label} value={4} onChange={() => {}} />);

  for (const radio of screen.getAllByRole('radio')) expect(radio).toHaveStyle(touchTarget);

  const radio = screen.getByRole('radio', { name: 'Niveau 2 sur 5' });
  expect(child(radio)).toHaveStyle({ backgroundColor: pairs.control.background });
  await fireEvent(radio, 'responderGrant', {
    persist: () => {},
    nativeEvent: { pageX: 0, pageY: 0 },
  });
  expect(child(radio)).toHaveStyle({ backgroundColor: pairs.controlPressed.background });
  expect(cells().map((cell) => styleOf(cell).borderWidth)).toEqual(
    levels.map((level) => (level === 4 ? gauge.selectedBorderWidth : borderWidth)),
  );
});
