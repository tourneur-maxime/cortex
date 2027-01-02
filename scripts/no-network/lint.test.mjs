import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ESLint } from 'eslint';

const SCREEN = 'app/src/screens/Extrait.tsx';
const MODELS = 'app/src/ai/models.ts';
const eslint = new ESLint();

/** Les refus du réseau (ou d'un autre motif) sur un extrait, jugé comme s'il était dans ce fichier. */
async function refusals(code, filePath = SCREEN, about = /AGENTS\.md 4\.3/) {
  const [{ messages }] = await eslint.lintText(code, { filePath });
  assert.ok(!messages.some((message) => message.fatal), `extrait illisible : ${code}`);
  return messages.filter((message) => message.severity === 2 && about.test(message.message)).length;
}

const ATTEMPTS = [
  "fetch('/');",
  "globalThis.fetch('/');",
  "(globalThis as any)['fetch']('/');",
  'const { fetch: f } = globalThis; f;',
  'new XMLHttpRequest();',
  "new WebSocket('ws://localhost');",
  'window.EventSource;',
  "navigator.sendBeacon('/');",
  "import { fetch } from 'expo/fetch'; fetch;",
  "import { Linking } from 'react-native'; Linking;",
  "import { Share } from 'react-native'; Share;",
  "import { Image } from 'react-native'; Image;",
  "import { NativeModules } from 'react-native'; NativeModules;",
  "export { Image } from 'react-native';",
  "import * as RN from 'react-native'; RN;",
  "import Image from 'react-native/Libraries/Image/Image'; Image;",
  "require('react-native').Image;",
  "import('expo/fetch');",
  "import { Asset } from 'expo-asset'; Asset;",
];

test('chaque accès au réseau est refusé, dans un écran, App.tsx, un store et la base', async () => {
  for (const file of [SCREEN, 'app/App.tsx', 'app/src/stores/extrait.ts', 'app/src/db/open.ts']) {
    for (const code of ATTEMPTS) assert.ok((await refusals(code, file)) > 0, `${file} : ${code}`);
  }
});

test('un import ordinaire passe', async () => {
  assert.equal(await refusals("import { Text, View } from 'react-native'; Text; View;"), 0);
  assert.equal(await refusals("import { uuid } from 'expo'; uuid;"), 0);
});

test('l’exception ne vaut que pour app/src/ai/models.ts', async () => {
  assert.equal(await refusals("fetch('/');", MODELS), 0);
  assert.equal(await refusals("import { fetch } from 'expo/fetch'; fetch;", MODELS), 0);
  assert.ok((await refusals("fetch('/');", 'app/src/ai/engine.ts')) > 0);
  assert.ok((await refusals("fetch('/');", 'app/src/screens/models.ts')) > 0);
});

test('les autres gardes tiennent toujours, dans un écran comme dans models.ts', async () => {
  for (const file of [SCREEN, MODELS]) {
    const svg = "import { SvgUri } from 'react-native-svg'; SvgUri;";
    assert.equal(await refusals(svg, file, /^.*react-native-svg :/), 1, file);
    assert.equal(await refusals("import { Demo } from './Demo'; Demo;", file, /démo/), 1, file);
    const sqlite = "import { openDatabaseAsync } from 'expo-sqlite'; openDatabaseAsync;";
    assert.equal(await refusals(sqlite, file, /expo-sqlite/), 1, file);
  }
});

test('les tests de l’app gardent le droit de simuler le réseau', async () => {
  const file = 'app/src/screens/Extrait.test.tsx';
  assert.equal(await refusals("import { Linking } from 'react-native'; Linking; fetch;", file), 0);
});
