/**
 * Noter en vrac : le texte en cours de saisie, et son passage en captures. Hors de React : il survit à
 * un changement d'onglet et à un écran remonté, pas à l'arrêt de l'app (QUESTIONS.md 32).
 *
 * Points de défaillance :
 * - Écriture refusée : journalisée, rien en base, le texte reste dans le champ, un message le dit, le
 *   même bouton réessaie. Champ vidé entre-temps : le texte y revient.
 * - Écriture muette plus de `SLOW_MS` : un message le dit, le texte reste. Pas d'autre essai : il
 *   attendrait derrière le premier dans la file de `storage`.
 * - Double appui : le second est ignoré pendant l'écriture ; après, le champ est vide.
 * - Saisie pendant l'écriture : seul ce qui est enregistré quitte le champ. Si la personne a modifié ce
 *   début, tout reste : une ligne notée deux fois plutôt qu'une ligne perdue.
 * - Écran quitté pendant l'écriture : elle va au bout, son message attend le retour.
 * - App fermée pendant l'écriture : toutes les lignes sont en base, ou aucune. Le champ, lui, repart vide.
 */
import { create } from 'zustand';

import { useCaptures } from '../stores/useCaptures';
import { SLOW_MS } from './useReading';

/** Une ligne non vide = une capture. Deux lignes identiques en font deux. */
export const splitLines = (text: string): string[] =>
  text
    .split(/[\r\n\u2028\u2029]/)
    .map((line) => line.trim())
    .filter(Boolean);

export type Notice = 'saved' | 'slow' | 'refused';

export interface DraftState {
  text: string;
  saving: boolean;
  notice: Notice | null;
  write(text: string): void;
  save(): Promise<void>;
  /** La personne quitte l'écran ou l'app : elle a vu la confirmation. */
  leave(): void;
}

export const useDraft = create<DraftState>()((set, get) => ({
  text: '',
  saving: false,
  notice: null,
  // « Le texte est toujours dans le champ » ne se dit pas d'un champ vide.
  write: (text) =>
    set(({ notice }) => ({
      text,
      notice: notice === 'saved' || (notice === 'refused' && !text.trim()) ? null : notice,
    })),
  save: async () => {
    const { text, saving } = get();
    const lines = splitLines(text);
    if (saving || lines.length === 0) return;
    set({ saving: true, notice: null });
    const slow = setTimeout(() => set({ notice: 'slow' }), SLOW_MS);
    let notice: Notice = 'saved';
    try {
      await useCaptures.getState().add(lines);
    } catch (error) {
      console.error('Captures non enregistrées', error);
      notice = 'refused';
    }
    clearTimeout(slow);
    set(({ text: now }) => {
      const rest = now.startsWith(text) ? now.slice(text.length).trimStart() : now;
      return { saving: false, notice, text: notice === 'saved' ? rest : now.trim() ? now : text };
    });
  },
  leave: () => set(({ notice }) => (notice === 'saved' ? { notice: null } : {})),
}));
