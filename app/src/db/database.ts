/** Valeur liée à un « ? ». Ni booléen ni `undefined` : expo-sqlite les convertit en silence. */
export type SqlValue = string | number | null;

/** Ce que l'app attend d'une base SQLite. L'app passe par expo-sqlite, les tests par node:sqlite. */
export interface Database {
  /** Exécute une ou plusieurs instructions SQL, sans paramètre. */
  exec(sql: string): Promise<void>;
  /** Exécute une instruction, `params` liés aux « ? » dans l'ordre, et rend ses lignes s'il y en a. */
  getAll<Row>(sql: string, params?: SqlValue[]): Promise<Row[]>;
}

/**
 * Exécute `task` en entier ou pas du tout.
 * Les transactions ne s'imbriquent pas : un second BEGIN sur la même connexion est refusé.
 */
export async function withTransaction<Result>(
  db: Database,
  task: () => Promise<Result>,
): Promise<Result> {
  // IMMEDIATE prend le verrou d'écriture tout de suite : un conflit échoue ici, avant tout travail.
  await db.exec('BEGIN IMMEDIATE');
  try {
    const result = await task();
    await db.exec('COMMIT');
    return result;
  } catch (error) {
    // SQLite a parfois déjà annulé (disque plein) : ROLLBACK échoue alors, et la cause reste `error`.
    await db.exec('ROLLBACK').catch(() => undefined);
    throw error;
  }
}
