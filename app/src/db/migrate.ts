import { type Database, withTransaction } from './database';

/** La base vient d'une version plus récente de l'app. Rien n'y a été écrit. */
export class DatabaseTooRecentError extends Error {
  override name = 'DatabaseTooRecentError';

  constructor(found: number, supported: number) {
    super(`Base en version ${found}, cette app connaît la version ${supported} au plus.`);
  }
}

/**
 * Règle la connexion puis amène la base à la dernière version.
 * La version (`PRAGMA user_version`) est le nombre de migrations appliquées, dans l'ordre du tableau.
 */
export async function prepareDatabase(db: Database, migrations: readonly string[]): Promise<void> {
  // Lue avant toute écriture : un fichier illisible ou trop récent est refusé intact.
  const [versionRow] = await db.getAll<{ user_version: number }>('PRAGMA user_version');
  const version = versionRow?.user_version;
  if (version === undefined) throw new Error('Version de la base illisible.');
  if (version > migrations.length) throw new DatabaseTooRecentError(version, migrations.length);

  await db.exec('PRAGMA journal_mode = WAL');
  // Réglage propre à la connexion, ignoré sans erreur dans une transaction : d'où la relecture.
  await db.exec('PRAGMA foreign_keys = ON');
  const [keysRow] = await db.getAll<{ foreign_keys: number }>('PRAGMA foreign_keys');
  if (keysRow?.foreign_keys !== 1) throw new Error('Clés étrangères inactives.');

  for (const [index, sql] of migrations.entries()) {
    if (index < version) continue;
    await withTransaction(db, async () => {
      await db.exec(sql);
      await db.exec(`PRAGMA user_version = ${index + 1}`);
    });
  }
}
