import { type Database, withTransaction } from './database';

/**
 * - `unavailable` : la base n'a pas pu s'ouvrir
 * - `refused` : la base a refusé l'opération, rien n'a changé
 * - `missing` : la ligne visée n'existe pas
 */
export type StorageReason = 'unavailable' | 'refused' | 'missing';

/** L'écran choisit son texte d'après `reason` (docs/copy-tone.md). Le message est pour les journaux. */
export class StorageError extends Error {
  override name = 'StorageError';

  constructor(
    readonly reason: StorageReason,
    override readonly cause?: unknown,
  ) {
    super(`Base de données : ${reason}`);
  }
}

export interface AppStorage {
  /**
   * Exécute `query` dans une transaction, une opération à la fois, dans l'ordre des appels.
   * `apply` reçoit le résultat après COMMIT et avant l'opération suivante : l'état en mémoire suit
   * la base, jamais l'inverse. Ne pas rappeler `run` depuis `query` : il s'attendrait lui-même.
   */
  run<Result>(
    query: (db: Database) => Promise<Result>,
    apply: (result: Result) => void,
  ): Promise<Result>;
}

export function createStorage(open: () => Promise<Database>): AppStorage {
  let last: Promise<unknown> = Promise.resolve();

  return {
    run(query, apply) {
      const turn = last.then(async () => {
        const db = await attempt('unavailable', open);
        // Les lectures aussi : si un ROLLBACK a manqué, BEGIN refuse au lieu de lire du non validé.
        const result = await attempt('refused', () => withTransaction(db, () => query(db)));
        try {
          apply(result);
        } catch (error) {
          // L'écriture est validée : rejeter ici pousserait l'appelant à la refaire.
          console.error('Mise à jour de l’état interrompue après COMMIT', error);
        }
        return result;
      });
      // Un refus est rendu à son appelant et ne bloque pas les opérations suivantes.
      last = turn.catch(() => undefined);
      return turn;
    },
  };
}

async function attempt<Result>(reason: StorageReason, action: () => Promise<Result>) {
  try {
    return await action();
  } catch (error) {
    throw error instanceof StorageError ? error : new StorageError(reason, error);
  }
}
