import { type Database, withTransaction } from './database';

/** La base vient d'une version plus récente de l'app. Rien n'y a été écrit. */
export class DatabaseTooRecentError extends Error {
  override name = 'DatabaseTooRecentError';

  constructor(found: number, supported: number) {
    super(`Base en version ${found}, cette app connaît la version ${supported} au plus.`);
  }
}

/** Nombre de migrations déjà appliquées. Refuse une base que cette app ne connaît pas. */
async function readVersion(db: Database, supported: number): Promise<number> {
  const [row] = await db.getAll<{ user_version: number }>('PRAGMA user_version');
  if (row === undefined) throw new Error('Version de la base illisible.');
  if (row.user_version > supported) throw new DatabaseTooRecentError(row.user_version, supported);
  return row.user_version;
}

/**
 * Règle la connexion puis amène la base à la dernière version.
 * La version (`PRAGMA user_version`) est le nombre de migrations appliquées, dans l'ordre du tableau.
 */
export async function prepareDatabase(db: Database, migrations: readonly string[]): Promise<void> {
  // Lue avant toute écriture : une base illisible ou trop récente est refusée intacte.
  const version = await readVersion(db, migrations.length);

  await db.exec('PRAGMA journal_mode = WAL');
  // Réglage propre à la connexion, ignoré sans erreur dans une transaction : d'où la relecture.
  await db.exec('PRAGMA foreign_keys = ON');
  const [keysRow] = await db.getAll<{ foreign_keys: number }>('PRAGMA foreign_keys');
  if (keysRow?.foreign_keys !== 1) throw new Error('Clés étrangères inactives.');

  for (const [index, sql] of migrations.entries()) {
    if (index < version) continue;
    await withTransaction(db, async () => {
      // Relue sous le verrou : une autre connexion a pu appliquer cette migration entre-temps.
      if (index < (await readVersion(db, migrations.length))) return;
      await db.exec(sql);
      await db.exec(`PRAGMA user_version = ${index + 1}`);
    });
  }
}
