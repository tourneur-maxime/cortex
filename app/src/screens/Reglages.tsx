import { Page } from '../components/Page';

/** Écran provisoire, jusqu'à B6. En développement, il porte aussi la vitrine des composants. */
export function Reglages() {
  // Le `require` vit dans une branche `__DEV__` : Metro la retire en production, et la démo avec.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Demo = __DEV__ ? (require('./Demo') as typeof import('./Demo')).Demo : null;
  return (
    <Page title="Réglages" text="Tes préférences se régleront ici.">
      {Demo && <Demo />}
    </Page>
  );
}
