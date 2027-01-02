import { create } from 'zustand';

import { storage } from '../db/open';
import { type JsonValue, readSettings, type Settings, writeSetting } from '../db/queries/settings';
import type { AppStorage } from '../db/storage';

export type { JsonValue, Settings } from '../db/queries/settings';

/** Chaque action écrit la base puis l'état. Un refus rejette avec `StorageError`, l'état reste. */
export interface SettingsState {
  /** Vide tant que `loaded` est faux. Une clé absente n'a jamais été écrite, ou est illisible. */
  values: Settings;
  loaded: boolean;
  load(): Promise<void>;
  save(key: string, value: JsonValue): Promise<void>;
  /** Toutes les clés données, ou aucune : une seule transaction. Les autres ne bougent pas. */
  saveAll(changes: Settings): Promise<void>;
}

export function createSettingsStore(storage: AppStorage) {
  return create<SettingsState>()((set, get) => ({
    values: {},
    loaded: false,
    load: async () => {
      await storage.run(readSettings, (values) => set({ values, loaded: true }));
    },
    save: (key, value) => get().saveAll({ [key]: value }),
    saveAll: async (changes) => {
      await storage.run(
        async (db) => {
          const saved: Settings = {};
          for (const [key, value] of Object.entries(changes))
            saved[key] = await writeSetting(db, key, value);
          return saved;
        },
        // Avant `load`, l'état reste vide plutôt que partiel.
        (saved) =>
          set((state) => (state.loaded ? { values: { ...state.values, ...saved } } : state)),
      );
    },
  }));
}

export const useSettings = createSettingsStore(storage);
