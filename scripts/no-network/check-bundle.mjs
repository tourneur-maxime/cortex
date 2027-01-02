// Couches 3 et 4 du test no-network (AGENTS.md 4.3) : la configuration, puis le bundle Android livré.
//
// Points de défaillance, tous rouges :
// - export en erreur, ou qui ne finit pas (EXPORT_LIMIT_MS) : son groupe de processus est arrêté ;
// - export sans bundle ou sans source map, ou plusieurs : refusé, on ne saurait pas quoi lire ;
// - source map illisible ou d'une autre forme, bundle découpé autrement : « format inattendu » ;
// - app ou module réseau introuvable dans ce qui est lu : rien n'a été contrôlé, donc rouge ;
// - fichier attendu absent ou vide : rouge, il ne se recrée pas tout seul ;
// - interruption (Ctrl-C, SIGTERM) : export arrêté, dossier temporaire effacé. Après un SIGKILL il reste,
//   dans le dossier temporaire du système.
// Rien n'est téléchargé (EXPO_OFFLINE). Le cache de Metro va aussi dans le dossier temporaire : tout est relu.
import { spawn } from 'node:child_process';
import { globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseList } from '../release/check-apk.mjs';

const EXPECTED = 'scripts/no-network/expected-network-modules.txt';
const PERMISSIONS = 'scripts/release/expected-permissions.txt';
const MODELS = '/app/src/ai/models.ts';
const EXPORT_LIMIT_MS = 10 * 60_000;

// Un module touche au réseau si son chemin dans son paquet, ou son code livré, porte un de ces mots.
// Le code livré n'a ni commentaires ni types, mais garde les noms globaux, les propriétés et les textes.
const NETWORK_PATH = /fetch|network|socket|xhr|http|download|upload/i;
const NETWORK_CODE =
  /fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|WebTransport|RTCPeerConnection|Networking|download|upload/i;
// Dans le code de Cortex, aussi ce qui charge ou ouvre une adresse, ou donne le natif sans paquet.
const APP_CODE =
  /\b(Image|ImageBackground|Linking|Share|NativeModules|TurboModuleRegistry|require(Optional)?NativeModule)\b/;

const unexpected = (why) => new Error(`Format inattendu, rien n'est prouvé : ${why}`);

/** Les modules du bundle : leur chemin depuis la racine du dépôt, et leur code livré. */
export function modulesOf(bundle, map) {
  const { sections } = JSON.parse(map);
  if (!Array.isArray(sections) || sections.length === 0)
    throw unexpected('source map sans sections');
  const lines = bundle.split('\n');
  const modules = sections.map(({ offset, map: { sources } }, i) => {
    if (sources?.length !== 1) throw unexpected(`section ${i} : une source attendue`);
    const code = lines.slice(offset.line, sections[i + 1]?.offset.line).join('\n');
    if (code === '') throw unexpected(`${sources[0]} n'a pas de code`);
    return { path: sources[0].replace('\0', ''), code };
  });
  const defined = lines.filter((line) => line.startsWith('__d(')).length;
  const read = modules.filter(({ code }) => code.startsWith('__d(')).length;
  if (defined === 0 || read !== defined) throw unexpected(`${read} modules lus sur ${defined}`);
  return modules;
}

/** Rend les modules réseau des dépendances, et la liste des écarts, vide si le bundle est conforme. */
export function checkBundle(modules, expected) {
  const isDependency = ({ path }) => path.includes('/node_modules/') || !path.startsWith('/');
  const app = modules.filter((module) => !isDependency(module));
  const network = modules
    .filter(isDependency)
    .filter(
      ({ path, code }) =>
        NETWORK_PATH.test(path.split('/node_modules/').pop()) || NETWORK_CODE.test(code),
    )
    .map(({ path }) => path)
    .sort();
  const problems = [];
  if (!app.some(({ path }) => path === '/app/App.tsx')) {
    problems.push("Le code de l'app est introuvable dans le bundle : rien n'est contrôlé.");
  }
  if (network.length === 0 || expected.length === 0) {
    problems.push(
      'Liste des modules réseau vide : React Native en a toujours, rien n’est contrôlé.',
    );
  }
  for (const { path, code } of app) {
    const [word] = NETWORK_CODE.exec(code) ?? APP_CODE.exec(code) ?? [];
    if (word && path !== MODELS) {
      problems.push(`${path} : « ${word} » touche au réseau, permis dans ${MODELS} seulement.`);
    }
  }
  const added = network.filter((path) => !expected.includes(path));
  const removed = expected.filter((path) => !network.includes(path));
  problems.push(...added.map((path) => `Module réseau nouveau : ${path}`));
  problems.push(...removed.map((path) => `Module réseau attendu, absent : ${path}`));
  if (added.length + removed.length > 0) {
    problems.push(
      `Lis ces modules. Si Cortex n'appelle rien d'eux : \`npm run test:no-network -- --update\`, puis justifie ${EXPECTED} dans la PR.`,
    );
  }
  return { app, network, problems };
}

/** Android refuse tout accès au réseau à une app sans INTERNET : c'est la vraie preuve. */
export function checkConfig(appJson, permissions) {
  const internet = 'android.permission.INTERNET';
  const problems = [];
  if (!appJson.expo?.android?.blockedPermissions?.includes(internet)) {
    problems.push(`app/app.json : ${internet} n'est plus dans blockedPermissions.`);
  }
  if (permissions.includes(internet)) problems.push(`${PERMISSIONS} : ${internet} est attendue.`);
  return problems;
}

/** Exporte dans `folder`. Rend la fin de l'export, et de quoi l'arrêter avec ses workers. */
export function run(command, args, { folder, limit = EXPORT_LIMIT_MS }) {
  const env = { ...process.env, TMPDIR: folder, EXPO_OFFLINE: '1', EXPO_NO_TELEMETRY: '1' };
  const child = spawn(command, args, { cwd: 'app', env, stdio: 'inherit', detached: true });
  const stop = () => {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch {
      // Déjà fini.
    }
  };
  const done = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      stop();
      reject(new Error(`L'export n'a pas fini en ${limit / 1000} s.`));
    }, limit);
    const failed = (why) => reject(new Error(`L'export a échoué (${why}).`));
    child.on('error', ({ message }) => failed(message));
    child.on('exit', (code, signal) => (code === 0 ? resolve() : failed(signal ?? `code ${code}`)));
    child.on('close', () => clearTimeout(timer));
  });
  return { done, stop };
}

/** Le seul fichier de ce motif, lu. */
export function readOnly(folder, pattern) {
  const files = globSync(pattern, { cwd: folder });
  if (files.length !== 1) throw unexpected(`${files.length} fichier(s) ${pattern}, un attendu`);
  return readFileSync(join(folder, files[0]), 'utf8');
}

async function exported() {
  const folder = mkdtempSync(join(tmpdir(), 'cortex-no-network-'));
  const cli = createRequire(join(process.cwd(), 'app/package.json')).resolve('expo/bin/cli');
  const options = ['--platform', 'android', '--no-bytecode', '--source-maps'];
  const output = join(folder, 'export');
  const { done, stop } = run(
    process.execPath,
    [cli, 'export', ...options, '--output-dir', output],
    {
      folder,
    },
  );
  const clean = () => {
    stop();
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  };
  const interrupted = () => {
    clean();
    process.exit(130);
  };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, interrupted);
  try {
    await done;
    return modulesOf(readOnly(output, '**/*.js'), readOnly(output, '**/*.js.map'));
  } finally {
    clean();
  }
}

if (import.meta.main) {
  const permissions = parseList(readFileSync(PERMISSIONS, 'utf8'));
  const config = checkConfig(JSON.parse(readFileSync('app/app.json', 'utf8')), permissions);
  const text = readFileSync(EXPECTED, 'utf8');
  const modules = await exported();
  const first = checkBundle(modules, parseList(text));
  const update = process.argv.includes('--update');
  if (update) {
    const header = text.split('\n').filter((line) => line.startsWith('#'));
    writeFileSync(EXPECTED, [...header, ...first.network, ''].join('\n'));
    console.log(`${EXPECTED} réécrit : relis son diff.`);
  }
  const { app, network, problems } = update ? checkBundle(modules, first.network) : first;
  console.log(
    `${modules.length} modules lus : ${app.length} de l'app, ${modules.length - app.length} des dépendances, dont ${network.length} touchent au réseau.`,
  );
  for (const problem of [...config, ...problems]) {
    console.log(`::error title=Test no-network::${problem}`);
  }
  if (config.length + problems.length > 0) process.exit(1);
  console.log('Aucune API réseau dans le code de l’app hors de models.ts. INTERNET reste bloquée.');
}
