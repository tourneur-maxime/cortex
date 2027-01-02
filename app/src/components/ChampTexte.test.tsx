import { pairs, textField, touchTarget } from '@cortex/design-tokens';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { ChampTexte } from './ChampTexte';

const field = (name = 'Une note') => screen.getByLabelText(name);

test('taper rend le texte tel quel, sur plusieurs lignes, sans limite de longueur', async () => {
  const onChange = jest.fn();
  await render(<ChampTexte label="Une note" value="" onChange={onChange} placeholder="Ici" />);

  const text = 'du pain\n\n  « l’été » 🌻 ' + 'x'.repeat(10_000);
  await fireEvent.changeText(field(), text);
  expect(onChange.mock.calls).toEqual([[text]]);
  // « Entrée » va à la ligne : aucun réglage n'envoie le texte ni ne ferme le clavier à sa place.
  expect(field().props).toMatchObject({ multiline: true, editable: true, placeholder: 'Ici' });
  for (const prop of ['maxLength', 'submitBehavior', 'onSubmitEditing'])
    expect(field().props[prop]).toBeUndefined();
});

test('le libellé reste affiché et nomme le champ, même rempli', async () => {
  await render(<ChampTexte label="Une note" value="du pain" onChange={() => {}} />);
  expect(screen.getByText('Une note')).toBeOnTheScreen();
  expect(field()).toHaveDisplayValue('du pain');
});

test('cible assez grande, hauteur bornée, et les gros caractères ne sont pas bridés', async () => {
  await render(<ChampTexte label="Une note" value="" onChange={() => {}} />);
  const { minWidth, minHeight, maxHeight } = StyleSheet.flatten(field().props.style);
  expect(minWidth).toBe(touchTarget.minWidth);
  expect(minHeight).toBeGreaterThanOrEqual(touchTarget.minHeight);
  expect(maxHeight).toBe(textField.maxHeight);
  for (const one of [field(), screen.getByText('Une note')]) {
    expect(one.props.allowFontScaling).not.toBe(false);
    expect(one.props.maxFontSizeMultiplier).toBeUndefined();
  }
});

test('correction et suggestions : rien n’est réglé, le téléphone décide', async () => {
  await render(<ChampTexte label="Une note" value="" onChange={() => {}} />);
  for (const prop of ['autoCorrect', 'spellCheck', 'autoCapitalize', 'autoComplete'])
    expect(field().props[prop]).toBeUndefined();
});

test.each([
  [false, pairs.control],
  [true, pairs.disabled],
])('désactivé = %s : annoncé, et le texte garde sa paire', async (disabled, pair) => {
  const onChange = jest.fn();
  await render(
    <ChampTexte label="Une note" value="du pain" disabled={disabled} onChange={onChange} />,
  );
  expect(field().props.accessibilityState).toEqual({ disabled });
  expect(field()).toHaveStyle({ backgroundColor: pair.background, color: pair.text });
  await fireEvent.changeText(field(), 'du pain et du lait');
  expect(onChange).toHaveBeenCalledTimes(disabled ? 0 : 1);
});

test('un nombre : clavier à chiffres, une seule ligne, et rien n’est filtré', async () => {
  const onChange = jest.fn();
  const view = await render(<ChampTexte numeric label="Une note" value="25" onChange={onChange} />);
  expect(field().props).toMatchObject({ multiline: false, keyboardType: 'number-pad' });
  await fireEvent.changeText(field(), 'dix, ou 12,5');
  expect(onChange.mock.calls).toEqual([['dix, ou 12,5']]);
  // Sans ce réglage, le clavier reste celui du téléphone.
  await view.rerender(<ChampTexte label="Une note" value="25" onChange={onChange} />);
  expect(field().props.keyboardType).toBeUndefined();
});
