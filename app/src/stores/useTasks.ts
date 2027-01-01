import { uuid } from 'expo';
import { create } from 'zustand';

import type { Database } from '../db/database';
import { storage } from '../db/open';
import {
  deleteStep,
  insertSteps,
  listSteps,
  moveStep,
  renameStep,
  setStepStatus,
  type Step,
  type StepDirection,
  type StepStatus,
} from '../db/queries/steps';
import {
  deleteTask,
  insertTask,
  listTasks,
  type NewTask,
  setEstimate,
  type Task,
  type TaskChanges,
  type TaskStatus,
  updateTask,
} from '../db/queries/tasks';
import {
  discardStop,
  getTimer,
  setStatusAndTimer,
  startTimer,
  stopTimer,
  type Timer,
  type TimerChange,
  type TimerStop,
} from '../db/queries/timer';
import type { AppStorage } from '../db/storage';

export type { Step, StepDirection, StepStatus } from '../db/queries/steps';
export type { Bucket, NewTask, Task, TaskChanges, TaskStatus } from '../db/queries/tasks';
export type { Timer, TimerChange, TimerStop } from '../db/queries/timer';
export { StorageError, type StorageReason } from '../db/storage';

/**
 * Chaque action écrit la base puis l'état. Un refus rejette avec `StorageError`, l'état reste.
 * Points de défaillance des étapes : `db/queries/steps.ts` ; du chrono : `db/queries/timer.ts`.
 */
export interface TasksState {
  /** Toutes les tâches, dans l'ordre de création. Vide tant que `loaded` est faux. */
  tasks: Task[];
  /** Les étapes de chaque tâche, dans l'ordre, par identifiant de tâche. Sans étape : liste vide. */
  steps: Record<string, Step[]>;
  /** Le chrono en cours, lu avec les tâches. */
  timer: Timer | null;
  /** Le dernier chrono arrêté depuis le lancement, tant que son temps peut ne pas compter. */
  lastStop: TimerStop | null;
  loaded: boolean;
  load(): Promise<void>;
  create(task: NewTask): Promise<Task>;
  update(id: string, changes: TaskChanges): Promise<Task>;
  /** Une tâche qui n'est plus ouverte arrête son chrono, et son temps compte. */
  setStatus(id: string, status: TaskStatus): Promise<Task>;
  /** En minutes, `null` pour l'effacer. Refusé hors de `isEstimate`. */
  setEstimate(id: string, minutes: number | null): Promise<Task>;
  /** Le chrono d'une autre tâche s'arrête, et son temps compte. Déjà lancé : rien ne change. */
  startTimer(taskId: string): Promise<TimerChange>;
  /** `missing` si le chrono ne tourne pas sur cette tâche. */
  stopTimer(taskId: string): Promise<TimerChange>;
  /** Le temps de cet arrêt ne compte plus. Sans effet si la durée a changé depuis. */
  discardTimer(stop: TimerStop): Promise<Task>;
  /** La tâche, ses étapes et son chrono. */
  remove(id: string): Promise<void>;
  /** Une étape par ligne non vide, à la fin de la liste, toutes ou aucune. */
  addSteps(taskId: string, titles: string[]): Promise<Step[]>;
  /** Un titre vide garde l'ancien : rend l'étape inchangée. */
  renameStep(id: string, title: string): Promise<Step>;
  setStepStatus(id: string, status: StepStatus): Promise<Step>;
  /** Rend toute la liste de la tâche. Au bout de la liste, l'ordre ne change pas. */
  moveStep(id: string, direction: StepDirection): Promise<Step[]>;
  removeStep(id: string): Promise<void>;
}

export interface TasksDependencies {
  storage: AppStorage;
  now: () => Date;
  newId: () => string;
}

function byTask(tasks: Task[], all: Step[]): Record<string, Step[]> {
  const steps: Record<string, Step[]> = Object.fromEntries(tasks.map(({ id }) => [id, []]));
  for (const step of all) steps[step.task_id]?.push(step);
  return steps;
}

/** L'état une fois `task` créée. Avant `load`, il reste vide : `load` lira aussi cette écriture. */
export const withTask =
  (task: Task) =>
  (state: TasksState): Partial<TasksState> =>
    state.loaded
      ? { tasks: [...state.tasks, task], steps: { ...state.steps, [task.id]: [] } }
      : state;

export function createTasksStore({ storage, now, newId }: TasksDependencies) {
  return create<TasksState>()((set) => {
    // Avant `load`, l'état reste vide plutôt que partiel : `load` lira aussi ces écritures.
    const change = (next: (state: TasksState) => Partial<TasksState>) =>
      set((state) => (state.loaded ? next(state) : state));
    const replace = (task: Task) =>
      change(({ tasks }) => ({
        tasks: tasks.map((other) => (other.id === task.id ? task : other)),
      }));
    const changeSteps = (taskId: string, next: (steps: Step[]) => Step[]) =>
      change(({ steps }) => ({ steps: { ...steps, [taskId]: next(steps[taskId] ?? []) } }));
    const replaceStep = (step: Step) =>
      changeSteps(step.task_id, (steps) =>
        steps.map((other) => (other.id === step.id ? step : other)),
      );
    const timestamp = () => now().toISOString();
    const applyTimer = ({ timer, tasks: changed, stop }: TimerChange) =>
      change(({ tasks, lastStop }) => ({
        timer,
        tasks: tasks.map((task) => changed.find(({ id }) => id === task.id) ?? task),
        lastStop: stop ?? lastStop,
      }));
    /** L'heure est prise ici, à l'appui : attendre son tour dans la file ne change pas le temps compté. */
    const runTimer = (query: (db: Database, at: string) => Promise<TimerChange>) => {
      const at = timestamp();
      return storage.run((db) => query(db, at), applyTimer);
    };

    return {
      tasks: [],
      steps: {},
      timer: null,
      lastStop: null,
      loaded: false,
      load: async () => {
        await storage.run(
          // Ensemble : jamais les étapes d'un moment avec les tâches d'un autre.
          async (db) => ({
            tasks: await listTasks(db),
            steps: await listSteps(db),
            timer: await getTimer(db),
          }),
          ({ tasks, steps, timer }) =>
            set({ tasks, steps: byTask(tasks, steps), timer, loaded: true }),
        );
      },
      create: (task) =>
        storage.run(
          (db) => insertTask(db, task, newId(), timestamp()),
          (created) => set(withTask(created)),
        ),
      update: (id, changes) =>
        storage.run((db) => updateTask(db, id, changes, timestamp()), replace),
      setStatus: async (id, status) => {
        const { tasks } = await runTimer((db, at) => setStatusAndTimer(db, id, status, at));
        return tasks[0]!;
      },
      setEstimate: (id, minutes) =>
        storage.run((db) => setEstimate(db, id, minutes, timestamp()), replace),
      startTimer: (taskId) => runTimer((db, at) => startTimer(db, taskId, at)),
      stopTimer: (taskId) => runTimer((db, at) => stopTimer(db, taskId, at)),
      discardTimer: (stop) =>
        storage.run(
          (db) => discardStop(db, stop, timestamp()),
          (task) => {
            replace(task);
            change(({ lastStop }) => ({ lastStop: lastStop === stop ? null : lastStop }));
          },
        ),
      remove: (id) =>
        storage.run(
          (db) => deleteTask(db, id),
          () =>
            change(({ tasks, steps: { [id]: _removed, ...steps }, timer, lastStop }) => ({
              tasks: tasks.filter((task) => task.id !== id),
              steps,
              timer: timer?.task_id === id ? null : timer,
              lastStop: lastStop?.taskId === id ? null : lastStop,
            })),
        ),
      addSteps: (taskId, titles) =>
        storage.run(
          (db) => insertSteps(db, taskId, titles, newId, timestamp()),
          (created) => changeSteps(taskId, (steps) => [...steps, ...created]),
        ),
      renameStep: (id, title) => storage.run((db) => renameStep(db, id, title), replaceStep),
      setStepStatus: (id, status) =>
        storage.run((db) => setStepStatus(db, id, status), replaceStep),
      moveStep: (id, direction) =>
        storage.run(
          (db) => moveStep(db, id, direction),
          (moved) => changeSteps(moved[0]!.task_id, () => moved),
        ),
      removeStep: async (id) => {
        await storage.run(
          (db) => deleteStep(db, id),
          (removed) =>
            changeSteps(removed.task_id, (steps) => steps.filter((step) => step.id !== id)),
        );
      },
    };
  });
}

export const useTasks = createTasksStore({
  storage,
  now: () => new Date(),
  newId: () => uuid.v4(),
});
