import { colors, pairs, touchTarget, typography } from '@cortex/design-tokens';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Demo } from './Demo';

/** Contraste WCAG 2 entre deux couleurs #rrggbb. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) =>
    [1, 3, 5]
      .map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light! + 0.05) / (dark! + 0.05);
}

test('le calcul de contraste suit WCAG', () => {
  expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
  expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
});

test('tokens : texte de base à 17, cible tactile à 48', () => {
  expect(typography.body.fontSize).toBe(17);
  expect(touchTarget).toEqual({ minWidth: 48, minHeight: 48 });
});

test.each(Object.entries(pairs))('paire %s : contraste ≥ 4,5:1', (_name, pair) => {
  expect(contrast(pair.background, pair.text)).toBeGreaterThanOrEqual(4.5);
});

test('chaque texte affiché par la démo atteint 4,5:1 sur son fond réel', async () => {
  await render(<Demo />);
  await fireEvent.press(screen.getByRole('button', { name: 'Pilule à toucher' }));

  const texts = screen.getAllByText(/./);
  expect(texts.length).toBeGreaterThan(15);
  for (const text of texts) {
    const { color } = StyleSheet.flatten(text.props.style);
    let node = text.parent;
    while (node && !StyleSheet.flatten(node.props.style)?.backgroundColor) node = node.parent;
    // Sans fond à lui, le texte est posé sur la page.
    const background = node
      ? StyleSheet.flatten(node.props.style).backgroundColor
      : pairs.page.background;
    expect(Object.values(colors)).toContain(color);
    expect(contrast(color, background)).toBeGreaterThanOrEqual(4.5);
  }
});

test('les cases de la démo répondent au toucher', async () => {
  await render(<Demo />);

  const box = screen.getByRole('checkbox', { name: 'Ouvrir le carnet' });
  expect(box).not.toBeChecked();
  await fireEvent.press(box);
  expect(box).toBeChecked();
});
