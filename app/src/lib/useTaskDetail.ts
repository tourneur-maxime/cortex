/**
 * Ce qui fait vivre le détail d'une tâche : la lire, changer son statut, ajouter, cocher, déplacer, renommer
 * et retirer ses étapes, la renommer, prévoir sa durée, la supprimer. Son chrono, et ses points de
 * défaillance : `useTimer`.
 *
 * La lecture, et ses points de défaillance : `useReading`. L'écran lit lui-même : rouvert au lancement,
 * l'onglet dessous n'a pas le focus et n'a rien lu. « Plus ici » n'est dit qu'après une lecture réussie ou
 * une réponse `missing`. Base muette, lecture refusée : « Revenir » marche toujours.
 *
 * Les écritures, et leurs points de défaillance communs : `writes.ts`. Propres à cet écran :
 * - Statut refusé : dit jusqu'à ce qu'il ait été vu. Si la tâche ou ses étapes ont changé depuis l'appui, par
 *   une écriture passée devant ou faite ensuite, `moved` : le texte ne dit plus que rien n'a bougé.
 * - Suppression refusée : la tâche, ses étapes et sa capture sont intactes, la confirmation reste ouverte.
 *   Elle compte les étapes affichées : un ajout ou un retrait en cours la fait attendre.
 * - Étapes ajoutées : `draft.ts`, un brouillon par tâche. Tâche disparue : dit comme un refus, puis l'écran est
 *   neutre une fois le store relu, et le texte reste en mémoire, hors d'atteinte. Supprimée, même l'écran
 *   quitté : le texte part avec elle, une fois la suppression validée. Refusée, il reste dans le champ.
 * - Étape cochée : la case montre aussitôt ce qui est demandé. Refus : elle revient, un texte nomme l'étape.
 *   Lente ou muette : un texte le dit, la toucher n'écrit rien de plus. Ces textes sont sous la liste, pas
 *   sous la case : ils pousseraient les suivantes sous le doigt (QUESTIONS.md 39). Cochée pendant une
 *   suppression : la coche attend derrière, et part avec la tâche.
 * - Étape disparue : elle quitte la liste, sans texte, puis le store est relu. Relecture refusée : journalisée.
 * - Étape déplacée, renommée ou retirée : une seule clé (`change`) pour les trois, donc jamais deux à la fois,
 *   et un seul refus affiché, celui du dernier essai. La liste ne change qu'après COMMIT.
 *   - Refus : ordre et étapes intacts, dit sous les boutons, qui ne bougent pas. Le même bouton réessaie ; la
 *     confirmation d'un retrait reste ouverte.
 *   - Lente ou muette : dit une seule fois, même si une coche tarde aussi. Choisir une étape et sortir du mode
 *     restent possibles : ils n'écrivent rien. L'écriture va au bout, son texte s'affiche hors du mode aussi.
 *   - Écran quitté : elle va au bout, un refus attend le retour. Le mode, le choix et la confirmation, non.
 *   - Une seule question à la fois : celle de la tâche ferme celle de l'étape, et l'inverse. Les deux ont le
 *     même « Je la garde ».
 *   - Étape disparue : comme une coche. L'étape choisie n'est plus là : rien n'est choisi.
 *   - Second appui sur « Monter » : ignoré pendant l'écriture, et `SAME_TAP_MS` après une réponse lente ou un
 *     refus ; sinon, il monte la même étape d'un cran de plus, exprès. Au bout de la liste, le bouton est inactif : rien n'est écrit.
 *   - Coche en cours : elle passe devant dans la file. App arrêtée : tout ou rien (`db/queries/steps.ts`).
 * - Étape ou tâche renommée : même patron. Le texte saisi est dans `useNames`, hors de React : tant qu'il y
 *   est, le champ est ouvert. Il n'en part que si le nom est écrit, sur « Je garde ce nom », ou avec ce qu'il
 *   nomme. La tâche a sa clé (`name`), et `busy` retient les autres boutons : une écriture à la fois.
 *   - Refus : l'ancien nom reste, le champ garde le texte, le même bouton réessaie. Le refus se dit sous les
 *     boutons. Il s'en va avec le texte : champ vidé, ou « Je garde ce nom ».
 *   - Lente ou muette : dit après 1 s, « Je garde ce nom » attend aussi : il promettrait de ne rien écrire.
 *     Le champ reste modifiable. Ce qui s'y tape n'est pas écrit : au succès, il reste ouvert avec ce texte.
 *   - Mode fermé, autre étape choisie, écran quitté, autre tâche ouverte : l'écriture va au bout pour ce
 *     qu'elle visait. Le texte attend : rechoisir l'étape rouvre son champ. Le refus nomme donc l'étape.
 *   - Étape disparue : comme une coche, son champ s'en va. Tâche disparue : écran neutre, même si la relecture
 *     est refusée. Le texte reste en mémoire, hors d'atteinte.
 *   - Le même nom, aux bords près : rien n'est écrit, le champ se ferme, comme « Je garde ce nom ».
 *   - Rien de visible dans le champ : bouton inactif, rien n'est écrit. Double appui : le second est ignoré.
 *   - App arrêtée : l'ancien nom ou le nouveau, jamais entre les deux. Le texte saisi est perdu (QUESTIONS.md 32).
 *   - Un nom plus long ou plus court déplace ce qui est dessous : `places` compte les titres.
 * - Durée prévue fixée, changée ou effacée : le patron du nom, texte saisi dans `useNames`. Elle a sa clé
 *   (`estimate`) : sous celle du nom, son refus se dirait comme celui d'un nom. Une seule écriture de la tâche
 *   à la fois quand même : `busy` retient les boutons, et `taken` ce qui part dans le même instant.
 *   - Saisie hors de `toEstimate` : bouton inactif, rien n'est écrit, la base n'a rien à refuser. Sous le champ,
 *     un texte fixe dit ce qui est accepté. Un champ vide n'efface pas : effacer a son bouton.
 *   - Refus : la durée d'avant reste, le champ garde le texte, le même bouton réessaie. Un seul texte pour
 *     fixer et effacer, vrai dans les deux cas, sans dire « réessaie ».
 *   - Réussie : dite à voix haute, effacement compris, une fois la durée changée dans le store, donc après
 *     COMMIT. Écran quitté entre-temps : rien ne se dit, ni alors ni au retour.
 *   - Lente ou muette : dit après 1 s. Le champ reste modifiable : au succès, il reste ouvert avec ce qui
 *     s'y est tapé depuis.
 *   - Écran quitté, autre tâche ouverte : l'écriture va au bout pour la tâche visée, le texte et le refus
 *     attendent son retour. Supprimée, le texte part avec elle.
 *   - Tâche disparue : écran neutre, même si la relecture est refusée.
 *   - Durée changée ailleurs, champ ouvert : le texte saisi reste. « La même durée » se compare à celle du
 *     store au moment de l'appui : rien n'est écrit, le champ se ferme. Sinon, la dernière écriture gagne.
 *   - App arrêtée : l'ancienne durée ou la nouvelle. Le texte saisi est perdu (QUESTIONS.md 32).
 *   - Faite ou laissée de côté : elle se change aussi, comme le nom (QUESTIONS.md 46).
 * - Écriture lente : tous les boutons qui écrivent attendent, « Revenir » marche. Partie, l'écriture ne
 *   s'annule pas : « Je la garde » ne le promet donc pas.
 * - Suppression réussie : retour à l'écran d'avant si celui-ci est encore là. S'il a été quitté, rien ne
 *   bouge ; s'il a été rouvert, il devient neutre.
 * - L'écran passe à une autre tâche sans se fermer : `TaskDetail` le remonte, la confirmation ne suit pas.
 * - Tâche disparue : écran neutre aussitôt, puis le store est relu pour les autres écrans. Relecture refusée
 *   ou muette : journalisée, l'écran reste neutre.
 * - Supprimer deux fois : la seconde est sans effet. Supprimer et changer le statut, le nom, la durée ou le
 *   chrono dans le même instant : le premier part, l'autre est ignoré (`taken`).
 * - Double appui : les boutons changent sous le doigt (« C'est fait » devient « Je la reprends »). Un contrôle
 *   arrivé, changé ou déplacé ignore les appuis `SAME_TAP_MS` ; les autres répondent (`places`). À la sortie,
 *   c'est Aujourd'hui qui les ignore (`useToday`). Cocher ne déplace aucune case, même si la base refuse ou
 *   tarde : seule la même case attend, après l'appui, puis quand son texte (lenteur, refus) arrive ou part.
 * - L'anneau arrive ou part sous le bouton du chrono : lui répond, tout ce qui est dessous attend.
 * - « Je fais une pause » est l'arrêt du chrono (`useTimer`), et le second « C'est fait », sous l'anneau, celui
 *   du haut : même clé d'écriture (`status`), même exclusion. Seule sa place est à lui (`finish`).
 *   - Double appui sur « Je lance le chrono » : le second tombe sur « Je fais une pause », qui a pris sa place,
 *     ou sur le second « C'est fait », qui arrive avec l'anneau. Les deux l'ignorent.
 *   - Pause et « C'est fait », ou les deux « C'est fait », dans le même instant : le premier part, l'autre est
 *     ignoré (`taken`). Une écriture, le temps compté une fois. Ensuite, tous sont inactifs (`busy`).
 *   - « C'est fait » réussi, pause réussie : l'anneau et ce bouton partent, ce qui remonte attend, « Ne pas le
 *     compter » compris.
 *   - Statut refusé, lent ou muet : dit en haut, et répété sous ce bouton tant que l'anneau est là, sans
 *     seconde annonce. Le texte du haut pousse les deux boutons : le second appui est ignoré, un suivant réessaie.
 *   - Pause refusée, lente ou muette : dite en bas du bloc du chrono, donc déjà près de l'anneau, une fois.
 *     L'anneau repart à jour, le même bouton réessaie et compte jusqu'au nouvel appui.
 *   - Écran quitté : l'écriture va au bout. Un refus attend le retour, aux deux endroits, annoncé une fois.
 *   - L'anneau part de lui-même (horloge reculée, durée effacée) : ce bouton et le texte répété partent avec
 *     lui. Ceux du haut restent, et le chrono s'arrête encore, sous son libellé sans anneau.
 *   - Tâche disparue : écran neutre, comme depuis le haut. App arrêtée : tout ou rien (`db/queries/timer.ts`).
 * - Ce qui est au-dessus d'un contrôle le déplace, ce qui est dessous jamais : `TaskDetail` ne laisse pas la
 *   page rétrécir, sinon, défilée en bas, elle glisserait entière. Le texte d'un statut refusé garde sa
 *   hauteur quand `moved` le change.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { create, useStore } from 'zustand';

import { type Step, type StepDirection, type TaskStatus, useTasks } from '../stores/useTasks';
import { createDraft } from './draft';
import { isBlank, oneLine } from './lines';
import { toEstimate } from './timer';
import { useReading } from './useReading';
import { type TimerAction, useTimer } from './useTimer';
import { tooSoon } from './useToday';
import { found, isWriting, leave, lost, type Mark, type Outcome, useWrites, write } from './writes';

const NO_STEPS: Step[] = [];
/** Le mode « Changer les étapes » : l'étape choisie, et si son retrait attend une réponse. */
type Changing = { step?: string; asking?: boolean };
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

/** Les noms et durées prévues en cours de saisie. Un champ est ouvert tant que son texte est ici. */
export const useNames = create<Record<string, string | undefined>>()(() => ({}));

export function useTaskDetail(id: string) {
  const scope = `${id}/`;
  const stored = useTasks(({ tasks }) => tasks.find((task) => task.id === id));
  const storedSteps = useTasks(({ steps }) => steps[id]) ?? NO_STEPS;
  // Le même jusqu'au départ : une fois purgé, le redemander le recréerait.
  const [draft] = useState(() => stepsDraft(id));
  const notice = useStore(draft, (state) => state.notice);
  const adding = useStore(draft, ({ sent }) => sent !== null);
  const keys = {
    status: `${scope}status`,
    adding: `${scope}adding`,
    removal: `${scope}removal`,
    change: `${scope}change`,
    name: `${scope}name`,
    estimate: `${scope}estimate`,
    timer: `${scope}timer`,
    // Sans écriture à eux : leur place seulement.
    mode: `${scope}mode`,
    taking: `${scope}taking`,
    finish: `${scope}finish`,
    renaming: `${scope}renaming`,
    discard: `${scope}discard`,
  };
  const stepKey = (step: string) => `${scope}steps/${step}`;
  const { marks, from, at } = useWrites();
  const status = marks[keys.status];
  const removal = marks[keys.removal];
  const change = marks[keys.change];
  const name = marks[keys.name];
  const estimate = marks[keys.estimate];
  const timer = useTimer(id, isWriting(status) ? at[keys.status] : undefined);
  const [what, target] = from[keys.change]?.split('/') ?? [];
  // Toute la tâche et ce qui se voit de ses étapes : ce qui est relu à l'identique n'a pas bougé.
  const now = JSON.stringify([
    stored,
    storedSteps.map((one) => [one.id, one.title, one.status]),
    timer.running,
  ]);
  const moved = from[keys.status] !== now;
  const steps = storedSteps.flatMap((step) => {
    const mark = marks[stepKey(step.id)];
    if (mark === 'missing') return [];
    // Pendant l'écriture : ce qui a été demandé, l'inverse de ce qui se voyait à l'appui.
    const seen = isWriting(mark) ? from[stepKey(step.id)] !== 'done' : step.status === 'done';
    return [{ id: step.id, title: step.title, checked: seen, mark }];
  });
  const [confirming, setConfirming] = useState(false);
  const [changing, setChanging] = useState<Changing | null>(null);
  const inMode = changing !== null && steps.length > 0;
  const rank = steps.findIndex((step) => step.id === changing?.step);
  const chosen = steps[rank];
  const asking = chosen !== undefined && changing?.asking === true;
  const chosenKey = stepKey(chosen?.id ?? '');
  const namingStep = useNames((names) => names[chosenKey] !== undefined);
  const namingTask = useNames((names) => names[keys.name] !== undefined);
  const planning = useNames((names) => names[keys.estimate] !== undefined);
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

  const slow = change === 'slow' || steps.some(({ mark }) => mark === 'slow');
  const unticked = steps.filter(({ mark }) => mark === 'refused');
  // L'étape n'est plus là : « Elle est toujours là » serait faux.
  const aimed = steps.find((step) => step.id === target);
  const unchanged = change === 'refused' && aimed ? { what, title: aimed.title } : undefined;

  // Ce qui place chaque contrôle : ce qui s'affiche au-dessus de lui, et ce que dit sa propre écriture.
  const top = [state, task?.title, shown(status)];
  // Triés : échanger deux étapes ne déplace pas ce qui est sous la liste.
  const rows = [...top, inMode, ...steps.map(({ title }) => title).sort()];
  const naming = [...rows, namingStep, shown(change)];
  const tools = [...naming, asking];
  const list = [...tools, slow, ...unticked.map((step) => step.id)];
  // Sans les minutes : elles changent seules, sur la même ligne.
  const still = { minutes: 0, spent: timer.spent === undefined, mark: shown(timer.mark) };
  // L'anneau : là ou pas. Ce qu'il montre ne déplace rien.
  const timed = [...list, JSON.stringify({ ...timer, ...still, ring: timer.ring !== undefined })];
  // Sans les minutes prévues : elles changent sur la même ligne.
  const planned = [...timed, task?.estimated_min == null, planning, shown(estimate)];
  const end = [...planned, notice, namingTask, shown(name)];
  const places: Record<string, string> = {
    [keys.status]: top.join(),
    [keys.mode]: [...top, inMode, steps.length > 0].join(),
    // Sans l'étape choisie ni son rang : le second appui compte, et rien n'a bougé sous le doigt.
    [keys.change]: [...rows, shown(change)].join(),
    [keys.renaming]: naming.join(),
    [keys.taking]: tools.join(),
    [keys.timer]: [...list, timer.running, shown(timer.mark)].join(),
    // Sous l'anneau, au-dessus du reste du bloc : un arrêt précédent qui s'en va ne le déplace pas.
    [keys.finish]: [...list, timer.ring !== undefined].join(),
    [keys.discard]: timed.join(),
    [keys.estimate]: planned.join(),
    // Un succès ajoute des étapes, ce qui le place déjà. Taper efface le texte dessous, sans le déplacer.
    [keys.adding]: [...planned, notice === 'refused'].join(),
    [keys.name]: end.join(),
    [keys.removal]: [...end, confirming, shown(removal)].join(),
  };
  let above = '';
  steps.forEach((step, at) => {
    places[stepKey(step.id)] = [...top, inMode, at, above, shown(step.mark)].join();
    above += `${step.title}\n`;
  });
  const placed = useRef<Record<string, string>>({});
  const movedAt = useRef<Record<string, number>>({});
  useEffect(() => {
    for (const [key, place] of Object.entries(places))
      if (placed.current[key] !== place) movedAt.current[key] = Date.now();
    placed.current = places;
  });
  const sameTap = (key: string) => tooSoon(movedAt.current[key] ?? -Infinity);
  /** Partie dans le même instant, une écriture n'a pas encore désactivé les autres boutons. */
  const started = (key: string) => isWriting(useWrites.getState().marks[key]);
  /** Une écriture de la tâche elle-même. Celles de ses étapes ne touchent pas sa ligne. */
  const taken = () =>
    [keys.status, keys.timer, keys.name, keys.estimate, keys.removal].some(started);

  const settle = async (outcome: Outcome) => {
    if (outcome !== 'missing') return;
    try {
      await useTasks.getState().load();
      found(scope);
    } catch (error) {
      console.error('Tâches non relues', error);
    }
  };

  const putStatus = async (next: TaskStatus, place: string) => {
    if (sameTap(place) || taken()) return;
    await settle(await write(keys.status, () => useTasks.getState().setStatus(id, next), now));
  };

  const changeStep = async (
    what: 'order' | 'taking' | 'name',
    step: string,
    action: () => Promise<unknown>,
  ) => {
    const outcome = await write(keys.change, action, `${what}/${step}`);
    // Sur sa propre clé : le changement suivant reprend celle-ci, l'étape reviendrait.
    if (outcome === 'missing') lost(stepKey(step));
    await settle(outcome);
    return outcome;
  };

  // `key` désigne un texte en cours de saisie : le nom de la tâche, sa durée, ou le nom de l'étape choisie.
  const isTask = (key: string) => key === keys.name || key === keys.estimate;
  const placeOf = (key: string) => (isTask(key) ? key : keys.renaming);
  const writeOf = (key: string) => (isTask(key) ? key : keys.change);
  const titleOf = (key: string) =>
    key === keys.estimate
      ? String(task?.estimated_min ?? '')
      : isTask(key)
        ? task?.title
        : chosen?.title;
  const putName = (key: string, text?: string) => {
    useNames.setState({ [key]: text });
    const refused = isTask(key)
      ? marks[key] === 'refused'
      : unchanged?.what === 'name' && stepKey(target!) === key;
    // Plus de texte : dire qu'il est encore là serait faux.
    if (refused && isBlank(text ?? '')) leave(writeOf(key));
  };
  const changeTask = async (key: string, action: () => Promise<unknown>) => {
    const outcome = await write(key, action);
    // Comme un statut : l'écran est neutre sans attendre la relecture.
    if (outcome === 'missing') lost(keys.status);
    await settle(outcome);
    return outcome;
  };
  const rename = (key: string, title: string) => {
    const { renameStep, update } = useTasks.getState();
    return isTask(key)
      ? changeTask(key, () => update(id, { title }))
      : changeStep('name', chosen!.id, () => renameStep(chosen!.id, title));
  };
  /** Le champ se ferme une fois `text` écrit, sauf si on y a tapé autre chose depuis. */
  const closeField = (key: string, text: string, outcome: Outcome) => {
    const typed = useNames.getState()[key];
    if (outcome === 'saved' && typed === text) putName(key);
    // Effacé pendant l'écriture : le texte refusé revient. Sans `putName`, qui ôterait le refus.
    if (outcome === 'refused' && isBlank(typed ?? '')) useNames.setState({ [key]: text });
  };
  const putEstimate = async (minutes: number | null) => {
    const text = useNames.getState()[keys.estimate] ?? '';
    const action = () => useTasks.getState().setEstimate(id, minutes);
    closeField(keys.estimate, text, await changeTask(keys.estimate, action));
  };

  return {
    state,
    read,
    task,
    steps,
    /** Une coche, un déplacement ou un retrait tarde ; les étapes dont la coche est refusée. */
    slow,
    unticked,
    /** Ce qui est refusé, `order`, `taking` ou `name`, et le titre de l'étape. */
    unchanged,
    changing: inMode,
    chosen: chosen?.id,
    asking,
    first: rank <= 0,
    last: rank < 0 || rank === steps.length - 1,
    draft,
    status,
    moved,
    removal,
    timer,
    busy: [status, removal, change, name, estimate, timer.mark].some(isWriting) || adding,
    /** Les noms en cours de saisie : leurs clés dans `useNames`, et où en est celui de la tâche. */
    stepName: chosenKey,
    taskName: keys.name,
    naming: name,
    /** La même chose pour la durée prévue. */
    estimateField: keys.estimate,
    estimating: estimate,
    typeName: putName,
    openName: (key: string) => {
      if (!sameTap(placeOf(key))) putName(key, titleOf(key));
    },
    keepName: (key: string) => {
      if (sameTap(placeOf(key)) || started(writeOf(key))) return;
      putName(key);
    },
    saveName: async (key: string) => {
      const text = useNames.getState()[key] ?? '';
      if (sameTap(placeOf(key)) || isBlank(text) || (isTask(key) && taken())) return;
      if (oneLine(text) === titleOf(key)) return putName(key);
      closeField(key, text, await rename(key, text));
    },
    saveEstimate: async () => {
      const minutes = toEstimate(useNames.getState()[keys.estimate] ?? '');
      if (minutes === undefined || sameTap(keys.estimate) || taken()) return;
      if (minutes === task?.estimated_min) return putName(keys.estimate);
      await putEstimate(minutes);
    },
    clearEstimate: async () => {
      if (!sameTap(keys.estimate) && !taken()) await putEstimate(null);
    },
    confirming,
    confirm: (open: boolean) => {
      if (sameTap(keys.removal)) return;
      setConfirming(open);
      setChanging(changing && { step: changing.step });
    },
    setStatus: (next: TaskStatus) => putStatus(next, keys.status),
    /** Le « C'est fait » sous l'anneau. */
    finish: () => putStatus('done', keys.finish),
    time: async (action: TimerAction) => {
      if (sameTap(action === 'discard' ? keys.discard : keys.timer) || taken()) return;
      const outcome = await timer.run(action);
      if (outcome === 'missing' && action === 'start') lost(keys.status);
      await settle(outcome);
    },
    addSteps: async () => {
      if (sameTap(keys.adding)) return;
      // La dernière étape retirée a fermé le mode : en ajouter ne le rouvre pas.
      if (steps.length === 0) setChanging(null);
      await settle(await draft.getState().save());
    },
    check: async (step: string, done: boolean) => {
      if (sameTap(stepKey(step))) return;
      movedAt.current[stepKey(step)] = Date.now();
      const [next, seen] = done ? (['done', 'open'] as const) : (['open', 'done'] as const);
      const { setStepStatus } = useTasks.getState();
      await settle(await write(stepKey(step), () => setStepStatus(step, next), seen));
    },
    change: (open: boolean) => {
      if (!sameTap(keys.mode)) setChanging(open ? {} : null);
    },
    choose: (step: string) => setChanging({ step }),
    move: async (direction: StepDirection) => {
      if (!chosen || sameTap(keys.change)) return;
      await changeStep('order', chosen.id, () =>
        useTasks.getState().moveStep(chosen.id, direction),
      );
    },
    ask: (open: boolean) => {
      if (sameTap(keys.taking)) return;
      setChanging({ step: chosen?.id, asking: open });
      setConfirming(false);
    },
    take: async () => {
      if (!chosen || sameTap(keys.taking)) return;
      const { removeStep } = useTasks.getState();
      const outcome = await changeStep('taking', chosen.id, () => removeStep(chosen.id));
      if (outcome === 'saved') useNames.setState({ [chosenKey]: undefined });
    },
    /** Vrai si la tâche vient d'être supprimée. */
    remove: async () => {
      if (sameTap(keys.removal) || taken()) return false;
      const removed = (await write(keys.removal, () => useTasks.getState().remove(id))) === 'saved';
      if (removed) {
        drafts.delete(id);
        const others = Object.entries(useNames.getState()).filter(
          ([key]) => !key.startsWith(scope),
        );
        useNames.setState(Object.fromEntries(others), true);
      }
      return removed;
    },
  };
}
