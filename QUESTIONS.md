# Questions au propriétaire

## 1

Avec quel outil écrit-on l'apparence de l'app ? `docs/architecture.md` (section 2) prévoit NativeWind v4, et le `README.md` l'annonçait aussi. A3a utilise `StyleSheet`, livré avec React Native, et les tokens.

Cas concret : tu ouvres Cortex, les cartes et les boutons sont les mêmes dans les deux cas. Le choix joue sur le risque de panne à chaque montée de version. Faits relevés le 2026-12-31 : NativeWind 4.2.7 ne se déclare pas compatible avec Expo 58 (son guide cite Expo 57). Il demande Tailwind 3, Reanimated et des réglages de Babel et de Metro. Un défaut ouvert (nativewind, issue 1875) laisse tourner des animations après la fermeture d'un écran, constaté sur Expo 58. La v5 est en pré-version.

- Garder `StyleSheet` : aucune dépendance de plus, rien à régler. Les styles sont un peu plus longs à écrire.
- Passer à NativeWind : styles plus courts, connus des contributeurs qui viennent du web. Les composants sont à réécrire, les tokens restent.

Défaut : `StyleSheet` et les tokens. Le `README.md` décrit maintenant ce que le code fait, avec un renvoi ici. Si tu confirmes, reste à corriger la ligne « Styling » de l'architecture, et à retirer ce renvoi. Si tu choisis NativeWind, le `README.md` est à corriger de nouveau.

## 3

D'où un contributeur installe-t-il le projet ? Le README et `CONTRIBUTING.md` disent `cd cortex/app && npm install`. Le ticket A1 lance tout depuis la racine (`npm ci && npm run lint && npm run typecheck`).

Cas concret, vérifié sur un clone : quelqu'un suit le README. L'installation réussit, Expo CLI et le typage répondent. Mais ESLint et Prettier ne sont pas installés : `npm run lint` n'existe pas dans `app/`, et échoue à la racine (`eslint: command not found`). Il ne peut pas vérifier sa PR avant de l'envoyer.

- Installer depuis la racine : une seule installation donne l'app et toutes les vérifications, comme en CI. Le README et `CONTRIBUTING.md` sont à corriger (`cd cortex && npm ci`, puis `cd app && npx expo start`).
- Garder l'installation depuis `app/` : les documents restent tels quels, mais il faut déclarer les outils et les scripts aussi dans `app/`. Le paquet `design-tokens` reste alors hors des vérifications lancées depuis `app/`.

`npm test`, cité par `CONTRIBUTING.md`, existe à la racine et dans `app/` depuis A2a.

Défaut : on installe depuis la racine, le README sera corrigé dans une PR docs après accord.

## 4

Que devient une tâche née d'une capture quand on la supprime ?

Cas concret : tu dictes « appeler le dentiste », l'app en fait une tâche, puis tu supprimes la tâche. Le document (section 4.3, `captures.task_id`) garde un lien de la capture vers la tâche sans dire quoi en faire. Fait vérifié par un test : la base refuse alors la suppression, tant que la capture pointe vers la tâche.

- Garder le schéma tel quel : le code de suppression détache d'abord la capture, dans la même transaction. Tu supprimes la tâche, le texte dicté reste. Un oubli dans le code donne un refus, jamais une perte.
- Mettre `ON DELETE SET NULL` : même résultat pour toi, garanti par la base. SQLite ne sait pas changer ce lien sur une table existante : il faut corriger la migration 001 avant le premier APK distribué, ou reconstruire la table `captures` dans une migration suivante.

Défaut : le document tel quel, le détachement est écrit avec la suppression de tâche. Je propose `ON DELETE SET NULL` si tu veux que la base le garantisse.

## 5

Faut-il pouvoir revenir en arrière après une mise à jour de l'app ?

Cas concret : une mise à jour ajoute une table à ta base, puis tu réinstalles l'ancienne version. Le document (section 4.8) demande un « test aller-retour » par migration, mais aussi des migrations « additives uniquement », donc sans chemin de retour.

- Aller simple : l'ancienne app refuse d'ouvrir une base plus récente, sans rien y écrire. Tes données t'attendent jusqu'à la remise à jour.
- Aller-retour : chaque migration a son inverse. L'ancienne app pourrait rouvrir la base, mais l'inverse efface ce que la nouvelle version avait enregistré en plus.

Défaut : aller simple. Les tests couvrent la montée v0 → v1, la relance sans effet et le refus d'une base plus récente.

## 6

Supprimer une tâche doit-il supprimer ses étapes ? À trancher avant B3, ne bloque pas A2.

Cas concret : « Ranger le bureau » a trois étapes, dont une faite. Tu supprimes la tâche. Le critère de B3 dit « supprimer ne casse pas les steps », le document (section 4.2) prévoit `ON DELETE CASCADE`.

- Supprimer aussi les étapes : la tâche et ses étapes disparaissent ensemble, avec les durées mesurées. Aucune étape orpheline. Pour garder l'historique, il y a « abandonner » (`dropped`), qui n'est pas une suppression.
- Garder les étapes : l'historique des durées reste, mais ces étapes n'ont plus de tâche où s'afficher, et le schéma est à changer.

Défaut : les étapes partent avec la tâche, comme dans le document. Le critère de B3 se lit « aucune étape orpheline ».

## 7

La base doit-elle refuser elle-même une ligne sans identifiant ?

Cas concret : un fichier d'export abîmé est réimporté, et une tâche y a perdu son `id`. Le document écrit `id TEXT PRIMARY KEY`. Fait vérifié par un test : SQLite accepte alors un identifiant vide (`NULL`), contrairement aux autres bases. Tu verrais une tâche que l'app ne peut ni modifier ni supprimer.

- Garder le document tel quel : le code donne toujours un identifiant, et l'import devra le contrôler.
- Ajouter `NOT NULL` aux 7 clés : la base refuse la ligne. C'est un mot par table tant qu'aucun APK n'est distribué. Après, il faut reconstruire les tables, et reconstruire `tasks` avec les clés étrangères actives efface les étapes (vérifié).

Défaut : le document tel quel. Je propose d'ajouter `NOT NULL` avant le premier APK.

## 8

La sauvegarde du téléphone peut-elle emporter les données de Cortex ?

Cas concret : tu perds ton téléphone, ou tu en changes, et tu réinstalles Cortex. Faits établis : par défaut, Android copie la base de l'app dans le Google Drive de l'utilisateur (jusqu'à 25 Mo). La copie est chiffrée de bout en bout seulement à partir d'Android 9 et avec un verrouillage d'écran. Cela contredit « aucune donnée ne quitte le téléphone » (`AGENTS.md`, 1).

- Couper la sauvegarde : rien ne part chez Google. Téléphone perdu : seul un export JSON fait avant (B6) permet de retrouver tes données, puis la synchronisation chiffrée (V3). Avant B6, elles sont perdues. Sur certaines marques, le transfert direct d'un ancien téléphone Android vers le nouveau peut rester actif, sans passer par Google.
- Garder la sauvegarde : tes données reviennent avec la réinstallation, mais une copie est chez Google, et la promesse du README est à nuancer.

Sur iOS, la base est dans le dossier `Documents`, donc probablement dans la sauvegarde iCloud. Ce n'est pas vérifié.

Défaut : sauvegarde Android coupée (`allowBackup: false`). Le cas iOS se traite au premier build iOS.

## 9

Les couleurs et les tailles livrées te conviennent-elles ? Les esquisses sont des brouillons : leurs textes font 10 à 12 px, trop petits pour un téléphone.

Cas concret : tu lis « Je fais juste l'étape 2 » sur un bouton. Texte à 17, bouton d'au moins 48 de haut, encre `#1f2937`, fond papier `#fafaf9`. Les gris des esquisses sont foncés d'un cran, trop pâles sur le fond des cartes : le texte passe de `#6b7280` à `#4b5563`, le bord des cartes de `#9ca3af` à `#6b7280`.

- Garder ces valeurs : A3b et les écrans suivants partent dessus.
- Les ajuster : tout est dans `packages/design-tokens/index.ts`, chaque écran suit. Un test refuse un texte trop pâle.

Défaut : les valeurs livrées. À regarder sur ton téléphone avec le premier APK (A5).

## 10

Quand le téléphone est réglé sur de très gros caractères, que doit faire le texte au centre de l'anneau ?

Cas concret : tu vois mal de près et tu as réglé ton téléphone sur des caractères deux fois plus gros. Tu ouvres le minuteur. Fait établi par le calcul : au centre de l'anneau, deux lignes de texte ont la place de grandir de 25 %. Au-delà, elles passeraient sur l'arc.

- Arrêter ce texte à 125 % : l'anneau garde sa taille et reste net. Le temps restant est plus petit que le reste de tes textes.
- Agrandir l'anneau avec le texte : le temps restant suit ton réglage. L'anneau prend plus de place et pousse le reste de l'écran vers le bas.

Défaut : texte arrêté à 125 %. À regarder sur ton téléphone, au plus tard avec le minuteur (B4).

## 11

Peut-on garder dans l'app du code capable de télécharger une image, si Cortex ne s'en sert jamais ?

Cas concret : quelqu'un inspecte l'app pour vérifier la promesse « aucune donnée ne quitte le téléphone ». Il y trouve une fonction qui va chercher une image à une adresse. Un tel appel révélerait à un serveur l'adresse réseau du téléphone. `AGENTS.md` (4.3) interdit tout appel réseau, sauf le téléchargement des modèles.

Faits établis le 2026-12-31 sur `react-native-svg` 15.16.0, la bibliothèque qui dessine l'anneau :

- `src/utils/fetchData.ts` contient le téléchargement (`fetchText`). `src/xml.tsx` s'en sert (`SvgUri`, `SvgFromUri`). `src/elements/Image.tsx` peut aussi charger une adresse, par la partie Android ou iOS.
- Ce code était dans l'export Android de l'app, retrouvé par son nom. Depuis A4 il n'y est plus : seule la démo dessine l'anneau, et elle est sortie du bundle de production. Il y reviendra avec le minuteur (B4).
- Cortex ne l'appelle pas. Le lint refuse de l'importer dans tout `app/`.
- Un dessin SVG fourni en texte peut citer une image distante, que la bibliothèque irait chercher. Le lint refuse maintenant aussi ce qui affiche un tel texte (`SvgXml`, `SvgFromXml`, `SvgAst`, `parse`).
- React Native contient déjà de quoi faire un appel réseau (`XMLHttpRequest`, retrouvé dans le même export). Retirer celui de la bibliothèque ne rend donc pas l'app incapable d'en faire.

Réserve : la garde du lint ne prouve pas que rien ne sort. Elle surveille cette bibliothèque, pas le code réseau de React Native (`fetch`, `XMLHttpRequest`, son propre `Image`). La preuve complète est le test no-network, prévu dans B6 et pas encore écrit.

Les options :

- L'accepter, avec la garde du lint : rien ne change pour toi, l'app n'envoie rien. Le code inutilisé reste visible pour qui inspecte l'app.
- L'exclure de l'app par la configuration de Metro, l'outil qui assemble l'app : rien ne change à l'écran, et l'inspection ne trouve plus ce code. Le travail est à chiffrer et à revoir à chaque montée de version. Il se ferait avec le test no-network (B6).
- Dessiner l'anneau sans cette bibliothèque : plus de code de ce genre venant d'elle. L'anneau est à refaire autrement, et son animation (B4) aussi.

Défaut : l'accepter, avec la garde du lint.

## 12

Quand traite-t-on les paquets que `npm audit` signale ?

Cas concret : tu installes le premier APK sur ton téléphone, ou un contributeur lance `npm ci` et lit « 29 vulnerabilities ». Est-ce que l'app est touchée ?

Faits relevés le 2026-12-31 :

- `npm ci` signale 29 paquets : 7 de gravité élevée, 22 modérée, aucun critique. `npm audit`, lancé juste après, en compte 28 ou 29, selon qu'il retient `jest-expo` ou non. Hors les 7 ci-dessous, tous viennent des outils de développement (Jest surtout). Relevé dans un clone neuf, avant et après A4 : la navigation n'en ajoute aucun.
- `npm audit --omit=dev` en garde 7 : 2 élevés (`domutils`, `css-select`) et 5 modérés (`css-what`, `minimatch`, `@expo/fingerprint`, `expo`, `react-native-svg`).
- Dans l'export Android, seul `expo` est présent, et `react-native-svg` y reviendra avec B4. Ils sont signalés à cause des cinq autres, dont aucun fichier n'est dans l'export. La partie native n'est pas vérifiée : un APK d'essai existe depuis A5, mais personne n'y a cherché ces paquets.
- Pour les 7, npm ne propose que de revenir à d'anciennes versions : Expo 52 et `react-native-svg` 10. Pour Jest, la 30.2.

Les options :

- Les traiter maintenant : le message baisse pour les contributeurs, tu ne vois aucune différence dans l'app. Il faut revenir à d'anciennes versions, ou en forcer qu'Expo 58 n'a pas prévues, avec un risque de panne.
- Les traiter avant le premier APK distribué : Expo et Jest peuvent publier des correctifs entre-temps. D'ici là, le message reste, et l'app n'est sur aucun téléphone.

Défaut : avant le premier APK distribué, dans le ticket A5.

## 13

L'agent peut-il fusionner sans attendre ta revue ?

Cas concret : l'agent finit un écran un mardi matin, la CI est verte et la vérification indépendante ne trouve rien de bloquant. `AGENTS.md` (6.4) et ta consigne du 2026-12-31 (« Merge toi meme les PRs sur ce repo ») lui permettent de fusionner. `docs/planification.md` dit encore le contraire : « jamais de merge sans toi » (ligne 43), « aucun merge sans ta revue » (ligne 50), et tu relis chaque PR sous 24 h (ligne 154).

- Aligner la planification : l'écran est dans l'app le jour même, tu le découvres à la démo du vendredi. Un défaut que la vérification n'a pas vu y est aussi, et se corrige dans une PR suivante.
- Revenir à la revue systématique : rien n'entre dans l'app sans ton accord. L'écran attend ta relecture, et les tickets qui en dépendent aussi. `AGENTS.md` (6.4) est alors à rétablir.

Défaut : `AGENTS.md` (6.4) s'applique, l'agent fusionne. `docs/planification.md` reste tel quel tant que tu n'as pas répondu.

## 14

La navigation arrive-t-elle maintenant, ou à la date du planning ?

Cas concret : tu lances l'app cette semaine. Elle a trois onglets, Aujourd'hui, Inbox et Réglages, mais chacun ne porte qu'un titre et une phrase. `docs/backlog.md` range ce travail (A4) dans la Phase 0. `docs/planification.md` (ligne 69) le place en Phase 1, semaine du 11 janvier. `AGENTS.md` (6.5) interdit de commencer un ticket d'une phase suivante.

- Suivre le backlog : les onglets sont là tout de suite, presque vides jusqu'à B1. Les écrans de la Phase 1 ont déjà leur place.
- Suivre le planning : l'app garde sa page unique jusqu'au 11 janvier, et A4 attend.

Défaut : suivre le backlog, puisque tu as demandé d'enchaîner les tickets de la Phase 0. La ligne 69 du planning reste telle quelle jusqu'à ta réponse.

## 15

Sur Android, où mène le bouton retour quand tu es sur Inbox ou Réglages ?

Cas concret : tu ouvres Cortex, tu passes par Inbox, puis par Réglages, et tu appuies sur le retour du téléphone. Depuis le détail d'une tâche, la question ne se pose pas : le retour ramène toujours à l'onglet d'où tu viens.

- Revenir à Aujourd'hui, puis quitter : deux appuis au plus pour sortir, toujours le même chemin.
- Remonter les onglets visités, un par un : Inbox, puis Aujourd'hui, puis la sortie. Le chemin dépend de ce que tu as fait avant.
- Quitter tout de suite : un seul appui, mais un appui de trop ferme l'app.

Défaut : revenir à Aujourd'hui, puis quitter. Sur iPhone, il n'y a pas de bouton retour.
