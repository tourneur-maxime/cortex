/**
 * Le chrono d'une tâche (PLAN.md, « Conception de B3 »). Un seul tourne : la base y veille. Il tourne sur une
 * tâche ouverte : ce fichier y veille. Plusieurs écritures : à appeler dans une transaction (`storage.run`).
 *
 * Points de défaillance. Communs à toutes les écritures, comme pour les étapes (`steps.ts`) :
 * - Appelant parti : rien ne s'annule, l'écriture va au bout et l'état la suit.
 * - Base qui ne s'ouvre pas (`unavailable`) ou qui refuse, à n'importe quel appel (`refused`) : tout est
 *   annulé, le chrono tourne encore. Refaire la même action est sûr : elle compte jusqu'au nouvel appui.
 * - Base lente ou muette : l'action attend son tour. L'heure est celle de l'appui, prise par le store avant
 *   la file : l'attente n'allonge ni ne raccourcit le temps compté.
 * - App tuée : avant COMMIT le chrono tourne encore, après, il est arrêté et compté. Jamais entre les deux.
 * - Tâche disparue : `missing`, rien n'est écrit. Supprimée, son chrono part avec elle (ON DELETE CASCADE).
 *
 * Propres au chrono :
 * - App arrêtée entre le lancement et l'arrêt : la ligne reste, le chrono court toujours, et ce temps compte,
 *   des jours s'il le faut (QUESTIONS.md 37).
 * - Lancer deux fois la même tâche : le premier départ reste. Deux tâches au même instant : la seconde tourne.
 * - Lancer une tâche faite ou laissée de côté entre-temps : `refused`, l'autre chrono n'est pas touché.
 * - Arrêter deux fois, ou une tâche dont le chrono est passé à une autre : `missing`, l'autre continue.
 * - Tâche faite ou laissée de côté : son chrono s'arrête et compte, dans la même transaction que le statut.
 * - « Ne pas le compter » deux fois, ou après un autre temps compté : sans effet. App arrêtée avant : il compte.
 * - Horloge reculée sous l'heure de départ : rien n'est compté, `clockBack` le dit. Reculée sans passer sous
 *   le départ, ou avancée, même de plusieurs jours : indétectable, compté tel quel (37).
 * - Fuseau ou heure d'été : sans effet, les deux heures sont en UTC.
 * - Heure de départ illisible (base abîmée) : rien n'est compté, le chrono s'arrête quand même.
 */
import { elapsed } from '../../lib/timer';
import type { Database } from '../database';
import { StorageError } from '../storage';
import { getTask, setTaskStatus, type Task, type TaskStatus, updateTask } from './tasks';

/** La ligne de `timer` (docs/architecture.md, 4.9), sans son `id`, toujours 1. Le départ est en ISO 8601 UTC. */
export interface Timer {
  task_id: string;
  started_at: string;
}

/** Un chrono arrêté, et de quoi ne pas le compter. */
export interface TimerStop {
  taskId: string;
  /** Le temps ajouté, non arrondi. */
  minutes: number;
  /** L'horloge du téléphone est passée sous l'heure de départ : rien n'est compté. */
  clockBack: boolean;
  /** `actual_min` avant et après l'arrêt. */
  before: number | null;
  after: number | null;
}

/** Ce qu'une écriture a changé : l'état suit. `stop` : le chrono arrêté au passage. */
export interface TimerChange {
  timer: Timer | null;
  tasks: Task[];
  stop: TimerStop | null;
}

export async function getTimer(db: Database): Promise<Timer | null> {
  const [timer] = await db.getAll<Timer>('SELECT task_id, started_at FROM timer');
  return timer ?? null;
}

/** Deux écritures au plus. Un temps nul ne touche pas à la tâche. */
async function stop(db: Database, timer: Timer, now: string) {
  const before = await getTask(db, timer.task_id);
  const { minutes, clockBack } = elapsed(timer.started_at, now);
  await db.getAll('DELETE FROM timer');
  const task =
    minutes > 0
      ? await updateTask(db, before.id, { actual_min: (before.actual_min ?? 0) + minutes }, now)
      : before;
  const range = { before: before.actual_min, after: task.actual_min };
  return { task, stop: { taskId: task.id, minutes, clockBack, ...range } };
}

/** Un autre chrono qui tournait s'arrête, et son temps compte. */
export async function startTimer(db: Database, taskId: string, now: string): Promise<TimerChange> {
  const task = await getTask(db, taskId);
  if (task.status !== 'open') throw new StorageError('refused', new Error('Tâche non ouverte'));
  const running = await getTimer(db);
  if (running?.task_id === taskId) return { timer: running, tasks: [], stop: null };
  const other = running && (await stop(db, running, now));
  await db.getAll('INSERT INTO timer (id, task_id, started_at) VALUES (1, ?, ?)', [taskId, now]);
  return {
    timer: { task_id: taskId, started_at: now },
    tasks: other ? [other.task] : [],
    stop: other && other.stop,
  };
}

/** Arrête le chrono de cette tâche et ajoute son temps à `actual_min`. */
export async function stopTimer(db: Database, taskId: string, now: string): Promise<TimerChange> {
  const running = await getTimer(db);
  if (running?.task_id !== taskId) throw new StorageError('missing');
  const stopped = await stop(db, running, now);
  return { timer: null, tasks: [stopped.task], stop: stopped.stop };
}

/**
 * « Ne pas le compter » : rend à la tâche la durée d'avant cet arrêt. Si sa durée a changé depuis, rien
 * n'est écrit : rend la tâche telle qu'elle est.
 */
export async function discardStop(db: Database, last: TimerStop, now: string): Promise<Task> {
  const task = await getTask(db, last.taskId);
  if (last.before === last.after || task.actual_min !== last.after) return task;
  return updateTask(db, task.id, { actual_min: last.before }, now);
}

/** Change le statut. Une tâche qui n'est plus ouverte n'a plus de chrono : le sien s'arrête et compte. */
export async function setStatusAndTimer(
  db: Database,
  id: string,
  status: TaskStatus,
  now: string,
): Promise<TimerChange> {
  const running = await getTimer(db);
  const stopped =
    status !== 'open' && running?.task_id === id ? await stop(db, running, now) : null;
  const task = await setTaskStatus(db, id, status, now);
  return { timer: stopped ? null : running, tasks: [task], stop: stopped && stopped.stop };
}
