import { pairs } from '@cortex/design-tokens';
import type { InitialState } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { endOnboarding, needsOnboarding } from '../lib/onboarding';
import { SAME_TAP_MS } from '../lib/useToday';
import { Accueil } from '../screens/Accueil';
import type { SettingsState } from '../stores/useSettings';
import { Barriere } from './Barriere';
import { Navigation } from './Navigation';
import { createPositionMemory } from './position';

type Start = { from: InitialState | undefined; stage: 'accueil' | 'arrivée' | 'app' };

/**
 * La navigation, rouverte là où l'utilisateur l'a laissée (voir `position.ts`), ou d'abord l'accueil, au
 * premier lancement (voir `onboarding.ts`).
 */
export function NavigationRestauree({ settings }: { settings: { getState: () => SettingsState } }) {
  const [memory] = useState(() => createPositionMemory(settings));
  const [start, setStart] = useState<Start>();

  // `load` rend son nettoyage : une app démontée pendant la lecture n'attend plus rien.
  useEffect(
    () =>
      memory.load((from) =>
        setStart({ from, stage: needsOnboarding(settings.getState()) ? 'accueil' : 'app' }),
      ),
    [memory, settings],
  );

  // L'accueil vient de partir : un second appui le visait encore, pas l'onglet arrivé sous le doigt.
  useEffect(() => {
    if (start?.stage !== 'arrivée') return;
    const timer = setTimeout(() => setStart({ ...start, stage: 'app' }), SAME_TAP_MS);
    return () => clearTimeout(timer);
  }, [start]);

  // Un fond uni le temps de lire : afficher Aujourd'hui d'abord ferait sauter l'écran ensuite.
  if (!start) return <View style={styles.waiting} />;
  // Sa propre barrière : s'il plante, l'app s'ouvre à la place gardée, que `memory.forget` effacerait.
  if (start.stage === 'accueil')
    return (
      <Barriere key="accueil" onError={() => setStart({ ...start, stage: 'app' })}>
        {() => (
          <Accueil
            onLeave={(chosen) => {
              setStart({ ...start, stage: 'arrivée' });
              void endOnboarding(settings.getState(), chosen);
            }}
          />
        )}
      </Barriere>
    );
  return (
    <Barriere onError={memory.forget}>
      {(restarted) => (
        <View style={styles.app} pointerEvents={start.stage === 'arrivée' ? 'none' : 'auto'}>
          <Navigation
            initialState={restarted ? undefined : start.from}
            onStateChange={(state) => memory.save(state)}
          />
        </View>
      )}
    </Barriere>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1 },
  waiting: { flex: 1, backgroundColor: pairs.page.background },
});
