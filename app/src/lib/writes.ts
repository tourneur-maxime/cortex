/**
 * Le patron d'écriture des écrans de tâche (PLAN.md, « Conception de B3 ») : lancer une écriture une seule
 * fois, et dire où elle en est. Hors de React : « Revenir » démonte l'écran, un refus tardif serait perdu.
 *
 * Une clé désigne une écriture à l'écran et commence par ce qu'elle concerne : `<tâche>/…`. Une marque ne
 * dit jamais « enregistré » : c'est le store des données qui le montre, après COMMIT.
 *
 * Points de défaillance, pour toute écriture :
 * - Base qui refuse ou ne s'ouvre pas : rien n'a changé. Journalisé, `refused` ; la même écriture réessaie.
 * - Base lente ou muette plus de `SLOW_WRITE_MS` : `slow`. La clé reste prise, pas de second essai : il
 *   attendrait derrière le premier dans la file de `storage`.
 * - Écran quitté pendant l'écriture : elle va au bout. Sa marque reste, un refus arrivé entre-temps attend
 *   le retour. `leave`, appelé au départ, n'efface que les refus déjà là, donc déjà vus.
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

export const useWrites = create<{ marks: Marks }>()(() => ({ marks: {} }));

const put = (key: string, mark?: Mark) =>
  useWrites.setState(({ marks }) => ({ marks: { ...marks, [key]: mark } }));

/** La base n'a pas encore répondu. */
export const isWriting = (mark?: Mark) => mark === 'saving' || mark === 'slow';

/** Ne rejette jamais. */
export async function write(key: string, action: () => Promise<unknown>): Promise<Outcome> {
  if (isWriting(useWrites.getState().marks[key])) return 'ignored';
  put(key, 'saving');
  const slow = setTimeout(() => put(key, 'slow'), SLOW_WRITE_MS);
  let outcome: 'saved' | 'refused' | 'missing' = 'saved';
  try {
    await action();
  } catch (error) {
    console.error('Écriture non faite', error);
    outcome = error instanceof StorageError && error.reason === 'missing' ? 'missing' : 'refused';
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
