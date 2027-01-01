import { uuid } from 'expo';
import { create } from 'zustand';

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
  setTaskStatus,
  type Task,
  type TaskChanges,
  type TaskStatus,
  updateTask,
} from '../db/queries/tasks';
import type { AppStorage } from '../db/storage';

export type { Step, StepDirection, StepStatus } from '../db/queries/steps';
export type { Bucket, NewTask, Task, TaskChanges, TaskStatus } from '../db/queries/tasks';
export { StorageError, type StorageReason } from '../db/storage';

/**
 * Chaque action écrit la base puis l'état. Un refus rejette avec `StorageError`, l'état reste.
 * Points de défaillance des étapes : `db/queries/steps.ts`.
 */
export interface TasksState {
  /** Toutes les tâches, dans l'ordre de création. Vide tant que `loaded` est faux. */
  tasks: Task[];
  /** Les étapes de chaque tâche, dans l'ordre, par identifiant de tâche. Sans étape : liste vide. */
  steps: Record<string, Step[]>;
  loaded: boolean;
  load(): Promise<void>;
  create(task: NewTask): Promise<Task>;
  update(id: string, changes: TaskChanges): Promise<Task>;
  setStatus(id: string, status: TaskStatus): Promise<Task>;
  /** La tâche et ses étapes. */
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

    return {
      tasks: [],
      steps: {},
      loaded: false,
      load: async () => {
        await storage.run(
          // Ensemble : jamais les étapes d'un moment avec les tâches d'un autre.
          async (db) => ({ tasks: await listTasks(db), steps: await listSteps(db) }),
          ({ tasks, steps }) => set({ tasks, steps: byTask(tasks, steps), loaded: true }),
        );
      },
      create: (task) =>
        storage.run(
          (db) => insertTask(db, task, newId(), timestamp()),
          (created) => set(withTask(created)),
        ),
      update: (id, changes) =>
        storage.run((db) => updateTask(db, id, changes, timestamp()), replace),
      setStatus: (id, status) =>
        storage.run((db) => setTaskStatus(db, id, status, timestamp()), replace),
      remove: (id) =>
        storage.run(
          (db) => deleteTask(db, id),
          () =>
            change(({ tasks, steps: { [id]: _removed, ...steps } }) => ({
              tasks: tasks.filter((task) => task.id !== id),
              steps,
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
