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
