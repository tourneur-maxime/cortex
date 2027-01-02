/**
 * L'accueil du premier lancement (B5) : une question, puis l'app. Il ne change rien d'autre (QUESTIONS.md 48).
 *
 * Réglages : `onboarding_done` vaut `true` une fois l'accueil quitté ; `onboarding_answers` liste les cases
 * cochées, vide si aucune, `null` si la personne a passé. Une seule transaction écrit les deux.
 *
 * Points de défaillance. Lecture des réglages (`position.ts`), décidée une seule fois, à l'ouverture :
 * - Refusée, ou muette plus de `LOAD_LIMIT_MS` : pas d'accueil, l'app s'ouvre. Une réponse tardive ne le fait
 *   pas surgir ; il vient au lancement suivant. Une première ouverture lente (base à créer) est dans ce cas.
 *   App rouverte sans que le téléphone l'ait arrêtée : la dernière lecture réussie compte encore.
 *   L'accueil peut alors revenir pendant une écriture muette : la dernière réponse donnée, ou passée, gagne.
 * - App quittée ou démontée pendant la lecture : rien n'est affiché ni écrit.
 * - Drapeau absent, illisible ou autre que `true` : accueil. Une base déjà remplie aussi (QUESTIONS.md 50).
 *
 * Cases : en mémoire seulement. App quittée ou arrêtée avant un bouton : l'accueil revient, cases vides
 * (QUESTIONS.md 32). S'il plante au rendu : l'app s'ouvre à la place gardée, rien n'est écrit ni effacé. Sans
 * drapeau, il est retenté au lancement suivant, et l'app s'ouvre de même s'il plante encore.
 *
 * Écriture, lancée à l'appui et jamais attendue : l'app s'ouvre tout de suite, sans dire « enregistré ».
 * - Refusée, ou base fermée : journalisé, rien n'est écrit. L'accueil revient au lancement suivant.
 * - Lente ou muette : l'app est déjà ouverte ; ses lectures attendent derrière, et disent leur lenteur.
 * - App démontée : l'écriture va au bout. App arrêtée : les deux réglages sont en base, ou aucun.
 * - Double appui : le premier compte, il n'y a qu'une écriture. Le second ne touche rien dans l'app, qui
 *   ignore les appuis `SAME_TAP_MS` (`NavigationRestauree`).
 */
import type { SettingsState } from '../stores/useSettings';

const DONE_KEY = 'onboarding_done';
const ANSWERS_KEY = 'onboarding_answers';

/** Ce qui se garde. Les textes sont dans l'écran : en changer un ne change pas une réponse donnée. */
export const answers = ['start', 'time', 'belongings', 'overload'] as const;
export type Answer = (typeof answers)[number];

export const needsOnboarding = ({ loaded, values }: SettingsState) =>
  loaded && values[DONE_KEY] !== true;

/** `null` : la personne a passé la question. Ne rejette jamais. */
export const endOnboarding = ({ saveAll }: SettingsState, chosen: Answer[] | null) =>
  saveAll({ [ANSWERS_KEY]: chosen, [DONE_KEY]: true }).catch((error: unknown) =>
    console.error('Accueil non enregistré', error),
  );
