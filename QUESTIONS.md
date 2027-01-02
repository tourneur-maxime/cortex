# Questions au propriétaire

Ordre conseillé : 27, 20, 51, 6, 34, 35, 56, 57, 59, 58, 60, puis 26, 31, 36, 38, 52, 41, 47, 48, 49, 50, 32, 37, 39, 40, 42, 43, 44, 45, 46, puis 62, 63, 64, puis 4, 7 et 61 avant le premier APK. La 54 et la 55, quand tu veux.
Chaque entrée a un défaut : rien ne presse.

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

Défaut : aller simple. Les tests couvrent les montées v0 → v2 et v1 → v2 (base déjà remplie), la relance sans effet et le refus d'une base plus récente.

## 6

Supprimer une tâche doit-il supprimer ses étapes ? B3 est écrit sur le défaut ; ta réponse peut encore le changer.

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

- Couper la sauvegarde : rien ne part chez Google. Téléphone perdu : un export JSON fait avant (B6) garde une copie de tes données, mais tant qu'aucun écran d'import n'existe, Cortex ne sait pas la relire (question 63). La synchronisation chiffrée vient en V3. Avant B6, elles sont perdues. Sur certaines marques, le transfert direct d'un ancien téléphone Android vers le nouveau peut rester actif, sans passer par Google.
- Garder la sauvegarde : tes données reviennent avec la réinstallation, mais une copie est chez Google, et la promesse du README est à nuancer.

Sur iOS, la base est dans le dossier `Documents`, donc probablement dans la sauvegarde iCloud : à vérifier au premier build iOS.

Défaut : sauvegarde Android coupée (`allowBackup: false`). Le cas iOS se traite au premier build iOS.

## 9

Les couleurs et les tailles livrées te conviennent-elles ? Les esquisses sont des brouillons : leurs textes font 10 à 12 px, trop petits pour un téléphone.

Cas concret : tu lis « Je fais juste l'étape 2 » sur un bouton. Texte à 17, bouton d'au moins 48 de haut, encre `#1f2937`, fond papier `#fafaf9`. Les gris des esquisses sont foncés d'un cran, trop pâles sur le fond des cartes : le texte passe de `#6b7280` à `#4b5563`, le bord des cartes de `#9ca3af` à `#6b7280`.

- Garder ces valeurs : A3b et les écrans suivants partent dessus.
- Les ajuster : tout est dans `packages/design-tokens/index.ts`, chaque écran suit. Un test refuse un texte trop pâle.

Défaut : les valeurs livrées. Un APK construit après B2a montre les couleurs, les textes, les boutons, le champ de texte et les cartes ; ceux d'essai existants (`v0.0.0-test.1` à `.4`) n'ont que les écrans provisoires. Un APK construit après B5 montre aussi les cases, à l'accueil ; sinon, les pilules et les cases attendent des tâches. L'anneau se voit sur un APK construit après B4 ; la jauge n'y est pas (question 16).

## 10

Quand le téléphone est réglé sur de très gros caractères, que doit faire le texte au centre de l'anneau ?

Cas concret : tu vois mal de près et tu as réglé ton téléphone sur des caractères deux fois plus gros. Tu ouvres le minuteur. Fait établi par le calcul : au centre de l'anneau, deux lignes de texte ont la place de grandir de 25 %. Au-delà, elles passeraient sur l'arc. Mesuré le 2027-01-02 avec la police du Mac, à 125 %, pour 88 de large : « 99 min » fait 87,6 ; « 996 min » ferait 105,5, donc le nombre s'écrit seul à partir de 100 (71,7 au plus jusqu'à 9999). À partir de 10 000 minutes passées, près de sept jours de chrono, il peut être coupé à 125 % ; la phrase dessous reste entière.

- Arrêter ce texte à 125 % : l'anneau garde sa taille et reste net. Le temps restant est plus petit que le reste de tes textes.
- Agrandir l'anneau avec le texte : le temps restant suit ton réglage. L'anneau prend plus de place et pousse le reste de l'écran vers le bas.

Avec l'anneau de B4, la phrase sous l'anneau (« Il reste 13 min sur 25. ») suit la taille de texte de ton téléphone, sans limite à 125 % : le temps restant reste lisible en grand.

Défaut : texte arrêté à 125 %. À regarder sur un téléphone (question 20) ; B4 est codé sans cet essai.

## 11

Peut-on garder dans l'app du code capable de télécharger une image, si Cortex ne s'en sert jamais ?

Cas concret : quelqu'un inspecte l'app pour vérifier la promesse « aucune donnée ne quitte le téléphone ». Il y trouve une fonction qui va chercher une image à une adresse. Un tel appel révélerait à un serveur l'adresse réseau du téléphone. `AGENTS.md` (4.3) interdit tout appel réseau, sauf le téléchargement des modèles.

Faits établis le 2026-12-31 sur `react-native-svg` 15.16.0, la bibliothèque qui dessine l'anneau :

- `src/utils/fetchData.ts` contient le téléchargement (`fetchText`). `src/xml.tsx` s'en sert (`SvgUri`, `SvgFromUri`). `src/elements/Image.tsx` peut aussi charger une adresse, par la partie Android ou iOS.
- Ce code était dans l'export Android de l'app, retrouvé par son nom. Sorti avec la démo (A4), il y est de nouveau depuis l'anneau de B4, dans le détail d'une tâche (retrouvé par son nom le 2027-01-02).
- Cortex ne l'appelle pas. Le lint refuse de l'importer dans tout `app/`.
- Un dessin SVG fourni en texte peut citer une image distante, que la bibliothèque irait chercher. Le lint refuse maintenant aussi ce qui affiche un tel texte (`SvgXml`, `SvgFromXml`, `SvgAst`, `parse`).
- React Native contient déjà de quoi faire un appel réseau (`XMLHttpRequest`, retrouvé dans le même export). Retirer celui de la bibliothèque ne rend donc pas l'app incapable d'en faire.

Depuis B6a (PR 43), le lint interdit aussi le code réseau de React Native (`fetch`, `XMLHttpRequest`, son propre `Image`), et le test no-network de la CI relit l'app assemblée : aucune API réseau dans le code de Cortex, et la liste des modules réseau des dépendances est figée. Cette bibliothèque y a trois modules (`fetchData.ts`, `xml.tsx`, `ReactNativeSVG.ts`). Si une montée de version en ajoute ou en retire un, la CI échoue. Ce que ce test ne prouve pas est dans `PLAN.md`, « Conception de B6 ».

Depuis A5, `app/app.json` retire la permission `INTERNET` de l'APK, et le build échoue si elle réapparaît. Sur Android, le code de téléchargement de `react-native-svg` (sa partie native et son JavaScript) ne peut donc pas joindre le réseau. Rien de tel n'existe pour iOS.

Les options :

- L'accepter, avec la garde du lint : rien ne change pour toi, l'app n'envoie rien. La partie native inutilisée et le JavaScript restent visibles pour qui inspecte l'app.
- L'exclure de l'app par la configuration de Metro, l'outil qui assemble l'app : rien ne change à l'écran, et l'inspection ne trouve plus ce JavaScript (la partie native, elle, reste). Le travail est à chiffrer et à revoir à chaque montée de version. La liste figée du test no-network montrerait qu'il en est sorti.
- Dessiner l'anneau sans cette bibliothèque : plus de code de ce genre venant d'elle. L'anneau et son animation (B4) sont à refaire autrement.

Défaut : l'accepter, avec la garde du lint.

## 12

Quand traite-t-on les paquets que `npm audit` signale ?

Cas concret : quelqu'un installe le premier APK sur son téléphone, ou un contributeur lance `npm ci` et lit « 29 vulnerabilities ». Est-ce que l'app est touchée ? Non, d'après les contrôles ci-dessous : ces failles concernent la machine qui construit ou teste l'app, pas le téléphone.

Un agent a fait ce travail le 2027-01-01. Rien n'a été corrigé, parce que rien ne se corrige sans risque :

| | Avant | Après |
| --- | --- | --- |
| `npm audit` | 28 ou 29 paquets : 6 ou 7 élevés, 22 modérés, 0 critique | identique |
| `npm audit --omit=dev` | 7 paquets : 2 élevés, 5 modérés | identique |

Les failles elles-mêmes sont dans cinq paquets. Les autres sont signalés parce qu'ils en dépendent.

| Paquet en faute | Gravité | Arrive par | À quoi il sert | Première version saine |
| --- | --- | --- | --- | --- |
| `domutils` 3.2.2 | élevée | `react-native-svg` | lire du CSS dans un SVG, fonction que Cortex n'importe pas | après 4.0.2, hors de ce que `css-select` 5 accepte |
| `css-what` 6.2.2 | modérée | `react-native-svg` | idem | 8.1, même obstacle |
| `minimatch` 10.2.6 | modérée | `expo` (`@expo/fingerprint`), Jest | outils : calcul d'empreinte d'un projet, tests | après 11.0.7, hors de ce qu'ils acceptent |
| `minimatch` 9.0.9 | modérée | Jest (`glob` 10) | tests | idem |
| `glob` 10.5.0 et 13.0.7 | modérée | Jest | tests | 15.0.14, idem |
| `parse5` 7.3.0 | élevée | `jest-expo` (`jsdom`) | tests d'apps web, absents ici | 8.1.1, hors de ce que `jsdom` 26 accepte |

Ce qui a été vérifié :

- Dans le code JavaScript de l'export Android, deux paquets signalés sont présents. `expo` l'est à cause de `@expo/fingerprint`, qui n'y est pas. `react-native-svg` y est depuis l'anneau de B4, sans `domutils` ni `css-what` (absents de la liste des fichiers de l'export, relevée le 2027-01-02) : ils ne servent qu'à `react-native-svg/css`, dont le lint interdit l'import.
- Côté natif, `expo` et `react-native-svg` sont compilés dans l'APK. Aucun des paquets en faute n'a de code natif.
- `npm audit fix`, sans forcer, ne change que `babel-plugin-istanbul` (8.0.0 vers 8.0.2), toujours signalé. Ce changement n'a pas été gardé : il ne retire aucun paquet de la liste.
- Forcer les versions saines (`overrides`) a été écarté. Ce sont des sauts de version majeure. De ces cinq paquets, dans leurs versions signalées, nos contrôles ne chargent que `glob` 13, pendant les tests (relevé sur le lint, le typage, les tests, le prebuild et l'export, pas sur l'étape Gradle). Ils resteraient donc verts même si le remplacement des autres cassait quelque chose.
- Écart entre 28 et 29 : sur plusieurs lancements, `npm audit` donne tantôt 28, tantôt 29. Le paquet qui fait la différence est `jest-expo`. Le mécanisme n'est pas établi.

Les options :

- Attendre les correctifs d'Expo, de Jest et de `react-native-svg` : rien ne change dans l'app, et le message reste pour les contributeurs.
- Forcer maintenant : le message baisse, l'app est la même, et un outil peut casser sans que nos contrôles le voient.

Défaut : attendre. Un agent relance `npm audit` à chaque montée de version d'Expo et juste avant le premier APK distribué.

## 13

L'agent peut-il fusionner sans attendre ta revue ?

Cas concret : l'agent finit un écran un mardi matin, la CI est verte et la vérification indépendante ne trouve rien de bloquant. `AGENTS.md` (6.4) et ta consigne du 2026-12-31 (« Merge toi meme les PRs sur ce repo ») lui permettent de fusionner. `docs/planification.md` dit encore le contraire : « jamais de merge sans toi » (ligne 43), « aucun merge sans ta revue » (ligne 50), et tu relis chaque PR sous 24 h (ligne 154).

- Aligner la planification : l'écran est dans l'app le jour même, tu le découvres à la démo du vendredi. Un défaut que la vérification n'a pas vu y est aussi, et se corrige dans une PR suivante.
- Revenir à la revue systématique : rien n'entre dans l'app sans ton accord. L'écran attend ta relecture, et les tickets qui en dépendent aussi. `AGENTS.md` (6.4) est alors à rétablir.

Défaut : `AGENTS.md` (6.4) s'applique, l'agent fusionne. `docs/planification.md` reste tel quel tant que tu n'as pas répondu.

État au 2027-01-01 : tranchée sur le fond par « Merge toi meme les PRs sur ce repo » (2026-12-31). Reste ton accord pour aligner `docs/planification.md` (lignes 43, 50 et 154).

## 14

Le planning doit-il dire que la navigation et l'APK sont faits en Phase 0 ?

Cas concret : tu lances l'app. Elle a trois onglets, Aujourd'hui, Inbox et Réglages, presque vides. `docs/backlog.md` range ce travail (A4) et l'APK (A5) dans la Phase 0, et les deux sont fusionnés. `docs/planification.md` ne place ni l'un ni l'autre en Phase 0 (lignes 58 à 63), et met la navigation en Phase 1, semaine du 11 janvier (ligne 69).

- Aligner le planning sur ce qui existe : rien ne change dans l'app, le planning dit où elle en est.
- Le laisser tel quel : rien ne change dans l'app, un contributeur lit que les onglets sont encore à faire.

Défaut : le planning reste tel quel jusqu'à ta réponse.

## 15

Sur Android, où mène le bouton retour quand tu es sur Inbox ou Réglages ?

Cas concret : tu ouvres Cortex, tu passes par Inbox, puis par Réglages, et tu appuies sur le retour du téléphone. Depuis le détail d'une tâche, la question ne se pose pas : le retour ramène toujours à l'onglet d'où tu viens.

- Revenir à Aujourd'hui, puis quitter : deux appuis au plus pour sortir, toujours le même chemin.
- Remonter les onglets visités, un par un : Inbox, puis Aujourd'hui, puis la sortie. Le chemin dépend de ce que tu as fait avant.
- Quitter tout de suite : un seul appui, mais un appui de trop ferme l'app.

Défaut : revenir à Aujourd'hui, puis quitter. Sur iPhone, il n'y a pas de bouton retour.

## 16

Comment voir et juger les composants (couleurs, tailles, anneau) sur un vrai téléphone ?

Cas concret : quelqu'un installe l'APK d'essai sur un téléphone Android (tu n'en as pas, question 20). Il voit les trois onglets, des textes et des boutons. Sur un APK construit après B2a, il voit aussi le champ de l'Inbox et une carte par capture. Depuis B5, l'accueil lui montre des cases. Depuis B3, une tâche montre ses étapes en cases. Il voit une pilule quand il touche « Changer les étapes », et sur Aujourd'hui quand la première tâche a une durée prévue. Depuis B4, il voit l'anneau quand il lance le chrono d'une tâche qui a une durée prévue. Il ne voit pas la jauge : elle n'est que sur l'écran de démonstration, exclu de l'APK de production.

- Attendre les vrais écrans de la Phase 1 : rien à construire. Tu juges les composants à leur place, et une valeur à changer se découvre plus tard.
- Un tag d'essai dont l'APK inclut l'écran de démonstration, jamais un tag de version : la personne qui a le téléphone les juge dès maintenant. Il faut un travail de plus sur la construction de l'APK.
- Un iPhone avec Expo Go, si tu en as un : l'écran de démonstration y est, car l'app y tourne en mode développement. Conditions et limites : question 20.

Défaut : attendre la Phase 1 ; les valeurs de la question 9 se jugent alors sur les vrais écrans.

## 17

Comment quelqu'un signale-t-il un comportement inacceptable ?

Cas concret : le dépôt est public. Une personne est moquée dans une issue et veut le signaler. `CODE_OF_CONDUCT.md` (ligne 19) dit : « Signale un problème à `conduct@` (adresse définie lors de la création du dépôt) ou via un message privé à un mainteneur. » L'adresse est incomplète, et le message privé ne dit pas par quel moyen l'envoyer. Ce fichier t'est réservé.

- Donner une adresse complète : la personne sait où écrire, et tu reçois les signalements.
- Indiquer un autre moyen de contact : même effet, sans publier d'adresse e-mail.
- Laisser tel quel : la personne n'a pas de voie claire pour signaler.

Défaut : laissé tel quel jusqu'à ta réponse.

## 18

La liste de licences permises vaut-elle aussi pour les paquets que nos dépendances installent ?

Cas concret : quelqu'un vérifie les licences avant de redistribuer Cortex. `AGENTS.md` (3.5) permet MIT, Apache-2.0, BSD et ISC, et demande pour le reste. Relevé le 2026-12-31 dans l'arbre de production de `package-lock.json`, hors de cette liste :

- MPL-2.0 : `lightningcss` et ses paquets par plateforme ;
- CC-BY-4.0 : `caniuse-lite` ;
- BlueOak-1.0.0 : `minimatch`, `graceful-fs`, `sax` ;
- Python-2.0 : `argparse` ;
- Unlicense : `big-integer`, `stream-buffers` ;
- 0BSD, variante de BSD : `jsc-safe-url` ;
- CC0-1.0 : `mdn-data`, seule à avoir ton accord.

`node-forge` est au choix BSD-3-Clause ou GPL-2.0 : la licence BSD convient. Aucun de ces paquets n'est dans le code JavaScript de l'export Android. D'après `npm ls`, ils arrivent par les outils de construction d'Expo et de Metro, sauf `mdn-data`, qui vient de `react-native-svg`. L'APK lui-même n'a pas été ouvert pour le confirmer.

- Limiter la règle aux dépendances directes : rien ne change.
- L'appliquer à tout l'arbre : il faut ton accord paquet par paquet, ou remplacer des outils d'Expo, ce qui peut retarder les écrans.

Défaut : la règle reste limitée aux dépendances directes, comme l'écrit `docs/licences-dependances.md`.

## 19

Que fait-on quand le `README.md` et `CONTRIBUTING.md` promettent plus que ce qui existe ?

Cas concret : un visiteur cherche l'APK dans les « Releases GitHub » (`README.md`, ligne 40, et le résumé anglais) et n'y trouve rien : l'APK est un artefact de run. Il lit que la capture au micro et le tri par l'IA sont dans le MVP (ligne 15), alors que le planning les place plus tard. Il veut aider, et `CONTRIBUTING.md` (ligne 9) l'envoie vers des `good first issue` qui n'existent pas et des discussions désactivées.

- Aligner les textes sur l'existant : le visiteur ne cherche plus ce qui n'est pas là.
- Activer les discussions et créer les premières issues : le visiteur a où demander et quoi prendre ; tu auras à répondre. Les promesses du `README.md` restent à corriger.

Défaut : textes laissés tels quels, écart consigné dans `PLAN.md`.

## 20

Comment essayer Cortex sur un vrai téléphone, puisque tu n'as pas d'Android ?

Cas concret : un tag d'essai produit un APK. Personne ne l'a jamais ouvert. On ne sait donc pas si l'app s'installe, si elle démarre, ni en combien de temps. `AGENTS.md` (7) demande un essai sur appareil réel pour dire qu'un ticket est « fait ». Ton Mac n'a ni JDK, ni SDK Android, ni Xcode, ni droits admin : il ne peut pas lancer l'APK non plus.

À mesurer là aussi : le critère « 60 fps » de l'anneau (B4), non prouvé à ce jour. L'anneau avance par petits pas (un toutes les 1,9 s pour 25 min), pas en continu.

Les options, qui peuvent se cumuler :

- **Un iPhone avec Expo Go, si tu en as un.** Le Mac et l'iPhone sur le même Wi-Fi, tu scannes un code et Cortex devrait s'ouvrir, écran de démonstration compris. Aucun build n'est nécessaire.
  - Relevé le 2027-01-01 : la fiche App Store français annonce Expo Go 58.0.10, pour iOS 16.4 au minimum.
  - Lu dans la documentation, pas essayé : l'aide d'Expo dit d'installer Expo Go depuis l'App Store pour un projet sur la dernière version d'Expo, ce qui est notre cas (58). Le guide d'installation d'Expo décrit encore un autre chemin : construire Expo Go soi-même et passer par TestFlight, avec un abonnement développeur Apple payant.
  - Prévision, pas un fait : ce chemin pourrait devenir le seul quand Expo 59 sortira, tant que Cortex restera en 58.
  - Lu dans la documentation, pas essayé : elle déclare inclus dans Expo Go les modules natifs que l'app utilise (`expo-sqlite`, `react-native-svg`, `react-native-screens`, `react-native-safe-area-context`). Elle ne dit rien d'`expo-system-ui`, que notre code n'appelle pas.
  - Condition : sur un iPhone, Expo exige un compte Expo, gratuit, le même dans Expo Go et sur le Mac. C'est un compte pour l'outil de développement, pas pour l'app.
  - Ce que cela prouverait : le démarrage, les écrans et la base de données sur iOS. Pas l'APK, ni rien de propre à Android (bouton retour, permissions, barre d'état). Le temps de démarrage mesuré là ne vaudrait pas pour l'APK. Cortex n'y a jamais été essayé.
- **Un émulateur Android dans GitHub Actions.** À chaque tag, une machine installe l'APK, le lance et vérifie qu'il ne s'arrête pas. Tu n'as rien à faire.
  - Faits établis : GitHub annonce l'accélération matérielle des émulateurs Android sur ses machines Linux depuis avril 2024, et l'APK contient la version pour processeur `x86_64` qu'il faut pour cela. Durée et fiabilité : non établies.
  - Ce que cela prouverait : l'APK s'installe et démarre. Personne ne juge l'écran, et un émulateur ne compte pas comme un vrai téléphone (`CONTRIBUTING.md`, définition de « fait »). Le temps de démarrage y serait indicatif.
- **Un téléphone Android prêté, ou un testeur du futur panel.** C'est la seule voie qui prouve tout : installation, démarrage, temps, écran, TalkBack.
  - Conditions : Android 7 ou plus récent. L'APK d'essai suffit pour un téléphone prêté que tu as en main. Pour un testeur, il faut un APK signé avec la vraie clé, donc que tu l'aies créée (`docs/release.md`) et que les questions 4 et 7 soient tranchées. Le planning place le panel plus tard.

Défaut : le travail continue sans essai sur appareil. Chaque ticket reste « fusionné, pas fait ». L'émulateur est proposé comme prochain ticket, pas commencé. Si tu as un iPhone, dis-le : si Expo Go s'installe bien depuis l'App Store, tu peux voir l'app sans rien construire.

## 22

Quelles tâches ont leur place sur Aujourd'hui, et que devient celle que tu n'as pas faite ?

Cas concret : lundi, « Appeler le dentiste » est prévue pour maintenant. Tu ne la fais pas. Mardi matin, elle est toujours là, à la même place, sans date ni mention de la veille. Une tâche faite ou abandonnée, elle, n'est plus à l'écran. Faits du code : l'écran prend les tâches rangées dans « maintenant » (`bucket = 'now'`) et encore ouvertes ; une échéance passée (`due_at`) n'est pas affichée. Jusqu'au tri (B2b), une tâche n'y entre que par ton geste, depuis l'Inbox (question 35).

- Seulement « maintenant » : la liste ne contient que ce que tu y as mis.
- Ajouter ce qui arrive à échéance aujourd'hui : une échéance ne passe pas inaperçue, mais des tâches apparaissent sans que tu les aies choisies.

Défaut : seulement « maintenant ».

## 23

Dans quel ordre l'app propose-t-elle tes tâches, tant qu'elle ne connaît pas ton énergie ?

Cas concret : tu as noté « Ranger le bureau », puis « Payer le loyer ». Laquelle devient LA chose du moment ? Le ticket demande un ordre selon ton énergie habituelle à cette heure-là. Fait du code : aucune énergie n'est enregistrée, la table `energy_logs` n'a ni écran ni requête, et une tâche n'a pas de priorité.

- L'ordre où tu les as notées : prévisible, mais la première peut être la plus lourde.
- Les moins coûteuses d'abord (`energy_cost`) : plus facile à démarrer, mais rien ne remplit encore ce coût, donc l'ordre serait le même aujourd'hui.
- Attendre la saisie de l'énergie (V1.5 dans l'architecture) pour livrer l'écran : pas d'écran Aujourd'hui dans le MVP.

Défaut : l'ordre où tu les as notées. Cette partie du ticket reste ouverte : l'heuristique se branchera dans `order`, `app/src/lib/today.ts`.

## 24

Combien de tâches vois-tu quand tu ouvres le repli ?

Cas concret : tu as douze tâches pour maintenant. Tu en vois trois, puis « + 9 choses cachées ». Le ticket dit que le repli s'ouvre en un appui, et aussi « jamais plus de 4 tâches visibles ».

- Une de plus : tu vois 4 tâches et « + 8 choses cachées · Replier ». Un second appui replie. La 5e n'apparaît que lorsqu'une autre est faite.
- Toute la liste : tu retrouves tout, mais douze tâches s'affichent d'un coup, contre la limite du ticket.
- Une page à part avec toute la liste : l'écran reste calme, il faut un écran de plus.

Défaut : une de plus. L'esquisse dit « 2-3 suivantes » : l'écran en montre 2, comme le ticket. Le repli est refermé chaque fois que l'app redémarre, rien n'est enregistré.

## 25

Comment termines-tu une tâche depuis Aujourd'hui, et que se passe-t-il si tu coches par erreur ?

Cas concret : tu coches « Arroser la plante ». Elle reste cochée une demi-seconde, puis quitte l'écran et la suivante prend sa place, sans félicitation ni compteur. Si c'était une erreur, une ligne sous la liste dit « Tu as coché : », le titre, et « Je la remets » la fait revenir à sa place. Sans minuteur : elle part quand tu quittes l'écran ou l'app. Deux exceptions : une coche enregistrée pendant ton absence a sa ligne à ton retour, le jour même ; une remise refusée pendant ton absence attend ton retour, même le lendemain. Après plusieurs coches, la ligne les remonte une à une, une remise refusée d'abord : tant qu'elle est refusée, les coches faites après elle ne se rattrapent pas. Une tâche terminée depuis son détail n'y est pas : « Je la reprends » la fait revenir tant que tu n'as pas quitté le détail. LA chose du moment n'a pas de case, comme dans l'esquisse : « Je m'y mets » ouvre son détail, où « C'est fait » la termine depuis B3b (« Pause/Fini » est dans B4, `docs/backlog.md`, ligne 53). Le texte « C'est tout pour aujourd'hui » (question 26) peut donc s'afficher.

- Garder ainsi : l'erreur se rattrape sans se presser, la ligne reste à l'écran tant que tu y es.
- Ne montrer la ligne que quelques secondes : l'écran redevient calme, mais il faut réagir vite.
- Ajouter une case à LA chose du moment : elle se termine en un appui, sans passer par son détail.

Défaut : garder ainsi. Tu n'as pas répondu à cette question : la session a reformulé les options et le défaut, parce que le retour en arrière existe maintenant. Le défaut d'avant disait : « garder ainsi, et proposer le retour en arrière dans B3 ».

## 26

Ces textes te conviennent-ils ? Ils suivent `docs/copy-tone.md`, tu es seul à pouvoir valider le ton.

Cas concret : tu ouvres Cortex. Le titre est la date, « Vendredi 1er janvier ». Dessous, selon le moment :

- des tâches : « Une seule chose à la fois. Le reste attend sagement. » (esquisse) ;
- aucune tâche : « Rien ne t'attend ici pour l'instant. Tu peux refermer l'app tranquillement. » ;
- tout est fait aujourd'hui : « C'est tout pour aujourd'hui. Tu peux en rester là. » (tu le vois quand tu termines la dernière tâche du jour depuis son détail : question 25) ;
- la liste se lit : « Ta liste arrive. », puis après 5 secondes « Ta liste prend son temps. Tu peux revenir plus tard, elle s'affichera dès que possible. » Limite déduite du code, à constater sur un appareil (question 20) : si la toute première lecture ne répond jamais, revenir dans l'app n'y change rien, et seul un redémarrage complet de l'app peut aider. Le texte ne le dit pas, et reste ainsi par défaut ;
- la liste ne s'ouvre pas : « Ta liste n'a pas pu s'afficher. Rien n'a été effacé. », bouton « Réessayer » ;
- une coche n'est pas enregistrée : « La case n'a pas pu s'enregistrer. Ta tâche est toujours là. » Ce texte s'efface quand tu quittes l'écran ou l'app, ou à la première coche d'un nouveau jour. Un refus arrivé pendant ton absence reste affiché à ton retour.
- les boutons et libellés : « Réessayer », « LA chose du moment » (lu « La chose du moment »), « Je m'y mets → », « + N choses cachées » (ou « + 1 chose cachée »), « Replier », et la durée « N min ».

Les options : les garder, ou en changer un. Ils sont dans `app/src/screens/Aujourdhui.tsx` : les phrases et les textes du repli en tête, « Réessayer », « LA chose du moment », « Je m'y mets → » et la durée plus bas. Sans texte propre à « tout est fait », quelqu'un qui vient de finir lirait « Rien ne t'attend ici », comme s'il n'avait rien fait.

Défaut : ces textes.

## 27

Le tri de l'Inbox peut-il être écrit maintenant, et à quel endroit du code ?

Cas concret : tu notes « rappeler maman demain ». B2 prévoit que l'app propose un rangement, dise pourquoi en une ligne, et que « Tout accepter » en fasse des tâches. Les documents ne s'accordent pas :

- `AGENTS.md` (ligne 31, règle 4.2), mot pour mot : « Toute capacité IA a **deux implémentations** derrière l'interface `AiEngine` : `local.ts` (modèle présent) et `heuristic.ts` (fallback niveau 0). Un écran ne connaît jamais la différence. » `docs/architecture.md` (lignes 36 à 38) les place dans `app/src/ai/`.
- `docs/planification.md` (ligne 70) place « Capture clavier + Inbox heuristique (B2) » en Phase 1, « MVP cœur sans IA » (ligne 65).
- `docs/architecture.md` (ligne 7) admet de la logique testable hors des écrans : « la logique (heuristiques, estimations, patterns) vit dans `lib/` et `ai/` ».
- `docs/planification.md` (ligne 91) et `docs/backlog.md` (ligne 68) créent l'interface `AiEngine` en Phase 3 (C1), et `AGENTS.md` (ligne 52, règle 6.5) interdit un ticket hors de la phase en cours.

Fait du code : `app/src/ai/` n'existe pas.

- (a) Créer dès maintenant `AiEngine` et `heuristic.ts`, pour le tri seulement : tes captures deviennent des tâches en Phase 1, et arrivent dans Aujourd'hui. L'IA se branchera en Phase 3 sans que l'écran change. Limites : une seule des deux implémentations que 4.2 exige, et une partie de C1 avancée hors phase.
- (b) Écrire le tri comme une simple fonction dans `app/src/lib/`, que C1 enveloppera : même résultat pour toi. Les lignes 70 du planning et 7 de l'architecture l'appuient ; elle ne suit pas encore la forme de 4.2.
- (c) Ne pas trier avant la Phase 3 : respecte aussi 4.2. Avant la Phase 3, ce que tu captures n'arrive dans Aujourd'hui que par ton geste « À faire maintenant » (question 35).

La session préfère (a), pour que l'écran ne change pas quand l'IA arrivera. C'est une préférence, pas la seule voie défendable.

Défaut : le tri (B2b) est garé jusqu'à ta réponse. D'ici là, ce que tu captures reste dans l'Inbox et rien ne le trie : Aujourd'hui ne se remplit que par ton geste « À faire maintenant » (question 35).

## 28

Où notes-tu ce qui te passe par la tête ?

Cas concret : tu es sur Aujourd'hui et tu penses au pain. Tu touches l'onglet Inbox, tu touches le champ, tu écris, tu touches « Je pose ça ici ». L'esquisse montre autre chose : un écran « Vide ta tête », avec une bascule Voix / Clavier. Fait du code : l'app n'a que trois onglets, et la voix est prévue en Phase 3 (C4).

- Le champ en haut de l'Inbox : rien de plus à apprendre, et tu vois aussitôt ce que tu viens de noter.
- Un écran à part, ouvert depuis Aujourd'hui : rien d'autre sous les yeux pendant que tu notes, mais un écran de plus à ouvrir et à fermer.

Défaut : le champ en haut de l'Inbox, sans bascule Voix.

À savoir : la correction et les suggestions du clavier restent celles du téléphone. Certains claviers envoient ce qu'on tape à leur éditeur. Cortex n'envoie rien, mais ne peut pas l'empêcher.

## 29

Que devient un texte en vrac, et peux-tu en retirer une ligne ?

Cas concret : tu écris « du pain », « rappeler maman » et « trier le garage », sur trois lignes, puis un appui. L'Inbox montre trois cartes, la dernière ligne en haut. Les lignes vides, ou faites de caractères invisibles, sont ignorées ; deux lignes identiques font deux cartes. Au-delà de 50 cartes, « Voir la suite » montre les suivantes. Limite actuelle : une carte ne se modifie pas et ne se retire pas, même notée par erreur. Elle peut seulement devenir une tâche (question 35).

- Une ligne = une capture : chaque idée pourra devenir une tâche. Une phrase coupée par « Entrée » fait deux cartes.
- Tout le texte = une seule capture : rien n'est découpé, mais trois idées restent collées dans la même carte.
- En plus, pouvoir retirer une carte dès maintenant : l'erreur s'efface, et il faut décider si elle peut se rattraper.

Défaut : une ligne = une capture, sans retrait. B3 est terminé sans ce retrait. Veux-tu pouvoir en retirer une tout de suite, ou avec B2b ?

## 30

« Capture en moins de 3 secondes » : de quel moment à quel moment ?

Cas concret : tu penses au pain, tu sors le téléphone. Aucun document ne dit quand le compte commence ; `docs/concept.md` (ligne 38) dit seulement « vider la tête en 3 secondes ».

- De l'Inbox affichée à la capture enregistrée, pour une ligne courte : on mesure ce que l'écran te demande.
- Du téléphone en main à la capture enregistrée : plus proche de la vraie vie, mais le démarrage de l'app compte, et il faudrait sans doute un raccourci hors de l'app.

Défaut : la première. Elle n'est pas mesurée, faute d'appareil (question 20). Prouvé par les tests : un seul appui après la saisie, une seule écriture en base, et le champ est vide et prêt pour la suivante.

## 31

Ces textes de l'Inbox te conviennent-ils ? Ils suivent `docs/copy-tone.md`, tu es seul à pouvoir valider le ton.

Cas concret : tu touches l'onglet Inbox, tu écris « du pain », puis tu touches « Je pose ça ici ». Selon le moment :

- En haut : « Tout ce qui te passe par la tête peut se poser ici. » Au-dessus du champ : « Ce que tu as en tête ». Dans le champ vide : « Une idée par ligne ».
- Le bouton : « Je pose ça ici ». L'esquisse disait « C'est capturé ✓ » : sur un bouton, ce serait dire que c'est fait avant l'appui. Ce texte sert donc de confirmation, sous le bouton, une fois l'écriture finie. Si tu as tapé autre chose entre-temps, elle ajoute : « La suite est encore dans le champ. »
- L'écriture dure plus d'une seconde : « L'enregistrement prend son temps. Voici ton texte en attendant. », et ton texte dessous. Dès l'appui, le champ est vide et tu peux écrire la suite.
- Le texte n'est pas enregistré : « Ton texte n'a pas pu s'enregistrer. Il est revenu dans le champ. » Il revient devant ce que tu as écrit entre-temps. Le même bouton réessaie.
- Aucune capture : « Rien de posé ici pour l'instant. » Plus de 50 : « Voir la suite ».
- La liste se lit, tarde ou ne s'ouvre pas : les textes d'Aujourd'hui (question 26).

Les options : les garder, ou en changer un. Ils sont en tête d'`app/src/screens/Inbox.tsx`, sauf « Réessayer » et « Voir la suite », plus bas. Les textes de l'esquisse sur le tri de la nuit ne sont pas repris : ce tri n'existe pas.

Défaut : ces textes.

## 32

Un texte que tu n'as pas encore posé doit-il survivre à l'arrêt de l'app ?

Cas concret : tu écris quatre lignes, le téléphone sonne, tu reviens une heure plus tard. Si l'app tourne encore, ton texte est dans le champ, même après un détour par un autre onglet. Si le téléphone l'a arrêtée entre-temps, le champ est vide et les quatre lignes sont perdues. Même perte si tu as appuyé, que le téléphone tarde à enregistrer, et que l'app s'arrête avant la fin : ton texte a quitté le champ et n'est pas encore gardé. La première seconde, il n'est visible nulle part ; ensuite il est affiché sous le bouton. Il en va de même des étapes que tu tapes dans une tâche. Le nouveau nom que tu tapes, pour une étape ou pour la tâche, se perd aussi ; lui reste dans le champ pendant l'enregistrement. Pareil pour une durée prévue.

- Garder ainsi : rien n'est enregistré avant ton appui. Une longue saisie interrompue peut se perdre.
- Enregistrer le brouillon au fil de la frappe : tu retrouves tout. Ce que tu as tapé puis laissé reste alors sur le téléphone, et l'app écrit en base pendant que tu tapes.

Je propose d'enregistrer le brouillon : perdre un texte est ce que cet écran doit éviter.

Défaut : garder ainsi, rien de plus n'est construit sans ta réponse.

## 33

Un passage très bref hors de l'app doit-il effacer le message à l'écran ?

Cas concret, sur iPhone : tu notes « pain », « C'est capturé ✓ » s'affiche, tu ouvres le centre de contrôle ou le volet des notifications, puis tu reviens : le message n'est plus là. Sur Aujourd'hui, le message d'une coche refusée disparaît de la même façon. La carte « C'est prévu pour maintenant. » aussi, et la ligne « Tu as coché : » : la coche ne se rattrape alors plus. Fait du code (`app/src/lib/useReading.ts`) : ce passage compte comme un départ. Jamais vu sur un iPhone (question 20).

- Garder : un message vu une fois suffit, l'écran est propre au retour.
- N'effacer qu'au vrai changement d'écran, ou après un passage complet en arrière-plan : le message est encore là après un coup d'œil ailleurs, au cas où tu ne l'avais pas lu.

Défaut : laissé tel quel, à juger sur un appareil (question 20).

## 34

Où arrive une tâche que tu crées toi-même ?

Cas concret : tu crées « Appeler le dentiste ». Fait du code : sans indication, elle est rangée dans « inbox » (`app/src/db/queries/tasks.ts`, ligne 40), et aucun écran ne montre ce rangement. Aujourd'hui ne lit que « maintenant » (`app/src/lib/today.ts`, ligne 30), l'onglet Inbox ne montre que tes captures. Ta tâche existerait sans apparaître nulle part.

- Dans « maintenant » : elle entre dans Aujourd'hui, après les autres. Si trois tâches y sont déjà, elle est derrière « + N choses cachées ».
- Tu choisis à chaque création (maintenant, cette semaine, un jour, idée) : tu ranges toi-même, mais c'est une question de plus à chaque fois. Seul « maintenant » a un écran aujourd'hui.
- Dans « inbox », montrée à côté de tes captures : rien n'entre dans Aujourd'hui sans un second geste, et l'Inbox est à modifier.

Défaut : « maintenant ». C'est une constante (`MANUAL_BUCKET`, `app/src/stores/useCaptures.ts`), à revoir avec le tri (question 27). Le texte « C'est prévu pour maintenant. » est à changer avec elle.

## 35

Où crées-tu une tâche à la main ?

Cas concret : tu as noté « appeler le dentiste » dans l'Inbox et tu veux le faire maintenant. B3 demande de créer des tâches, mais aucun document ne dit où. Le planning (ligne 77) décrit seulement le chemin capture, inbox, tâche.

- Un bouton « À faire maintenant » sur chaque carte de l'Inbox : un appui, la capture devient une tâche. L'app ne propose et n'explique aucun rangement, le tri (question 27) reste garé. Ce que tu captures reste dans l'Inbox tant que tu n'y touches pas.
- Un champ sur Aujourd'hui : tu crées sans passer par l'Inbox, mais il y a deux endroits où écrire, et aucune esquisse ne le montre.
- Nulle part pour l'instant : Aujourd'hui reste vide, et le détail, les étapes et le chrono ne s'ouvrent pas.

À savoir : si tu supprimes ensuite la tâche, ton texte reste enregistré mais ne revient pas dans l'Inbox. Ce défaut complète celui de la question 27 : avec ce bouton, Aujourd'hui se remplit par ton geste, sans tri automatique. Après ton appui, la carte reste à sa place, sans bouton, et s'en va quand tu quittes l'écran : un appui par erreur ne se reprend pas dans l'Inbox, seulement depuis la tâche.

Défaut : le bouton sur chaque carte (choix de la session pendant ton absence, réversible : retirer le bouton).

## 36

Les textes de l'écran d'une tâche (B3) te conviennent-ils ? Ils suivent `docs/copy-tone.md`, tu es seul à pouvoir valider le ton.

Cas concret : tu notes « appeler le dentiste », tu touches « À faire maintenant », puis tu ouvres la tâche. Selon le moment :

- en créant la tâche : « À faire maintenant », puis « C'est prévu pour maintenant. » Si l'écriture dure : « L'enregistrement prend son temps. » Si elle est refusée : « Ce n'est pas enregistré. Ton texte est toujours ici. » Le bouton est lu à voix haute « À faire maintenant : `<texte>` », par exemple « À faire maintenant : appeler le dentiste » ;
- à l'ouverture : « Ta tâche arrive. », ou « Cette tâche n'est plus ici. » ;
- sur la tâche : « Tu peux t'arrêter quand tu veux. », « C'est fait », « Je la laisse de côté », « Je la reprends » ;
- à la suppression, pour une tâche à trois étapes : « Supprimer cette tâche et ses 3 étapes ? Ce sera définitif. », « Je la garde », « Je la supprime » ;
- les étapes : « Pas encore d'étape. La première peut être toute petite. », « Ajouter des étapes », « Une étape par ligne », « J'ajoute ces étapes » (les déplacer, les renommer, les retirer : question 38) ;
- le chrono : « Je lance le chrono », « J'arrête le chrono » (« Je fais une pause » avec l'anneau : question 57), « Temps gardé : 22 min. », « Ne pas le compter » (ses autres textes : question 38) ;
- la durée prévue : « Durée prévue : 25 min. », « Ajouter une durée prévue » ou « Changer la durée prévue » (le champ et ses boutons : question 38) ;
- sur Aujourd'hui, après une coche : « Tu as coché : », « Je la remets ». Si l'écriture dure : « L'enregistrement prend son temps. » Si elle est refusée : « Ta tâche n'a pas pu revenir. Elle est toujours cochée. »

Les options : les garder, ou en changer un. Ils sont écrits, B3 est terminé côté code : un changement fait une PR de plus.

Défaut : ces textes.

## 37

Un chrono resté lancé pendant des heures ou des jours : que devient ce temps ?

Cas concret : tu lances le chrono sur « Ranger le bureau », tu fermes l'app, tu reviens trois jours après.

- Tout garder, avec un bouton « Ne pas le compter » après l'arrêt : rien à saisir, mais si tu ne le touches pas, trois jours comptent comme du temps passé sur la tâche.
- Plafonner (par exemple à quelques heures) : un oubli ne gonfle pas la durée au-delà du plafond, mais une vraie longue séance est coupée.
- Te demander à l'arrêt combien compter : la durée est la tienne, au prix d'une question de plus.

À savoir : cocher dans Aujourd'hui une tâche chronométrée arrêterait le chrono et ajouterait le temps sans le dire, mais ce cas ne se présente pas encore (question 44). « C'est fait », « Je la laisse de côté » et lancer le chrono d'une autre tâche l'arrêtent et l'ajoutent aussi.

- « Je la remets » et « Je la reprends » ne relancent pas le chrono : le temps déjà compté reste, la suite n'est pas mesurée tant que tu ne le relances pas.
- « Ne pas le compter » n'est plus possible dans trois cas : l'app s'est arrêtée entre l'arrêt du chrono et ton appui (Android peut la fermer seul, en arrière-plan) ; un autre arrêt a eu lieu depuis ; la durée de la tâche a changé depuis. Le temps reste alors compté, et aucun écran ne permet de le corriger.

Défaut : tout garder, avec « Ne pas le compter ».

## 38

Les autres textes du détail d'une tâche te conviennent-ils ? La question 36 n'en donne qu'une partie, voici tous ceux qui n'y sont pas. Ils suivent `docs/copy-tone.md`, tu es seul à pouvoir valider le ton.

Cas concret : tu ouvres « Ranger le bureau », tu la termines, tu la reprends, puis tu la supprimes. Selon le moment :

- en haut : le titre de la tâche, ou « Une tâche » tant qu'elle n'est pas lue ou si elle n'existe plus. Le bouton de sortie : « Revenir » ;
- la lecture dure plus de 5 secondes : « Ta tâche prend son temps. Tu peux revenir plus tard. » ;
- la lecture est refusée : « Ta tâche n'a pas pu s'afficher. Rien n'a été effacé. », bouton « Réessayer » ;
- une fois le statut changé : « Tu l'as faite. » ou « Tu l'as laissée de côté. » ;
- une écriture dure plus d'une seconde : « L'enregistrement prend son temps. » ;
- le statut n'est pas enregistré : « Ce changement n'a pas pu s'enregistrer. Ta tâche n'a pas bougé depuis ton appui. » Si la tâche a changé autrement depuis ton appui : « Un changement n'a pas pu s'enregistrer. Voici ta tâche telle qu'elle est. » ;
- le bouton qui ouvre la confirmation : « Supprimer cette tâche ». Sans étape : « Supprimer cette tâche ? Ce sera définitif. » Avec une seule : « Supprimer cette tâche et son étape ? Ce sera définitif. » ;
- la suppression est refusée : « La suppression n'a pas pu se faire. Ta tâche est toujours là. » ;
- des étapes ajoutées : « C'est ajouté. », ou « C'est ajouté. La suite est encore dans le champ. » Si c'est long : « L'enregistrement prend son temps. Voici ton texte en attendant. » Si c'est refusé : « Tes étapes n'ont pas pu s'enregistrer. Le texte est revenu dans le champ. » ;
- une étape cochée, mais refusée : « « Trier les papiers » : l'enregistrement n'a pas pu se faire. La case n'a pas changé. » (il ne parle que de la case : il reste vrai si tu déplaces ou renommes l'étape) ;
- pour changer l'ordre ou retirer une étape : « Changer les étapes », « Touche une étape pour la changer. », « Monter », « Descendre », « Retirer », puis « J'ai fini de changer ». Avant un retrait : « Retirer cette étape ? Ce sera définitif. », « Je la garde », « Je la retire » ;
- l'ordre n'est pas enregistré : « L'ordre n'a pas pu s'enregistrer. Tes étapes n'ont pas bougé. » Le retrait non plus : « L'étape n'a pas pu partir. Elle est toujours là. » ;
- pour changer un nom : « Renommer » pour l'étape choisie, « Renommer cette tâche » en bas. Puis « Nouveau nom de l'étape » ou « Nouveau nom de la tâche » au-dessus du champ, « J'enregistre le nouveau nom », « Je garde ce nom » (question 41). Lus à voix haute : « J'enregistre le nouveau nom de l'étape » ou « de la tâche », « Je garde ce nom pour l'étape » ou « pour la tâche » ;
- le nom de la tâche n'est pas enregistré : « Le nom n'a pas pu s'enregistrer. Ton texte est encore dans le champ. » Celui d'une étape : « « Trier les papiers » : le nouveau nom n'a pas pu s'enregistrer. Ton texte est gardé. » Son champ peut être fermé à ce moment : il revient avec ton texte quand tu rechoisis l'étape ;
- le chrono : « Le chrono est arrêté. », « Le chrono tourne : 12 min. » (avec l'anneau : question 59), « Temps passé : 22 min. » (« Temps passé avant : 22 min. » quand il tourne). S'il tourne ailleurs : « Le chrono tourne sur « Ranger ». Lancé ici, il s'arrête là-bas. » Au démarrage, lu à voix haute seulement : « Le chrono tourne. » ;
- le chrono vient de s'arrêter ailleurs : « Le chrono de « Ranger » est arrêté. Temps gardé : 22 min. » Relancé sur la même tâche : « Arrêt précédent. Temps gardé : 22 min. » Après « Ne pas le compter » : « Le temps de cet arrêt ne compte plus. » ;
- l'heure du téléphone a reculé : « Le chrono tourne. L'heure du téléphone a reculé. », puis à l'arrêt « L'heure du téléphone a reculé. Ce temps n'est pas compté. » ;
- le chrono n'est pas enregistré : « Le chrono n'a pas pu démarrer sur cette tâche. », « Le chrono n'a pas pu s'arrêter. Il tourne toujours. », « Le temps de cet arrêt n'a pas pu s'enlever. Il compte toujours. » ;
- la durée prévue : « Durée prévue, en minutes » au-dessus du champ, « De 1 à 1440 minutes, avec des chiffres seulement. » dessous, puis « J'enregistre cette durée », « Je ne change rien » et, s'il y en a une, « J'efface la durée prévue ». Un champ vide n'efface rien : effacer a son bouton. Lus à voix haute seulement : « Je ne change rien à la durée prévue » pour ce bouton, et « Durée prévue effacée. » une fois effacée ;
- la durée n'est pas enregistrée, ou pas effacée : « Ce changement de durée n'a pas pu s'enregistrer. » Ton texte est encore dans le champ.

Les options : les garder, ou en changer un. Ils sont dans `app/src/screens/TaskDetail.tsx` : les phrases en tête, les boutons et « Une tâche » plus bas.

À regarder à part : « Touche une étape pour la changer. » est à l'impératif, que `docs/copy-tone.md` (règle 2) écarte (question 52).

Défaut : ces textes.

## 39

Quand une étape cochée n'a pas pu s'enregistrer, où le dire ?

Cas concret : tu coches vite cinq étapes, et le téléphone tarde ou refuse. Jusqu'ici, un texte s'affichait sous chaque case concernée et poussait les suivantes sous ton doigt. L'app ignorait alors tes appuis une demi-seconde, pour ne pas cocher la mauvaise case : sur 30 cases touchées à la suite, 8 à 11 seulement répondaient, sans rien dire.

- Sous la liste, en nommant l'étape : aucune case ne bouge, chaque appui compte. La case revient à son état sous tes yeux, mais sur une longue liste le texte peut être plus bas que l'écran.
- Sous la case, avec sa place gardée d'avance : le texte est toujours à côté. La liste devient environ deux fois plus haute, même quand tout va bien.
- Sous la case, comme avant : le texte est à côté, et des appuis rapides se perdent.

Je propose la première : ces textes sont rares, cocher vite ne l'est pas.

Défaut : sous la liste, en nommant l'étape. Quand tu changes les étapes, c'est sous les boutons, pour qu'ils restent en place.

## 40

Avant de retirer une étape, faut-il la nommer dans la question ?

Cas concret : ta tâche a trente étapes. Tu choisis « Trier les papiers » en haut, tu descends jusqu'à « Retirer », et l'app demande « Retirer cette étape ? Ce sera définitif. » Fait du code : les boutons sont sous la liste, pour rester en place quand une étape bouge. L'étape choisie, remplie dans la liste, peut donc être plus haut que l'écran à ce moment.

- Garder ce texte : il est court, mais il faut remonter pour vérifier laquelle part.
- La nommer, « « Trier les papiers » : retirer cette étape ? Ce sera définitif. » : tu sais ce qui part sans remonter, et un nom long prend plusieurs lignes.

Je propose de la nommer : un retrait ne se rattrape pas.

Défaut : garder ce texte.

## 41

Quand tu renonces à un nouveau nom, que doit dire le bouton ?

Cas concret : ton étape s'appelle « Trier ». Tu touches « Renommer », tu tapes « Trier les papiers », puis tu changes d'avis. Sous le champ : « J'enregistre le nouveau nom » et « Je garde ce nom ». Fait du code : « Je garde ce nom » ferme le champ, l'étape s'appelle toujours « Trier », et ce que tu as tapé est effacé. « Ce nom » peut pourtant se lire comme celui que tu viens de taper, affiché juste au-dessus.

- « Je garde ce nom » : il ressemble à « Je la garde », déjà sur cet écran. Compris à l'envers, il te fait retaper le nom.
- « Je garde l'ancien nom » : il ne se lit que d'une façon, et il est un peu plus long.

Je propose « Je garde l'ancien nom ».

Défaut : « Je garde ce nom ».

## 42

Une séance de quelques secondes compte-t-elle ?

Cas concret : tu lances le chrono trois fois sur « Ranger le bureau », vingt secondes à chaque fois.

- Garder le temps exact, et n'arrondir qu'à l'affichage : les trois séances font une minute en tout. Chacune, prise seule, s'affiche « 0 min ».
- Arrondir à la minute à chaque arrêt : le total est toujours la somme de ce que tu as vu, mais ces trois séances comptent pour zéro, et le temps perdu ne se retrouve pas.

À savoir : un temps long s'affiche aussi en minutes, 25 heures donnent « 1500 min. » Aucune règle ne fixe un format en heures.

Défaut : le temps exact, arrondi à l'affichage à la minute la plus proche.

## 43

Quelle est la plus longue durée prévue pour une tâche ?

Cas concret : tu veux prévoir 20 minutes pour « Appeler le dentiste », et tu tapes « 2000 ».

- Un jour (1 440 minutes) : « 2000 » reste dans le champ, rien n'est enregistré : le bouton est inactif, et un texte dit « De 1 à 1440 minutes, avec des chiffres seulement. » Une tâche de plusieurs jours n'a pas de durée prévue, ou se découpe.
- Une limite plus basse, par exemple 8 heures : plus de fautes de frappe sont arrêtées, mais une longue journée de déménagement ne rentre plus.
- Aucune limite : tout passe, et la faute de frappe fausserait plus tard la comparaison entre durée prévue et durée réelle.

À savoir : la durée se compte en minutes entières. Zéro est refusé : ne rien prévoir, c'est effacer la durée, avec « J'efface la durée prévue ».

Défaut : un jour.

## 44

Le jour où Aujourd'hui permettra de cocher une tâche dont le chrono tourne, où proposer « Ne pas le compter » ?

Cela n'arrive pas encore. Fait du code : Aujourd'hui n'ouvre que la première tâche, elle n'a pas de case, et l'ordre ne change pas. Lancer son chrono, c'est donc le lancer sur la seule tâche qui ne se coche pas là. Tant qu'il y tourne, aucune autre tâche ne s'ouvre pour y lancer le sien. Seule exception trouvée : une base qui tarde pendant « Je la remets ».

Cas concret, ce jour-là : le chrono tourne sur « Ranger le bureau » depuis hier, par oubli. Tu coches « Ranger le bureau » dans Aujourd'hui, et le temps d'hier compte.

- Dans le détail des tâches seulement, comme maintenant : Aujourd'hui reste court, mais il faut toucher « Je la remets » puis ouvrir la tâche pour voir ce temps et l'enlever.
- Aussi dans Aujourd'hui, à côté de « Tu as coché : » : tu vois ce temps tout de suite, et l'écran porte un texte et un bouton de plus.

Je propose la seconde, avec le changement qui rendra ce cas possible.

Défaut : dans le détail seulement.

## 45

Où placer le chrono dans le détail d'une tâche ?

Cas concret : « Ranger le bureau » a douze étapes. Tu lances le chrono, puis tu coches les étapes une à une.

- Sous les étapes : aucune case ne bouge sous ton doigt quand un texte du chrono arrive (question 39). Avec douze étapes, il faut descendre pour le lancer, l'arrêter ou lire les minutes.
- En haut, sous « Je la laisse de côté » : il se voit tout de suite. Quand il démarre, s'arrête ou tarde, les cases peuvent bouger et ne répondent pas pendant une demi-seconde.

L'anneau de B4 se place au même endroit, avec le chrono. Une autre option : un écran à part pour l'anneau, comme dans l'esquisse. Tu le verrais en entier, mais il faut un écran de plus, et l'app fermée puis rouverte reviendrait à la tâche, pas à lui.

Défaut : sous les étapes.

## 46

Peut-on changer la durée prévue d'une tâche faite ou laissée de côté ?

Cas concret : tu avais prévu 20 minutes pour « Ranger le bureau », tu en as passé 45, et tu touches « C'est fait ». Tant que tu restes sur son écran, « Durée prévue : 20 min. » y est toujours, et le bouton pour la changer aussi. Fait du code : rien en base ne l'empêche, et le nom se change déjà dans cet état.

- Oui, comme le nom : une faute de frappe se corrige à tout moment. Mais tu peux écrire 45 après coup, et l'app, qui apprendra plus tard tes durées habituelles, apprendrait alors d'une prévision refaite.
- Non, tant que la tâche n'est pas reprise : la prévision reste celle d'avant. Corriger une faute demande de toucher « Je la reprends », puis « C'est fait », et la date où tu l'as faite change.

Défaut : oui, comme le nom.

## 47

L'accueil du premier lancement pose-t-il une question ou trois ?

Cas concret : tu ouvres Cortex pour la première fois. Le ticket et le planning disent « 3 questions », mais aucun document n'en écrit trois. L'esquisse 0 en montre une seule, « Qu'est-ce qui te coûte le plus ? », avec quatre cases, et dit « 3 questions max ».

- Une question à quatre cases : un seul écran, deux boutons, « Continuer » et « Je passe cette question ».
- Trois questions, une par écran : tu en dis plus avant d'entrer, chacune se passe. Il faut que tu donnes les deux autres.

À savoir : passer n'enregistre pas les cases déjà cochées, et rien n'oblige à en cocher une.

Défaut : une question à quatre cases.

## 48

Que doit changer chaque réponse de l'accueil ?

Cas concret : tu coches « Sentir le temps passer », tu touches « Continuer », et Aujourd'hui s'ouvre, pareil que si tu avais passé. Le ticket veut que les réponses pré-règlent Aujourd'hui et les rappels. Fait du code : aucun écran ne se règle et aucun rappel n'existe. Ta réponse est gardée sur le téléphone, rien ne la lit, et l'accueil ne promet rien.

- Dire ce que chaque case change. Par exemple, « Gérer trop de choses à la fois » : une seule tâche visible au lieu de trois. « Commencer une tâche » : la première étape affichée dès Aujourd'hui. « Sentir le temps passer » : le chrono proposé en premier. « Retrouver mes affaires » : rien avant la mémoire des objets, prévue plus tard.
- Garder les réponses sans effet pour l'instant : elles serviront le jour où un réglage existera, mais on te pose une question qui ne change rien.
- Ne montrer l'accueil que ce jour-là : l'app s'ouvre directement, et personne ne répond pour rien.

À savoir : l'esquisse dit « Tout est modifiable plus tard ». Aucun écran ne permet de revoir ses réponses : ce texte n'est pas repris, et Réglages (B6) pourrait le permettre.

Défaut : réponses gardées, sans effet, tant que tu n'as pas décidé.

## 49

Les textes de l'accueil te conviennent-ils ? Ils suivent `docs/copy-tone.md`, tu es seul à pouvoir valider le ton.

Cas concret, de haut en bas, au premier lancement :

- le titre : « Qu'est-ce qui te coûte le plus ? » (esquisse) ;
- dessous : « Tu peux cocher ce qui te parle, ou passer. » ;
- les cases : « Commencer une tâche », « Sentir le temps passer », « Retrouver mes affaires », « Gérer trop de choses à la fois » ;
- les boutons : « Continuer », « Je passe cette question ».

Lus à voix haute, ce sont les mêmes, sans texte de plus. L'esquisse disait « démarre mal », « perds le fil du temps », « oublie les objets », « tout déborde » : des défauts de la personne, dont un mot que le ton écarte. Les cases nomment des situations. « Retrouver mes affaires » ne couvre pas « partir sans ses clés ». « Skip, je découvre tout seul » devient « Je passe cette question ». Si l'enregistrement est refusé, aucun texte ne le dit : l'app s'ouvre, et la question revient une autre fois.

À savoir : `AGENTS.md` (8) interdit de promettre un diagnostic ou un soin. Demander ce qui coûte s'en approche : aucun texte ne parle de santé, ni ne conclut quoi que ce soit de tes réponses.

Les options : les garder, en changer un, ou retirer la question si elle te semble trop proche de cette limite. Ils sont dans `app/src/screens/Accueil.tsx`.

Défaut : ces textes.

## 50

Qui voit l'accueil, et quand peut-il revenir ?

Cas concret : tu as essayé Cortex avant l'accueil, tu as des notes dans l'Inbox, et tu installes la version suivante. Fait établi : aucun APK n'a été distribué (questions 4 et 7), donc seule une base de développement est dans ce cas aujourd'hui.

- Tous ceux qui ne l'ont pas encore quitté, même avec des notes : la règle est simple, un appui suffit, et l'onglet où tu étais s'ouvre ensuite.
- Seulement une app vide : tu n'es pas interrompu, mais tu ne vois jamais la question.

À savoir : il revient au lancement suivant si tu fermes l'app avant de toucher un bouton, cases vides, ou si le téléphone n'a pas pu enregistrer que tu l'as quitté. Si l'app met plus d'une seconde à lire ses réglages, elle s'ouvre sans lui, et il vient la fois d'après.

Défaut : tous ceux qui ne l'ont pas encore quitté.

## 51

Le contrôle lancé sur l'ordinateur avant un commit tombe parfois rouge sans qu'un test soit faux. Que fait-on ?

Cas concret : avant d'enregistrer un changement, l'agent lance tous les tests sur le Mac. Sur cinq lancements du même code, trois ont été rouges et deux verts. Le contrôle de GitHub, sur le même code, est vert.

Faits mesurés le 2027-01-02 sur `1da701c`, machine à 10 cœurs : deux rouges viennent de tests qui ont dépassé 5 secondes (2 puis 3 tests), un rouge d'un processus de test mort en SIGSEGV, cause non établie. Les fichiers relancés seuls sont verts. La charge de la machine allait de 11 à 25 au départ des lancements. Le détail est dans `PLAN.md`, « Contrôle local instable ».

- Laisser tel quel et se fier au contrôle de GitHub : rien à faire, l'app est la même ; un vrai défaut peut passer un moment pour un caprice de la machine.
- Allonger le délai des tests d'écran : moins de faux rouges par lenteur ; un test vraiment bloqué met plus longtemps à le dire. Le SIGSEGV n'est pas concerné.
- Réduire le nombre de tests lancés en même temps : machine moins chargée, contrôle plus long ; effet sur les rouges à mesurer.
- Chercher la cause du SIGSEGV : peut supprimer ce rouge-là, pour un temps de recherche inconnu, pendant lequel les écrans n'avancent pas.

Pour toi, dans l'app, aucune de ces options ne change ce que tu vois.

Défaut : rien ne change dans les réglages, le contrôle de GitHub fait foi, un test rouge en local se relance seul.

## 52

La phrase d'aide pour changer les étapes doit-elle proposer plutôt qu'ordonner ?

Cas concret : tu ouvres « Ranger le bureau » et tu touches « Changer les étapes ». L'app affiche « Touche une étape pour la changer. » Fait du code : la phrase est à l'impératif (`app/src/screens/TaskDetail.tsx`, ligne 40). `docs/copy-tone.md` (règle 2) dit « Jamais d'injonction » : on propose, on ne donne pas d'ordre.

- La garder : elle est courte et dit quoi faire ; elle peut se lire comme un ordre.
- « Tu peux toucher une étape pour la changer. » : elle propose, elle est un peu plus longue, le reste ne change pas.

Défaut : la phrase actuelle reste jusqu'à ta réponse.

## 54

Que fait-on des restes laissés par le travail, sur le Mac et sur GitHub ?

Cas concret : la place prise sur ton Mac et la liste des branches du dépôt grossissent à chaque ticket. Relevé le 2027-01-02 : des dossiers de vérification sous `/tmp` (15 Go pour `verif26` à `verif36` et leurs voisins, d'autres plus anciens), 40 branches distantes hors `main` avant la PR 42, 41 avec elle (39 fusionnées avant elle, une jamais fusionnée : `feat/A5-apk-signe`, la PR 14 remplacée par la 15), et 18 caches Actions, environ 5,0 Go. Le détail est dans `PLAN.md`, « Résidus hors dépôt ».

- Tout garder : rien à faire, la place reste prise ; tout reste consultable.
- Supprimer les dossiers `/tmp` : le Mac récupère la place ; les journaux et essais des vérifications sont perdus.
- Supprimer aussi les branches fusionnées : la liste du dépôt redevient courte ; leur contenu reste dans `main`. La branche jamais fusionnée est gardée.

L'app ne change dans aucun cas.

Défaut : rien n'est supprimé.

## 55

Les descriptions de PR doivent-elles porter la ligne « Generated with Claude Code » ?

Cas concret : un visiteur du dépôt public ouvre une PR et lit cette ligne au bas de sa description. Relevé le 2027-01-02 : les PR 1 à 21 et 23 à 36 la portent, pas les PR 22 et 37 à 42. Les commits, eux, ne portent aucune attribution.

- La garder : le visiteur voit qu'un outil d'IA a servi à préparer la PR.
- La retirer des prochaines : les nouvelles descriptions ne la portent plus, les anciennes la gardent.
- La retirer aussi des PR déjà fusionnées : le visiteur ne la lit plus au bas des descriptions, au prix de 35 descriptions publiées à modifier. GitHub peut garder l'historique des modifications.

L'app ne change dans aucun cas.

À connaître : sur un autre de tes projets, professionnel, tu as répondu « Oui » le 2026-11-12 quand une session a proposé de retirer cette ligne. La session n'applique pas cette réponse à Cortex.

Défaut : rien ne change et aucune description déjà publiée n'est modifiée. Une prochaine PR peut donc encore porter la ligne.

## 56

Que montre l'anneau sans durée prévue, et une fois la durée atteinte ?

Cas concret : tu as prévu 25 minutes pour « Ranger le bureau », tu en es à 31. Ou tu lances le chrono sans avoir rien prévu.

Sans durée prévue :

- Pas d'anneau : le chrono reste celui d'aujourd'hui, et « Ajouter une durée prévue » est juste dessous.
- Demander une durée avant de lancer : tu as toujours un anneau, au prix d'une question à chaque nouvelle tâche.
- 25 minutes d'office : un anneau sans rien saisir, mais il compte une durée que tu n'as pas choisie. Aucun document ne prévoit de durée toute prête.

Durée atteinte :

- « 31 min passées. La durée prévue est atteinte. », anneau vide : tu vois le temps réel, sans compter le surplus.
- « 0 min » figé : l'écran reste calme, tu ne sais plus depuis combien de temps tu y es.
- « + 6 min » : le surplus est visible, et peut se lire comme un retard.

Défaut : pas d'anneau sans durée ; une fois la durée atteinte, le temps passé, sans compter le surplus.

## 57

Que font « Je fais une pause » et le second « C'est fait » ?

Cas concret : on sonne à la porte, tu en es à 12 minutes sur « Ranger le bureau ». Tu touches « Je fais une pause » (`stopTimer` : le temps est gardé dans la tâche).

Pendant la pause :

- L'anneau s'en va, « Temps passé : 12 min. » reste. Relancer le chrono le reprend à 12 minutes. Même chose si le téléphone a fermé l'app entre-temps.
- L'anneau reste à l'écran, gelé : tu vois où tu en es, mais il disparaît si le téléphone ferme l'app.
- Une vraie pause gardée en base : l'anneau gelé survit à la fermeture, avec un changement de base de plus.

Pour finir :

- Deux boutons « C'est fait », celui du haut et un sous l'anneau : celui du haut sort de l'écran dès quelques étapes. Les deux font la même chose.
- Un seul, en haut : rien en double, mais il faut remonter.

Le nom du bouton d'arrêt, au-dessus de l'anneau :

- « Je fais une pause » avec l'anneau, « J'arrête le chrono » sans lui (aucune durée prévue, durée hors de 1 à 1440 minutes en base, heure du téléphone reculée ou heure de départ illisible) : chaque nom va avec ce que tu vois, mais le même geste en a deux.
- « Je fais une pause » partout : un seul nom, même sans anneau à reprendre.

À noter : après « Je fais une pause », six textes parlent d'arrêt, pas de pause. Ils sont vrais, et gardés :

- pendant la pause : « Le chrono est arrêté. » ;
- pause refusée : « Le chrono n'a pas pu s'arrêter. Il tourne toujours. » ;
- chrono relancé, avec l'anneau : « Arrêt précédent. Temps gardé : 12 min. » ;
- après « Ne pas le compter » : « Le temps de cet arrêt ne compte plus. », ou, si c'est refusé, « Le temps de cet arrêt n'a pas pu s'enlever. Il compte toujours. » ;
- chrono lancé ensuite sur une autre tâche, et sur son écran : « Le chrono de « Ranger » est arrêté. Temps gardé : 12 min. »

Ma proposition, si cela te gêne, vraie dans tous les cas : « Le chrono ne tourne pas. », « Ce n'est pas enregistré. Le chrono tourne toujours. », « Séance précédente. Temps gardé : 12 min. », « Le temps de cette séance ne compte plus. », « Le temps de cette séance n'a pas pu s'enlever. Il compte toujours. », « Séance précédente sur « Ranger ». Temps gardé : 12 min. » Pas « C'est en pause. » : « Le chrono est arrêté. » s'affiche aussi avant tout lancement et après un redémarrage de l'app. Le dire seulement après une pause demanderait au code de distinguer ces cas.

Défaut : l'anneau s'en va et reprend à 12 minutes ; deux boutons « C'est fait » ; « Je fais une pause » seulement avec l'anneau.

## 58

Quelle teinte près de la fin ?

Cas concret : il reste 5 minutes sur 25, l'arc gris change de teinte.

- Encre, presque noir : la différence se voit même sans percevoir les couleurs (3,04:1 contre le gris). Couleur déjà dans l'app.
- Sarcelle : une vraie couleur, plus douce, mais peu distincte du gris (1,57:1).
- Une autre couleur de ton choix : elle devra rester lisible, et sans rien qui tire vers le rouge.

Dans tous les cas, la longueur de l'arc et le nombre disent la même chose.

Défaut : encre (`#1f2937`).

## 59

Ces textes te conviennent-ils, et des minutes plutôt que « 14:12 » ?

Cas concret : « Ranger le bureau », 25 minutes prévues, tu lances le chrono et tu le regardes de temps en temps.

- au centre de l'anneau : « 13 min » et « restantes » (ou « restante »), puis « 31 min » et « passées » (ou « passée ») ; à partir de 100, le nombre seul, sinon il serait coupé en gros caractères (10) ;
- sous l'anneau : « Il reste 13 min sur 25. », puis « 31 min passées. La durée prévue est atteinte. » La phrase garde sa place jusqu'à 99 999 min passées (69 jours) : au-delà, ce qui est dessous peut bouger. Un changement du nombre, de la teinte ou de la phrase peut se voir jusqu'à une seconde après ;
- à voix haute seulement : « Tu approches de la durée prévue. » puis « La durée prévue est atteinte. », une fois chacune par séance, en plus de « Le chrono tourne. » au lancement. Ce qui était déjà passé quand tu ouvres la tâche ne se dit pas ; si tu allonges la durée après coup, rien ne se redit, sauf si l'app a été arrêtée entre-temps. Si les deux seuils sont franchis pendant que l'app est en arrière-plan, seule la fin se dit, au retour ;
- les boutons : « Je fais une pause » et « C'est fait ». Le second « C'est fait », sous l'anneau, est lu « C'est fait : Ranger le bureau », pour le distinguer de celui du haut, comme « À faire maintenant » dans l'Inbox ;
- si « C'est fait » ou « Je la laisse de côté » tarde ou est refusé, le texte du haut (38) est répété sous le second « C'est fait », tant que l'anneau est là, sans être annoncé deux fois.

Les minutes changent rarement : rien ne défile, comme le chrono d'aujourd'hui. « 14:12 », comme dans l'esquisse, montre que le temps passe, mais chaque seconde défile sous tes yeux.

Défaut : ces textes, en minutes.

## 60

Le téléphone fait-il quelque chose pendant que l'anneau tourne ?

Cas concret : tu poses le téléphone à côté de toi, l'écran s'éteint.

- Rien : l'écran s'éteint comme d'habitude. Quand tu le rallumes, l'anneau est juste. Rien ne te prévient à la fin.
- Écran allumé tant que l'anneau tourne : tu le vois d'un coup d'œil, la batterie se vide plus vite. Un paquet de plus à déclarer (`expo-keep-awake`, MIT).
- Vibration à la fin : tu es prévenu si l'app est encore à l'écran, au prix d'une permission sur Android, aujourd'hui bloquée.
- Une notification : demandée par le ticket, garée, car il faut une permission et un paquet de plus.

Défaut : rien.

## 61

La copie de tes données doit-elle avoir un mot de passe ?

Cas concret : tu copies tes données, puis tu prêtes ton téléphone. La personne ouvre le fichier et lit tout.

- (a) Un fichier lisible, avec un avertissement à l'écran : rien à retenir, lisible partout, même sans Cortex, aucune dépendance de plus. Qui a le fichier lit tout. C'est un écart à `docs/architecture.md`, qui demande de chiffrer le fichier d'export.
- (b) Un mot de passe que tu choisis : deux champs à remplir. Mot de passe perdu : la copie est illisible, sans recours. Trois paquets à ajouter, licences à vérifier, environ 200 lignes. La durée du chiffrement ne se mesure pas sans téléphone.
- (c) Pas de bouton d'export pour l'instant : aucun fichier ne traîne, et un téléphone perdu, c'est tout perdu. Le protocole du panel demande pourtant un export (`docs/research-protocol.md`).

À savoir : sans écran d'import, un fichier chiffré ne serait lisible par personne, pas même par toi.

Défaut : (a), à trancher avant le premier APK distribué, avec les entrées 4 et 7.

## 62

Où va la copie de tes données ?

Cas concret : tu touches « Je copie mes données ».

- Un dossier que tu choisis : Android demande alors l'accès à tout ce dossier, et cet accès dure. Rien ne s'ajoute aux permissions de l'app. Lu dans le code d'`expo-file-system` 58.0.18, pas essayé : l'accès est pris pour durer, et les permissions que le paquet déclare sont bloquées dans `app/app.json`.
- La feuille de partage : plus rapide, mais elle mène d'abord aux messageries et au cloud. Un paquet de plus.

Si un autre programme synchronise le dossier choisi, c'est lui qui envoie la copie, pas Cortex.

Défaut : le dossier choisi. Si tu juges que cet accès durable est une permission au sens d'`AGENTS.md` (8), seule la dernière PR de B6 (le bouton) se gare.

## 63

Quand Cortex saura-t-il relire une copie ?

Cas concret : tu changes de téléphone avec ta copie : Cortex ne sait pas la relire. Fait du code : aucun écran d'import n'existe, et B6 n'en prévoit pas.

- L'import en Phase 6, comme le dit la planification : B6 reste petit. Jusque-là, la copie garde tes données, mais ne les remet pas dans l'app.
- L'import avant le premier APK distribué : tu retrouves tes données en changeant de téléphone. Un ticket de plus avant de distribuer. C'est la préférence de la session.

Défaut : Phase 6, et l'écran le dit : « Cortex ne sait pas encore le relire. »

## 64

Ces textes de Réglages et de la copie te conviennent-ils ? Ils suivent `docs/copy-tone.md`, tu es seul à pouvoir valider le ton. Ils sont proposés, pas encore codés.

Cas concret : tu ouvres Réglages et tu copies tes données. Selon le moment :

- dans la carte « Données » : « Tout est sur ce téléphone. Cortex n'envoie rien. » ;
- pour la copie : « Tu peux copier dans un fichier tout ce que Cortex garde. », « Ce fichier n'a pas de mot de passe : qui l'ouvre peut tout lire. », « Cortex ne sait pas encore le relire. », « Ton téléphone te demandera l'accès au dossier choisi. » ;
- le bouton : « Je copie mes données » ;
- après : « La copie est dans le dossier que tu as choisi. » ;
- si elle échoue : « La copie n'a pas pu se faire. Rien n'a changé dans Cortex. » ;
- si elle dure : « La copie prend son temps. »

Si un fichier incomplet ne peut pas être retiré du dossier, il faudra un texte de plus, écrit avec le bouton.

Les options : les garder, ou en changer un.

Défaut : ces textes.
