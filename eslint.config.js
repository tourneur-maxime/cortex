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

const message = 'Pas de style en dur dans app/ : passe par @cortex/design-tokens.';
const HARD_COLOR = '/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$|\\b(rgb|hsl)a?\\(/i';
const HARD_SIZE_KEY =
  '/^((min|max)?(width|height)|fontSize|lineHeight|(row|column)?gap|(padding|margin)\\w*|border\\w*(Width|Radius))$/i';
const noAdHocStyle = [
  // '#fff', 'rgb(...)', où qu'ils soient
  {
    selector: `:matches(Literal[value=${HARD_COLOR}], TemplateElement[value.raw=${HARD_COLOR}])`,
    message,
  },
  // couleur nommée : { color: 'white' } ou color="white"
  {
    selector: ':matches(Property[key.name=/color$/i], JSXAttribute[name.name=/color$/i]) > Literal',
    message,
  },
  // taille ou espacement : { padding: 8 }
  { selector: `Property[key.name=${HARD_SIZE_KEY}] > Literal[raw=/^[0-9.]*[1-9]/]`, message },
];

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
    files: ['app/**/*.{js,jsx,ts,tsx}'],
    ignores: ['app/src/db/open.ts', '**/*.test.{ts,tsx}'],
    rules: { 'no-restricted-syntax': ['error', sqliteOnlyInOpen, ...noAdHocStyle] },
  },
]);
