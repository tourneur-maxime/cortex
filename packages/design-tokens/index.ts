// Objets TypeScript purs : utilisables par StyleSheet comme par un outil de style ajouté plus tard.

export const colors = {
  white: '#ffffff',
  paper: '#fafaf9',
  softer: '#f3f4f6',
  soft: '#e5e7eb',
  /** Traits seulement, jamais du texte : au moins 3:1 sur chaque fond clair. */
  line: '#6b7280',
  muted: '#4b5563',
  ink: '#1f2937',
} as const;

/** Les seules paires fond et texte permises. Chacune atteint 4,5:1 (WCAG AA), un test le vérifie. */
export const pairs = {
  page: { background: colors.paper, text: colors.ink },
  card: { background: colors.softer, text: colors.ink },
  cardSolid: { background: colors.white, text: colors.ink },
  control: { background: colors.white, text: colors.ink },
  controlPressed: { background: colors.soft, text: colors.ink },
  filled: { background: colors.ink, text: colors.white },
  filledPressed: { background: colors.muted, text: colors.white },
  disabled: { background: colors.soft, text: colors.muted },
  /** Indication d'un champ vide. */
  placeholder: { background: colors.white, text: colors.muted },
} as const;

export const typography = {
  small: { fontSize: 15, lineHeight: 22 },
  body: { fontSize: 17, lineHeight: 25 },
  title: { fontSize: 22, lineHeight: 30, fontWeight: '600' },
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 48 } as const;

export const radii = { sm: 6, md: 12, lg: 14, full: 999 } as const;

export const borderWidth = 2;

/** Taille minimale d'une zone tactile. */
export const touchTarget = { minWidth: 48, minHeight: 48 } as const;

/** Barre d'onglets. L'onglet actif se reconnaît à son trait et à sa graisse, pas à une couleur. */
export const tabBar = { indicator: colors.ink, indicatorHeight: 4, activeWeight: '600' } as const;

export const checkboxSize = 24;

/** Champ à plusieurs lignes : trois au départ, puis il grandit et défile, le bouton reste proche. */
export const textField = { minHeight: 104, maxHeight: 208 } as const;

/** Jauge à 5 niveaux. Remplissage : 3:1 sur la cellule comme contre son bord, au repos et pressée. */
export const gauge = {
  fill: colors.line,
  fillHeights: ['20%', '40%', '60%', '80%', '100%'],
  cell: { width: 40, height: 52 },
  selectedBorderWidth: 4,
} as const;

/** Anneau de progression. Arc : 3:1 sur la piste comme sur chaque fond clair ; la piste décore. */
export const ring = {
  size: 150,
  radius: 62,
  strokeWidth: 14,
  track: colors.soft,
  arc: colors.line,
  /** Arc près de la fin : à 3:1 aussi contre `arc`, il se voit sans percevoir les couleurs. */
  arcEnd: colors.ink,
  /** Largeur du texte central : deux lignes, même agrandies de `maxFontScale`, évitent l'arc. */
  centerWidth: 88,
  maxFontScale: 1.25,
} as const;
