import dgram from 'node:dgram';
import dns, { lookup } from 'node:dns';
import { get } from 'node:https';
import { Image, Linking } from 'react-native';

import { expectNoNetwork, takeNetworkAttempts } from './jest.network';

const URL_TEST = 'http://localhost/image.png';
const swallow = async (attempt: () => unknown) => {
  try {
    await attempt();
  } catch {
    // Avalée exprès : seul le relevé la voit encore.
  }
};

/** Le vrai module de React Native, que l'app reçoit sous ce nom. */
const realXhr = () => {
  const { default: Xhr } = jest.requireActual('react-native/Libraries/Network/XMLHttpRequest');
  const request = new Xhr();
  request.open('GET', URL_TEST);
  request.send();
};
const realWebSocket = () => {
  const { default: Ws } = jest.requireActual('react-native/Libraries/WebSocket/WebSocket');
  return new Ws('ws://localhost');
};

// `expo/fetch` part d'un tick à lui : la pile n'atteint pas l'appelant, l'adresse le désigne.
const FROM_EXPO = '\\(http://localhost/image\\.png\\)[^]*expo/build/winter/fetch';

test.each<[string, () => unknown, string?]>([
  ['fetch', () => fetch(URL_TEST)],
  ['XMLHttpRequest', () => new XMLHttpRequest()],
  ['WebSocket', () => new WebSocket('ws://localhost')],
  ['EventSource', () => new EventSource(URL_TEST)],
  ['navigator.sendBeacon', () => navigator.sendBeacon(URL_TEST)],
  ['net.Socket.connect', () => get('https://localhost')],
  ['dgram.Socket.send', () => dgram.createSocket('udp4').send('a', 9, 'localhost')],
  ['dns.lookup', () => lookup('localhost', () => {})],
  ['dns.Resolver.resolve4', () => new dns.Resolver().resolve4('localhost', () => {})],
  ['dns.promises.resolve', () => dns.promises.resolve('localhost')],
  ['Networking.sendRequest', realXhr],
  ['WebSocketModule.connect', realWebSocket],
  ['ImageLoader.prefetchImage', () => Image.prefetch(URL_TEST)],
  ['ImageLoader.getSize', () => Image.getSize(URL_TEST)],
  ['ExpoFetchModule.start', () => jest.requireActual('expo/fetch').fetch(URL_TEST), FROM_EXPO],
  ['Linking.openURL', () => Linking.openURL(URL_TEST)],
])(
  '%s : une tentative avalée est notée, et fait tomber le test',
  async (call, attempt, from = 'jest\\.network\\.test') => {
    await swallow(attempt);
    // Le message nomme l'appel, et la pile le fichier d'où il part.
    expect(expectNoNetwork).toThrow(
      new RegExp(`^1 tentative[^]* : ${call.replaceAll('.', '\\.')}\\b[^]*${from}`),
    );
    // Le relevé est vidé : le test suivant n'est pas accusé à sa place.
    expect(expectNoNetwork).not.toThrow();
  },
);

test('effacer les faux de Jest ou ses modules ne vide pas le relevé', async () => {
  await swallow(() => fetch(URL_TEST));
  jest.restoreAllMocks();
  jest.clearAllMocks();
  jest.resetModules();
  await swallow(() => fetch(URL_TEST));
  expect(takeNetworkAttempts()).toHaveLength(2);
});
