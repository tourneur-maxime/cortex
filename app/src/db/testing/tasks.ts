import type { Task } from '../queries/tasks';

/** Une ligne de `tasks` comme la base la rend, du jour et ouverte sauf avis contraire. */
export function taskRow(id: string, changes: Partial<Task> = {}): Task {
  return {
    id,
    title: id,
    bucket: 'now',
    status: 'open',
    estimated_min: null,
    actual_min: null,
    energy_cost: null,
    due_at: null,
    recurrence_rule: null,
    notes: null,
    created_at: '2027-01-04T08:00:00.000Z',
    updated_at: '2027-01-04T08:00:00.000Z',
    done_at: null,
    ...changes,
  };
}
