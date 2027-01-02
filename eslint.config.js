const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier/flat');

const typescriptConfig = expoConfig.find((config) => config.files?.includes('**/*.ts'));

const sqliteOnlyInOpen = {
  // import, export ... from, import() et require(), sous-chemins et gabarits compris
  selector:
    ':matches(ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration, ImportExpression, CallExpression[callee.name="require"]) > :matches(Literal[value=/^expo-sqlite\\b/], TemplateLiteral[quasis.0.value.raw=/^expo-sqlite\\b/])',
  message: 'expo-sqlite ne s’importe que dans app/src/db/open.ts : passe par openDatabase().',
};

const SVG_NETWORK =
  'react-native-svg : ce qui charge une adresse, ou rend un SVG fourni en texte, est interdit (AGENTS.md 4.3). Importe les formes par leur nom, depuis react-native-svg.';
// Exports de react-native-svg 15.16.0 qui chargent une adresse, par `fetch` ou par le natif (Image),
// ceux qui rendent un SVG venu d'un texte ou d'un arbre (il peut citer une image distante), et ceux
// qu'il a déplacés vers react-native-svg/css. `import * as` est refusé avec eux.
const svgWithoutNetwork = {
  paths: [
    {
      name: 'react-native-svg',
      importNames: [
        ...[
          'fetchText',
          'SvgUri',
          'SvgFromUri',
          'SvgCssUri',
          'SvgWithCssUri',
          'Image',
          'RNSVGImage',
        ],
        ...['SvgXml', 'SvgFromXml', 'SvgAst', 'parse'],
        ...[
          'LocalSvg',
          'WithLocalSvg',
          'loadLocalRawResource',
          'SvgCss',
          'SvgWithCss',
          'inlineStyles',
        ],
      ],
      message: SVG_NETWORK,
    },
  ],
  // css, filter-image, src, lib : les sous-chemins contourneraient la liste.
  patterns: [{ group: ['react-native-svg/*'], message: SVG_NETWORK }],
};
// no-restricted-imports ne voit ni import() ni require().
const svgStaticOnly = {
  selector:
    ':matches(ImportExpression, CallExpression[callee.name="require"]) > :matches(Literal[value=/^react-native-svg\\b/], TemplateLiteral[quasis.0.value.raw=/^react-native-svg\\b/])',
  message: SVG_NETWORK,
};

// Couche 1 du test no-network (docs/architecture.md, section 6) : le code de l'app, hors tests.
const NO_NETWORK =
  'Aucun appel réseau hors d’app/src/ai/models.ts, le téléchargement opt-in de modèles (AGENTS.md 4.3).';
const NETWORK_GLOBALS = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'];
// Ce qui charge ou ouvre une adresse, ou donne le natif sans passer par un paquet.
const NETWORK_EXPORTS =
  'Image ImageBackground Linking Share NativeModules Networking TurboModuleRegistry'.split(' ');
const NETWORK_PATHS = ['expo/fetch', 'expo/build/*', 'expo-asset', 'react-native/*'];
// Comme svgStaticOnly : import() et require() contourneraient la liste.
const networkStaticOnly = {
  selector:
    ':matches(ImportExpression, CallExpression[callee.name="require"]) > :matches(Literal[value=/^(react-native|expo-asset|expo\\/(fetch|build))($|\\/)/], TemplateLiteral[quasis.0.value.raw=/^(react-native|expo-asset|expo\\/(fetch|build))($|\\/)/])',
  message: NO_NETWORK,
};

const DEMO_IN_BUNDLE =
  'La démo entrerait dans le bundle de production : `__DEV__ ? require(...) : null`, comme dans Reglages.tsx.';
const demoNeverImported = { regex: '(^|/)Demo(\\.\\w+)?$', message: DEMO_IN_BUNDLE };
// Seule forme que Metro retire en production : un require() dans la branche vraie de `__DEV__ ? … : …`.
const demoOnlyInDev = {
  selector: `:matches(ImportExpression[source.value=/(^|\\/)Demo(\\.\\w+)?$/], CallExpression[callee.name="require"][arguments.0.value=/(^|\\/)Demo(\\.\\w+)?$/]:not(ConditionalExpression[test.name="__DEV__"] > .consequent CallExpression))`,
  message: DEMO_IN_BUNDLE,
};

const message = 'Pas de style en dur : passe par @cortex/design-tokens.';
// '#123' seul peut être un numéro de ticket : il n'est refusé que comme valeur d'une couleur.
const HARD_COLOR = '/^#(?!\\d{3,4}$)([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$|\\b(rgb|hsl)a?\\(/i';
const HARD_SIZE_KEY =
  '/^((min|max)?(width|height)|fontSize|lineHeight|(row|column)?gap|top|left|right|bottom|inset\\w*|flexBasis|opacity|(padding|margin)\\w*|border\\w*(Width|Radius))$/i';
const SVG_COLOR = 'JSXAttribute[name.name=/^(stroke|fill)$/]';
const NOT_A_COLOR = '/^(none|currentColor|transparent|url\\([^)]*\\))$/';
// width, height et r ne sont des tailles SVG que sur ces éléments ; strokeWidth l'est partout.
const SVG_SIZE = `:matches(JSXAttribute[name.name="strokeWidth"], JSXOpeningElement[name.name=/^(Svg|Circle|Rect|RadialGradient|Mask|Pattern|Use|ForeignObject)$/] > JSXAttribute[name.name=/^(width|height|r)$/])`;
// Valeur directe ou branche d'un ternaire : { padding: 8 }, { padding: wide ? 8 : 4 }
const valueOf = (key) => `:matches(${key}, ${key} > ConditionalExpression)`;
const attributeOf = (attribute) =>
  `:matches(${attribute}, ${valueOf(`${attribute} > JSXExpressionContainer`)})`;
// Attrape les cas courants, pas tout : ni valeurs calculées ou négatives, ni clés entre guillemets.
const noAdHocStyle = [
  `:matches(Literal[value=${HARD_COLOR}], TemplateElement[value.raw=${HARD_COLOR}])`,
  `${valueOf('Property[key.name=/color$/i]')} > Literal[raw=/^[^a-z0-9]/]`,
  'JSXAttribute[name.name=/color$/i] > Literal',
  `${valueOf(`Property[key.name=${HARD_SIZE_KEY}]`)} > Literal[raw=/^[0-9.]*[1-9]/]`,
  // Une graisse est un mot ou un nombre entre guillemets : fontWeight: '600', fontWeight: 'bold'.
  `${valueOf('Property[key.name="fontWeight"]')} > Literal`,
  // Attributs SVG, avec ou sans accolades : stroke="red", strokeWidth={14}. Un pourcentage est permis.
  `${attributeOf(SVG_COLOR)} > Literal[raw=/^[^a-z0-9]/]:not([value=${NOT_A_COLOR}])`,
  `${attributeOf(SVG_SIZE)} > Literal[raw=/^['"]?[0-9.]*[1-9][^%]*$/]`,
].map((selector) => ({ selector, message }));

module.exports = defineConfig([
  { ignores: ['**/dist/', '**/build/', '**/.expo/', 'app/android/', 'app/ios/'] },
  expoConfig,
  // Expo ne règle l'analyse TypeScript que pour .ts et .tsx
  { ...typescriptConfig, files: ['**/*.{mts,cts}'] },
  prettierConfig,
  {
    // Une seule porte vers la base, et elle migre avant de rendre la connexion.
    files: ['**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}'],
    ignores: ['app/src/db/open.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        sqliteOnlyInOpen,
        svgStaticOnly,
        networkStaticOnly,
        demoOnlyInDev,
      ],
    },
  },
  {
    files: ['app/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { ...svgWithoutNetwork, patterns: [...svgWithoutNetwork.patterns, demoNeverImported] },
      ],
    },
  },
  {
    // Ce bloc remplace les imports du précédent : il en reprend les règles. L'exception retombe dessus.
    files: ['app/{App,index}.{ts,tsx}', 'app/src/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}'],
    ignores: ['app/src/ai/models.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...NETWORK_GLOBALS.map((name) => ({ name, message: NO_NETWORK })),
      ],
      // Sur tout objet : globalThis.fetch, window['fetch'], const { fetch } = globalThis.
      'no-restricted-properties': [
        'error',
        ...[...NETWORK_GLOBALS, 'sendBeacon'].map((property) => ({
          property,
          message: NO_NETWORK,
        })),
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            ...svgWithoutNetwork.paths,
            { name: 'react-native', importNames: NETWORK_EXPORTS, message: NO_NETWORK },
          ],
          patterns: [
            ...svgWithoutNetwork.patterns,
            { group: NETWORK_PATHS, message: NO_NETWORK },
            demoNeverImported,
          ],
        },
      ],
    },
  },
  {
    // Les tests ne sont pas dans le bundle : la démo a les siens.
    files: ['app/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', svgWithoutNetwork],
      'no-restricted-globals': 'off',
      'no-restricted-properties': 'off',
    },
  },
  {
    files: ['app/src/db/open.ts'],
    rules: { 'no-restricted-syntax': ['error', svgStaticOnly, networkStaticOnly] },
  },
  {
    // Ce bloc remplace le premier sur ces fichiers : il reprend donc aussi ses deux règles.
    files: ['app/App.tsx', 'app/src/{components,navigation,screens}/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        sqliteOnlyInOpen,
        svgStaticOnly,
        networkStaticOnly,
        demoOnlyInDev,
        ...noAdHocStyle,
      ],
    },
  },
]);
