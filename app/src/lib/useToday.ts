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
 * - « Je la remets », sous la liste, défait la dernière coche, puis celle d'avant. La ligne ne montre qu'une
 *   tâche faite dans le store, donc après COMMIT, et faite aujourd'hui, sauf si un essai est en cours ou
 *   refusé. Elle s'en va quand la personne quitte l'écran ou l'app. L'écriture suit `writes.ts` : le bouton
 *   attend sa réponse, lenteur et refus se disent sous lui, il réessaie. Propres à cette écriture :
 *   - Écran quitté pendant l'écriture : elle va au bout. Refusée, sa ligne attend le retour, avec son texte.
 *     Une coche enregistrée pendant l'absence a aussi sa ligne au retour, le jour même.
 *   - Autre tâche cochée pendant l'écriture, ou après un refus : sa ligne attend derrière. Un refus reste
 *     devant jusqu'à un essai réussi ou au départ : masqué, il s'effacerait au départ sans avoir été lu.
 *   - Tâche disparue : sa ligne s'en va, sans texte, et la liste est relue. Relecture refusée : journalisée.
 *   - App arrêtée : la transaction laisse la tâche faite ou la rend ouverte. La ligne, elle, est perdue.
 *   - Double appui : la ligne d'une autre tâche, ou la même déplacée, arrive sous le doigt. Elle ignore les
 *     appuis `SAME_TAP_MS` après chaque mouvement, et les cases aussi quand une tâche vient de revenir.
 * - Minuit, app ouverte : la date suit à la prochaine coche, ou au retour sur l'écran ou dans l'app.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { StorageError, useTasks } from '../stores/useTasks';
import { isDoneOn, planDay } from './today';
import { useReading } from './useReading';
import { found, isWriting, leave as leaveWrites, useWrites, write } from './writes';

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

const SCOPE = 'coches/';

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
  /** Les tâches cochées pendant cette visite, la dernière à la fin. */
  const [done, setDone] = useState<string[]>([]);
  const putLast = (id: string) => setDone((ids) => [...ids.filter((one) => one !== id), id]);
  const undoing = useWrites((state) => state.marks);
  const movedAt = useRef(-Infinity);
  const restoredAt = useRef(-Infinity);
  /** Les cases affichées, de haut en bas, et depuis quand chacune en remplace une autre. */
  const slots = useRef<{ id: string; since: number }[]>([]);

  const enter = useCallback(() => setNow(new Date()), []);
  // En partant, pas au retour : un refus arrivé pendant l'absence n'a pas encore été vu.
  const leave = useCallback(() => {
    setMarks(without('refused'));
    const { marks: writes } = useWrites.getState();
    setDone((ids) => ids.filter((id) => isWriting(writes[SCOPE + id])));
    leaveWrites(SCOPE);
  }, []);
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

  // Un essai en cours ou refusé reste à l'écran, même le lendemain de la coche.
  const undoable = done.flatMap((id) => {
    const task = tasks.find((one) => one.id === id);
    const mark = undoing[SCOPE + id];
    if (task?.status !== 'done' || ticked(id) || mark === 'missing') return [];
    return mark || isDoneOn(task, now) ? [{ task, mark }] : [];
  });
  const undo = undoable.find(({ mark }) => mark) ?? undoable.at(-1);

  const layout = [undo?.task.id, ...[...plan.next, ...plan.revealed].map(({ id }) => id)].join();
  useEffect(() => {
    movedAt.current = Date.now();
  }, [layout]);

  const putBack = async (id: string) => {
    if (tooSoon(movedAt.current)) return;
    const outcome = await write(SCOPE + id, () => setStatus(id, 'open'));
    if (outcome === 'saved') restoredAt.current = Date.now();
    if (outcome !== 'missing') return;
    await load().then(
      () => found(SCOPE),
      (error: unknown) => console.error('Tâches non relues', error),
    );
  };

  const check = async (id: string) => {
    const since = slots.current.find((slot) => slot.id === id)?.since ?? -Infinity;
    if (tooSoon(since, restoredAt.current) || ticked(id) || writing.current.has(id)) return;
    writing.current.add(id);
    const today = new Date();
    const newDay = today.toDateString() !== now.toDateString();
    setNow(today);
    setMarks((all) => ({ ...(newDay ? without('refused')(all) : all), [id]: 'saving' }));
    let mark: Mark = 'done';
    try {
      await setStatus(id, 'done');
      putLast(id);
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
    /** La coche à défaire, et où en est cette écriture. */
    undo,
    putBack,
  };
}
