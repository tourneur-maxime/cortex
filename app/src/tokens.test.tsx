import { colors, pairs, touchTarget, typography } from '@cortex/design-tokens';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import App from '../App';

jest.mock('./db/open', () => ({ openDatabase: jest.fn(async () => ({})) }));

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

type Node = NonNullable<typeof screen.root>;
type Seen = { type: string; text: string; role?: string; style: any; outer: string; inner: string };

/** Chaque élément affiché, avec son fond (`inner`) et celui qui l'entoure (`outer`). */
function walk(node: Node, outer: string): Seen[] {
  const style = StyleSheet.flatten(node.props.style) ?? {};
  const inner = style.backgroundColor ?? outer;
  const nodes = node.children.filter((child): child is Node => typeof child !== 'string');
  const text = node.children.filter((child) => typeof child === 'string').join('');
  const seen = { type: node.type, text, role: node.props.accessibilityRole, style, outer, inner };
  return [seen, ...nodes.flatMap((child) => walk(child, inner))];
}

/** L'app entière, démo comprise, avec la pilule-bouton remplie ou non. */
async function seenInApp(filled: boolean) {
  await render(<App />);
  if (filled) await fireEvent.press(screen.getByRole('button', { name: 'Pilule à toucher' }));
  return walk(screen.root!, 'aucun fond');
}

test('le calcul de contraste suit WCAG', () => {
  expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
  expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
});

test('texte de base à 17, cible tactile à 48', () => {
  expect(typography.body.fontSize).toBe(17);
  expect(touchTarget).toEqual({ minWidth: 48, minHeight: 48 });
});

test.each(Object.entries(pairs))('paire %s : contraste ≥ 4,5:1', (_name, pair) => {
  expect(contrast(pair.background, pair.text)).toBeGreaterThanOrEqual(4.5);
});

test.each(['page', 'card', 'cardSolid'] as const)('trait sur %s : contraste ≥ 3:1', (name) => {
  expect(contrast(colors.line, pairs[name].background)).toBeGreaterThanOrEqual(3);
});

describe.each([false, true])('app affichée, pilule remplie = %s', (filled) => {
  test('chaque texte et son fond réel forment une paire permise', async () => {
    const texts = (await seenInApp(filled)).filter(({ text }) => text);

    expect(texts.map(({ text }) => text)).toEqual(
      expect.arrayContaining(['Bienvenue dans Cortex.', '✓', 'Au repos pour l’instant']),
    );
    const wrong = texts.filter(
      ({ style, inner }) =>
        !Object.values(pairs).some((p) => p.background === inner && p.text === style.color),
    );
    expect(wrong).toEqual([]);
  });

  test('chaque bord atteint 3:1 sur ce qui l’entoure et sur son propre fond', async () => {
    const borders = (await seenInApp(filled)).filter(({ style }) => style.borderWidth);

    expect(borders.length).toBeGreaterThanOrEqual(12);
    for (const { style, outer, inner } of borders) {
      expect(contrast(style.borderColor, outer)).toBeGreaterThanOrEqual(3);
      // Un contrôle rempli a le bord de la couleur de son fond.
      if (style.borderColor !== inner)
        expect(contrast(style.borderColor, inner)).toBeGreaterThanOrEqual(3);
    }
  });

  test('chaque contrôle garde une cible de 48, sans hauteur ni largeur plus petite', async () => {
    const controls = (await seenInApp(filled)).filter(({ role }) =>
      ['button', 'checkbox'].includes(role ?? ''),
    );

    expect(controls).toHaveLength(7);
    for (const { style } of controls) {
      expect(style).toMatchObject(touchTarget);
      for (const key of ['height', 'maxHeight', 'width', 'maxWidth'])
        expect(style[key] ?? 48).toBeGreaterThanOrEqual(48);
    }
  });
});
