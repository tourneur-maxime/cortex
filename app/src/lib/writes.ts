/**
 * Le patron d'écriture des écrans de tâche (PLAN.md, « Conception de B3 ») : lancer une écriture une seule
 * fois, et dire où elle en est. Hors de React : « Revenir » démonte l'écran, un refus tardif serait perdu.
 *
 * Une clé désigne une écriture à l'écran et commence par ce qu'elle concerne : `<tâche>/…`,
 * `captures/<capture>` ou `coches/<tâche>`. Une marque ne dit jamais « enregistré » : c'est le store des données qui le montre,
 * après COMMIT.
 *
 * Points de défaillance, pour toute écriture :
 * - Base qui refuse ou ne s'ouvre pas : rien n'a changé. Journalisé, `refused` ; la même écriture réessaie.
 * - Base lente ou muette plus de `SLOW_WRITE_MS` : `slow`. La clé reste prise, pas de second essai : il
 *   attendrait derrière le premier dans la file de `storage`.
 * - Écran quitté pendant l'écriture : elle va au bout. Sa marque reste, un refus arrivé entre-temps attend
 *   le retour. `leave` n'efface que les refus déjà là, donc déjà vus : au départ, ou quand la personne renonce
 *   au texte refusé (un nom). Rien d'autre ne les efface, sauf un nouvel essai : ni une relecture, ni un
 *   changement fait ailleurs.
 * - Donnée changée par une autre écriture, passée devant ou arrivée après : `from` garde ce que la personne
 *   voyait à l'appui. L'écran compare, et ne dit « rien n'a bougé » que si c'est vrai.
 * - Ligne disparue : `missing`. Journalisé, ni refus ni succès : l'appelant relit puis appelle `found`.
 * - Double appui : la marque est posée avant toute attente, le second est `ignored`.
 * - App arrêtée : la transaction est entière ou absente, les marques repartent vides.
 */
import { create } from 'zustand';

import { StorageError } from '../stores/useTasks';

/** Passé ce délai sans réponse, l'écran le dit. */
export const SLOW_WRITE_MS = 1000;

export type Mark = 'saving' | 'slow' | 'refused' | 'missing';
export type Outcome = 'saved' | 'refused' | 'missing' | 'ignored';
type Marks = Record<string, Mark | undefined>;

type Writes = {
  marks: Marks;
  from: Record<string, string | undefined>;
  /** L'instant de l'appui. */
  at: Record<string, number | undefined>;
};

export const useWrites = create<Writes>()(() => ({ marks: {}, from: {}, at: {} }));

const put = (key: string, mark?: Mark) =>
  useWrites.setState(({ marks }) => ({ marks: { ...marks, [key]: mark } }));

/** La ligne que `key` désigne n'est plus en base, appris par l'écriture d'une autre clé. */
export const lost = (key: string) => put(key, 'missing');

/** La base n'a pas encore répondu. */
export const isWriting = (mark?: Mark) => mark === 'saving' || mark === 'slow';

export const outcomeOf = (error: unknown) =>
  error instanceof StorageError && error.reason === 'missing' ? 'missing' : 'refused';

/** Ne rejette jamais. `from` : la donnée telle qu'affichée à l'appui. */
export async function write(
  key: string,
  action: () => Promise<unknown>,
  from?: string,
): Promise<Outcome> {
  if (isWriting(useWrites.getState().marks[key])) return 'ignored';
  useWrites.setState((all) => ({
    from: { ...all.from, [key]: from },
    at: { ...all.at, [key]: Date.now() },
  }));
  put(key, 'saving');
  const slow = setTimeout(() => put(key, 'slow'), SLOW_WRITE_MS);
  let outcome: 'saved' | 'refused' | 'missing' = 'saved';
  try {
    await action();
  } catch (error) {
    console.error('Écriture non faite', error);
    outcome = outcomeOf(error);
  }
  clearTimeout(slow);
  put(key, outcome === 'saved' ? undefined : outcome);
  return outcome;
}

const clear = (scope: string, mark: Mark) =>
  useWrites.setState(({ marks }) => ({
    marks: Object.fromEntries(
      Object.entries(marks).filter(([key, one]) => one && !(key.startsWith(scope) && one === mark)),
    ),
  }));

/** La personne quitte ce que `scope` désigne : elle a vu les refus affichés. */
export const leave = (scope: string) => clear(scope, 'refused');

/** La base a été relue : le store dit de nouveau vrai. */
export const found = (scope: string) => clear(scope, 'missing');
