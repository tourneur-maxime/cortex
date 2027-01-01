import type { Database } from '../database';

/** Une ligne de `captures` (docs/architecture.md, 4.3) : ce que la personne a noté, tel quel. */
export interface Capture {
  id: string;
  raw: string;
  source: 'voice' | 'keyboard' | 'share' | 'emergency';
  /** 1 une fois triée. Rien ne trie encore (QUESTIONS.md 27). */
  processed: 0 | 1;
  task_id: string | null;
  created_at: string;
}

/** Les captures pas encore triées, la dernière notée en premier. */
export function listCaptures(db: Database): Promise<Capture[]> {
  return db.getAll<Capture>('SELECT * FROM captures WHERE processed = 0 ORDER BY rowid DESC');
}

/**
 * Une capture par texte, saisie au clavier, dans l'ordre donné : deux textes identiques en font deux.
 * Plusieurs écritures : à appeler dans une transaction.
 */
export async function insertCaptures(
  db: Database,
  raws: string[],
  newId: () => string,
  now: string,
): Promise<Capture[]> {
  const created: Capture[] = [];
  for (const raw of raws)
    created.push(
      ...(await db.getAll<Capture>(
        `INSERT INTO captures (id, raw, source, created_at)
         VALUES (?, ?, 'keyboard', ?) RETURNING *`,
        [newId(), raw, now],
      )),
    );
  return created;
}
