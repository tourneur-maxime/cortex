import { pairs, ring, typography } from '@cortex/design-tokens';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Anneau } from './Anneau';

const label = 'Minuteur d’exemple, 12 minutes restantes';

type Node = NonNullable<typeof screen.root>;
const nodesIn = (node: Node): Node[] => [
  node,
  ...node.children.flatMap((child) => (typeof child === 'string' ? [] : nodesIn(child))),
];
const all = (type: string) => nodesIn(screen.root!).filter((node) => node.type === type);

/** Couleur native de react-native-svg : { type: 0, payload: 0xAARRGGBB }. */
const color = (hex: string) => ({ type: 0, payload: parseInt(`ff${hex.slice(1)}`, 16) });

const show = (progress: number) =>
  render(<Anneau progress={progress} label={label} title="12:00" caption="restantes" />);

/** Lit le tracé : départ, rayons, grand arc, sens, arrivée. */
function arc() {
  const [path, ...others] = all('RNSVGPath');
  expect(others).toEqual([]);
  const [, x1, y1, , rx, ry, tilt, large, clockwise, x2, y2, ...rest] = path!.props.d.split(' ');
  expect(path!.props.d).toMatch(/^M \S+ \S+ A /);
  expect(rest).toEqual([]);
  return { from: [+x1, +y1], radii: [+rx, +ry], tilt, large, clockwise, to: [+x2, +y2] };
}

afterEach(() => jest.restoreAllMocks());

test('lu comme un seul élément : une barre de progression nommée, avec sa valeur', async () => {
  await show(0.25);

  const bar = screen.getByRole('progressbar', { name: label });
  expect(bar).toBe(screen.root);
  expect(bar).toHaveProp('accessible', true);
  expect(bar).toHaveAccessibilityValue({ min: 0, max: 100, now: 25 });
  // Rien d'autre à atteindre, rien à toucher.
  for (const node of nodesIn(bar).slice(1)) {
    expect(node.props.accessible).not.toBe(true);
    expect(node.props.accessibilityRole).toBeUndefined();
  }
  for (const node of nodesIn(bar)) expect(node.props.onClick).toBeUndefined();
});

test.each([
  [0, 0],
  [0.0001, 1],
  [0.004, 1],
  [0.333, 33],
  [0.336, 34],
  [0.5, 50],
  [0.985, 99],
  [0.995, 99],
  [0.99999, 99],
  [1, 100],
  [1.5, 100],
  [Infinity, 100],
  [-1, 0],
  [-Infinity, 0],
  [NaN, 0],
])('progression %s : annoncée %i, en entier', async (progress, now) => {
  await show(progress);

  expect(screen.getByRole('progressbar').props.accessibilityValue).toEqual({
    min: 0,
    max: 100,
    now,
  });
});

// Valeurs de l'esquisse, écrites en dur : cercle de 150, centre (75, 75), rayon 62.
test.each([
  [0.001, '0', [75.39, 13]],
  [0.125, '0', [118.84, 31.16]],
  [0.25, '0', [137, 75]],
  [0.4, '0', [111.44, 125.16]],
  [0.49, '0', [78.89, 136.88]],
  [0.5, '0', [75, 137]],
  [0.51, '1', [71.11, 136.88]],
  [0.6, '1', [38.56, 125.16]],
  [0.75, '1', [13, 75]],
  [0.9, '1', [38.56, 24.84]],
  [0.99, '1', [71.11, 13.12]],
  [0.995, '1', [73.05, 13.03]],
  [0.9998, '1', [74.92, 13]],
])('progression %s : l’arc part du haut et tourne à droite', async (progress, large, to) => {
  await show(progress);

  const seen = arc();
  expect(seen).toMatchObject({ from: [75, 13], radii: [62, 62], tilt: '0', large, clockwise: '1' });
  expect(seen.to[0]).toBeCloseTo(to[0]!, 2);
  expect(seen.to[1]).toBeCloseTo(to[1]!, 2);
});

test.each([
  ['0', 0, ring.track],
  ['-1', -1, ring.track],
  ['NaN', NaN, ring.track],
  ['1', 1, ring.arc],
  ['1,5', 1.5, ring.arc],
  ['0,99999', 0.99999, ring.arc],
])('progression %s : un cercle entier, sans arc ni point parasite', async (_, progress, stroke) => {
  await show(progress);

  const circles = all('RNSVGCircle');
  expect(circles).toHaveLength(1);
  expect(all('RNSVGPath')).toHaveLength(0);
  expect(circles[0]!.props).toMatchObject({ cx: 75, cy: 75, r: 62, stroke: color(stroke) });
  expect(circles[0]!.props.strokeDasharray).toBeUndefined();
});

test('piste puis arc par-dessus, opaques, évidés, de même épaisseur, bouts ronds', async () => {
  await show(0.4);

  const [group] = all('RNSVGGroup');
  const shapes = group!.children as Node[];
  expect(shapes.map(({ type }) => type)).toEqual(['RNSVGCircle', 'RNSVGPath']);
  expect(shapes.map(({ props }) => props.stroke)).toEqual([color(ring.track), color(ring.arc)]);
  expect(shapes[1]!.props.strokeLinecap).toBe(1);
  // Ni voile, ni rotation, du dessin à la boîte : le tracé lu plus haut est celui qui s'affiche.
  for (const node of [screen.root!, ...all('RNSVGSvgView'), group!, ...shapes]) {
    const style = StyleSheet.flatten(node.props.style) ?? {};
    expect(style.opacity ?? 1).toBe(1);
    expect(style.transform ?? node.props.transform).toBeUndefined();
    expect(node.props.strokeOpacity ?? 1).toBe(1);
    expect(node.props.opacity ?? 1).toBe(1);
    expect(node.props.matrix).toBeUndefined();
  }
  // Liste fermée : `rotation` ou `scale` arriveraient au natif tels quels, hors de `transform`.
  expect(Object.keys(all('RNSVGSvgView')[0]!.props).sort()).toEqual([
    'bbHeight',
    'bbWidth',
    'children',
    'focusable',
    'height',
    'style',
    'width',
  ]);
  for (const { props } of shapes) {
    expect(props.fill).toBeNull();
    expect(props.strokeWidth).toBe(14);
  }
});

test('le dessin suit les tokens, sans valeur recopiée', async () => {
  const other = { size: 200, radius: 80, strokeWidth: 20, track: '#111111', arc: '#222222' };
  for (const [key, value] of Object.entries(other))
    jest.replaceProperty(ring, key as 'size', value as never);
  await show(0.25);

  expect(all('RNSVGSvgView')[0]!.props).toMatchObject({ width: 200, height: 200 });
  const track = { cx: 100, cy: 100, r: 80, strokeWidth: 20, stroke: color('#111111') };
  expect(all('RNSVGCircle')[0]!.props).toMatchObject(track);
  expect(all('RNSVGPath')[0]!.props).toMatchObject({ strokeWidth: 20, stroke: color('#222222') });
  expect(arc()).toMatchObject({ from: [100, 20], radii: [80, 80] });
});

test('l’anneau tient dans sa boîte, et le texte au plus grand tient dans l’anneau', async () => {
  await show(0.4);

  expect(screen.root).toHaveStyle({ width: 150, height: 150 });
  expect(ring.radius + ring.strokeWidth / 2).toBeLessThanOrEqual(ring.size / 2);

  // Rectangle des deux lignes, inscrit dans le cercle intérieur : son coin reste avant l'arc.
  const height = (typography.title.lineHeight + typography.small.lineHeight) * ring.maxFontScale;
  const corner = Math.hypot(ring.centerWidth / 2, height / 2);
  expect(corner).toBeLessThanOrEqual(ring.radius - ring.strokeWidth / 2);
  for (const text of ['12:00', 'restantes']) {
    expect(screen.getByText(text)).toHaveStyle({ maxWidth: ring.centerWidth });
    expect(screen.getByText(text)).toHaveProp('numberOfLines', 1);
    // Le texte suit le réglage du téléphone, jusqu'au plafond.
    expect(screen.getByText(text).props.allowFontScaling).not.toBe(false);
    expect(screen.getByText(text)).toHaveProp('maxFontSizeMultiplier', ring.maxFontScale);
  }
});

test('gros texte, petit texte dessous, centrés sur le dessin', async () => {
  await show(0.4);

  // Styles exacts : l'anneau reste centré dans l'écran, sans rien qui le décale ou l'efface.
  expect(StyleSheet.flatten(screen.root!.props.style)).toEqual({
    width: 150,
    height: 150,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  });
  expect(StyleSheet.flatten(all('RNSVGSvgView')[0]!.props.style).position).toBe('absolute');
  expect(all('Text').map((node) => node.children.join(''))).toEqual(['12:00', 'restantes']);
  const center = { maxWidth: ring.centerWidth, color: pairs.page.text };
  const styleOf = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style);
  expect(styleOf('12:00')).toEqual({ ...typography.title, ...center });
  expect(styleOf('restantes')).toEqual({ ...typography.small, ...center });
});

test('sans petit texte : le gros reste seul', async () => {
  await render(<Anneau progress={0.4} label={label} title="12:00" />);

  expect(all('Text')).toHaveLength(1);
});

test.each([
  ['un arc', 0.2, 'RNSVGPath', ring.arcEnd],
  ['un cercle entier', 1, 'RNSVGCircle', ring.arcEnd],
  ['vide, la piste seule', 0, 'RNSVGCircle', ring.track],
])('teinte de fin, %s : seul l’arc change de couleur', async (_name, progress, type, stroke) => {
  const arcs = async (ending?: boolean) => {
    await render(<Anneau progress={progress} label={label} title="5 min" ending={ending} />);
    return all(type).at(-1)!.props.stroke;
  };
  expect(await arcs(true)).toEqual(color(stroke));
  expect(all('RNSVGCircle')).toHaveLength(1);
  if (progress < 1) expect(all('RNSVGCircle')[0]!.props.stroke).toEqual(color(ring.track));
  for (const ending of [false, undefined])
    expect(await arcs(ending)).toEqual(color(progress === 0 ? ring.track : ring.arc));
});
