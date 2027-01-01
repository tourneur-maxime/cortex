import { taskRow as task } from '../db/testing/tasks';
import type { Task } from '../stores/useTasks';
import { formatDay, planDay } from './today';

// Dates à l'heure locale, comme le téléphone : le fuseau de la machine ne change rien.
const NOW = new Date(2027, 0, 5, 9);

const many = (count: number) => Array.from({ length: count }, (_, i) => task(`t${i + 1}`));
const done = (at: Date, changes: Partial<Task> = {}) =>
  task('faite', { status: 'done', done_at: at.toISOString(), ...changes });
const ids = (tasks: Task[]) => tasks.map(({ id }) => id);

test.each([
  [new Date(2027, 0, 1), 'Vendredi 1er janvier'],
  [new Date(2027, 1, 2), 'Mardi 2 février'],
  [new Date(2027, 2, 3), 'Mercredi 3 mars'],
  [new Date(2027, 3, 11), 'Dimanche 11 avril'],
  [new Date(2027, 4, 31), 'Lundi 31 mai'],
  [new Date(2027, 5, 21), 'Lundi 21 juin'],
  [new Date(2027, 6, 1), 'Jeudi 1er juillet'],
  [new Date(2027, 7, 7), 'Samedi 7 août'],
  [new Date(2027, 8, 30), 'Jeudi 30 septembre'],
  [new Date(2027, 9, 8), 'Vendredi 8 octobre'],
  [new Date(2027, 10, 9), 'Mardi 9 novembre'],
  [new Date(2027, 11, 31, 23, 59), 'Vendredi 31 décembre'],
])('date %#', (date, text) => expect(formatDay(date)).toBe(text));

test.each([
  // tâches, suivantes, cachées replié, dépliées, cachées déplié
  [0, 0, 0, 0, 0],
  [1, 0, 0, 0, 0],
  [2, 1, 0, 0, 0],
  [3, 2, 0, 0, 0],
  [4, 2, 1, 1, 0],
  [5, 2, 2, 1, 1],
  [12, 2, 9, 1, 8],
])('%i tâches : découpage replié puis déplié', (count, next, hidden, revealed, left) => {
  const tasks = many(count);
  const closed = planDay(tasks, false, NOW);
  const open = planDay(tasks, true, NOW);

  expect([closed.next.length, closed.hidden, closed.revealed.length]).toEqual([next, hidden, 0]);
  expect([open.next.length, open.hidden, open.revealed.length]).toEqual([next, left, revealed]);
  for (const plan of [closed, open]) {
    const visible = [...(plan.main ? [plan.main] : []), ...plan.next, ...plan.revealed];
    // Ordre de création, sans trou ni doublon, et rien ne se perd en route.
    expect(ids(visible)).toEqual(ids(tasks).slice(0, visible.length));
    expect(visible.length + plan.hidden).toBe(count);
    expect(visible.length).toBeLessThanOrEqual(4);
    expect(plan.foldable).toBe(count > 3);
  }
});

test('seules les tâches « now » ouvertes comptent', () => {
  const others = (['inbox', 'week', 'someday', 'idea'] as const).map((bucket) =>
    task(bucket, { bucket }),
  );
  const plan = planDay(
    [...others, task('abandonnée', { status: 'dropped' }), done(NOW), task('a')],
    false,
    NOW,
  );
  expect([plan.main?.id, plan.next, plan.hidden]).toEqual(['a', [], 0]);
});

test.each([
  ['ce matin', done(new Date(2027, 0, 5, 0, 1)), true],
  ['hier soir', done(new Date(2027, 0, 4, 23, 59)), false],
  ['le même jour, un an plus tôt', done(new Date(2026, 0, 5, 9)), false],
  ['aujourd’hui, mais pas une tâche du jour', done(NOW, { bucket: 'week' }), false],
  ['jamais : abandonnée', task('a', { status: 'dropped' }), false],
])('une tâche faite %s', (_when, one, expected) => {
  expect(planDay([one], false, NOW).someDone).toBe(expected);
});
