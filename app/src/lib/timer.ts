/** Le temps d'un chrono et la durée prévue d'une tâche. Sans base ni horloge : l'heure est donnée. */

export const MINUTE_MS = 60_000;

/**
 * Les minutes entre deux dates ISO 8601 UTC, sans plafond (QUESTIONS.md 37). Jamais négatif : horloge
 * reculée ou date illisible donnent 0.
 *
 * Non arrondi : `actual_min` est un REAL, et arrondir à chaque arrêt perdrait les séances de quelques
 * secondes, qui s'additionnent. Seul l'affichage arrondit, avec `wholeMinutes` (QUESTIONS.md 42).
 */
export function elapsed(startedAt: string, now: string): { minutes: number; clockBack: boolean } {
  const ms = Date.parse(now) - Date.parse(startedAt);
  return { minutes: ms > 0 ? ms / MINUTE_MS : 0, clockBack: ms < 0 };
}

/** Pour l'affichage : à la minute la plus proche, la demie vers le haut. */
export const wholeMinutes = (minutes: number) => Math.round(minutes);

/** En millisecondes entières, au moins une. Sans le bruit du calcul, qui en ajouterait une. */
const toMs = (minutes: number) => Math.max(1, Math.ceil(minutes * MINUTE_MS - 1e-6));

/** Dans combien de millisecondes `wholeMinutes` change. */
export const nextMinute = (minutes: number) => toMs(1 - ((minutes + 0.5) % 1));

/**
 * Ce que montre l'anneau, sans arrondir l'arc. `spent` : tout le temps passé sur la tâche, séance en cours
 * comprise. `stage` : 1 à partir de 80 % du temps prévu, 2 une fois la durée atteinte. `minutes` : ce qui
 * reste, au moins 1, puis ce qui est passé.
 */
export function ringOf(spent: number, planned: number) {
  const stage = spent >= planned ? 2 : spent * 5 >= planned * 4 ? 1 : 0;
  const minutes = stage === 2 ? wholeMinutes(spent) : Math.max(1, planned - wholeMinutes(spent));
  return { left: 1 - spent / planned, stage, minutes };
}

/**
 * Dans combien de millisecondes redessiner l'anneau : quand il a avancé de `step` (part du tour), entre 1 s et
 * 10 s, et à l'instant où le nombre, la teinte ou la phrase change. Sans `step`, ou la durée atteinte : ces
 * instants seulement. Un pas se raccourcit plutôt que d'en laisser un de moins d'une seconde avant l'un d'eux.
 */
export function ringWait(spent: number, planned: number, step?: number): number {
  const marks = [(planned * 4) / 5, planned]
    .filter((mark) => mark > spent)
    .map((mark) => toMs(mark - spent));
  const change = Math.min(nextMinute(spent), ...marks);
  const pace =
    step === undefined || spent >= planned
      ? Infinity
      : Math.min(10_000, Math.max(1000, planned * step * MINUTE_MS));
  return Math.ceil(change <= pace || change < 2000 ? change : Math.min(pace, change - 1000));
}

/** Un jour : au-delà, c'est sans doute une faute de frappe (QUESTIONS.md 43). */
export const MAX_ESTIMATE_MIN = 24 * 60;

/** Une durée prévue : des minutes entières, d'une minute à un jour. « Pas de durée » est `null`, pas 0. */
export const isEstimate = (minutes: number) =>
  Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_ESTIMATE_MIN;

/**
 * Ce qui est tapé, en minutes, ou `undefined` si ce n'est pas une durée prévue. Des chiffres de 0 à 9 et rien
 * d'autre : ni bords vides, ni signe, ni virgule. `Number` seul lirait « 1e2 », et « » comme 0.
 */
export const toEstimate = (text: string) =>
  /^[0-9]+$/.test(text) && isEstimate(Number(text)) ? Number(text) : undefined;
