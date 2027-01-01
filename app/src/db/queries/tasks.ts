import { oneLine } from '../../lib/lines';
import { isEstimate } from '../../lib/timer';
import type { Database, SqlValue } from '../database';
import { StorageError } from '../storage';

// Mêmes valeurs que les CHECK du schéma : un test compare les deux.
export const BUCKETS = ['inbox', 'now', 'week', 'someday', 'idea'] as const;
export const TASK_STATUSES = ['open', 'done', 'dropped'] as const;

export type Bucket = (typeof BUCKETS)[number];
export type TaskStatus = (typeof TASK_STATUSES)[number];

/** Ce que l'utilisateur renseigne. */
export interface TaskFields {
  title: string;
  bucket: Bucket;
  estimated_min: number | null;
  actual_min: number | null;
  /** De 1 à 5. */
  energy_cost: number | null;
  due_at: string | null;
  recurrence_rule: string | null;
  notes: string | null;
}

/** Une ligne de `tasks` (docs/architecture.md, 4.1). Les dates sont en ISO 8601 UTC. */
export interface Task extends TaskFields {
  id: string;
  status: TaskStatus;
  created_at: string;
  updated_at: string;
  done_at: string | null;
}

export type NewTask = Partial<TaskFields> & Pick<TaskFields, 'title'>;
export type TaskChanges = Partial<TaskFields>;

const BLANK: TaskFields = {
  title: '',
  bucket: 'inbox',
  estimated_min: null,
  actual_min: null,
  energy_cost: null,
  due_at: null,
  recurrence_rule: null,
  notes: null,
};

/**
 * Valeurs à lier, dans l'ordre des colonnes de BLANK, celui des INSERT et UPDATE ci-dessous.
 * Un champ absent ou `undefined` garde sa valeur. Un champ en trop (id, statut…) est ignoré.
 * Le titre suit la règle des étapes : une ligne, sans bords vides ; si rien ne s'y voit, l'ancien reste.
 * À la création il n'y en a pas : le titre est vide, à l'appelant de l'éviter, comme `captureToTask`.
 */
function fieldValues(base: TaskFields, given: TaskChanges): SqlValue[] {
  const { title } = given;
  const clean = typeof title === 'string' ? oneLine(title) || base.title : title;
  const changes = { ...given, title: clean };
  const names = Object.keys(BLANK) as (keyof TaskFields)[];
  return names.map((name) => (changes[name] === undefined ? base[name] : changes[name]));
}

async function getOne(db: Database, sql: string, params: SqlValue[]): Promise<Task> {
  const [task] = await db.getAll<Task>(sql, params);
  if (task === undefined) throw new StorageError('missing');
  return task;
}

export function getTask(db: Database, id: string): Promise<Task> {
  return getOne(db, 'SELECT * FROM tasks WHERE id = ?', [id]);
}

/** Dans l'ordre de création. Sans filtre : toutes les tâches. */
export function listTasks(
  db: Database,
  { bucket = null, status = null }: { bucket?: Bucket | null; status?: TaskStatus | null } = {},
): Promise<Task[]> {
  return db.getAll<Task>(
    `SELECT * FROM tasks
     WHERE bucket = COALESCE(?, bucket) AND status = COALESCE(?, status)
     ORDER BY rowid`,
    [bucket, status],
  );
}

export function insertTask(db: Database, task: NewTask, id: string, now: string): Promise<Task> {
  return getOne(
    db,
    `INSERT INTO tasks (title, bucket, estimated_min, actual_min, energy_cost, due_at,
       recurrence_rule, notes, id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
    [...fieldValues(BLANK, task), id, now, now],
  );
}

export async function updateTask(
  db: Database,
  id: string,
  changes: TaskChanges,
  now: string,
): Promise<Task> {
  const current = await getTask(db, id);
  return getOne(
    db,
    `UPDATE tasks SET title = ?, bucket = ?, estimated_min = ?, actual_min = ?, energy_cost = ?,
       due_at = ?, recurrence_rule = ?, notes = ?, updated_at = ?
     WHERE id = ? RETURNING *`,
    [...fieldValues(current, changes), now, id],
  );
}

/** La durée prévue, ou `null` pour l'effacer. Hors de `isEstimate` : `refused`, rien n'est écrit. */
export async function setEstimate(
  db: Database,
  id: string,
  minutes: number | null,
  now: string,
): Promise<Task> {
  if (minutes !== null && !isEstimate(minutes))
    throw new StorageError('refused', new RangeError('Durée prévue hors bornes'));
  return updateTask(db, id, { estimated_min: minutes }, now);
}

/** `done_at` n'existe que pour une tâche faite. La marquer faite deux fois garde la première date. */
export async function setTaskStatus(
  db: Database,
  id: string,
  status: TaskStatus,
  now: string,
): Promise<Task> {
  const current = await getTask(db, id);
  const doneAt = status === 'done' ? (current.done_at ?? now) : null;
  return getOne(
    db,
    'UPDATE tasks SET status = ?, done_at = ?, updated_at = ? WHERE id = ? RETURNING *',
    [status, doneAt, now, id],
  );
}

/**
 * Supprime la tâche et ses étapes (ON DELETE CASCADE). La capture d'origine reste, détachée
 * (QUESTIONS.md 4 et 6). Deux écritures : à appeler dans une transaction. Sans effet si absente.
 */
export async function deleteTask(db: Database, id: string): Promise<void> {
  await db.getAll('UPDATE captures SET task_id = NULL WHERE task_id = ?', [id]);
  await db.getAll('DELETE FROM tasks WHERE id = ?', [id]);
}
