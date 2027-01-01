/**
 * Ce qui fait vivre le détail d'une tâche : la lire, changer son statut, la supprimer.
 *
 * La lecture, et ses points de défaillance : `useReading`. L'écran lit lui-même : rouvert au lancement,
 * l'onglet dessous n'a pas le focus et n'a rien lu. « Plus ici » n'est dit qu'après une lecture réussie ou
 * une réponse `missing`. Base muette, lecture refusée : « Revenir » marche toujours.
 *
 * Les écritures, et leurs points de défaillance communs : `writes.ts`. Propres à cet écran :
 * - Statut refusé : rien n'a bougé. Si la tâche change ensuite ailleurs, pendant l'absence, ce refus
 *   s'efface : il ne dirait plus vrai. Un changement passé devant dans la file ne l'efface pas.
 * - Suppression refusée : la tâche, ses étapes et sa capture sont intactes, la confirmation reste ouverte.
 * - Écriture lente : tous les boutons attendent, sauf « Revenir ». Partie, l'écriture ne s'annule pas :
 *   « Je la garde » ne le promet donc pas.
 * - Suppression réussie : retour à l'écran d'avant si celui-ci est encore là. S'il a été quitté, rien ne
 *   bouge ; s'il a été rouvert, il devient neutre.
 * - Tâche disparue : écran neutre aussitôt, puis le store est relu pour les autres écrans. Relecture refusée
 *   ou muette : journalisée, l'écran reste neutre.
 * - Supprimer deux fois : la seconde est sans effet. Supprimer puis changer le statut : tâche disparue.
 * - Double appui : les boutons changent sous le doigt (« C'est fait » devient « Je la reprends »). Après
 *   chaque changement, et à l'arrivée, les appuis sont ignorés `SAME_TAP_MS`.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { type TaskStatus, useTasks } from '../stores/useTasks';
import { useReading } from './useReading';
import { SAME_TAP_MS } from './useToday';
import { found, isWriting, leave, useWrites, write } from './writes';

const statusKey = (id: string) => `${id}/status`;

useTasks.subscribe(({ tasks }, before) => {
  if (tasks === before.tasks) return;
  const same = new Set(tasks);
  for (const task of before.tasks) if (!same.has(task)) leave(statusKey(task.id));
});

export function useTaskDetail(id: string) {
  const scope = `${id}/`;
  const stored = useTasks(({ tasks }) => tasks.find((task) => task.id === id));
  const stepCount = useTasks(({ steps }) => steps[id]?.length ?? 0);
  const keys = { status: statusKey(id), removal: `${scope}removal` };
  const status = useWrites(({ marks }) => marks[keys.status]);
  const removal = useWrites(({ marks }) => marks[keys.removal]);
  const [confirming, setConfirming] = useState(false);
  const { reading, read } = useReading({
    store: useTasks,
    failure: 'Tâche non lue',
    onLeave: useCallback(() => leave(scope), [scope]),
  });

  const task = status === 'missing' ? undefined : stored;
  const state = reading === 'done' ? (task?.status ?? ('gone' as const)) : reading;

  const movedAt = useRef(0);
  const buttons = [state, status, removal, confirming].join();
  useEffect(() => {
    movedAt.current = Date.now();
  }, [buttons]);
  // `abs` : l'horloge du téléphone peut reculer.
  const sameTap = () => Math.abs(Date.now() - movedAt.current) < SAME_TAP_MS;

  return {
    state,
    read,
    task,
    stepCount,
    status,
    removal,
    busy: isWriting(status) || isWriting(removal),
    confirming,
    confirm: (open: boolean) => {
      if (!sameTap()) setConfirming(open);
    },
    setStatus: async (next: TaskStatus) => {
      if (sameTap()) return;
      const { setStatus, load } = useTasks.getState();
      if ((await write(keys.status, () => setStatus(id, next))) !== 'missing') return;
      await load().then(
        () => found(scope),
        (error: unknown) => console.error('Tâches non relues', error),
      );
    },
    /** Vrai si la tâche vient d'être supprimée. */
    remove: async () =>
      !sameTap() && (await write(keys.removal, () => useTasks.getState().remove(id))) === 'saved',
  };
}
