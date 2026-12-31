import { pairs } from '@cortex/design-tokens';
import type { InitialState } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { SettingsState } from '../stores/useSettings';
import { Barriere } from './Barriere';
import { Navigation } from './Navigation';
import { createPositionMemory } from './position';

/** La navigation, rouverte là où l'utilisateur l'a laissée (voir `position.ts`). */
export function NavigationRestauree({ settings }: { settings: { getState: () => SettingsState } }) {
  const [memory] = useState(() => createPositionMemory(settings));
  const [start, setStart] = useState<{ from: InitialState | undefined }>();

  // `load` rend son nettoyage : une app démontée pendant la lecture n'attend plus rien.
  useEffect(() => memory.load((from) => setStart({ from })), [memory]);

  // Un fond uni le temps de lire : afficher Aujourd'hui d'abord ferait sauter l'écran ensuite.
  if (!start) return <View style={styles.waiting} />;
  return (
    <Barriere onError={memory.forget}>
      {(restarted) => (
        <Navigation
          initialState={restarted ? undefined : start.from}
          onStateChange={(state) => memory.save(state)}
        />
      )}
    </Barriere>
  );
}

const styles = StyleSheet.create({
  waiting: { flex: 1, backgroundColor: pairs.page.background },
});
