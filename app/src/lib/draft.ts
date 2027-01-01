/**
 * Un texte en cours de saisie et son passage en base, un élément par ligne : les captures de l'Inbox, les
 * étapes d'une tâche. Hors de React : il survit à un écran quitté, pas à l'arrêt de l'app (QUESTIONS.md 32).
 *
 * À l'appui, le texte quitte le champ et attend dans `sent` la réponse de la base. Ce qui se tape ensuite
 * est un autre texte. Le champ n'est pas verrouillé : non modifiable, il fermerait le clavier à chaque envoi.
 *
 * Points de défaillance :
 * - Écriture refusée, ou tâche disparue (`save` répond `missing`, l'appelant relit) : journalisée, rien en
 *   base. Chaque ligne envoyée revient dans le champ, devant ce qui a été tapé entre-temps, sauf celles qui
 *   y sont déjà. Un message le dit, le même bouton réessaie.
 * - Écriture muette plus de `SLOW_WRITE_MS` : un message le dit et montre le texte envoyé. Pas d'autre
 *   essai : il attendrait derrière le premier dans la file de `storage`.
 * - Double appui : le second est ignoré tant que `sent` attend ; après, le champ est vide.
 * - Autre texte tapé pendant l'écriture, même identique : il reste dans le champ, et le succès le dit.
 * - Écran quitté pendant l'écriture : elle va au bout, son message attend le retour.
 * - App arrêtée pendant l'écriture : toutes les lignes sont en base, ou aucune. Champ et `sent` repartent
 *   vides : si rien n'était écrit, le texte est perdu.
 */
import { create } from 'zustand';

import { isBlank, splitLines } from './lines';
import { type Outcome, outcomeOf, SLOW_WRITE_MS } from './writes';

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
  /** Ne rejette jamais. */
  save(): Promise<Outcome>;
  /** La personne quitte l'écran ou l'app : elle a vu la confirmation. */
  leave(): void;
}

/** Enregistré, sauf ce qui a été tapé pendant l'écriture. Taper ensuite efface la confirmation. */
export const hasMore = ({ notice, text }: DraftState) => notice === 'saved' && !isBlank(text);

/** `add` écrit toutes les lignes ou aucune. `failure` : le journal, si elle refuse. */
export const createDraft = (add: (lines: string[]) => Promise<unknown>, failure: string) =>
  create<DraftState>()((set, get) => ({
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
      if (sent !== null || lines.length === 0) return 'ignored';
      set({ text: '', sent: text, notice: null });
      const slow = setTimeout(() => set({ notice: 'slow' }), SLOW_WRITE_MS);
      let outcome: Outcome = 'saved';
      try {
        await add(lines);
      } catch (error) {
        console.error(failure, error);
        outcome = outcomeOf(error);
      }
      clearTimeout(slow);
      set(({ text: typed }) =>
        outcome === 'saved'
          ? { sent: null, notice: 'saved' }
          : { sent: null, notice: 'refused', text: restore(text, typed) },
      );
      return outcome;
    },
    leave: () => set(({ notice }) => (notice === 'saved' ? { notice: null } : {})),
  }));
