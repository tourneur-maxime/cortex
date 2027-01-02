import { elapsed, isEstimate, MAX_ESTIMATE_MIN, toEstimate, wholeMinutes } from './timer';

const START = '2027-01-04T08:00:00.000Z';

test.each([
  ['même instant', START, 0, false],
  ['une milliseconde', '2027-01-04T08:00:00.001Z', 1 / 60_000, false],
  ['vingt secondes, sans arrondi', '2027-01-04T08:00:20.000Z', 1 / 3, false],
  ['vingt-deux minutes', '2027-01-04T08:22:00.000Z', 22, false],
  ['trois jours, sans plafond', '2027-01-07T08:00:00.000Z', 4320, false],
  ['dix ans', '2037-01-04T08:00:00.000Z', 3653 * 1440, false],
  ['horloge reculée d’une milliseconde', '2027-01-04T07:59:59.999Z', 0, true],
  ['horloge reculée d’un an', '2026-01-04T08:00:00.000Z', 0, true],
])('temps écoulé : %s', (_name, now, minutes, clockBack) => {
  expect(elapsed(START, now)).toEqual({ minutes, clockBack });
});

test('une heure de départ illisible ne donne jamais NaN', () => {
  for (const broken of ['', 'hier', '2027-13-45T99:00:00.000Z'])
    expect(elapsed(broken, START)).toEqual({ minutes: 0, clockBack: false });
});

test('passer à l’heure d’été ou changer de fuseau ne change rien : deux instants UTC', () => {
  // En France, 2 h devient 3 h le 28 mars 2027, à 1 h UTC.
  expect(elapsed('2027-03-28T00:30:00.000Z', '2027-03-28T01:30:00.000Z').minutes).toBe(60);
});

test.each([
  [0, 0],
  [0.49, 0],
  [0.5, 1],
  [21.5, 22],
  [22.49, 22],
  [4320, 4320],
])('à l’affichage, %d min donne %i', (minutes, shown) => {
  expect(wholeMinutes(minutes)).toBe(shown);
});

test('durée prévue : des minutes entières, d’une minute à un jour', () => {
  expect(MAX_ESTIMATE_MIN).toBe(1440);
  expect([1, 20, 1440].map(isEstimate)).toEqual([true, true, true]);
  for (const refused of [0, -1, -20, 0.5, 20.5, 1441, 1e9, NaN, Infinity, -Infinity])
    expect(isEstimate(refused)).toBe(false);
});

test('durée tapée : des chiffres de 0 à 9 et rien d’autre, dans les bornes', () => {
  expect(['1', '25', '025', '1440'].map(toEstimate)).toEqual([1, 25, 25, 1440]);
  for (const text of ['', ' ', '0', '00', '-5', '+5', '12,5', '12.5', '1441', '9'.repeat(400)])
    expect(toEstimate(text)).toBeUndefined();
  for (const text of [' 25', '25 ', '25\n', '1 440', '1e2', '0x10', '25 min', 'dix', '٢٥', '２５'])
    expect(toEstimate(text)).toBeUndefined();
});
