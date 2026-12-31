// Joue le contrôle de la clé avec le vrai keytool. Le keystore est la clé de debug publique du
// gabarit d'Expo : aucune clé n'est créée. Sans JDK (Mac du propriétaire), ces tests sont sautés.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const skip = spawnSync('keytool', ['-help']).status === 0 ? false : 'pas de JDK';
const archive = ['-xzOf', 'node_modules/expo/template.tgz', 'package/android/app/debug.keystore'];
const keystore = () => execFileSync('tar', archive).toString('base64');

/** La même clé publique, mise par openssl dans un PKCS12 aux algorithmes par défaut de LibreSSL. */
function opensslKeystore() {
  const cwd = mkdtempSync(join(tmpdir(), 'cortex-'));
  const run = (line) => execFileSync('sh', ['-c', line], { cwd, stdio: 'pipe' });
  writeFileSync(join(cwd, 'debug.jks'), keystore(), 'base64');
  run(
    'keytool -importkeystore -noprompt -srckeystore debug.jks -srcstorepass android -destkeystore java.p12 -deststoretype PKCS12 -deststorepass android',
  );
  run('openssl pkcs12 -in java.p12 -passin pass:android -nodes -out key.pem');
  run(
    'openssl pkcs12 -export -legacy -certpbe PBE-SHA1-RC2-40 -keypbe PBE-SHA1-3DES -macalg sha1 -name cortex -in key.pem -passout pass:android -out openssl.p12',
  );
  return readFileSync(join(cwd, 'openssl.p12'), 'base64');
}

function check(secrets) {
  const RUNNER_TEMP = mkdtempSync(join(tmpdir(), 'cortex-'));
  const env = {
    PATH: process.env.PATH,
    RUNNER_TEMP,
    SIGNING: 'release',
    ANDROID_KEYSTORE_BASE64: keystore(),
    ANDROID_KEYSTORE_PASSWORD: 'android',
    ANDROID_KEY_ALIAS: 'androiddebugkey',
    ANDROID_KEY_PASSWORD: 'android',
    ...secrets,
  };
  const run = spawnSync('scripts/release/sign-build.sh', ['check'], { env, encoding: 'utf8' });
  assert.equal(existsSync(join(RUNNER_TEMP, 'cortex-signing.keystore')), false);
  assert.equal(run.status, 1);
  return run.stdout;
}

test('un base64 corrompu est refusé, et le fichier effacé', () => {
  // Sans JDK aussi : le décodage passe avant keytool.
  assert.match(check({ ANDROID_KEYSTORE_BASE64: '%%%' }), /pas du base64 valide/);
});

test('un fichier qui n’est pas un keystore est refusé', { skip }, () => {
  assert.match(check({ ANDROID_KEYSTORE_BASE64: 'Y29ydGV4' }), /ne s'ouvre pas/);
});

test('chaque secret faux a son message', { skip }, () => {
  assert.match(check({ ANDROID_KEYSTORE_PASSWORD: 'mauvais' }), /ne s'ouvre pas/);
  assert.match(check({ ANDROID_KEY_ALIAS: 'inconnu' }), /ne désigne aucune clé/);
  assert.match(check({ ANDROID_KEY_PASSWORD: 'mauvais' }), /n'ouvre pas la clé/);
});

test('une clé de debug aux secrets justes est refusée comme vraie clé', { skip }, () => {
  assert.match(check({}), /clé de debug Android, refusée/);
});

test('Java ouvre un PKCS12 écrit par openssl, clé privée comprise', { skip }, () => {
  const secrets = { ANDROID_KEYSTORE_BASE64: opensslKeystore(), ANDROID_KEY_ALIAS: 'cortex' };
  // Ce refus vient en dernier : le fichier, l'alias et la clé privée ont été lus.
  assert.match(check(secrets), /clé de debug Android, refusée/);
  assert.match(check({ ...secrets, ANDROID_KEY_PASSWORD: 'mauvais' }), /doit être égal/);
});
