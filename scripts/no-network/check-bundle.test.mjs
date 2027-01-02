import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseList } from '../release/check-apk.mjs';
import { checkBundle, checkConfig, modulesOf, readOnly, run } from './check-bundle.mjs';

const RN_FETCH = '/node_modules/react-native/Libraries/Network/fetch.js';
const SVG_FETCH = '/node_modules/react-native-svg/src/utils/fetchData.ts';
const MODELS = '/app/src/ai/models.ts';
const SCREEN = '/app/src/screens/Inbox.tsx';
const expected = [SVG_FETCH, RN_FETCH];
const good = {
  '/app/App.tsx': 'r(d[0]).Text',
  [RN_FETCH]: 'e.fetch=fetch',
  '/node_modules/react/index.js': 'e.createElement=1',
  [SVG_FETCH]: 'e.fetchText=1',
};

/** Un petit export : une ligne d'amorce, puis un module par ligne, comme Metro. */
function build(sources) {
  const paths = ['\0polyfill:environment-variables', ...Object.keys(sources)];
  const lines = Object.values(sources).map((code) => `__d(function(g,r,i,a,m,e,d){${code}});`);
  const sections = paths.map((path, line) => ({
    offset: { line, column: 0 },
    map: { version: 3, sources: [path], names: [], mappings: '' },
  }));
  return ['var amorce;', ...lines, '__r(0);'].join('\n').concat('|', JSON.stringify({ sections }));
}
const read = (sources) => modulesOf(...build(sources).split(/\|(?=\{"sections")/));
const problems = (change, list = expected) =>
  checkBundle(read({ ...good, ...change }), list).problems;

test('un bundle conforme ne donne aucun écart, et dit ce qu’il a lu', () => {
  const { app, network, problems: none } = checkBundle(read(good), expected);
  assert.deepEqual(none, []);
  assert.deepEqual(network, expected);
  assert.equal(app.length, 1);
});

test('une API réseau dans le code de l’app est refusée, sauf dans models.ts', () => {
  const codes = [
    "fetch('/').catch(()=>{})",
    "globalThis['fetch']('/')",
    'new XMLHttpRequest',
    'new WebSocket(u)',
    'navigator.sendBeacon(u)',
    'r(d[0]).Image',
    'r(d[0]).Asset.loadAsync(u)',
    'r(d[0]).Linking.openURL(u)',
    'r(d[0]).NativeModules.Autre.send()',
    "r(d[0]).requireNativeModule('Autre')",
  ];
  for (const code of codes) {
    assert.match(problems({ [SCREEN]: code })[0], /Inbox\.tsx : « .+ » touche au réseau/, code);
    assert.equal(problems({ '/packages/design-tokens/index.ts': code }).length, 1, code);
    assert.deepEqual(problems({ [MODELS]: code }), [], code);
  }
  assert.deepEqual(problems({ [SCREEN]: 'var ImageDeFond="une image partagée"' }), []);
});

test('un module réseau en plus ou en moins est nommé, avec la marche à suivre', () => {
  for (const path of ['/node_modules/autre/upload.js', '/app/node_modules/autre/index.js']) {
    const [added, help] = problems({ [path]: 'new XMLHttpRequest' });
    assert.equal(added, `Module réseau nouveau : ${path}`);
    assert.match(help, /--update/);
  }
  const fewer = problems({ [SVG_FETCH]: 'e.autre=1' }, [...expected, '/node_modules/parti/a.js']);
  assert.equal(fewer[0], 'Module réseau attendu, absent : /node_modules/parti/a.js');
});

test('un contrôle qui ne trouve rien à contrôler échoue', () => {
  const { '/app/App.tsx': _, ...withoutApp } = good;
  assert.match(checkBundle(read(withoutApp), expected).problems[0], /introuvable/);
  assert.match(problems({}, [])[0], /vide/);
  const noNetwork = read({ '/app/App.tsx': 'x', '/node_modules/react/index.js': 'y' });
  assert.match(checkBundle(noNetwork, expected).problems[0], /vide/);
});

test('un source map d’une autre forme est refusé', () => {
  const [bundle, map] = build(good).split(/\|(?=\{"sections")/);
  const sections = JSON.parse(map).sections;
  const other = (change) => () => modulesOf(bundle, JSON.stringify(change));
  assert.throws(other({ version: 3, sources: ['/app/App.tsx'] }), /sans sections/);
  assert.throws(other({ sections: [] }), /sans sections/);
  assert.throws(other({ sections: sections.slice(0, -1).toSpliced(2, 1) }), /modules lus sur/);
  const two = sections.with(1, { ...sections[1], map: { sources: ['a', 'b'] } });
  assert.throws(other({ sections: two }), /une source attendue/);
  assert.throws(() => modulesOf('', map), /pas de code/);
  assert.throws(() => modulesOf(bundle, '{'), SyntaxError);
});

test('INTERNET reste bloquée dans app.json et absente des permissions attendues', () => {
  const appJson = JSON.parse(readFileSync('app/app.json', 'utf8'));
  const list = parseList(readFileSync('scripts/release/expected-permissions.txt', 'utf8'));
  const internet = 'android.permission.INTERNET';
  assert.deepEqual(checkConfig(appJson, list), []);
  assert.match(checkConfig(appJson, [...list, internet])[0], /est attendue/);
  appJson.expo.android.blockedPermissions = ['android.permission.VIBRATE'];
  assert.match(checkConfig(appJson, list)[0], /blockedPermissions/);
  assert.match(checkConfig({}, list)[0], /blockedPermissions/);
});

test('un export en échec, introuvable ou sans fin est une erreur', async () => {
  const node = (code, limit) => run(process.execPath, ['-e', code], tmpdir(), limit);
  await node('').done;
  await assert.rejects(node('process.exit(3)').done, /code 3/);
  await assert.rejects(node('setInterval(() => {}, 1000)', 200).done, /pas fini en 0\.2 s/);
  await assert.rejects(run('commande-absente', [], tmpdir()).done, /ENOENT/);
});

test('zéro ou deux bundles, ou un source map absent, sont refusés', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'cortex-bundles-'));
  t.after(() => rmSync(folder, { recursive: true }));
  assert.throws(() => readOnly(folder, '**/*.js.map'), /^Error: Format inattendu.*0 fichier/);
  writeFileSync(join(folder, 'a.js'), 'a');
  assert.equal(readOnly(folder, '**/*.js'), 'a');
  writeFileSync(join(folder, 'b.js'), 'b');
  assert.throws(() => readOnly(folder, '**/*.js'), /2 fichier/);
});

test('une interruption arrête l’export et efface le dossier temporaire', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'cortex-interruption-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const env = { ...process.env, TMPDIR: folder };
  const child = spawn(process.execPath, ['scripts/no-network/check-bundle.mjs'], { env });
  const exit = once(child, 'exit');
  // « Starting Metro Bundler » : l'export tourne, son dossier existe.
  await once(child.stdout, 'data');
  assert.equal(readdirSync(folder).length, 1);
  child.kill('SIGTERM');
  assert.deepEqual(await exit, [130, null]);
  assert.deepEqual(readdirSync(folder), []);
});
