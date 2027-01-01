/**
 * Ce qui fait vivre le détail d'une tâche : la lire, changer son statut, la supprimer.
 *
 * La lecture, et ses points de défaillance : `useReading`. L'écran lit lui-même : rouvert au lancement,
 * l'onglet dessous n'a pas le focus et n'a rien lu. « Plus ici » n'est dit qu'après une lecture réussie ou
 * une réponse `missing`. Base muette, lecture refusée : « Revenir » marche toujours.
 *
 * Les écritures, et leurs points de défaillance communs : `writes.ts`. Propres à cet écran :
 * - Statut refusé : dit jusqu'à ce qu'il ait été vu. Si la tâche a changé depuis l'appui, par une écriture
 *   passée devant ou faite ailleurs ensuite, `moved` : le texte ne dit plus que rien n'a bougé.
 * - Suppression refusée : la tâche, ses étapes et sa capture sont intactes, la confirmation reste ouverte.
 * - Écriture lente : tous les boutons attendent, sauf « Revenir ». Partie, l'écriture ne s'annule pas :
 *   « Je la garde » ne le promet donc pas.
 * - Suppression réussie : retour à l'écran d'avant si celui-ci est encore là. S'il a été quitté, rien ne
 *   bouge ; s'il a été rouvert, il devient neutre.
 * - L'écran passe à une autre tâche sans se fermer : `TaskDetail` le remonte, la confirmation ne suit pas.
 * - Tâche disparue : écran neutre aussitôt, puis le store est relu pour les autres écrans. Relecture refusée
 *   ou muette : journalisée, l'écran reste neutre.
 * - Supprimer deux fois : la seconde est sans effet. Supprimer puis changer le statut : tâche disparue.
 * - Double appui : les boutons changent sous le doigt (« C'est fait » devient « Je la reprends »). Après
 *   chaque changement, et à l'arrivée, les appuis sont ignorés `SAME_TAP_MS`. À la sortie, c'est
 *   Aujourd'hui qui les ignore (`useToday`).
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { type TaskStatus, useTasks } from '../stores/useTasks';
import { useReading } from './useReading';
import { SAME_TAP_MS } from './useToday';
import { found, isWriting, leave, useWrites, write } from './writes';

export function useTaskDetail(id: string) {
  const scope = `${id}/`;
  const stored = useTasks(({ tasks }) => tasks.find((task) => task.id === id));
  const stepCount = useTasks(({ steps }) => steps[id]?.length ?? 0);
  const keys = { status: `${scope}status`, removal: `${scope}removal` };
  const status = useWrites(({ marks }) => marks[keys.status]);
  const removal = useWrites(({ marks }) => marks[keys.removal]);
  // Toute la tâche : ce qui est relu à l'identique n'a pas bougé.
  const now = JSON.stringify(stored);
  const moved = useWrites(({ from }) => from[keys.status]) !== now;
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
    moved,
    removal,
    busy: isWriting(status) || isWriting(removal),
    confirming,
    confirm: (open: boolean) => {
      if (!sameTap()) setConfirming(open);
    },
    setStatus: async (next: TaskStatus) => {
      if (sameTap()) return;
      const { setStatus, load } = useTasks.getState();
      if ((await write(keys.status, () => setStatus(id, next), now)) !== 'missing') return;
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
