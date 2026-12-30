import { openDatabaseAsync } from 'expo-sqlite';

import type { Database, SqlValue } from './database';
import { prepareDatabase } from './migrate';
import { migrations } from './migrations';
import { createStorage } from './storage';

let opening: Promise<Database> | undefined;

/**
 * Seul accès à la base de l'app : la connexion n'est rendue qu'une fois migrée.
 * Les appels partagent la même ouverture ; après un refus, l'appel suivant réessaie.
 */
export function openDatabase(): Promise<Database> {
  opening ??= openAndPrepare().catch((error: unknown) => {
    opening = undefined;
    throw error;
  });
  return opening;
}

/** Le seul chemin des stores vers la base : une file unique pour la connexion partagée. */
export const storage = createStorage(openDatabase);

async function openAndPrepare(): Promise<Database> {
  const connection = await openDatabaseAsync('cortex.db');
  const db: Database = {
    exec: (sql) => connection.execAsync(sql),
    getAll: <Row>(sql: string, params: SqlValue[] = []) => connection.getAllAsync<Row>(sql, params),
  };
  try {
    await prepareDatabase(db, migrations);
    return db;
  } catch (error) {
    await connection.closeAsync().catch(() => undefined);
    throw error;
  }
}
