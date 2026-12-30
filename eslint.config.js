const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier/flat');

const typescriptConfig = expoConfig.find((config) => config.files?.includes('**/*.ts'));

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
        {
          // import, export ... from, import() et require(), sous-chemins et gabarits compris
          selector:
            ':matches(ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration, ImportExpression, CallExpression[callee.name="require"]) > :matches(Literal[value=/^expo-sqlite\\b/], TemplateLiteral[quasis.0.value.raw=/^expo-sqlite\\b/])',
          message:
            'expo-sqlite ne s’importe que dans app/src/db/open.ts : passe par openDatabase().',
        },
      ],
    },
  },
]);
