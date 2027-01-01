import { uuid } from 'expo';
import { create, type StoreApi } from 'zustand';

import { storage } from '../db/open';
import { type Capture, captureToTask, insertCaptures, listCaptures } from '../db/queries/captures';
import type { AppStorage } from '../db/storage';
import { type Bucket, type Task, type TasksState, useTasks, withTask } from './useTasks';

export type { Capture } from '../db/queries/captures';

/** Où va une tâche créée à la main (QUESTIONS.md 34). L'Inbox dit « maintenant » : à changer avec. */
export const MANUAL_BUCKET: Bucket = 'now';

/** Chaque action écrit la base puis l'état. Un refus rejette avec `StorageError`, l'état reste. */
export interface CapturesState {
  /** Les captures pas encore triées, la dernière notée en premier. Vide tant que `loaded` est faux. */
  captures: Capture[];
  loaded: boolean;
  load(): Promise<void>;
  /** Une capture par texte, toutes ou aucune. */
  add(raws: string[]): Promise<Capture[]>;
  /** La capture devient une tâche, dans `MANUAL_BUCKET`, et quitte la liste. Déjà sortie : `missing`. */
  toTask(id: string): Promise<Task>;
}

export interface CapturesDependencies {
  storage: AppStorage;
  now: () => Date;
  newId: () => string;
  /** La même base et la même file que `storage` : `toTask` écrit dans les deux. */
  tasks: Pick<StoreApi<TasksState>, 'setState'>;
}

export function createCapturesStore({ storage, now, newId, tasks }: CapturesDependencies) {
  return create<CapturesState>()((set) => ({
    captures: [],
    loaded: false,
    load: async () => {
      await storage.run(listCaptures, (captures) => set({ captures, loaded: true }));
    },
    add: (raws) =>
      storage.run(
        (db) => insertCaptures(db, raws, newId, now().toISOString()),
        // Avant `load`, l'état reste vide plutôt que partiel : `load` lira aussi ces écritures.
        (created) =>
          set((state) =>
            state.loaded ? { captures: [...[...created].reverse(), ...state.captures] } : state,
          ),
      ),
    toTask: (id) =>
      storage.run(
        (db) => captureToTask(db, id, MANUAL_BUCKET, newId(), now().toISOString()),
        (task) => {
          // `finally` : un abonné des tâches qui lève ne laisse pas la capture dans la liste.
          try {
            tasks.setState(withTask(task));
          } finally {
            set(({ captures }) => ({ captures: captures.filter((one) => one.id !== id) }));
          }
        },
      ),
  }));
}

export const useCaptures = createCapturesStore({
  storage,
  now: () => new Date(),
  newId: () => uuid.v4(),
  tasks: useTasks,
});
