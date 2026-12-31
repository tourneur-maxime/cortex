import { uuid } from 'expo';
import { create } from 'zustand';

import { storage } from '../db/open';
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

export type { Bucket, NewTask, Task, TaskChanges, TaskStatus } from '../db/queries/tasks';
export { StorageError, type StorageReason } from '../db/storage';

/** Chaque action écrit la base puis l'état. Un refus rejette avec `StorageError`, l'état reste. */
export interface TasksState {
  /** Toutes les tâches, dans l'ordre de création. Vide tant que `loaded` est faux. */
  tasks: Task[];
  loaded: boolean;
  load(): Promise<void>;
  create(task: NewTask): Promise<Task>;
  update(id: string, changes: TaskChanges): Promise<Task>;
  setStatus(id: string, status: TaskStatus): Promise<Task>;
  remove(id: string): Promise<void>;
}

export interface TasksDependencies {
  storage: AppStorage;
  now: () => Date;
  newId: () => string;
}

export function createTasksStore({ storage, now, newId }: TasksDependencies) {
  return create<TasksState>()((set) => {
    // Avant `load`, l'état reste vide plutôt que partiel : `load` lira aussi ces écritures.
    const change = (next: (tasks: Task[]) => Task[]) =>
      set((state) => (state.loaded ? { tasks: next(state.tasks) } : state));
    const replace = (task: Task) =>
      change((tasks) => tasks.map((other) => (other.id === task.id ? task : other)));
    const timestamp = () => now().toISOString();

    return {
      tasks: [],
      loaded: false,
      load: async () => {
        await storage.run(
          (db) => listTasks(db),
          (tasks) => set({ tasks, loaded: true }),
        );
      },
      create: (task) =>
        storage.run(
          (db) => insertTask(db, task, newId(), timestamp()),
          (created) => change((tasks) => [...tasks, created]),
        ),
      update: (id, changes) =>
        storage.run((db) => updateTask(db, id, changes, timestamp()), replace),
      setStatus: (id, status) =>
        storage.run((db) => setTaskStatus(db, id, status, timestamp()), replace),
      remove: (id) =>
        storage.run(
          (db) => deleteTask(db, id),
          () => change((tasks) => tasks.filter((task) => task.id !== id)),
        ),
    };
  });
}

export const useTasks = createTasksStore({
  storage,
  now: () => new Date(),
  newId: () => uuid.v4(),
});
