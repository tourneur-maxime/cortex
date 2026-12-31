// Joue le contrôle de la clé avec le vrai keytool. Le keystore est la clé de debug publique du
// gabarit d'Expo : aucune clé n'est créée. Sans JDK (Mac du propriétaire), ces tests sont sautés.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const skip = spawnSync('keytool', ['-help']).status === 0 ? false : 'pas de JDK';
const template = (file) =>
  execFileSync('tar', ['-xzOf', 'node_modules/expo/template.tgz', `package/android/app/${file}`]);
// Rien n'est écrit ici : la valeur publique est lue dans le gabarit, les autres sont tirées au sort.
const published = /storePassword '(.*)'/.exec(template('build.gradle'))[1];
const random = () => randomBytes(12).toString('hex');

/** La même clé publique, mise par openssl dans un PKCS12 aux algorithmes par défaut de LibreSSL. */
function opensslKeystore(alias, chosen) {
  const cwd = mkdtempSync(join(tmpdir(), 'cortex-'));
  const env = { PATH: process.env.PATH, OLD: published, NEW: chosen };
  const run = (line) => execFileSync('sh', ['-c', line], { cwd, env, stdio: 'pipe' });
  writeFileSync(join(cwd, 'debug.jks'), template('debug.keystore'));
  run(
    'keytool -importkeystore -noprompt -srckeystore debug.jks -srcstorepass:env OLD -destkeystore java.p12 -deststoretype PKCS12 -deststorepass:env OLD',
  );
  run('openssl pkcs12 -in java.p12 -passin env:OLD -nodes -out bundle.txt');
  run(
    `openssl pkcs12 -export -legacy -certpbe PBE-SHA1-RC2-40 -keypbe PBE-SHA1-3DES -macalg sha1 -name ${alias} -in bundle.txt -passout env:NEW -out openssl.p12`,
  );
  return readFileSync(join(cwd, 'openssl.p12'), 'base64');
}

/** Lance le contrôle avec les valeurs justes, sauf celles de `change`. */
function check(change = {}) {
  const RUNNER_TEMP = mkdtempSync(join(tmpdir(), 'cortex-'));
  const good = {
    file: template('debug.keystore').toString('base64'),
    store: published,
    alias: 'androiddebugkey',
    key: published,
  };
  const given = { ...good, ...change };
  const env = {
    PATH: process.env.PATH,
    RUNNER_TEMP,
    SIGNING: 'release',
    ANDROID_KEYSTORE_BASE64: given.file,
    ANDROID_KEYSTORE_PASSWORD: given.store,
    ANDROID_KEY_ALIAS: given.alias,
    ANDROID_KEY_PASSWORD: given.key,
  };
  const run = spawnSync('scripts/release/sign-build.sh', ['check'], { env, encoding: 'utf8' });
  assert.equal(existsSync(join(RUNNER_TEMP, 'cortex-signing.keystore')), false);
  assert.equal(run.status, 1);
  return run.stdout;
}

test('un base64 corrompu est refusé, et le fichier effacé', () => {
  // Sans JDK aussi : le décodage passe avant keytool.
  assert.match(check({ file: `%%%${random()}` }), /pas du base64 valide/);
});

test('un fichier qui n’est pas un keystore est refusé', { skip }, () => {
  assert.match(check({ file: randomBytes(64).toString('base64') }), /ne s'ouvre pas/);
});

test('chaque secret faux a son message', { skip }, () => {
  assert.match(check({ store: random() }), /ne s'ouvre pas/);
  assert.match(check({ alias: random() }), /ne désigne aucune clé/);
  assert.match(check({ key: random() }), /n'ouvre pas la clé/);
});

test('une clé de debug aux secrets justes est refusée comme vraie clé', { skip }, () => {
  assert.match(check(), /clé de debug Android, refusée/);
});

test('Java ouvre un PKCS12 écrit par openssl, clé privée comprise', { skip }, () => {
  const alias = 'cle-de-release';
  const chosen = random();
  const good = { file: opensslKeystore(alias, chosen), store: chosen, alias, key: chosen };
  // Ce refus vient en dernier : le fichier, l'alias et la clé privée ont été lus.
  assert.match(check(good), /clé de debug Android, refusée/);
  assert.match(check({ ...good, key: random() }), /doit être égal/);
});
