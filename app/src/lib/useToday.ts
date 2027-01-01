/**
 * Ce qui fait vivre Aujourd'hui : lire les tâches, cocher, suivre la date.
 *
 * La lecture part quand l'écran a le focus. Il n'est affiché qu'une fois la navigation restaurée : les
 * réglages passent donc toujours les premiers dans la file de `storage`, et un départ sur un autre
 * onglet ne lit rien ici. Ensuite, un changement fait ailleurs se voit dans le store, sans relire.
 *
 * Points de défaillance :
 * - Lecture lente : texte d'attente, les onglets marchent. Muette plus de `SLOW_READ_MS` : le texte le
 *   dit. Revenir sur l'écran ou dans l'app lance alors une autre lecture, derrière la première dans la
 *   file : pas de bouton, il ne débloquerait rien. Le refus tardif de l'ancienne est journalisé, sans
 *   effet à l'écran ; sa réponse, elle, affiche la liste, que la suivante remplace.
 * - Lecture refusée (`StorageError`) : journalisée, texte neutre et bouton pour réessayer. Revenir sur
 *   l'écran ou dans l'app réessaie aussi.
 * - Écran démonté pendant la lecture : la réponse remplit le store, le minuteur est annulé.
 * - Case touchée : elle se coche et s'écrit aussitôt. Refus : journalisé, la case se décoche, un texte le
 *   dit sous elle, la toucher réessaie. Le texte s'efface quand la personne quitte l'écran ou l'app, ou
 *   change de jour ; un refus arrivé en son absence l'attend. Écriture muette : la case reste cochée, et
 *   la tâche est encore là au prochain lancement si rien n'a été écrit.
 * - Tâche disparue de la base (`missing`) : la liste est relue et la tâche quitte l'écran, sans texte. Si
 *   cette lecture est refusée : journalisé, la liste reste, la case se décoche.
 * - App fermée pendant l'écriture : la transaction rend la tâche ouverte ou faite, jamais entre les deux.
 * - Double appui : la tâche cochée garde sa place `SAME_TAP_MS` après la dernière coche, le second appui
 *   tombe donc sur elle, et une autre case touchée entre-temps se coche. Quand la liste bouge enfin, une
 *   case qui en remplace une autre ignore les appuis pendant `SAME_TAP_MS` : le doigt visait l'ancienne.
 * - Minuit, app ouverte : la date suit à la prochaine coche, ou au retour sur l'écran ou dans l'app.
 */
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { StorageError, useTasks } from '../stores/useTasks';
import { planDay } from './today';

export const SLOW_READ_MS = 5000;
export const SAME_TAP_MS = 500;

type Mark = 'saving' | 'done' | 'refused' | undefined;
type Marks = Record<string, Mark>;
const without = (mark: Mark) => (all: Marks) =>
  Object.fromEntries(Object.entries(all).filter(([, one]) => one !== mark));

export function useToday() {
  const { tasks, loaded, load, setStatus } = useTasks();
  const [now, setNow] = useState(() => new Date());
  const [reading, setReading] = useState<'waiting' | 'slow' | 'refused'>('waiting');
  const [opened, setOpened] = useState(false);
  const [marks, setMarks] = useState<Marks>({});
  const slowTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastRead = useRef(0);
  const writing = useRef(new Set<string>());
  /** Les cases affichées, de haut en bas, et depuis quand chacune en remplace une autre. */
  const slots = useRef<{ id: string; since: number }[]>([]);

  const read = useCallback(async () => {
    if (slowTimer.current !== undefined || useTasks.getState().loaded) return;
    const turn = ++lastRead.current;
    setReading('waiting');
    slowTimer.current = setTimeout(() => {
      slowTimer.current = undefined;
      setReading('slow');
    }, SLOW_READ_MS);
    try {
      await load();
    } catch (error) {
      console.error('Tâches non lues', error);
      if (turn === lastRead.current) setReading('refused');
    }
    if (turn !== lastRead.current) return;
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
      // En partant, pas au retour : un refus arrivé pendant l'absence n'a pas encore été vu.
      const leave = () => setMarks(without('refused'));
      refresh();
      let here = true;
      // Rouvrir l'app le matin ne redonne pas le focus à l'écran : il ne l'avait pas perdu.
      const watch = AppState.addEventListener('change', (state) => {
        if (state === 'active') refresh();
        else if (here) leave();
        here = state === 'active';
      });
      return () => {
        watch.remove();
        leave();
      };
    }, [read]),
  );

  // Chaque coche relance l'attente : les tâches faites partent ensemble, une fois le doigt levé.
  useEffect(() => {
    if (!Object.values(marks).includes('done')) return;
    const timer = setTimeout(() => setMarks(without('done')), SAME_TAP_MS);
    return () => clearTimeout(timer);
  }, [marks]);

  const ticked = (id: string) => marks[id] === 'saving' || marks[id] === 'done';
  const shown = tasks.map((task) =>
    ticked(task.id) ? { ...task, status: 'open' as const } : task,
  );
  const plan = planDay(shown, opened, now);

  useEffect(() => {
    slots.current = [...plan.next, ...plan.revealed].map(({ id }, i) => {
      const before = slots.current[i];
      return { id, since: !before || before.id === id ? (before?.since ?? -Infinity) : Date.now() };
    });
  });

  const check = async (id: string) => {
    const since = slots.current.find((slot) => slot.id === id)?.since ?? -Infinity;
    const moved = Math.abs(Date.now() - since) < SAME_TAP_MS;
    if (moved || ticked(id) || writing.current.has(id)) return;
    writing.current.add(id);
    const today = new Date();
    const newDay = today.toDateString() !== now.toDateString();
    setNow(today);
    setMarks((all) => ({ ...(newDay ? without('refused')(all) : all), [id]: 'saving' }));
    let mark: Mark = 'done';
    try {
      await setStatus(id, 'done');
    } catch (error) {
      console.error('Tâche non cochée', error);
      const missing = error instanceof StorageError && error.reason === 'missing';
      mark = missing ? undefined : 'refused';
      if (missing) await load().catch((cause) => console.error('Tâches non relues', cause));
    }
    writing.current.delete(id);
    setMarks((all) => ({ ...all, [id]: mark }));
  };

  // Plus rien à replier : la prochaine tâche cachée le sera vraiment.
  if (opened && !plan.foldable) setOpened(false);

  return {
    now,
    reading: loaded ? ('done' as const) : reading,
    read,
    plan,
    opened,
    toggle: () => setOpened(!opened),
    ticked,
    refused: (id: string) => marks[id] === 'refused',
    check,
  };
}
