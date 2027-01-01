/**
 * Les micro-étapes d'une tâche. Chaque écriture passe par `storage.run` : une transaction, l'une après
 * l'autre, l'état en mémoire après COMMIT seulement.
 *
 * Points de défaillance, communs à toutes les écritures (ajouter, renommer, cocher, déplacer, retirer) :
 * - Appelant parti (écran quitté) : rien ne s'annule, l'écriture va au bout et l'état la suit. Un refus
 *   rejette la promesse : l'appelant la traite même parti, comme `useToday`.
 * - Base qui ne s'ouvre pas : `unavailable` avant BEGIN, rien ne change ni en base ni en mémoire. L'action
 *   suivante rouvre la base : refaire la même est sûr.
 * - Base qui refuse (verrou, disque plein, contrainte), à n'importe quel appel : ROLLBACK, `refused`, rien
 *   ne change ni en base ni en mémoire. Refaire la même action est sûr.
 * - Base lente ou muette : la promesse attend, l'état garde les anciennes étapes, les actions suivantes
 *   attendent derrière dans l'ordre. Rien ne dit « enregistré » avant COMMIT ; le dire est à l'écran.
 * - App tuée : avant COMMIT rien n'est écrit, après tout l'est. Le prochain `load` lit la base.
 * - Étape ou tâche retirée entre-temps, par une action passée devant dans la file : `missing`, sans écriture.
 *
 * Propres à une écriture :
 * - Ajouter : plusieurs étapes, toutes ou aucune. Deux appels ajoutent deux fois : l'écran garde l'appui.
 * - Renommer, cocher : la valeur voulue est donnée, jamais « l'inverse ». Répéter ne change rien.
 * - Déplacer : plusieurs UPDATE, tous ou aucun. Le voisin est celui de la base au moment d'écrire : deux
 *   appuis rapides déplacent de deux places, et une liste affichée en retard ne fausse pas l'ordre.
 * - Retirer : laisse un trou dans les positions, sans effet sur l'ordre. Répéter répond `missing`.
 *
 * Titres : une étape tient sur une ligne, avec la règle des captures (`lib/lines.ts`). Les bords vides
 * partent. Ajouter : une étape par ligne où quelque chose se voit ; aucune, rien n'est écrit et la réponse
 * est une liste vide. Renommer : plusieurs lignes en font une ; si rien ne se voit, rien n'est écrit et la
 * réponse est l'étape telle qu'elle est, avec son ancien titre.
 */
import { splitLines } from '../../lib/lines';
import type { Database, SqlValue } from '../database';
import { StorageError } from '../storage';
import { getTask } from './tasks';

// Mêmes valeurs que le CHECK du schéma : un test compare les deux.
export const STEP_STATUSES = ['open', 'done'] as const;
export type StepStatus = (typeof STEP_STATUSES)[number];

/** Une ligne de `steps` (docs/architecture.md, 4.2). */
export interface Step {
  id: string;
  task_id: string;
  title: string;
  /** L'ordre dans la tâche. Trous et doublons possibles : à égalité, la première créée passe devant. */
  position: number;
  estimated_min: number | null;
  actual_min: number | null;
  status: StepStatus;
  generated_by: 'user' | 'ai';
  created_at: string;
}

/** Vers le début ou vers la fin de la liste, d'une place. */
export type StepDirection = 'up' | 'down';

async function getOne(db: Database, sql: string, params: SqlValue[]): Promise<Step> {
  const [step] = await db.getAll<Step>(sql, params);
  if (step === undefined) throw new StorageError('missing');
  return step;
}

/** Les étapes de toutes les tâches. Celles d'une même tâche sont dans leur ordre. */
export function listSteps(db: Database): Promise<Step[]> {
  return db.getAll<Step>('SELECT * FROM steps ORDER BY position, rowid');
}

/**
 * Une étape par ligne des titres, dans l'ordre donné, après celles de la tâche.
 * Plusieurs écritures : à appeler dans une transaction.
 */
export async function insertSteps(
  db: Database,
  taskId: string,
  titles: string[],
  newId: () => string,
  now: string,
): Promise<Step[]> {
  // Sans cette lecture, la clé étrangère répondrait `refused` pour une tâche absente.
  await getTask(db, taskId);
  const created: Step[] = [];
  for (const title of titles.flatMap(splitLines))
    created.push(
      await getOne(
        db,
        `INSERT INTO steps (id, task_id, title, position, created_at)
         VALUES (?, ?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM steps WHERE task_id = ?), ?)
         RETURNING *`,
        [newId(), taskId, title, taskId, now],
      ),
    );
  return created;
}

/** Un titre où rien ne se voit n'écrit rien : rend l'étape telle qu'elle est. */
export async function renameStep(db: Database, id: string, title: string): Promise<Step> {
  const line = splitLines(title).join(' ');
  if (line === '') return getOne(db, 'SELECT * FROM steps WHERE id = ?', [id]);
  return getOne(db, 'UPDATE steps SET title = ? WHERE id = ? RETURNING *', [line, id]);
}

export function setStepStatus(db: Database, id: string, status: StepStatus): Promise<Step> {
  return getOne(db, 'UPDATE steps SET status = ? WHERE id = ? RETURNING *', [status, id]);
}

/**
 * Échange l'étape avec sa voisine et rend toute la liste de la tâche, numérotée 0, 1, 2… Au bout de la
 * liste, l'ordre reste et la numérotation se répare quand même.
 * Plusieurs écritures : à appeler dans une transaction.
 */
export async function moveStep(
  db: Database,
  id: string,
  direction: StepDirection,
): Promise<Step[]> {
  const steps = await db.getAll<Step>(
    `SELECT * FROM steps WHERE task_id = (SELECT task_id FROM steps WHERE id = ?)
     ORDER BY position, rowid`,
    [id],
  );
  const from = steps.findIndex((step) => step.id === id);
  const [moved] = steps.splice(from, 1);
  if (moved === undefined) throw new StorageError('missing');
  steps.splice(Math.max(0, from + (direction === 'up' ? -1 : 1)), 0, moved);

  const numbered: Step[] = [];
  for (const [position, step] of steps.entries())
    numbered.push(
      step.position === position
        ? step
        : await getOne(db, 'UPDATE steps SET position = ? WHERE id = ? RETURNING *', [
            position,
            step.id,
          ]),
    );
  return numbered;
}

/** Rend l'étape retirée. */
export function deleteStep(db: Database, id: string): Promise<Step> {
  return getOne(db, 'DELETE FROM steps WHERE id = ? RETURNING *', [id]);
}
