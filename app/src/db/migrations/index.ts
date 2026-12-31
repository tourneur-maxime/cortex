import initialSchema from './001_initial_schema';

/** Toutes les migrations, dans l'ordre. On ajoute à la fin ; une migration publiée ne change plus. */
export const migrations: readonly string[] = [initialSchema];
