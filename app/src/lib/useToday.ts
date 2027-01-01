/**
 * Ce qui fait vivre Aujourd'hui : lire les tâches, cocher, suivre la date.
 *
 * La lecture, et ses points de défaillance : `useReading`. Les autres points de défaillance :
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
 * - Détail fermé par un appui (« Revenir », « Je la supprime ») : pendant `SAME_TAP_MS`, le suivant visait
 *   encore le détail, aucune case ne répond. Un retour d'onglet, dans l'app ou par le geste ne retient rien.
 * - Minuit, app ouverte : la date suit à la prochaine coche, ou au retour sur l'écran ou dans l'app.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { StorageError, useTasks } from '../stores/useTasks';
import { planDay } from './today';
import { useReading } from './useReading';

export const SAME_TAP_MS = 500;

let closedAt = -Infinity;
/** Un appui vient de fermer le détail. Les tests passent `-Infinity` pour repartir de zéro. */
export const detailClosed = (at = Date.now()) => {
  closedAt = at;
};
/** L'appui visait encore ce qui était là avant : le détail qui vient de se fermer, ou ce qui a bougé à `at`. */
export const tooSoon = (...at: number[]) =>
  // `abs` : l'horloge du téléphone peut reculer.
  [closedAt, ...at].some((one) => Math.abs(Date.now() - one) < SAME_TAP_MS);

type Mark = 'saving' | 'done' | 'refused' | undefined;
type Marks = Record<string, Mark>;
const without = (mark: Mark) => (all: Marks) =>
  Object.fromEntries(Object.entries(all).filter(([, one]) => one !== mark));

export function useToday() {
  const { tasks, load, setStatus } = useTasks();
  const [now, setNow] = useState(() => new Date());
  const [opened, setOpened] = useState(false);
  const [marks, setMarks] = useState<Marks>({});
  const writing = useRef(new Set<string>());
  /** Les cases affichées, de haut en bas, et depuis quand chacune en remplace une autre. */
  const slots = useRef<{ id: string; since: number }[]>([]);

  const enter = useCallback(() => setNow(new Date()), []);
  // En partant, pas au retour : un refus arrivé pendant l'absence n'a pas encore été vu.
  const leave = useCallback(() => setMarks(without('refused')), []);
  const { reading, read } = useReading({
    store: useTasks,
    failure: 'Tâches non lues',
    onEnter: enter,
    onLeave: leave,
  });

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
    if (tooSoon(since) || ticked(id) || writing.current.has(id)) return;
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
    reading,
    read,
    plan,
    opened,
    toggle: () => setOpened(!opened),
    ticked,
    refused: (id: string) => marks[id] === 'refused',
    check,
  };
}
