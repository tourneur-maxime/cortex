/** Ce qu'Aujourd'hui montre (QUESTIONS.md 22 à 24). Sans React ni base : l'écran ne fait qu'afficher. */
import type { Task } from '../stores/useTasks';

/** LA chose du moment, 2 suivantes, 1 de plus une fois déplié : jamais plus de 4 tâches visibles. */
const NEXT = 2;
const REVEALED = 1;

const DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MONTHS = [
  ...['janvier', 'février', 'mars', 'avril', 'mai', 'juin'],
  ...['juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
];

/** « Vendredi 1er janvier », à l'heure du téléphone. Sans `Intl` : pas éprouvé sur Hermes ici. */
export function formatDay(date: Date): string {
  const day = date.getDate();
  return `${DAYS[date.getDay()]} ${day === 1 ? '1er' : day} ${MONTHS[date.getMonth()]}`;
}

/**
 * L'ordre proposé. Celui de création, tant que rien ne remplit `energy_logs` : l'heuristique
 * d'énergie par créneau se branchera ici, sans toucher à l'écran.
 */
const order = (tasks: Task[]): Task[] => tasks;

export const isDoneOn = ({ done_at }: Task, now: Date) =>
  done_at !== null && new Date(done_at).toDateString() === now.toDateString();

export function planDay(tasks: Task[], opened: boolean, now: Date) {
  const ofDay = tasks.filter(({ bucket }) => bucket === 'now');
  const [main, ...others] = order(ofDay.filter(({ status }) => status === 'open'));
  const folded = others.slice(NEXT);
  const revealed = opened ? folded.slice(0, REVEALED) : [];
  return {
    main,
    next: others.slice(0, NEXT),
    /** La 4e tâche, une fois déplié. */
    revealed,
    /** Combien restent hors de l'écran. */
    hidden: folded.length - revealed.length,
    /** Y a-t-il de quoi déplier, ou replier ? */
    foldable: folded.length > 0,
    /** Une tâche du jour a été faite aujourd'hui. Une d'hier ne compte pas : le passé ne se montre pas. */
    someDone: ofDay.some((task) => isDoneOn(task, now)),
  };
}
