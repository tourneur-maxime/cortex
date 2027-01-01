import { splitLines } from '../../lib/lines';
import type { Database } from '../database';
import { StorageError } from '../storage';
import { type Bucket, insertTask, type Task } from './tasks';

/** Une ligne de `captures` (docs/architecture.md, 4.3) : ce que la personne a noté, tel quel. */
export interface Capture {
  id: string;
  raw: string;
  source: 'voice' | 'keyboard' | 'share' | 'emergency';
  /** 1 une fois changée en tâche à la main, ou triée. Rien ne trie encore (QUESTIONS.md 27). */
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

/**
 * La capture devient une tâche, au titre nettoyé comme celui d'une étape (`lib/lines.ts`), et quitte
 * l'Inbox pour de bon (QUESTIONS.md 35). Plusieurs écritures : à appeler dans une transaction.
 * Absente ou déjà sortie de l'Inbox : `missing`, rien n'est écrit, donc jamais deux tâches.
 */
export async function captureToTask(
  db: Database,
  id: string,
  bucket: Bucket,
  taskId: string,
  now: string,
): Promise<Task> {
  const [capture] = await db.getAll<Capture>(
    'SELECT * FROM captures WHERE id = ? AND processed = 0',
    [id],
  );
  if (!capture) throw new StorageError('missing');
  const title = splitLines(capture.raw).join(' ');
  // `insertCaptures` n'est appelé qu'avec des lignes visibles : ceci refuse une tâche sans titre.
  if (!title) throw new Error('Capture sans texte visible');
  const task = await insertTask(db, { title, bucket }, taskId, now);
  await db.getAll('UPDATE captures SET processed = 1, task_id = ? WHERE id = ?', [taskId, id]);
  return task;
}
