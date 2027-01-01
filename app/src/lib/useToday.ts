/**
 * Ce qui fait vivre Aujourd'hui : lire les tâches, cocher, suivre la date.
 *
 * La lecture part quand l'écran a le focus, pas au montage de l'app. Il n'est affiché qu'une fois la
 * navigation restaurée : la lecture des réglages passe donc toujours la première dans la file de
 * `storage`, et un départ sur un autre onglet ne lit rien ici. Une fois lues, les tâches vivent dans le
 * store : un changement fait ailleurs se voit au retour, sans relire.
 *
 * Points de défaillance :
 * - Lecture lente : texte d'attente, les onglets marchent. Muette plus de `SLOW_READ_MS` : le texte le
 *   dit et propose de rouvrir l'app. Pas de bouton : un nouvel essai attendrait derrière le premier.
 *   Une réponse tardive affiche la liste.
 * - Lecture refusée (`StorageError`) : journalisée, texte neutre et bouton pour réessayer. Revenir sur
 *   l'écran ou dans l'app réessaie aussi. Jamais deux lectures à la fois depuis cet écran.
 * - Liste déjà lue : plus aucune lecture, donc aucun refus ne peut la faire disparaître.
 * - Écran démonté pendant la lecture : la réponse remplit le store, le minuteur est annulé.
 * - Case touchée : elle se coche, la tâche part après COMMIT. Écriture refusée : journalisée, la case se
 *   décoche, un texte le dit sous elle, la toucher réessaie. Écriture muette : la case reste cochée, et
 *   la tâche est encore là au prochain lancement si rien n'a été écrit.
 * - App fermée pendant l'écriture : la transaction rend la tâche ouverte ou faite, jamais entre les deux.
 * - Double appui : la tâche suivante glisse sous le doigt. Toute case ignore les appuis pendant
 *   `SAME_TAP_MS` après un appui ou une réponse, sinon le second cocherait une tâche non choisie.
 * - Minuit, app ouverte : la date suit à la prochaine coche, ou au retour sur l'écran ou dans l'app.
 */
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useTasks } from '../stores/useTasks';
import { planDay } from './today';

export const SLOW_READ_MS = 5000;
export const SAME_TAP_MS = 500;

export function useToday() {
  const { tasks, loaded, load, setStatus } = useTasks();
  const [now, setNow] = useState(() => new Date());
  const [reading, setReading] = useState<'waiting' | 'slow' | 'refused'>('waiting');
  const [opened, setOpened] = useState(false);
  const [marks, setMarks] = useState<Record<string, 'saving' | 'refused' | undefined>>({});
  const slowTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastMove = useRef(-Infinity);

  const read = useCallback(async () => {
    if (slowTimer.current !== undefined || useTasks.getState().loaded) return;
    setReading('waiting');
    slowTimer.current = setTimeout(() => setReading('slow'), SLOW_READ_MS);
    try {
      await load();
    } catch (error) {
      console.error('Tâches non lues', error);
      setReading('refused');
    }
    clearTimeout(slowTimer.current);
    slowTimer.current = undefined;
  }, [load]);

  useEffect(() => () => clearTimeout(slowTimer.current), []);

  useFocusEffect(
    useCallback(() => {
      const refresh = () => {
        setNow(new Date());
        void read();
      };
      refresh();
      // Rouvrir l'app le matin ne redonne pas le focus à l'écran : il ne l'avait pas perdu.
      const watch = AppState.addEventListener('change', (state) => {
        if (state === 'active') refresh();
      });
      return () => watch.remove();
    }, [read]),
  );

  const check = async (id: string) => {
    if (marks[id] === 'saving' || Math.abs(Date.now() - lastMove.current) < SAME_TAP_MS) return;
    lastMove.current = Date.now();
    setNow(new Date());
    setMarks((all) => ({ ...all, [id]: 'saving' }));
    let mark: 'refused' | undefined;
    try {
      await setStatus(id, 'done');
    } catch (error) {
      console.error('Tâche non cochée', error);
      mark = 'refused';
    }
    lastMove.current = Date.now();
    setMarks((all) => ({ ...all, [id]: mark }));
  };

  const plan = planDay(tasks, opened, now);
  // Plus rien à replier : la prochaine tâche cachée le sera vraiment.
  if (opened && !plan.foldable) setOpened(false);

  return {
    now,
    reading: loaded ? ('done' as const) : reading,
    read,
    plan,
    opened,
    toggle: () => setOpened(!opened),
    marks,
    check,
  };
}
