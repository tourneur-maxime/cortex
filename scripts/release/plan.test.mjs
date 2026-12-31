import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { expectedVersionCode, placeOfCommit, planRelease } from './plan.mjs';

const { expo } = JSON.parse(readFileSync('app/app.json', 'utf8'));
const ALL = { ANDROID_A: true, ANDROID_B: true, ANDROID_C: true, ANDROID_D: true };
const NONE = { ANDROID_A: false, ANDROID_B: false, ANDROID_C: false, ANDROID_D: false };
const PARTIAL = { ...ALL, ANDROID_B: false };
const plan = (tag, secrets, change) =>
  planRelease({
    ...{ tag, secrets, version: '1.2.3', versionCode: 1002004, place: 'sur main' },
    ...change,
  });

test('un tag de version avec les quatre secrets signe avec la vraie clé', () => {
  assert.deepEqual(plan('v1.2.3', ALL), {
    signing: 'release',
    file: 'cortex-v1.2.3.apk',
    label: 'Version v1.2.3',
  });
});

test('un tag de version sans secrets est refusé, et le message les nomme', () => {
  assert.throws(() => plan('v1.2.3', NONE), {
    message:
      'Un tag de version exige les quatre secrets de signature. Il manque : ANDROID_A, ANDROID_B, ANDROID_C, ANDROID_D. Voir docs/release.md.',
  });
});

test('un secret manquant est refusé pour les deux sortes de tag', () => {
  assert.throws(() => plan('v1.2.3', PARTIAL), /Il manque : ANDROID_B\./);
  assert.throws(() => plan('v1.2.3-test.1', PARTIAL), /quatre secrets, ou aucun.*: ANDROID_B\./);
});

test("un tag d'essai sans secrets passe en clé de debug, et le nom le dit", () => {
  for (const tag of ['v1.2.3-test', 'v1.2.3-test.1', 'v1.2.3-test.12']) {
    const { signing, file, label } = plan(tag, NONE);
    assert.equal(signing, 'debug');
    assert.equal(file, `cortex-${tag}-ESSAI-cle-de-debug-non-distribuable.apk`);
    assert.equal(label, `ESSAI ${tag}, clé de debug, non distribuable`);
  }
});

test("un tag d'essai avec les secrets signe avec la vraie clé", () => {
  assert.equal(plan('v1.2.3-test.1', ALL).signing, 'release');
});

test('toute autre forme de tag est refusée, avec ou sans secrets', () => {
  const tags = ['v1.2', '1.2.3', 'v1.2.3-rc1', 'v1.2.3-testing', 'v1.2.3-rc-test.1', 'v01.2.3'];
  for (const tag of [...tags, 'v1.2.3-test.1\nsigning=release', 'v1.2.3-test.$(id)', 'v', '']) {
    for (const secrets of [ALL, NONE]) assert.throws(() => plan(tag, secrets), /Formes admises/);
  }
});

test("le tag doit annoncer la version d'app.json, essai compris", () => {
  assert.throws(
    () => plan('v1.2.4', ALL),
    /« v1\.2\.4 », mais app\/app\.json est en version 1\.2\.3/,
  );
  assert.throws(() => plan('v1.2.4-test.1', NONE), /est en version 1\.2\.3/);
});

test('versionCode monte à chaque version, sans collision', () => {
  const versions = ['0.0.0', '0.0.1', '0.0.2', '0.1.0', '0.999.999', '1.0.0', '1.0.1'];
  const codes = versions.map(expectedVersionCode);
  assert.deepEqual(codes, [1, 2, 3, 1001, 1000000, 1000001, 1000002]);
  assert.throws(() => plan('v1.2.3', ALL, { versionCode: 7 }), /vaut 7, attendu 1002004/);
});

test('versionCode ne dépasse pas 2 100 000 000', () => {
  assert.equal(expectedVersionCode('2099.999.999'), 2_100_000_000);
  const change = { version: '2100.0.0', versionCode: 2_100_000_001 };
  assert.throws(() => plan('v2100.0.0', ALL, change), /Version 2100\.0\.0 trop grande/);
});

test("un tag de version hors de main est refusé, un tag d'essai passe", () => {
  for (const place of ['hors de main', 'main introuvable', undefined]) {
    assert.throws(() => plan('v1.2.3', ALL, { place }), /se pose sur un commit de main/);
    assert.equal(plan('v1.2.3-test.1', ALL, { place }).signing, 'release');
    assert.equal(plan('v1.2.3-test.1', NONE, { place }).signing, 'debug');
  }
});

test('la place du commit se lit dans git', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'cortex-'));
  const git = (...args) => execFileSync('git', args, { cwd, stdio: 'pipe' });
  const commit = (name) =>
    git('-c', 'user.name=t', '-c', 'user.email=t@t.test', 'commit', '--allow-empty', '-m', name);
  git('init');
  commit('un');
  assert.equal(placeOfCommit(cwd), 'main introuvable');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  assert.equal(placeOfCommit(cwd), 'sur main');
  commit('deux');
  assert.equal(placeOfCommit(cwd), 'hors de main');
  // main a avancé depuis le commit tagué : il en fait toujours partie.
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  git('checkout', '--detach', 'HEAD~1');
  assert.equal(placeOfCommit(cwd), 'sur main');
});

test('en ligne de commande, un tag de version sans secrets sort en erreur', () => {
  const GITHUB_REF_NAME = `v${expo.version}`;
  const env = { PATH: process.env.PATH, GITHUB_REF_NAME, HAS_KEY_ALIAS: 'false' };
  const run = spawnSync(process.execPath, ['scripts/release/plan.mjs'], { env, encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.match(run.stdout, /^::error title=Règle des tags::.*ANDROID_KEYSTORE_BASE64/m);
});

test("app.json porte le versionCode de sa version : l'oubli se voit en PR, pas au tag", () => {
  assert.equal(expo.android.versionCode, expectedVersionCode(expo.version));
});
