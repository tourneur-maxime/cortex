import { isBlank, restore, splitLines } from './capture';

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

const INVISIBLE = [
  '\u200b',
  '\u200d',
  '\u200e',
  '\u2060',
  '\ufeff',
  '\u00ad',
  '\u2800',
  '\u3164',
  '\ufe0f',
  '\u0000',
];

test.each(INVISIBLE)(
  'caractère invisible %j : comme une espace, jamais une capture vide',
  (one) => {
    expect(isBlank(` ${one}\n${one}${one} `)).toBe(true);
    expect(splitLines(`${one}\ndu pain\n ${one} ${one}`)).toEqual(['du pain']);
    expect(splitLines(`${one} du pain`)).toEqual(['du pain']);
  },
);

test('invisibles à la fin coupés, mais un emoji garde les siens', () => {
  expect(splitLines('du pain\u200b \u2060')).toEqual(['du pain']);
  expect(splitLines('❤️\n👩🏽‍🚀\nمرحبا')).toEqual(['❤️', '👩🏽‍🚀', 'مرحبا']);
});

test.each([
  ['rien', 'a\n  b ', '', 'a\n  b '],
  ['des espaces et des invisibles', 'a\n  b ', ' \n\u200b', 'a\n  b '],
  ['autre chose', 'a\nb', 'maman', 'a\nb\nmaman'],
  ['une des lignes', 'a\nb', 'b', 'a\nb'],
  ['la suite', 'a\nb', 'a\nb\nc', 'a\nb\nc'],
  ['du texte avant', 'a\nb', 'c\na\nb', 'c\na\nb'],
  ['un début de ligne', 'maman', 'mam', 'maman\nmam'],
  ['une ligne qui la contient', 'mam', 'maman', 'mam\nmaman'],
  ['une fois une ligne envoyée deux fois', 'a\na', 'a', 'a\na'],
])('après un refus, tapé entre-temps, %s', (_name, sent, typed, field) =>
  expect(restore(sent, typed)).toBe(field),
);
