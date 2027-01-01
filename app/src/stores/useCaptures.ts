import { uuid } from 'expo';
import { create } from 'zustand';

import { storage } from '../db/open';
import { type Capture, insertCaptures, listCaptures } from '../db/queries/captures';
import type { AppStorage } from '../db/storage';

export type { Capture } from '../db/queries/captures';

/** Chaque action écrit la base puis l'état. Un refus rejette avec `StorageError`, l'état reste. */
export interface CapturesState {
  /** Les captures pas encore triées, la dernière notée en premier. Vide tant que `loaded` est faux. */
  captures: Capture[];
  loaded: boolean;
  load(): Promise<void>;
  /** Une capture par texte, toutes ou aucune. */
  add(raws: string[]): Promise<Capture[]>;
}

export interface CapturesDependencies {
  storage: AppStorage;
  now: () => Date;
  newId: () => string;
}

export function createCapturesStore({ storage, now, newId }: CapturesDependencies) {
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
  }));
}

export const useCaptures = createCapturesStore({
  storage,
  now: () => new Date(),
  newId: () => uuid.v4(),
});
