/**
 * Noter en vrac : le texte en cours de saisie, et son passage en captures. Hors de React : il survit à
 * un changement d'onglet et à un écran remonté, pas à l'arrêt de l'app (QUESTIONS.md 32).
 *
 * À l'appui, le texte quitte le champ et attend dans `sent` la réponse de la base. Ce qui se tape ensuite
 * est un autre texte : il ne se mélange jamais au premier. Le champ n'est pas verrouillé pour autant :
 * rendre un champ non modifiable fermerait le clavier, à chaque envoi.
 *
 * Points de défaillance :
 * - Écriture refusée : journalisée, rien en base. Chaque ligne envoyée revient dans le champ, devant ce
 *   qui a été tapé entre-temps, sauf celles qui y sont déjà. Un message le dit, le même bouton réessaie.
 * - Écriture muette plus de `SLOW_SAVE_MS` : un message le dit et montre le texte envoyé. Pas d'autre
 *   essai : il attendrait derrière le premier dans la file de `storage`.
 * - Double appui : le second est ignoré tant que `sent` attend ; après, le champ est vide.
 * - Même ligne retapée pendant l'écriture : au succès, elle reste dans le champ, c'est un autre envoi.
 * - Écran quitté pendant l'écriture : elle va au bout, son message attend le retour.
 * - App arrêtée pendant l'écriture : toutes les lignes sont en base, ou aucune. Champ et `sent` repartent
 *   vides : si rien n'était écrit, le texte est perdu.
 */
import { create } from 'zustand';

import { useCaptures } from '../stores/useCaptures';
import { isBlank, splitLines } from './lines';

export { isBlank, splitLines } from './lines';

/** Le texte n'est plus dans le champ : passé ce délai, l'écran le montre. */
export const SLOW_SAVE_MS = 1000;

/** Le champ après un refus : rien d'envoyé ne manque, rien de tapé depuis ne disparaît. */
export function restore(sent: string, typed: string): string {
  if (isBlank(typed)) return sent;
  const there = splitLines(typed);
  const missing = splitLines(sent).filter((line) => {
    const at = there.indexOf(line);
    if (at >= 0) there.splice(at, 1);
    return at < 0;
  });
  return [...missing, typed].join('\n');
}

export type Notice = 'saved' | 'slow' | 'refused';

export interface DraftState {
  /** Ce que montre le champ. */
  text: string;
  /** Le texte parti du champ, tant que la base n'a pas répondu. */
  sent: string | null;
  notice: Notice | null;
  write(text: string): void;
  save(): Promise<void>;
  /** La personne quitte l'écran ou l'app : elle a vu la confirmation. */
  leave(): void;
}

export const useDraft = create<DraftState>()((set, get) => ({
  text: '',
  sent: null,
  notice: null,
  write: (text) =>
    set(({ notice }) => ({
      text,
      notice: notice === 'saved' || (notice === 'refused' && isBlank(text)) ? null : notice,
    })),
  save: async () => {
    const { text, sent } = get();
    const lines = splitLines(text);
    if (sent !== null || lines.length === 0) return;
    set({ text: '', sent: text, notice: null });
    const slow = setTimeout(() => set({ notice: 'slow' }), SLOW_SAVE_MS);
    let notice: Notice = 'saved';
    try {
      await useCaptures.getState().add(lines);
    } catch (error) {
      console.error('Captures non enregistrées', error);
      notice = 'refused';
    }
    clearTimeout(slow);
    set(({ text: typed }) => ({
      sent: null,
      notice,
      text: notice === 'saved' ? typed : restore(text, typed),
    }));
  },
  leave: () => set(({ notice }) => (notice === 'saved' ? { notice: null } : {})),
}));
