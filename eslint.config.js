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

const message = 'Pas de style en dur : passe par @cortex/design-tokens.';
// '#123' seul peut être un numéro de ticket : il n'est refusé que comme valeur d'une couleur.
const HARD_COLOR = '/^#(?!\\d{3,4}$)([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$|\\b(rgb|hsl)a?\\(/i';
const HARD_SIZE_KEY =
  '/^((min|max)?(width|height)|fontSize|lineHeight|(row|column)?gap|(padding|margin)\\w*|border\\w*(Width|Radius))$/i';
const SVG_COLOR = '/^(stroke|fill)$/';
const SVG_SIZE = '/^(strokeWidth|r|width|height)$/';
// Valeur directe ou branche d'un ternaire : { padding: 8 }, { padding: wide ? 8 : 4 }
const valueOf = (key) => `:matches(${key}, ${key} > ConditionalExpression)`;
const attributeOf = (name) =>
  `:matches(JSXAttribute[name.name=${name}], ${valueOf(`JSXAttribute[name.name=${name}] > JSXExpressionContainer`)})`;
// Attrape les cas courants, pas tout : ni valeurs calculées ou négatives, ni clés entre guillemets.
const noAdHocStyle = [
  `:matches(Literal[value=${HARD_COLOR}], TemplateElement[value.raw=${HARD_COLOR}])`,
  `${valueOf('Property[key.name=/color$/i]')} > Literal[raw=/^[^a-z0-9]/]`,
  'JSXAttribute[name.name=/color$/i] > Literal',
  `${valueOf(`Property[key.name=${HARD_SIZE_KEY}]`)} > Literal[raw=/^[0-9.]*[1-9]/]`,
  // Attributs SVG, avec ou sans accolades : stroke="red", strokeWidth={14}. fill="none" reste permis.
  `${attributeOf(SVG_COLOR)} > Literal[raw=/^[^a-z0-9]/][value!="none"]`,
  `${attributeOf(SVG_SIZE)} > Literal[raw=/^.?[0-9.]*[1-9]/]`,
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
      'no-restricted-syntax': ['error', sqliteOnlyInOpen],
    },
  },
  {
    // Ce bloc remplace le précédent sur ces fichiers : il reprend donc aussi la règle d'expo-sqlite.
    files: ['app/App.tsx', 'app/src/{components,screens}/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: { 'no-restricted-syntax': ['error', sqliteOnlyInOpen, ...noAdHocStyle] },
  },
]);
