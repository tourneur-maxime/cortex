// Règle des tags (docs/release.md) : ce qu'un tag a le droit de produire, avant tout build.
import { spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';

const TAG = /^v((0|[1-9]\d*)\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2}))(-test(\.\d+)?)?$/;
const FORMS =
  "Formes admises : v1.2.3 (version) ou v1.2.3-test.1 (essai), mineur et correctif jusqu'à 999.";

/** Strictement croissant avec la version. Le + 1 : Android refuse 0, que donnerait 0.0.0. */
export function expectedVersionCode(version) {
  const [major, minor, patch] = version.split('.').map(Number);
  const code = major * 1_000_000 + minor * 1_000 + patch + 1;
  if (code <= 2_100_000_000) return code; // maximum de Google Play
  throw new Error(`Version ${version} trop grande : versionCode ${code}, maximum 2100000000.`);
}

/** Place du commit tagué : « sur main », « hors de main », ou « main introuvable ». */
export function placeOfCommit(cwd = '.') {
  const args = ['merge-base', '--is-ancestor', 'HEAD', 'origin/main'];
  return ['sur main', 'hors de main'][spawnSync('git', args, { cwd }).status] ?? 'main introuvable';
}

/** `secrets` : { NOM: présent ou non }. Les valeurs n'arrivent jamais ici. */
export function planRelease({ tag, version, versionCode, secrets, place }) {
  const refuse = (message) => {
    throw new Error(`${message} Voir docs/release.md.`);
  };
  const match = TAG.exec(tag);
  if (!match) refuse(`Tag « ${tag} » refusé. ${FORMS}`);
  if (match[1] !== version) refuse(`Tag « ${tag} », mais app/app.json est en version ${version}.`);
  const code = expectedVersionCode(version);
  if (versionCode !== code)
    refuse(`versionCode vaut ${versionCode}, attendu ${code} (${version}).`);
  const isTest = match[5] !== undefined;
  const missing = Object.keys(secrets).filter((name) => !secrets[name]);
  const none = missing.length === Object.keys(secrets).length;
  const rule = isTest
    ? "Un tag d'essai demande les quatre secrets, ou aucun."
    : 'Un tag de version exige les quatre secrets de signature.';
  if (missing.length > 0 && !(isTest && none)) refuse(`${rule} Il manque : ${missing.join(', ')}.`);
  if (!isTest && place !== 'sur main')
    refuse(`Un tag de version se pose sur un commit de main. « ${tag} » : ${place}.`);
  const kind = none ? 'clé de debug, non distribuable' : 'vraie clé';
  const suffix = none ? '-ESSAI-cle-de-debug-non-distribuable' : '-ESSAI-vraie-cle';
  return {
    signing: none ? 'debug' : 'release',
    file: `cortex-${tag}${isTest ? suffix : ''}.apk`,
    label: isTest ? `ESSAI ${tag}, ${kind}` : `Version ${tag}`,
  };
}

if (import.meta.main) {
  const { expo } = JSON.parse(readFileSync('app/app.json', 'utf8'));
  const names = ['KEYSTORE_BASE64', 'KEYSTORE_PASSWORD', 'KEY_ALIAS', 'KEY_PASSWORD'];
  const secrets = names.map((name) => [`ANDROID_${name}`, process.env[`HAS_${name}`] === 'true']);
  const place = placeOfCommit();
  console.log(`Commit tagué : ${place}`);
  try {
    const plan = planRelease({
      tag: process.env.GITHUB_REF_NAME ?? '',
      version: expo.version,
      versionCode: expo.android.versionCode,
      secrets: Object.fromEntries(secrets),
      place,
    });
    console.log(plan);
    const lines = Object.entries(plan).map(([key, value]) => `${key}=${value}\n`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, lines.join(''));
  } catch (error) {
    console.log(`::error title=Règle des tags::${error.message}`);
    process.exitCode = 1;
  }
}
