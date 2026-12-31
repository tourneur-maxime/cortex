import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkApk, parseList } from './check-apk.mjs';

const ID = 'io.github.tourneurmaxime.cortex';
const DIGEST = 'a'.repeat(64);
const expected = {
  package: ID,
  version: '0.0.0',
  versionCode: 1,
  certificate: DIGEST,
  permissions: parseList(readFileSync('scripts/release/expected-permissions.txt', 'utf8')),
};
const good = {
  badging: `package: name='${ID}' versionCode='1' versionName='0.0.0' platformBuildVersionName='17'
minSdkVersion:'24'
uses-permission: name='${ID}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'
application-label:'Cortex'`,
  manifest: `      E: application (line=20)
        A: http://schemas.android.com/apk/res/android:allowBackup(0x01010280)=false`,
  certs: `V2 Signer: certificate SHA-256 digest: ${DIGEST}
V2 Signer: public key SHA-256 digest: ${'b'.repeat(64)}`,
  expected,
};
const problems = (change) => checkApk({ ...good, ...change });

test('un APK conforme ne donne aucun écart', () => assert.deepEqual(problems({}), []));

test('une permission en plus est refusée, avec ou sans version maximale', () => {
  for (const line of [
    "uses-permission: name='android.permission.INTERNET'",
    "uses-permission: name='android.permission.INTERNET' maxSdkVersion='32'",
    "uses-permission-sdk-23: name='android.permission.INTERNET'",
  ]) {
    assert.deepEqual(problems({ badging: `${good.badging}\n${line}` }), [
      'Permission inattendue : android.permission.INTERNET',
    ]);
  }
});

test('une permission attendue mais absente est signalée', () => {
  const badging = good.badging.replace(/^uses-permission.*$/m, '');
  assert.match(problems({ badging })[0], /absente/);
});

test('la sauvegarde Android est refusée si elle est permise ou non précisée', () => {
  assert.match(problems({ manifest: good.manifest.replace('=false', '=true') })[0], /allowBackup/);
  assert.match(problems({ manifest: '' })[0], /« absent »/);
});

test('un autre signataire, ou aucun, est refusé', () => {
  assert.match(problems({ certs: good.certs.replace(DIGEST, 'c'.repeat(64)) })[0], /signataire/);
  assert.match(problems({ certs: '' })[0], /signataire/);
  assert.match(problems({ expected: { ...expected, certificate: undefined } })[0], /signataire/);
});

test('un autre identifiant, une autre version ou un APK débogable sont refusés', () => {
  assert.match(problems({ badging: good.badging.replace(ID, 'com.autre') })[0], /Identifiant/);
  assert.match(problems({ badging: good.badging.replace("'0.0.0'", "'9'") })[0], /versionName/);
  assert.match(problems({ badging: `${good.badging}\napplication-debuggable` })[0], /débogable/);
});
