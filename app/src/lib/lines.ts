/** Ce qui compte comme une ligne de texte, pour les captures et les étapes. Sans dépendance. */

/** Les espaces, et les caractères qui n'affichent rien (largeur nulle, sens d'écriture, remplissage). */
const BLANK =
  '\\s\\u0000-\\u001f\\u007f-\\u009f\\u00ad\\u034f\\u115f\\u1160\\u17b4\\u17b5\\u180b-\\u180e\\u200b-\\u200f\\u202a-\\u202e\\u2060-\\u206f\\u2800\\u3164\\uffa0';
/** Un sélecteur de variante n'affiche rien seul, mais il termine des emoji : il ne se coupe pas à la fin. */
const VISIBLE = new RegExp(`[^${BLANK}\\ufe00-\\ufe0f]`);
const END = new RegExp(`[${BLANK}]+$`);

export const isBlank = (text: string) => !VISIBLE.test(text);

/** Les lignes où quelque chose se voit, sans leurs bords vides. Deux lignes identiques restent deux. */
export const splitLines = (text: string): string[] =>
  text
    .split(/[\r\n\u2028\u2029]/)
    .filter((line) => !isBlank(line))
    .map((line) => line.slice(line.search(VISIBLE)).replace(END, ''));

/** Un titre tient sur une ligne. Vide si rien ne se voit. */
export const oneLine = (text: string) => splitLines(text).join(' ');
