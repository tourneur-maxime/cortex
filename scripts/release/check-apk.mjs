// Contrôle l'APK construit, pas ses sources : signataire, identifiant, version, permissions, sauvegarde.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const all = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1]);

export const parseList = (text) =>
  text.split('\n').filter((line) => line.trim() !== '' && !line.startsWith('#'));

export const permissionsOf = (badging) =>
  [...new Set(all(badging, /^uses-permission[^:]*: name='([^']+)'/gm))].sort();

/** Rend la liste des écarts, vide si l'APK est conforme. */
export function checkApk({ badging, manifest, certs, expected }) {
  const problems = [];
  const same = (what, actual, wanted) => {
    if (actual !== wanted) problems.push(`${what} : « ${actual} », attendu « ${wanted} »`);
  };
  const attribute = (name) => all(badging, new RegExp(`^package:.*? ${name}='([^']*)'`, 'gm'))[0];
  same('Identifiant', attribute('name'), expected.package);
  same('versionName', attribute('versionName'), expected.version);
  same('versionCode', attribute('versionCode'), String(expected.versionCode));
  const signers = [...new Set(all(certs, /certificate SHA-256 digest: ([0-9a-f]{64})/g))];
  same('Certificat du signataire', signers.join(', '), expected.certificate);
  const permissions = permissionsOf(badging);
  const without = (list, other) => list.filter((name) => !other.includes(name));
  for (const name of without(permissions, expected.permissions))
    problems.push(`Permission inattendue : ${name}`);
  for (const name of without(expected.permissions, permissions))
    problems.push(`Permission attendue, absente : ${name}`);
  // Absent, l'attribut vaut « vrai » pour Android.
  const backup = all(manifest, /:allowBackup\(0x[0-9a-f]+\)=(\S+)/g);
  same('android:allowBackup', backup.join(', ') || 'absent', 'false');
  if (/^application-debuggable/m.test(badging)) problems.push('APK débogable');
  return problems;
}

if (import.meta.main) {
  const [apk, label] = process.argv.slice(2);
  const { expo } = JSON.parse(readFileSync('app/app.json', 'utf8'));
  const options = { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 };
  const tool = (name, ...args) => execFileSync(join(process.env.BUILD_TOOLS, name), args, options);
  const badging = tool('aapt2', 'dump', 'badging', apk);
  const certs = tool('apksigner', 'verify', '--print-certs', '--verbose', apk);
  const manifest = tool('aapt2', 'dump', 'xmltree', '--file', 'AndroidManifest.xml', apk);
  const permissions = permissionsOf(badging);
  console.log(`${badging}\n${certs}\nPermissions de l'APK :\n${permissions.join('\n')}`);

  const expected = {
    package: expo.android.package,
    version: expo.version,
    versionCode: expo.android.versionCode,
    certificate: process.env.CERTIFICATE_SHA256,
    permissions: parseList(readFileSync('scripts/release/expected-permissions.txt', 'utf8')),
  };
  const problems = checkApk({ badging, manifest, certs, expected });
  for (const problem of problems) console.log(`::error title=Contrôle de l'APK::${problem}`);
  if (problems.length > 0) process.exit(1);

  const summary = [
    `## ${label}`,
    '',
    `- Fichier : \`${apk.split('/').pop()}\` (${(statSync(apk).size / 1e6).toFixed(1)} Mo)`,
    `- SHA-256 de l'APK : \`${createHash('sha256').update(readFileSync(apk)).digest('hex')}\``,
    `- SHA-256 du certificat : \`${process.env.CERTIFICATE_SHA256}\``,
    `- Identifiant : \`${expo.android.package}\`, version ${expo.version} (${expo.android.versionCode})`,
    `- Permissions : ${permissions.map((name) => `\`${name}\``).join(', ') || 'aucune'}`,
    '',
  ].join('\n');
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
}
