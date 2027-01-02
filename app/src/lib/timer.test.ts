import {
  elapsed,
  isEstimate,
  MAX_ESTIMATE_MIN,
  nextMinute,
  ringOf,
  ringWait,
  toEstimate,
  wholeMinutes,
} from './timer';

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

test.each([
  // passé, part restante, étape, nombre
  [0, 1, 0, 25],
  [0.49, 0.9804, 0, 25],
  [0.5, 0.98, 0, 24],
  [12.5, 0.5, 0, 12],
  [19.975, 0.201, 0, 5],
  [20, 0.2, 1, 5],
  [24.6, 0.016, 1, 1],
  [24.9999, 0.000004, 1, 1],
  [25, 0, 2, 25],
  [25.5, -0.02, 2, 26],
  [40, -0.6, 2, 40],
])('anneau de 25 min, %d passées', (spent, left, stage, minutes) => {
  expect(ringOf(spent, 25)).toEqual({ left: expect.closeTo(left, 10), stage, minutes });
});

test('80 % tombe juste pour chaque durée prévue permise', () => {
  for (let planned = 1; planned <= MAX_ESTIMATE_MIN; planned++) {
    const mark = (planned * 4) / 5;
    expect([planned, ringOf(mark, planned).stage]).toEqual([planned, 1]);
    expect([planned, ringOf(mark - 1 / 60_000, planned).stage]).toEqual([planned, 0]);
  }
});

test.each([
  ['au départ, la demi-minute', 0, 30_000],
  ['juste avant', 0.4999, 6],
  ['à la demie, une minute entière', 0.5, 60_000],
  ['une minute ronde', 7, 30_000],
])('prochain changement du nombre : %s', (_name, minutes, ms) => {
  expect(nextMinute(minutes)).toBe(ms);
});

test.each([
  ['un demi-point d’arc', 0, 25, 1 / 779, 1926],
  ['jamais sous une seconde', 0, 1, 1 / 779, 1000],
  ['jamais plus de dix', 0, 1440, 1 / 779, 10_000],
  ['le nombre change avant', 0.484375, 25, 1 / 779, 938],
  ['la teinte change avant', 19.984375, 25, 1 / 779, 938],
  ['la durée est atteinte avant', 24.984375, 25, 1 / 779, 938],
  ['durée atteinte : au nombre', 25, 25, 1 / 779, 30_000],
  ['raccourci : il resterait moins d’une seconde', 0.455, 25, 1 / 779, 1700],
  ['à moins de deux secondes : d’un trait', 0.47, 1, 1 / 779, 1800],
  ['sans pas : au nombre', 0, 25, undefined, 30_000],
  ['sans pas : à la teinte', 19.75, 25, undefined, 15_000],
  ['sans pas : à la fin', 24.75, 25, undefined, 15_000],
])('prochain dessin de l’anneau : %s', (_name, spent, planned, step, ms) => {
  expect(ringWait(spent, planned, step)).toBe(ms);
});

test('un pas n’en laisse jamais un de moins d’une seconde, ni ne dépasse dix secondes', () => {
  for (const planned of [1, 5, 25, 300, 1440])
    for (let ms = 0; ms < Math.min(planned, 30) * 60_000;) {
      const wait = ringWait(ms / 60_000, planned, 1 / 779);
      expect(wait).toBeGreaterThanOrEqual(1000);
      expect(wait).toBeLessThanOrEqual(10_000);
      ms += wait;
    }
});

test('le délai n’est jamais nul, ni de plus d’une minute', () => {
  for (const planned of [1, 3, 7, 25, 1440])
    for (let i = 0; i < 3000; i++)
      for (const step of [1 / 779, undefined]) {
        const wait = ringWait((i * planned) / 1000, planned, step);
        expect(Number.isInteger(wait) && wait >= 1 && wait <= 60_000).toBe(true);
      }
});
