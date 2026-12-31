// Règle des tags (docs/release.md) : ce qu'un tag a le droit de produire, avant tout build.
import { appendFileSync, readFileSync } from 'node:fs';

const TAG = /^v((0|[1-9]\d*)\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2}))(-test(\.\d+)?)?$/;

/** 1.2.3 donne 1002003. 0.0.0 donne 1 : Android refuse 0. */
export function expectedVersionCode(version) {
  const [major, minor, patch] = version.split('.').map(Number);
  return Math.max(1, major * 1_000_000 + minor * 1_000 + patch);
}

/** `secrets` : { NOM: présent ou non }. Les valeurs n'arrivent jamais ici. */
export function planRelease({ tag, version, versionCode, secrets }) {
  const match = TAG.exec(tag);
  if (!match) {
    throw new Error(
      `Tag « ${tag} » refusé. Formes admises : v1.2.3 (version) ou v1.2.3-test.1 (essai).`,
    );
  }
  if (match[1] !== version) {
    throw new Error(
      `Le tag « ${tag} » annonce ${match[1]}, app/app.json contient ${version}. Aligne expo.version, puis pose un nouveau tag.`,
    );
  }
  if (versionCode !== expectedVersionCode(version)) {
    throw new Error(
      `expo.android.versionCode vaut ${versionCode}, attendu ${expectedVersionCode(version)} pour ${version} (app/app.json).`,
    );
  }
  const isTest = match[5] !== undefined;
  const missing = Object.keys(secrets).filter((name) => !secrets[name]);
  const none = missing.length === Object.keys(secrets).length;
  if (missing.length > 0 && !(isTest && none)) {
    const rule = isTest
      ? "Un tag d'essai demande les quatre secrets, ou aucun."
      : 'Un tag de version exige les quatre secrets de signature.';
    throw new Error(`${rule} Il manque : ${missing.join(', ')}. Voir docs/release.md.`);
  }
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
  try {
    const plan = planRelease({
      tag: process.env.GITHUB_REF_NAME ?? '',
      version: expo.version,
      versionCode: expo.android.versionCode,
      secrets: Object.fromEntries(secrets),
    });
    console.log(plan);
    const lines = Object.entries(plan).map(([key, value]) => `${key}=${value}\n`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, lines.join(''));
  } catch (error) {
    console.log(`::error title=Règle des tags::${error.message}`);
    process.exitCode = 1;
  }
}
