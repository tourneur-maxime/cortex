/**
 * Lire un store quand l'écran a le focus, et dire où en est la lecture. Un changement fait ailleurs se
 * voit ensuite dans le store, sans relire.
 *
 * L'écran n'est affiché qu'une fois la navigation restaurée : les réglages passent donc toujours les
 * premiers dans la file de `storage`, et un départ sur un autre onglet ne lit rien ici.
 *
 * Points de défaillance :
 * - Lecture lente : « waiting », les onglets marchent. Muette plus de `SLOW_MS` : « slow ». Revenir sur
 *   l'écran ou dans l'app lance alors une autre lecture, derrière la première dans la file : pas de
 *   bouton, il ne débloquerait rien. Le refus tardif de l'ancienne est journalisé, sans effet à
 *   l'écran ; sa réponse, elle, affiche la liste, que la suivante remplace.
 * - Lecture refusée (`StorageError`) : journalisée, « refused », `read` réessaie. Revenir sur l'écran ou
 *   dans l'app réessaie aussi.
 * - Écran démonté pendant la lecture : la réponse remplit le store, le minuteur est annulé.
 */
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { type StoreApi, useStore } from 'zustand';

export const SLOW_MS = 5000;

type Readable = { loaded: boolean; load(): Promise<void> };
type Options = {
  store: Pick<StoreApi<Readable>, 'getState' | 'getInitialState' | 'subscribe'>;
  /** Le journal, si la lecture est refusée. */
  failure: string;
  /** L'arrivée sur l'écran ou dans l'app, puis le départ. Des fonctions stables. */
  onEnter?: () => void;
  onLeave?: () => void;
};

export function useReading({ store, failure, onEnter, onLeave }: Options) {
  const loaded = useStore(store, (state) => state.loaded);
  const [reading, setReading] = useState<'waiting' | 'slow' | 'refused'>('waiting');
  const slowTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastRead = useRef(0);

  const read = useCallback(async () => {
    if (slowTimer.current !== undefined || store.getState().loaded) return;
    const turn = ++lastRead.current;
    setReading('waiting');
    slowTimer.current = setTimeout(() => {
      slowTimer.current = undefined;
      setReading('slow');
    }, SLOW_MS);
    try {
      await store.getState().load();
    } catch (error) {
      console.error(failure, error);
      if (turn === lastRead.current) setReading('refused');
    }
    if (turn !== lastRead.current) return;
    clearTimeout(slowTimer.current);
    slowTimer.current = undefined;
  }, [store, failure]);

  useEffect(() => () => clearTimeout(slowTimer.current), []);

  useFocusEffect(
    useCallback(() => {
      const enter = () => {
        onEnter?.();
        void read();
      };
      enter();
      let here = true;
      // Rouvrir l'app le matin ne redonne pas le focus à l'écran : il ne l'avait pas perdu.
      const watch = AppState.addEventListener('change', (state) => {
        if (state === 'active') enter();
        else if (here) onLeave?.();
        here = state === 'active';
      });
      return () => {
        watch.remove();
        onLeave?.();
      };
    }, [read, onEnter, onLeave]),
  );

  return { reading: loaded ? ('done' as const) : reading, read };
}
