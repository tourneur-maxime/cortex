/**
 * Où l'utilisateur en est, gardé d'un lancement à l'autre dans les réglages (clé `navigation`).
 *
 * On garde un onglet et une tâche ouverte, pas l'état interne de React Navigation : il se vérifie en
 * entier avant de servir, et ne dépend pas de la version de la bibliothèque.
 *
 * Points de défaillance :
 * - `load()` rejette : journalisé, départ sur Aujourd'hui.
 * - `load()` ne répond pas : départ sur Aujourd'hui après `LOAD_LIMIT_MS`. Une réponse tardive est
 *   ignorée : elle déplacerait l'écran sous le doigt. Les écritures attendent derrière, dans la file
 *   de `storage` ; rien ne les attend, la navigation continue.
 * - Position illisible, d'une autre version ou d'un onglet retiré : écartée, départ sur Aujourd'hui.
 * - Tâche disparue : `TaskDetail` s'affiche, neutre, et son retour marche.
 * - `save()` rejette : journalisé, la navigation continue. Le changement suivant réessaie.
 * - App fermée pendant l'écriture : la transaction rend l'ancienne position ou la nouvelle.
 * - Erreur de rendu : `Barriere` oublie la position et repart d'Aujourd'hui.
 */
import type { InitialState, NavigationState } from '@react-navigation/native';

import type { JsonValue, SettingsState } from '../stores/useSettings';
import { type TabName, tabNames } from './routes';

export const POSITION_KEY = 'navigation';
/** Une lecture locale prend quelques millisecondes : au-delà, la base ne répondra sans doute pas. */
export const LOAD_LIMIT_MS = 1000;
/** À augmenter quand la forme ou le sens de la position change. */
const VERSION = 1;

type Position = { version: typeof VERSION; tab: TabName; taskId: string | null };

const START: Position = { version: VERSION, tab: tabNames[0], taskId: null };

function read(value: JsonValue | undefined): Position | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const tab = tabNames.find((name) => name === value.tab);
  const { version, taskId } = value;
  if (version !== VERSION || !tab) return null;
  if (taskId !== null && (typeof taskId !== 'string' || taskId === '')) return null;
  return { version, tab, taskId };
}

function toInitialState({ tab, taskId }: Position): InitialState {
  const tabs = { name: 'Onglets', state: { routes: [{ name: tab }] } };
  return { routes: taskId ? [tabs, { name: 'TaskDetail', params: { taskId } }] : [tabs] };
}

function fromState({ routes }: NavigationState): Position | null {
  const tabs = routes[0]?.state;
  const top = routes.at(-1);
  const taskId = top?.name === 'TaskDetail' ? (top.params as { taskId: string }).taskId : null;
  return read({ version: VERSION, tab: tabs?.routes[tabs.index ?? 0]?.name ?? START.tab, taskId });
}

export function createPositionMemory(settings: { getState: () => SettingsState }) {
  let last = JSON.stringify(START);
  const write = (value: Position | null) => {
    last = JSON.stringify(value ?? START);
    settings
      .getState()
      .save(POSITION_KEY, value)
      .catch((error: unknown) => console.error('Position non enregistrée', error));
  };

  return {
    /** Ne rejette jamais et répond toujours, au plus tard après `LOAD_LIMIT_MS`. */
    async load(): Promise<InitialState | undefined> {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const limit = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, LOAD_LIMIT_MS);
      });
      const loading = settings
        .getState()
        .load()
        .catch((error: unknown) => console.error('Réglages non lus', error));
      await Promise.race([loading, limit]);
      clearTimeout(timer);

      const position = read(settings.getState().values[POSITION_KEY]);
      if (!position) return undefined;
      last = JSON.stringify(position);
      return toInitialState(position);
    },
    /** Une écriture par changement de position, aucune quand elle reste la même. */
    save(state: NavigationState | undefined) {
      const position = state && fromState(state);
      if (position && JSON.stringify(position) !== last) write(position);
    },
    forget: () => write(null),
  };
}
