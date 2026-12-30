/** Ce que l'app attend d'une base SQLite. L'app passe par expo-sqlite, les tests par node:sqlite. */
export interface Database {
  /** Exécute une ou plusieurs instructions SQL, sans paramètre. */
  exec(sql: string): Promise<void>;
  /** Lit toutes les lignes d'une requête. */
  getAll<Row>(sql: string): Promise<Row[]>;
}

/**
 * Exécute `task` en entier ou pas du tout.
 * Les transactions ne s'imbriquent pas : un second BEGIN sur la même connexion est refusé.
 */
export async function withTransaction(db: Database, task: () => Promise<void>): Promise<void> {
  // IMMEDIATE prend le verrou d'écriture tout de suite : un conflit échoue ici, avant tout travail.
  await db.exec('BEGIN IMMEDIATE');
  try {
    await task();
    await db.exec('COMMIT');
  } catch (error) {
    // SQLite a parfois déjà annulé (disque plein) : ROLLBACK échoue alors, et la cause reste `error`.
    await db.exec('ROLLBACK').catch(() => undefined);
    throw error;
  }
}
