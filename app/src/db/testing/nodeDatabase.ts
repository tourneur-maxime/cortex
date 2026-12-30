import { DatabaseSync } from 'node:sqlite';

import type { Database, SqlValue } from '../database';

export interface NodeDatabase extends Database {
  close(): void;
}

/** Base des tests : un vrai moteur SQLite, celui de Node. Jamais importée par l'app. */
export function openNodeDatabase(path = ':memory:'): NodeDatabase {
  // Node active les clés étrangères de lui-même, pas SQLite : coupées ici pour que les tests
  // prouvent que c'est notre code qui les active.
  const connection = new DatabaseSync(path, { enableForeignKeyConstraints: false });
  return {
    exec: async (sql) => connection.exec(sql),
    getAll: async <Row>(sql: string, params: SqlValue[] = []) =>
      connection
        .prepare(sql)
        .all(...params)
        .map((row) => ({ ...row }) as Row),
    close: () => connection.close(),
  };
}
