/**
 * Ce qui fait vivre la liste de l'Inbox : lire les captures, en changer une en tâche.
 *
 * La lecture, et ses points de défaillance : `useReading`. Les écritures, et leurs points de défaillance
 * communs : `writes.ts`. Propres à « À faire maintenant » :
 * - App arrêtée entre deux écritures : créer la tâche et sortir la capture tiennent dans une transaction.
 *   Au lancement suivant, la capture est ici et rien n'est créé, ou la tâche existe et la capture est partie.
 * - Refus, à n'importe quel appel : ni tâche ni capture changée, dit sous le bouton, qui réessaie. Une
 *   capture où rien ne se voit, que l'app n'écrit jamais, est refusée aussi : pas de tâche sans titre.
 * - Base lente ou muette : le bouton attend, un texte le dit. Les autres cartes et la saisie marchent ;
 *   leurs écritures attendent derrière, dans la file.
 * - Succès : la carte garde sa place, sinon la suivante monterait sous le doigt. « C'est prévu » veut dire
 *   que la capture a quitté le store, donc après COMMIT. La carte s'en va quand la personne quitte l'écran.
 * - Écran quitté pendant l'écriture : elle va au bout. Un succès arrivé entre-temps ne se dit pas au retour,
 *   la carte n'est plus là : la tâche a pu être faite ou supprimée depuis. Un refus, lui, attend le retour.
 * - Capture absente ou déjà changée en tâche : `missing`, rien n'est écrit. La carte perd son bouton, sans
 *   texte, puis les captures sont relues et elle s'en va. Relecture refusée ou muette : journalisée, la
 *   carte reste ainsi.
 * - Double appui : une seule écriture par capture, et le bouton laisse sa place à un texte. Quand la liste
 *   bouge (lecture, capture ajoutée en haut, « Voir la suite »), les appuis sont ignorés `SAME_TAP_MS` : le
 *   doigt visait une autre carte.
 * - Détail fermé par un appui : il ne s'ouvre que depuis Aujourd'hui, et c'est cet onglet qui est dessous,
 *   même rouvert au lancement (`position.ts`). `tooSoon` couvre quand même ce retour.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { type Capture, useCaptures } from '../stores/useCaptures';
import { useDraft } from './capture';
import { useReading } from './useReading';
import { tooSoon } from './useToday';
import { found, leave, write } from './writes';

/** Combien de captures s'affichent d'un coup. */
export const BATCH = 50;

const SCOPE = 'captures/';
/** La clé de `useWrites` pour une carte. */
export const cardKey = (id: string) => `${SCOPE}${id}`;

export function useInbox() {
  const captures = useCaptures((state) => state.captures);
  const [limit, setLimit] = useState(BATCH);
  /** Les cartes de cette visite, à leur place, même sorties du store. */
  const [held, setHeld] = useState<Capture[]>([]);

  const reset = useCallback(() => setHeld([]), []);
  const { reading, read } = useReading({
    store: useCaptures,
    failure: 'Captures non lues',
    onEnter: reset,
    onLeave: useCallback(() => {
      reset();
      leave(SCOPE);
      useDraft.getState().leave();
    }, [reset]),
  });

  const known = new Set(held.map(({ id }) => id));
  const added = captures.filter(({ id }) => !known.has(id));
  const list = [...added, ...held];
  if (added.length > 0) setHeld(list);

  const movedAt = useRef(0);
  useEffect(() => {
    movedAt.current = Date.now();
  }, [list.length, limit]);

  const waiting = new Set(captures.map(({ id }) => id));
  return {
    reading,
    read,
    /** `waiting` : encore dans l'Inbox. Sinon, changée en tâche pendant cette visite. */
    cards: list.slice(0, limit).map(({ id, raw }) => ({ id, raw, waiting: waiting.has(id) })),
    more: list.length > limit ? () => setLimit(limit + BATCH) : undefined,
    plan: async (id: string) => {
      if (tooSoon(movedAt.current)) return;
      const { toTask, load } = useCaptures.getState();
      if ((await write(cardKey(id), () => toTask(id))) !== 'missing') return;
      await load().then(
        () => {
          reset();
          found(SCOPE);
        },
        (error: unknown) => console.error('Captures non relues', error),
      );
    },
  };
}
