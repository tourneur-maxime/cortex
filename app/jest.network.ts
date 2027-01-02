// Couche 2 du test no-network (AGENTS.md 4.3) : pendant les tests, toute tentative de sortie est notée,
// puis refusée. Le refus seul ne suffit pas, un `catch` l'avale : zéro tentative est exigé après chaque test.
// Non vus : processus enfants, workers, et l'adresse donnée à un <Image>, que le natif seul charge.
import dgram from 'node:dgram';
import dns from 'node:dns';
import net from 'node:net';

const attempts: Error[] = [];

const note = (call: string, target: unknown) => {
  const where = typeof target === 'string' || target instanceof URL ? ` (${target})` : '';
  const attempt = new Error(`Connexion coupée pendant les tests : ${call}${where}`);
  attempts.push(attempt);
  return attempt;
};
// Une fonction simple, pas un jest.fn() : restoreAllMocks et clearAllMocks ne la touchent pas.
const refuse = (call: string) =>
  function (target?: unknown) {
    throw note(call, target);
  };
// Un rejet, comme la vraie : c'est la forme qu'un `.catch(() => {})` avale.
const reject = (call: string) => async (target?: unknown) => {
  throw note(call, target);
};

type Refusal = (call: string) => (target?: unknown) => unknown;

/** Remplace sans envelopper : les modules de Node sont partagés entre les fichiers d'un même worker. */
function cut(owner: object, name: string, names: string[], by: Refusal = refuse) {
  for (const key of names) {
    const value = by(`${name}.${key}`.replace(/^globalThis\./, ''));
    Object.defineProperty(owner, key, { value, configurable: true, writable: true });
  }
}
/** Un pont simulé qui change de nom ne doit pas sortir du relevé en silence. */
function cutBridge(owner: Record<string, unknown> | undefined, name: string, names: string[]) {
  const absent = names.filter((key) => typeof owner?.[key] !== 'function');
  if (!owner || absent.length > 0) throw new Error(`Pont réseau absent : ${name}.${absent}`);
  cut(owner, name, names);
}

cut(globalThis, 'globalThis', ['fetch'], reject);
cut(globalThis, 'globalThis', ['XMLHttpRequest', 'WebSocket', 'EventSource']);
cut(globalThis.navigator, 'navigator', ['sendBeacon']);

// http, https, http2 et tls passent par Socket.connect.
cut(net.Socket.prototype, 'net.Socket', ['connect']);
cut(dgram.Socket.prototype, 'dgram.Socket', ['bind', 'connect', 'send']);
const queries = (owner: object) =>
  Object.getOwnPropertyNames(owner).filter((key) => /^(lookup|resolve|reverse)/.test(key));
for (const [name, owner, by] of [
  ['dns', dns, refuse],
  ['dns.Resolver', dns.Resolver.prototype, refuse],
  ['dns.promises', dns.promises, reject],
  ['dns.promises.Resolver', dns.promises.Resolver.prototype, reject],
] as const) {
  cut(owner, name, queries(owner), by);
}

// Les ponts natifs du réseau que React Native et Expo simulent sous Jest.
type Bridges = Record<string, Record<string, unknown>>;
const native = jest.requireMock<{ default: Bridges }>(
  'react-native/Libraries/BatchedBridge/NativeModules',
).default;
// Chaque lecture d'ImageLoader rend un nouvel objet : on en garde un.
Object.defineProperty(native, 'ImageLoader', { value: native.ImageLoader, configurable: true });
cutBridge(native.Networking, 'Networking', ['sendRequest']);
cutBridge(native.WebSocketModule, 'WebSocketModule', ['connect', 'send', 'sendBinary']);
cutBridge(native.ImageLoader, 'ImageLoader', ['prefetchImage', 'getSize']);
const linking = jest.requireMock<{ default: Record<string, unknown> }>(
  'react-native/Libraries/Linking/Linking',
).default;
cutBridge(linking, 'Linking', ['openURL', 'sendIntent']);
type Expo = { modules: { ExpoFetchModule: { NativeRequest: { prototype: Bridges[string] } } } };
const { expo } = globalThis as unknown as { expo: Expo };
cutBridge(expo.modules.ExpoFetchModule.NativeRequest.prototype, 'ExpoFetchModule', ['start']);

/** Rend les tentatives notées, et vide le relevé. Pour les tests du relevé seulement. */
export const takeNetworkAttempts = () => attempts.splice(0).map((attempt) => attempt.message);

export function expectNoNetwork() {
  const seen = attempts.splice(0);
  if (seen.length === 0) return;
  const stacks = seen.map((attempt) => attempt.stack).join('\n\n');
  throw new Error(`${seen.length} tentative(s) réseau, zéro attendue (AGENTS.md 4.3) :\n${stacks}`);
}

afterEach(expectNoNetwork);
// Ce qui part après le dernier contrôle : démontage, fin d'un fichier.
afterAll(expectNoNetwork);
