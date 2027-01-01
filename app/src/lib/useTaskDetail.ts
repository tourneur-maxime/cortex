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
 *   neutre une fois le store relu, et le texte reste en mémoire, hors d'atteinte. Supprimée, même l'écran
 *   quitté : le texte part avec elle, une fois la suppression validée. Refusée, il reste dans le champ.
 * - Étape cochée : la case montre aussitôt ce qui est demandé. Refus : elle revient, un texte nomme l'étape.
 *   Lente ou muette : un texte le dit, la toucher n'écrit rien de plus. Ces textes sont sous la liste, pas
 *   sous la case : ils pousseraient les suivantes sous le doigt (QUESTIONS.md 39). Cochée pendant une
 *   suppression : la coche attend derrière, et part avec la tâche.
 * - Étape disparue : elle quitte la liste, sans texte, puis le store est relu. Relecture refusée : journalisée.
 * - Écriture lente : tous les boutons attendent, sauf « Revenir ». Partie, l'écriture ne s'annule pas :
 *   « Je la garde » ne le promet donc pas.
 * - Suppression réussie : retour à l'écran d'avant si celui-ci est encore là. S'il a été quitté, rien ne
 *   bouge ; s'il a été rouvert, il devient neutre.
 * - L'écran passe à une autre tâche sans se fermer : `TaskDetail` le remonte, la confirmation ne suit pas.
 * - Tâche disparue : écran neutre aussitôt, puis le store est relu pour les autres écrans. Relecture refusée
 *   ou muette : journalisée, l'écran reste neutre.
 * - Supprimer deux fois : la seconde est sans effet. Supprimer puis changer le statut : tâche disparue.
 * - Double appui : les boutons changent sous le doigt (« C'est fait » devient « Je la reprends »). Un contrôle
 *   arrivé, changé ou déplacé ignore les appuis `SAME_TAP_MS` ; les autres répondent (`places`). À la sortie,
 *   c'est Aujourd'hui qui les ignore (`useToday`). Cocher ne déplace aucune case, même si la base refuse ou
 *   tarde : seule la même case attend, après l'appui, puis quand son texte (lenteur, refus) arrive ou part.
 * - Ce qui est au-dessus d'un contrôle le déplace, ce qui est dessous jamais : `TaskDetail` ne laisse pas la
 *   page rétrécir, sinon, défilée en bas, elle glisserait entière. Le texte d'un statut refusé garde sa
 *   hauteur quand `moved` le change.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';

import { type Step, type TaskStatus, useTasks } from '../stores/useTasks';
import { createDraft } from './draft';
import { useReading } from './useReading';
import { tooSoon } from './useToday';
import { found, isWriting, leave, type Mark, type Outcome, useWrites, write } from './writes';

const NO_STEPS: Step[] = [];
/** `saving` n'affiche rien : il ne déplace rien. */
const shown = (mark?: Mark) => (mark === 'saving' ? undefined : mark);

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
  // Le même jusqu'au départ : une fois purgé, le redemander le recréerait.
  const [draft] = useState(() => stepsDraft(id));
  const notice = useStore(draft, (state) => state.notice);
  const adding = useStore(draft, ({ sent }) => sent !== null);
  const keys = { status: `${scope}status`, adding: `${scope}adding`, removal: `${scope}removal` };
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

  const ticking = steps.some(({ mark }) => mark === 'slow');
  const unticked = steps.filter(({ mark }) => mark === 'refused');

  // Ce qui place chaque contrôle : ce qui s'affiche au-dessus de lui, et ce que dit sa propre écriture.
  const top = [state, shown(status)];
  const list = [...top, steps.length, ticking, ...unticked.map((step) => step.id)];
  const places: Record<string, string> = {
    [keys.status]: top.join(),
    // Un succès ajoute des étapes, ce qui le place déjà. Taper efface le texte dessous, sans le déplacer.
    [keys.adding]: [...list, notice === 'refused'].join(),
    [keys.removal]: [...list, notice, confirming, shown(removal)].join(),
  };
  steps.forEach((step, rank) => {
    places[stepKey(step.id)] = [...top, rank, shown(step.mark)].join();
  });
  const placed = useRef<Record<string, string>>({});
  const movedAt = useRef<Record<string, number>>({});
  useEffect(() => {
    for (const [key, place] of Object.entries(places))
      if (placed.current[key] !== place) movedAt.current[key] = Date.now();
    placed.current = places;
  });
  const sameTap = (key: string) => tooSoon(movedAt.current[key] ?? -Infinity);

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
    /** Une coche tarde ; les étapes dont la coche est refusée. */
    ticking,
    unticked,
    draft,
    status,
    moved,
    removal,
    busy: isWriting(status) || isWriting(removal) || adding,
    confirming,
    confirm: (open: boolean) => {
      if (!sameTap(keys.removal)) setConfirming(open);
    },
    setStatus: async (next: TaskStatus) => {
      if (sameTap(keys.status)) return;
      await settle(await write(keys.status, () => useTasks.getState().setStatus(id, next), now));
    },
    addSteps: async () => {
      if (!sameTap(keys.adding)) await settle(await draft.getState().save());
    },
    check: async (step: string, done: boolean) => {
      if (sameTap(stepKey(step))) return;
      movedAt.current[stepKey(step)] = Date.now();
      const [next, seen] = done ? (['done', 'open'] as const) : (['open', 'done'] as const);
      const { setStepStatus } = useTasks.getState();
      await settle(await write(stepKey(step), () => setStepStatus(step, next), seen));
    },
    /** Vrai si la tâche vient d'être supprimée. */
    remove: async () => {
      if (sameTap(keys.removal)) return false;
      const removed = (await write(keys.removal, () => useTasks.getState().remove(id))) === 'saved';
      if (removed) drafts.delete(id);
      return removed;
    },
  };
}
