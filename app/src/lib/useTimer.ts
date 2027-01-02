/**
 * Le chrono d'une tâche à l'écran (PLAN.md, « Conception de B3 ») : lancer, arrêter, ne pas compter, et le
 * temps qui avance. Ce qui tourne se lit dans le store, jamais ici : arrêté ailleurs, l'écran suit.
 *
 * Les écritures, et leurs points de défaillance communs : `writes.ts` ; en base : `db/queries/timer.ts`.
 * Une seule clé (`<tâche>/timer`) pour les trois, donc jamais deux à la fois. Propres à l'écran :
 * - Chrono et statut dans le même instant : le premier part, l'autre est ignoré, dans les deux sens
 *   (`useTaskDetail`). Deux clés, pas une : un refus du chrono ne se dit pas comme celui d'un statut.
 * - Refus : dit tant que le même geste reste possible (`aims`), sinon « il tourne toujours » deviendrait faux.
 *   Le même bouton réessaie ; un arrêt réessayé compte jusqu'au nouvel appui. Tâche changée depuis un
 *   lancement refusé, même laissée de côté puis reprise : le texte s'en va et ne revient pas.
 * - Lent ou muet : dit après 1 s, tout attend sauf « Revenir ». Un arrêt ou un statut fige le temps à
 *   l'instant de l'appui (`at` de `writes.ts`), même l'écran quitté puis rouvert : c'est lui qui sera compté.
 *   Il repart si l'arrêt est refusé. « Ne pas le compter » ne fige rien : le chrono tourne toujours.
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
 * - Réponse de la base arrivée en arrière-plan : rien ne se recalcule ni ne se réveille avant le retour.
 * - Retour des heures après, ou minuterie en retard : tout se recalcule depuis le départ, rien ne s'additionne.
 * - Horloge reculée sous le départ : dit, sans nombre. Avancée, ou reculée sans passer dessous : le nombre suit
 *   au réveil d'après, au plus une minute plus tard.
 * - Départ illisible (base abîmée) : 0 min, comme ce que l'arrêt comptera.
 *
 * L'anneau (PLAN.md, « Conception de B4 ») est une vue de ce chrono : il n'écrit rien. Ses réveils suivent les
 * mêmes règles, à son pas (`ringWait`), dans un composant à part (`useRing`). Propres à lui :
 * - Durée prévue absente ou hors bornes, départ illisible, horloge reculée : pas d'anneau, le texte du chrono.
 *   Fixée, changée ou effacée pendant qu'il tourne : l'anneau arrive, se recalcule ou part.
 * - Il arrive ou part : ce qui est dessous bouge et attend 500 ms (`places`). Il ne part donc jamais de
 *   lui-même. Horloge reculée : à son réveil suivant (`onClockBack`), ou dès que l'écran se redessine, le détail
 *   l'ôte ; d'ici là il garde sa dernière valeur. Aucun réveil à moins d'une seconde, quoi que dise l'horloge.
 * - Sa phrase garde la place de la plus longue, jusqu'à 99 999 min passées : avant, rien ne bouge dessous.
 * - Arrêt ou statut en cours d'écriture, lent ou muet : figé à l'appui, sans réveil ni annonce. Refusé : le
 *   refus se dit, puis le temps repart, à jour, et avec lui ce qu'il a franchi. En arrière-plan : au retour.
 * - App arrêtée : ce qui a été annoncé s'oublie. Durée allongée ensuite : une annonce peut revenir (59).
 * - Réglage « réduire les animations » pas encore lu, refusé ou muet : un pas par minute. Changé en cours :
 *   suivi, et une première réponse plus tardive ne l'écrase pas. Écran démonté : plus d'écouteur, et React ignore la réponse.
 */
import { ring } from '@cortex/design-tokens';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useReducer, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';

import { type TimerStop, useTasks } from '../stores/useTasks';
import { elapsed, isEstimate, nextMinute, ringOf, ringWait, wholeMinutes } from './timer';
import { isWriting, useWrites, write } from './writes';

const look = (startedAt = '', at = Date.now()) => ({
  startedAt,
  ...elapsed(startedAt, new Date(at).toISOString()),
});

/**
 * Le temps depuis `startedAt`, relu après `wait`. `end` : il s'arrête là, le temps d'une écriture.
 * `onClockBack` : au lieu de montrer 0 min, prévenir que l'horloge est passée sous le départ.
 */
function useElapsed(startedAt?: string, end?: number, wait = nextMinute, onClockBack?: () => void) {
  const frozen = end !== undefined;
  const [seen, setSeen] = useState(() => look(startedAt));
  // Dès le premier rendu : sinon, l'ancien temps s'afficherait un instant. De même si l'horloge a changé de côté.
  const fresh = look(startedAt);
  if (seen.startedAt !== fresh.startedAt || (!onClockBack && seen.clockBack !== fresh.clockBack))
    setSeen(fresh);
  useFocusEffect(
    useCallback(() => {
      if (startedAt === undefined || frozen) return;
      let next: ReturnType<typeof setTimeout>;
      const tick = () => {
        clearTimeout(next);
        // Rien en arrière-plan : ce qui serait franchi là s'annoncerait sans être entendu.
        if (AppState.currentState === 'background') return;
        const now = look(startedAt);
        if (now.clockBack && onClockBack) onClockBack();
        else setSeen(now);
        // Horloge reculée : 0 min tout le temps, `wait` rendrait toujours le même délai, même minuscule.
        const delay = now.clockBack ? nextMinute(0) : wait(now.minutes);
        next = setTimeout(tick, Math.max(1000, delay));
      };
      tick();
      const watch = AppState.addEventListener('change', (state) =>
        state === 'active' ? tick() : clearTimeout(next),
      );
      return () => {
        clearTimeout(next);
        watch.remove();
      };
    }, [startedAt, frozen, wait, onClockBack]),
  );
  return frozen ? look(startedAt, end) : seen;
}

/** Vrai si le téléphone demande moins d'animations, et tant qu'il n'a pas répondu. */
function useCalm() {
  const [calm, setCalm] = useState(true);
  useEffect(() => {
    let settled = false;
    const settle = (on: boolean) => {
      settled = true;
      setCalm(on);
    };
    const watch = AccessibilityInfo.addEventListener('reduceMotionChanged', settle);
    AccessibilityInfo.isReduceMotionEnabled().then(
      (on) => settled || settle(on),
      () => {},
    );
    return () => watch.remove();
  }, []);
  return calm;
}

/** Ce que l'anneau montre : `before`, les minutes d'avant cette séance, et `planned`, celles prévues. */
export type Ring = {
  startedAt: string;
  end?: number;
  before: number;
  planned: number;
  onClockBack: () => void;
};
/** Avancer l'arc d'un demi-point se voit à peine : plus souvent ne servirait à rien. */
const STEP = 0.5 / (2 * Math.PI * ring.radius);

export function useRing({ startedAt, end, before, planned, onClockBack }: Ring) {
  const step = useCalm() ? undefined : STEP;
  const wait = useCallback(
    (minutes: number) => ringWait(before + minutes, planned, step),
    [before, planned, step],
  );
  return ringOf(before + useElapsed(startedAt, end, wait, onClockBack).minutes, planned);
}

export type TimerAction = 'start' | 'stop' | 'discard';

/** `settledAt` : l'appui sur un statut en cours d'écriture, qui arrêtera le chrono. */
export function useTimer(id: string, settledAt?: number) {
  const key = `${id}/timer`;
  const { tasks, timer, lastStop } = useTasks();
  const mark = useWrites(({ marks }) => marks[key]);
  const aim = useWrites(({ from }) => from[key]);
  const pressedAt = useWrites(({ at }) => at[key]);
  const [discarded, setDiscarded] = useState<TimerStop | null>(null);

  const find = (one?: string) => tasks.find((task) => task.id === one);
  const task = find(id);
  // Ce que vise l'arrêt, et « Ne pas le compter » : un autre départ, un autre arrêt n'est pas le même geste.
  const stopAim = timer?.task_id === id && `stop/${timer.started_at}`;
  const discardAim = `discard/${lastStop?.taskId}/${lastStop?.after}`;
  const missing = mark === 'missing' ? aim : undefined;
  const startedAt = stopAim && stopAim !== missing ? timer?.started_at : undefined;
  const running = startedAt !== undefined;
  const stoppedAt = isWriting(mark) && aim === stopAim ? pressedAt : settledAt;
  const { minutes, clockBack } = useElapsed(startedAt, stoppedAt);
  // Redessiner suffit : `useElapsed` relit l'horloge.
  const [, onClockBack] = useReducer((count: number) => count + 1, 0);
  const planned = task?.estimated_min ?? 0;
  const ringed = running && !clockBack && isEstimate(planned) && !isNaN(Date.parse(startedAt));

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
    start: task?.status === 'open' && !running && `start/${timer?.started_at}/${task.updated_at}`,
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
    /** Ce que montre l'anneau, s'il y en a un. */
    ring: ringed
      ? { startedAt, end: stoppedAt, before: task?.actual_min ?? 0, planned, onClockBack }
      : undefined,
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
