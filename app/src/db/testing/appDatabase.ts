import { setImmediate } from 'node:timers/promises';

import type { Database } from '../database';
import { prepareDatabase } from '../migrate';
import { migrations } from '../migrations';
import { type NodeDatabase, openNodeDatabase } from './nodeDatabase';

/** Une base migrée, comme celle que rend `openDatabase()`. */
export async function openMigrated(path?: string): Promise<NodeDatabase> {
  const db = openNodeDatabase(path);
  await prepareDatabase(db, migrations);
  return db;
}

/**
 * Répond plus tard, comme le téléphone : deux opérations lancées ensemble s'entremêlent si rien ne
 * les met en file. `log` garde le premier mot de chaque instruction.
 */
export function slow(db: Database): { db: Database; log: string[] } {
  const log: string[] = [];
  const later = async <Result>(sql: string, call: () => Promise<Result>) => {
    await setImmediate();
    log.push(sql.trim().split(/\s/)[0] ?? '');
    const result = await call();
    await setImmediate();
    return result;
  };
  return {
    log,
    db: {
      exec: (sql) => later(sql, () => db.exec(sql)),
      getAll: (sql, params) => later(sql, () => db.getAll(sql, params)),
    },
  };
}

/** À partir de l'appel numéro `limit`, plus rien ne répond, pas même ROLLBACK : l'app est tuée. */
export function cutAfter(db: Database, limit: number): { db: Database; calls: () => number } {
  let calls = 0;
  const guard = () => {
    if (calls++ >= limit) throw new Error('coupure');
  };
  return {
    calls: () => calls,
    db: {
      exec: async (sql) => (guard(), db.exec(sql)),
      getAll: async (sql, params) => (guard(), db.getAll(sql, params)),
    },
  };
}
