import { colors, pairs, ring, tabBar, touchTarget, typography } from '@cortex/design-tokens';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';

import App from '../App';
import { taskRow } from './db/testing/tasks';
import { Accueil } from './screens/Accueil';
import { useCaptures } from './stores/useCaptures';
import { useTasks } from './stores/useTasks';

jest.mock('./db/open', () => ({
  openDatabase: async () => ({}),
  storage: { run: async () => undefined },
}));

/** Aujourd'hui rempli et déplié : ses cartes, ses cases et sa pilule passent les mêmes contrôles. */
const FOLD = '+ 1 chose cachée · Replier';

// La limite de lecture de la position ne court pas : une machine lente ne change rien.
beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  const tasks = ['Un', 'Deux', 'Trois', 'Quatre', 'Cinq'].map((id) =>
    taskRow(id, { estimated_min: 25 }),
  );
  useTasks.setState({ ...useTasks.getInitialState(), tasks, loaded: true });
  const captures = ['Une capture'].map((raw) => ({
    ...{ id: raw, raw, source: 'keyboard' as const, processed: 0 as const },
    ...{ task_id: null, created_at: '2027-01-05T08:00:00.000Z' },
  }));
  useCaptures.setState({ ...useCaptures.getInitialState(), captures, loaded: true });
});

afterEach(() => jest.useRealTimers());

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
type Seen = {
  type: string;
  text: string;
  role?: string;
  /** Trait d'une forme SVG. */
  stroke?: string;
  style: any;
  outer: string;
  inner: string;
};

/** react-native-svg passe ses couleurs au natif en entier ARGB. Refuse un trait translucide. */
function strokeOf({ stroke, strokeOpacity = 1, opacity = 1 }: Node['props']): string | undefined {
  if (!stroke) return undefined;
  expect([stroke.payload >>> 24, strokeOpacity, opacity]).toEqual([255, 1, 1]);
  return `#${(stroke.payload & 0xffffff).toString(16).padStart(6, '0')}`;
}

/** Chaque élément affiché, avec son fond (`inner`) et celui qui l'entoure (`outer`). */
function walk(node: Node, outer: string): Seen[] {
  const style = StyleSheet.flatten(node.props.style) ?? {};
  // react-native-svg pose un fond `transparent` sur ses dessins : celui d'autour reste visible.
  const { backgroundColor = 'transparent' } = style;
  const inner = backgroundColor === 'transparent' ? outer : backgroundColor;
  const nodes = node.children.filter((child): child is Node => typeof child !== 'string');
  const text = node.children.filter((child) => typeof child === 'string').join('');
  const role = node.props.accessibilityRole ?? node.props.role;
  const stroke = strokeOf(node.props);
  const seen = { type: node.type, text, role, stroke, style, outer, inner };
  return [seen, ...nodes.flatMap((child) => walk(child, inner))];
}

/** L'app ouverte sur Réglages, où vit la démo. Les écrans quittés restent montés, donc vérifiés aussi. */
async function renderDemo() {
  await render(<App />);
  await fireEvent.press(screen.getByRole('button', { name: '+ 2 choses cachées' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Inbox' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Réglages' }));
}

/** L'app entière, démo comprise, au départ ou avec la pilule remplie et un niveau choisi. */
async function seenInApp(filled: boolean) {
  await renderDemo();
  const pill = screen.getByText('Pilule à toucher').parent;
  if (filled) {
    await fireEvent.press(screen.getByRole('button', { name: 'Pilule à toucher' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Niveau 4 sur 5' }));
  }
  // Sinon une démo qui ne bascule plus ferait vérifier deux fois le même écran.
  expect(pill).toHaveStyle({ backgroundColor: pairs[filled ? 'filled' : 'control'].background });
  expect(screen.queryAllByRole('radio', { checked: true })).toHaveLength(filled ? 1 : 0);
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

test.each([
  ['accueil', 'Tes préférences se régleront ici.'],
  ['onglet', 'Inbox'],
  ['Case', 'Ouvrir le carnet'],
  ['BoutonDoux', 'Encore 15 min'],
])('%s : le texte affiché ne passe pas sous la base de 17', async (_name, text) => {
  await renderDemo();

  const { fontSize } = StyleSheet.flatten(screen.getByText(text).props.style);
  expect(fontSize).toBeGreaterThanOrEqual(17);
});

test.each(Object.entries(pairs))('paire %s : contraste ≥ 4,5:1', (_name, pair) => {
  expect(contrast(pair.background, pair.text)).toBeGreaterThanOrEqual(4.5);
});

test.each(['page', 'card', 'cardSolid'] as const)('trait sur %s : contraste ≥ 3:1', (name) => {
  expect(contrast(colors.line, pairs[name].background)).toBeGreaterThanOrEqual(3);
});

test.each(['page', 'card', 'cardSolid'] as const)('arc sur %s : contraste ≥ 3:1', (name) => {
  for (const arc of [ring.arc, ring.arcEnd]) {
    expect(contrast(arc, pairs[name].background)).toBeGreaterThanOrEqual(3);
    expect(contrast(arc, ring.track)).toBeGreaterThanOrEqual(3);
  }
});

test('la teinte de fin se voit sans percevoir les couleurs : 3:1 contre l’arc', () => {
  expect(contrast(ring.arcEnd, ring.arc)).toBeGreaterThanOrEqual(3);
});

test('aucune couleur ne tire vers le rouge', () => {
  const used = [ring.track, ring.arc, ring.arcEnd, tabBar.indicator];
  for (const hex of [...Object.values(colors), ...used]) {
    const [r, g, b] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
    expect(r! - Math.max(g!, b!)).toBeLessThan(32);
  }
});

/** Place prise à gauche et à droite par une marge, un retrait et un bord, forme longue ou courte. */
function sides(style: any, kinds = ['margin', 'padding', 'border']): number {
  const side = (kind: string, [left, start]: string[]) =>
    kind === 'border'
      ? (style[`border${left}Width`] ?? style[`border${start}Width`] ?? style.borderWidth ?? 0)
      : (style[kind + left] ??
        style[kind + start] ??
        style[`${kind}Horizontal`] ??
        style[kind] ??
        0);
  return kinds
    .flatMap((kind) => [side(kind, ['Left', 'Start']), side(kind, ['Right', 'End'])])
    .reduce((sum, size) => sum + size, 0);
}

test('les cinq niveaux tiennent dans un écran de 320, toutes marges comprises', async () => {
  await renderDemo();

  const radios = screen.getAllByRole('radio');
  // Jest ne calcule pas la mise en page : on additionne les largeurs et les marges demandées.
  const widths = radios.map((radio) => {
    const target = StyleSheet.flatten(radio.props.style);
    const cell = StyleSheet.flatten((radio.children[0] as Node).props.style);
    const content = cell.width + sides(cell, ['margin']) + sides(target, ['padding', 'border']);
    return Math.max(target.minWidth, target.width ?? 0, content) + sides(target, ['margin']);
  });
  const row = StyleSheet.flatten(radios[0]!.parent!.props.style);
  const total = widths.reduce((sum, width) => sum + width, 4 * (row.columnGap ?? row.gap ?? 0));

  let around = 0;
  for (let node = radios[0]!.parent; node; node = node.parent)
    for (const style of [node.props.style, node.props.contentContainerStyle])
      around += sides(StyleSheet.flatten(style) ?? {});

  expect(widths).toHaveLength(5);
  expect(around).toBeGreaterThan(0);
  expect(total + around).toBeLessThanOrEqual(320);
});

test.each([2, 4])('niveau %i pressé, 4 choisi : bord et remplissage gardent 3:1', async (level) => {
  await renderDemo();
  await fireEvent.press(screen.getByRole('radio', { name: 'Niveau 4 sur 5' }));
  const radio = screen.getByRole('radio', { name: `Niveau ${level} sur 5` });
  await fireEvent(radio, 'responderGrant', {
    persist: () => {},
    nativeEvent: { pageX: 0, pageY: 0 },
  });

  const [, cell, fill] = walk(radio, pairs.page.background);
  expect(cell!.inner).toBe(pairs.controlPressed.background);
  expect(contrast(cell!.style.borderColor, cell!.outer)).toBeGreaterThanOrEqual(3);
  expect(contrast(cell!.style.borderColor, cell!.inner)).toBeGreaterThanOrEqual(3);
  expect(contrast(fill!.inner, cell!.inner)).toBeGreaterThanOrEqual(3);
  expect(contrast(fill!.inner, cell!.style.borderColor)).toBeGreaterThanOrEqual(3);
});

/** La barre d'onglets telle que rendue, et ses onglets. */
function seenTabs() {
  const bar = walk(screen.getByRole('button', { name: 'Inbox' }).parent!, pairs.page.background);
  return {
    bar: bar[0]!,
    tabs: bar.flatMap(({ role }, i) => (role === 'button' ? [bar.slice(i, i + 3)] : [])),
  };
}

test('champ de texte : saisie et indication lisibles sur son fond, rempli, vide ou au repos', async () => {
  await renderDemo();
  // `walk` ne voit que les textes enfants : la saisie et l'indication sont des propriétés.
  const fields = ['Un champ à remplir', 'Un champ au repos'].map((name) => {
    const { style, placeholderTextColor } = screen.getByLabelText(name).props;
    return { ...StyleSheet.flatten(style), placeholderTextColor };
  });
  expect(fields[0].backgroundColor).not.toBe(fields[1].backgroundColor);
  for (const { color, backgroundColor, borderColor, placeholderTextColor } of fields) {
    expect(contrast(color, backgroundColor)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(placeholderTextColor, backgroundColor)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(borderColor, backgroundColor)).toBeGreaterThanOrEqual(3);
    expect(contrast(borderColor, pairs.page.background)).toBeGreaterThanOrEqual(3);
  }
});

test('l’onglet actif se voit sans la couleur : un trait à 3:1 et un libellé plus gras', async () => {
  await renderDemo();
  const { bar, tabs } = seenTabs();

  expect(contrast(bar.style.borderTopColor, bar.inner)).toBeGreaterThanOrEqual(3);
  expect(contrast(bar.style.borderTopColor, bar.outer)).toBeGreaterThanOrEqual(3);
  expect(tabs.map(([, , label]) => label!.text)).toEqual(['Aujourd’hui', 'Inbox', 'Réglages']);
  for (const [tab, line, label] of tabs) {
    const active = label!.text === 'Réglages';
    expect(line!.style.height).toBeGreaterThanOrEqual(3);
    if (active) expect(contrast(line!.inner, tab!.inner)).toBeGreaterThanOrEqual(3);
    else expect(line!.inner).toBe(tab!.inner);
    expect(label!.style.fontWeight).toBe(active ? tabBar.activeWeight : undefined);
  }
});

test('un onglet pressé garde un texte et un trait lisibles', async () => {
  await renderDemo();
  await fireEvent(screen.getByRole('button', { name: 'Réglages' }), 'responderGrant', {
    persist: () => {},
    nativeEvent: { pageX: 0, pageY: 0 },
  });
  const [tab, line, label] = seenTabs().tabs[2]!;
  expect(tab!.inner).toBe(pairs.controlPressed.background);
  expect(label!.style.color).toBe(pairs.controlPressed.text);
  expect(contrast(line!.inner, tab!.inner)).toBeGreaterThanOrEqual(3);
});

test('détail d’une tâche : textes et fonds forment des paires permises, cibles à 48', async () => {
  await render(<App />);
  await fireEvent.press(screen.getByRole('button', { name: 'Je m’y mets →' }));
  // Un appui trop proche de l'ouverture est ignoré.
  await act(async () => jest.advanceTimersByTime(500));
  await fireEvent.press(screen.getByRole('button', { name: 'Supprimer cette tâche' }));
  const texts = walk(screen.root!, 'aucun fond').filter(({ text }) => text);

  expect(texts.map(({ text }) => text)).toEqual(
    expect.arrayContaining([
      'Tu peux t’arrêter quand tu veux.',
      'Supprimer cette tâche ? Ce sera définitif.',
    ]),
  );
  for (const { style, inner } of texts)
    expect(Object.values(pairs)).toContainEqual({ background: inner, text: style.color });
  const names = ['Revenir', 'C’est fait', 'Je la laisse de côté', 'Je la garde', 'Je la supprime'];
  for (const name of names) expect(screen.getByRole('button', { name })).toHaveStyle(touchTarget);
});

test('accueil : textes et fonds forment des paires permises, bords à 3:1, cibles à 48', async () => {
  // Ici les réglages ne sont jamais lus : l'app ne montre pas l'accueil d'elle-même.
  await render(
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <Accueil onLeave={() => {}} />
    </SafeAreaProvider>,
  );
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Commencer une tâche' }));
  const seen = walk(screen.root!, 'aucun fond');

  const texts = seen.filter(({ text }) => text);
  expect(texts).toHaveLength(9);
  for (const { style, inner } of texts)
    expect(Object.values(pairs)).toContainEqual({ background: inner, text: style.color });
  for (const { style, outer } of seen.filter((one) => one.style.borderWidth))
    expect(contrast(style.borderColor, outer)).toBeGreaterThanOrEqual(3);
  const controls = seen.filter(({ role }) => role === 'button' || role === 'checkbox');
  expect(controls).toHaveLength(6);
  for (const { style } of controls) expect(style).toMatchObject(touchTarget);
});

describe.each([false, true])('app affichée, pilule remplie et niveau choisi = %s', (filled) => {
  test('chaque texte et son fond réel forment une paire permise', async () => {
    const texts = (await seenInApp(filled)).filter(({ text }) => text);

    expect(texts.map(({ text }) => text)).toEqual(
      expect.arrayContaining([
        'Une seule chose à la fois. Le reste attend sagement.',
        'LA chose du moment',
        'Un',
        '25 min',
        'Je m’y mets →',
        'Deux',
        FOLD,
        'Quatre',
        'Tes préférences se régleront ici.',
        'Inbox',
        'Ce que tu as en tête',
        'Je pose ça ici',
        'Une capture',
        '✓',
        'Au repos pour l’instant',
        '12:00',
        'restantes',
      ]),
    );
    const wrong = texts.filter(
      ({ style, inner }) =>
        !Object.values(pairs).some((p) => p.background === inner && p.text === style.color),
    );
    expect(wrong).toEqual([]);
  });

  test('chaque bord atteint 3:1 sur ce qui l’entoure et sur son propre fond', async () => {
    const borders = (await seenInApp(filled)).filter(({ style }) => style.borderWidth);

    expect(borders.length).toBeGreaterThanOrEqual(26);
    for (const { style, outer, inner } of borders) {
      expect(contrast(style.borderColor, outer)).toBeGreaterThanOrEqual(3);
      // Un contrôle rempli a le bord de la couleur de son fond.
      if (style.borderColor !== inner)
        expect(contrast(style.borderColor, inner)).toBeGreaterThanOrEqual(3);
    }
  });

  test('chaque remplissage de la jauge atteint 3:1 sur sa cellule et contre son bord', async () => {
    const seen = await seenInApp(filled);
    const cells = seen.flatMap(({ role }, index) => (role === 'radio' ? [index + 1] : []));

    expect(cells).toHaveLength(5);
    for (const index of cells) {
      const [cell, fill] = [seen[index]!, seen[index + 1]!];
      expect(fill.style.height).toMatch(/%$/);
      expect(contrast(fill.inner, cell.inner)).toBeGreaterThanOrEqual(3);
      expect(contrast(fill.inner, cell.style.borderColor)).toBeGreaterThanOrEqual(3);
    }
  });

  test('l’arc de l’anneau atteint 3:1 sur sa piste et sur le fond', async () => {
    const strokes = (await seenInApp(filled)).filter(({ stroke }) => stroke);

    expect(strokes.map(({ type }) => type)).toEqual(['RNSVGCircle', 'RNSVGPath']);
    const [track, arc] = strokes;
    expect(contrast(arc!.stroke!, track!.stroke!)).toBeGreaterThanOrEqual(3);
    expect(contrast(arc!.stroke!, arc!.inner)).toBeGreaterThanOrEqual(3);
  });

  test('chaque contrôle garde une cible de 48, sans hauteur ni largeur plus petite', async () => {
    const controls = (await seenInApp(filled)).filter(({ role }) =>
      ['button', 'checkbox', 'radio'].includes(role ?? ''),
    );

    // 12 dans la démo, 5 dans Aujourd'hui (le bouton, 3 cases, le repli), 2 dans l'Inbox, 3 onglets.
    expect(controls).toHaveLength(22);
    for (const { style } of controls) {
      expect(style).toMatchObject(touchTarget);
      for (const key of ['height', 'maxHeight', 'width', 'maxWidth'])
        expect(style[key] ?? 48).toBeGreaterThanOrEqual(48);
    }
  });
});
