import { splitLines } from './capture';

jest.mock('../db/open', () => ({ storage: { run: jest.fn() } }));

test.each([
  ['vide', '', []],
  ['des espaces et des lignes vides', ' \n\t\n \u00a0 \r\n', []],
  ['une ligne', 'du pain', ['du pain']],
  ['trois lignes', 'du pain\nrappeler maman\ntrier', ['du pain', 'rappeler maman', 'trier']],
  ['espaces autour, lignes vides au milieu', '\n  du pain \n\n\n\tmaman  \n', ['du pain', 'maman']],
  ['espaces au milieu gardés', 'du  pain', ['du  pain']],
  ['fins de ligne Windows, Mac et Unicode', 'a\r\nb\rc\u2028d\u2029e', ['a', 'b', 'c', 'd', 'e']],
  ['lignes identiques', 'du pain\ndu pain', ['du pain', 'du pain']],
  ['emoji, apostrophes, guillemets', '👩🏽‍🚀 l’été\n« d\'Ana » "ok"', ['👩🏽‍🚀 l’été', '« d\'Ana » "ok"']],
])('%s', (_name, text, lines) => expect(splitLines(text)).toEqual(lines));

test('10 000 caractères sur une ligne, puis 500 lignes : rien ne manque', () => {
  const long = 'é'.repeat(10_000);
  expect(splitLines(long)).toEqual([long]);
  const many = Array.from({ length: 500 }, (_, i) => `ligne ${i}`);
  expect(splitLines(many.join('\n'))).toEqual(many);
});
