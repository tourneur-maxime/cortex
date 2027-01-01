/** Noter en vrac : le texte de l'Inbox, une capture par ligne. Les défaillances : `draft.ts`. */
import { useCaptures } from '../stores/useCaptures';
import { createDraft } from './draft';

export { hasMore, type Notice, restore } from './draft';
export { isBlank, splitLines } from './lines';
/** Le texte n'est plus dans le champ : passé ce délai, l'écran le montre. */
export { SLOW_WRITE_MS as SLOW_SAVE_MS } from './writes';

export const useDraft = createDraft(
  (lines) => useCaptures.getState().add(lines),
  'Captures non enregistrées',
);
