/**
 * Le chrono d'une tâche à l'écran (PLAN.md, « Conception de B3 ») : lancer, arrêter, ne pas compter, et le
 * temps qui avance. Ce qui tourne se lit dans le store, jamais ici : arrêté ailleurs, l'écran suit.
 *
 * Les écritures, et leurs points de défaillance communs : `writes.ts` ; en base : `db/queries/timer.ts`.
 * Une seule clé (`<tâche>/timer`) pour les trois, donc jamais deux à la fois. Propres à l'écran :
 * - Chrono et statut dans le même instant : le premier part, l'autre est ignoré, dans les deux sens
 *   (`useTaskDetail`). Deux clés, pas une : un refus du chrono ne se dit pas comme celui d'un statut.
 * - Refus : dit tant que le même geste reste possible (`aims`), sinon « il tourne toujours » deviendrait faux.
 *   Le même bouton réessaie ; un arrêt réessayé compte jusqu'au nouvel appui. Tâche faite entre-temps
 *   ailleurs : le bouton n'est plus là, le texte non plus.
 * - Lent ou muet : dit après 1 s, tout attend sauf « Revenir ». Le temps affiché s'arrête à l'appui : c'est
 *   lui qui sera compté. Il repart si l'arrêt est refusé.
 * - Écran quitté, autre tâche ouverte : l'écriture va au bout pour la tâche visée, un refus attend le retour.
 * - `missing` à l'arrêt : le chrono ne tourne plus ici, la tâche est peut-être là. Relu, sans texte. Relecture
 *   refusée : il se montre arrêté. `missing` au lancement : tâche disparue, écran neutre.
 * - Lancé ici, il s'arrête ailleurs : dit avant (`other`), et après, avec de quoi ne pas compter ce temps.
 * - « Ne pas le compter » : proposé tant que `lastStop` est celui de cette tâche ou, si le chrono tourne ici,
 *   d'une autre (QUESTIONS.md 44), et que la durée n'a pas changé. « Ne compte plus » n'est dit que si c'est vrai.
 *   `lastStop` manque après un arrêt fait avant `load` : impossible ici, la tâche ne s'affiche qu'une fois lue.
 *
 * La minuterie ne fait qu'afficher. Un réveil par minute, à l'instant où le nombre change :
 * - Écran démonté, chrono arrêté, tâche changée, app en arrière-plan : annulée, aucune ne reste.
 * - Retour des heures après, ou minuterie en retard : tout se recalcule depuis le départ, rien ne s'additionne.
 * - Horloge reculée sous le départ : dit, sans nombre. Avancée, ou reculée sans passer dessous : le nombre suit
 *   au réveil d'après, au plus une minute plus tard.
 * - Départ illisible (base abîmée) : 0 min, comme ce que l'arrêt comptera.
 */
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';

import { type TimerStop, useTasks } from '../stores/useTasks';
import { elapsed, MINUTE_MS, wholeMinutes } from './timer';
import { isWriting, useWrites, write } from './writes';

const look = (startedAt = '') => ({
  startedAt,
  ...elapsed(startedAt, new Date().toISOString()),
});

/** Le temps depuis `startedAt`, tenu à jour à la minute. `still` : il ne bouge plus. */
function useElapsed(startedAt: string | undefined, still: boolean) {
  const [seen, setSeen] = useState(() => look(startedAt));
  // Dès le premier rendu : sinon, l'ancien temps s'afficherait un instant.
  if (seen.startedAt !== (startedAt ?? '')) setSeen(look(startedAt));
  useFocusEffect(
    useCallback(() => {
      if (startedAt === undefined || still) return;
      let next: ReturnType<typeof setTimeout>;
      const tick = () => {
        clearTimeout(next);
        const now = look(startedAt);
        setSeen(now);
        // `wholeMinutes` change à chaque demi-minute passée.
        next = setTimeout(tick, Math.ceil((1 - ((now.minutes + 0.5) % 1)) * MINUTE_MS));
      };
      tick();
      const watch = AppState.addEventListener('change', (state) =>
        state === 'active' ? tick() : clearTimeout(next),
      );
      return () => {
        clearTimeout(next);
        watch.remove();
      };
    }, [startedAt, still]),
  );
  return seen;
}

export type TimerAction = 'start' | 'stop' | 'discard';

/** `settling` : un statut est en cours d'écriture, il arrêtera peut-être le chrono. */
export function useTimer(id: string, settling: boolean) {
  const key = `${id}/timer`;
  const { tasks, timer, lastStop } = useTasks();
  const mark = useWrites(({ marks }) => marks[key]);
  const aim = useWrites(({ from }) => from[key]);
  const [discarded, setDiscarded] = useState<TimerStop | null>(null);

  const find = (one?: string) => tasks.find((task) => task.id === one);
  const task = find(id);
  // Ce que vise l'arrêt, et « Ne pas le compter » : un autre départ, un autre arrêt n'est pas le même geste.
  const stopAim = timer?.task_id === id && `stop/${timer.started_at}`;
  const discardAim = `discard/${lastStop?.taskId}/${lastStop?.after}`;
  const missing = mark === 'missing' ? aim : undefined;
  const startedAt = stopAim && stopAim !== missing ? timer?.started_at : undefined;
  const running = startedAt !== undefined;
  const { minutes, clockBack } = useElapsed(startedAt, settling || isWriting(mark));

  const owner = find(lastStop?.taskId);
  const mine = owner?.id === id;
  const stop =
    lastStop && owner?.actual_min === lastStop.after && (mine || running) && discardAim !== missing
      ? {
          of: mine ? undefined : owner.title,
          minutes: wholeMinutes(lastStop.minutes),
          clockBack: lastStop.clockBack,
          removable: lastStop.before !== lastStop.after,
        }
      : undefined;

  /** Ce que chaque geste vise, tant qu'il est possible. */
  const aims: Record<TimerAction, string | false> = {
    start: task?.status === 'open' && !running && `start/${timer?.started_at}`,
    stop: running && stopAim,
    discard: stop?.removable === true && discardAim,
  };
  const unsaved =
    mark === 'refused'
      ? (['start', 'stop', 'discard'] as const).find((one) => aims[one] === aim)
      : undefined;

  return {
    running,
    minutes: wholeMinutes(minutes),
    clockBack,
    /** Le titre de la tâche où le chrono tourne, si ce n'est pas celle-ci. */
    other: timer?.task_id === id ? undefined : find(timer?.task_id)?.title,
    /** Le temps déjà gardé, sans celui qui court. */
    spent: task?.actual_min == null ? undefined : wholeMinutes(task.actual_min),
    stop,
    discarded:
      !stop && discarded !== null && find(discarded.taskId)?.actual_min === discarded.before,
    /** Le geste refusé, s'il est encore possible. */
    unsaved,
    mark: mark === 'refused' && !unsaved ? undefined : mark,
    run: async (action: TimerAction) => {
      const { startTimer, stopTimer, discardTimer } = useTasks.getState();
      setDiscarded(null);
      const outcome = await write(
        key,
        () =>
          action === 'start'
            ? startTimer(id)
            : action === 'stop'
              ? stopTimer(id)
              : discardTimer(lastStop!),
        aims[action] || undefined,
      );
      if (action === 'discard' && outcome === 'saved') setDiscarded(lastStop);
      return outcome;
    },
  };
}
