const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier/flat');

module.exports = defineConfig([
  { ignores: ['**/dist/', '**/build/', '**/.expo/', 'app/android/', 'app/ios/'] },
  expoConfig,
  prettierConfig,
  {
    // Une seule porte vers la base, et elle migre avant de rendre la connexion.
    files: ['app/**/*.{js,jsx,ts,tsx}'],
    ignores: ['app/src/db/open.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          // import, export ... from, import() et require(), sous-chemins compris
          selector:
            ':matches(ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration, ImportExpression, CallExpression[callee.name="require"]) > Literal[value=/^expo-sqlite\\b/]',
          message:
            'expo-sqlite ne s’importe que dans app/src/db/open.ts : passe par openDatabase().',
        },
      ],
    },
  },
]);
