/**
 * Ce qui fait vivre le détail d'une tâche : la lire, changer son statut, ajouter et cocher ses étapes, la
 * supprimer.
 *
 * La lecture, et ses points de défaillance : `useReading`. L'écran lit lui-même : rouvert au lancement,
 * l'onglet dessous n'a pas le focus et n'a rien lu. « Plus ici » n'est dit qu'après une lecture réussie ou
 * une réponse `missing`. Base muette, lecture refusée : « Revenir » marche toujours.
 *
 * Les écritures, et leurs points de défaillance communs : `writes.ts`. Propres à cet écran :
 * - Statut refusé : dit jusqu'à ce qu'il ait été vu. Si la tâche ou ses étapes ont changé depuis l'appui, par
 *   une écriture passée devant ou faite ensuite, `moved` : le texte ne dit plus que rien n'a bougé.
 * - Suppression refusée : la tâche, ses étapes et sa capture sont intactes, la confirmation reste ouverte.
 *   Elle compte les étapes affichées : un ajout en cours la fait attendre.
 * - Étapes ajoutées : `draft.ts`, un brouillon par tâche. Tâche disparue : dit comme un refus, puis l'écran est
 *   neutre une fois le store relu. Disparue ou supprimée, le texte reste en mémoire, hors d'atteinte.
 * - Étape cochée : la case montre aussitôt ce qui est demandé. Refus : elle revient, un texte le dit dessous.
 *   Lente ou muette : dit au même endroit, la toucher n'écrit rien de plus. Cochée pendant une suppression :
 *   la coche attend derrière, et part avec la tâche.
 * - Étape disparue : elle quitte la liste, sans texte, puis le store est relu. Relecture refusée : journalisée.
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
 *   Aujourd'hui qui les ignore (`useToday`). Cocher ne déplace rien : seule la même case attend.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';

import { type Step, type TaskStatus, useTasks } from '../stores/useTasks';
import { createDraft } from './draft';
import { useReading } from './useReading';
import { tooSoon } from './useToday';
import { found, isWriting, leave, type Outcome, useWrites, write } from './writes';

const NO_STEPS: Step[] = [];

const drafts = new Map<string, ReturnType<typeof createDraft>>();
/** Les étapes en cours de saisie pour cette tâche. */
export function stepsDraft(taskId: string) {
  const draft =
    drafts.get(taskId) ??
    createDraft((lines) => useTasks.getState().addSteps(taskId, lines), 'Étapes non ajoutées');
  drafts.set(taskId, draft);
  return draft;
}

export function useTaskDetail(id: string) {
  const scope = `${id}/`;
  const stored = useTasks(({ tasks }) => tasks.find((task) => task.id === id));
  const storedSteps = useTasks(({ steps }) => steps[id]) ?? NO_STEPS;
  const draft = stepsDraft(id);
  const notice = useStore(draft, (state) => state.notice);
  const adding = useStore(draft, ({ sent }) => sent !== null);
  const keys = { status: `${scope}status`, removal: `${scope}removal` };
  const stepKey = (step: string) => `${scope}steps/${step}`;
  const { marks, from } = useWrites();
  const status = marks[keys.status];
  const removal = marks[keys.removal];
  // Toute la tâche et ce qui se voit de ses étapes : ce qui est relu à l'identique n'a pas bougé.
  const now = JSON.stringify([stored, storedSteps.map((one) => [one.id, one.title, one.status])]);
  const moved = from[keys.status] !== now;
  const steps = storedSteps.flatMap((step) => {
    const mark = marks[stepKey(step.id)];
    if (mark === 'missing') return [];
    // Pendant l'écriture : ce qui a été demandé, l'inverse de ce qui se voyait à l'appui.
    const seen = isWriting(mark) ? from[stepKey(step.id)] !== 'done' : step.status === 'done';
    return [{ id: step.id, title: step.title, checked: seen, mark }];
  });
  const [confirming, setConfirming] = useState(false);
  const { reading, read } = useReading({
    store: useTasks,
    failure: 'Tâche non lue',
    onLeave: useCallback(() => {
      leave(scope);
      draft.getState().leave();
    }, [scope, draft]),
  });

  const task = status === 'missing' ? undefined : stored;
  const state = reading === 'done' ? (task?.status ?? ('gone' as const)) : reading;

  const movedAt = useRef(0);
  const tickedAt = useRef<Record<string, number>>({});
  // `saving` n'affiche rien sous une case : il ne déplace pas les autres.
  const rows = steps.map((one) => [one.id, one.mark === 'saving' ? undefined : one.mark]);
  const layout = [state, status, removal, confirming, notice, ...rows].join();
  useEffect(() => {
    movedAt.current = Date.now();
  }, [layout]);
  const sameTap = (at = -Infinity) => tooSoon(movedAt.current, at);

  const settle = async (outcome: Outcome) => {
    if (outcome !== 'missing') return;
    try {
      await useTasks.getState().load();
      found(scope);
    } catch (error) {
      console.error('Tâches non relues', error);
    }
  };

  return {
    state,
    read,
    task,
    steps,
    draft,
    status,
    moved,
    removal,
    busy: isWriting(status) || isWriting(removal) || adding,
    confirming,
    confirm: (open: boolean) => {
      if (!sameTap()) setConfirming(open);
    },
    setStatus: async (next: TaskStatus) => {
      if (sameTap()) return;
      await settle(await write(keys.status, () => useTasks.getState().setStatus(id, next), now));
    },
    addSteps: async () => {
      if (!sameTap()) await settle(await draft.getState().save());
    },
    check: async (step: string, done: boolean) => {
      if (sameTap(tickedAt.current[step])) return;
      tickedAt.current[step] = Date.now();
      const [next, seen] = done ? (['done', 'open'] as const) : (['open', 'done'] as const);
      const { setStepStatus } = useTasks.getState();
      await settle(await write(stepKey(step), () => setStepStatus(step, next), seen));
    },
    /** Vrai si la tâche vient d'être supprimée. */
    remove: async () =>
      !sameTap() && (await write(keys.removal, () => useTasks.getState().remove(id))) === 'saved',
  };
}
