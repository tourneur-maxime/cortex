// Sous Jest, aucun natif ne donne les zones sûres, et SafeAreaProvider n'affiche rien sans elles.
// Haut et bas non nuls et différents, comme un téléphone à encoche tenu droit.
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  initialWindowMetrics: {
    frame: { x: 0, y: 0, width: 320, height: 640 },
    insets: { top: 47, bottom: 34, left: 0, right: 0 },
  },
}));

// Dans les tests, `fetch` et toute connexion TCP de Node (http, https, http2, net, tls) échouent au lieu
// de sortir. Ne sont pas coupés : UDP, DNS, processus enfants et workers. Jest n'a pas XMLHttpRequest.
// La preuve sur l'app elle-même reste le test no-network (B6).
const offline = () => {
  throw new Error('Connexion coupée pendant les tests');
};
globalThis.fetch = offline;
jest.requireActual<typeof import('node:net')>('node:net').Socket.prototype.connect = offline;
