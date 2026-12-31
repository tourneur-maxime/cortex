# Cortex — plan

## But

Phase 0 « Fondations » de `docs/planification.md`, tickets A1 à A5 de `docs/backlog.md`.

## Ordre de travail

1. A1 : monorepo Expo + TypeScript strict + CI lint
2. A2 : schéma SQLite, en deux PR pour tenir la limite de 400 lignes (`AGENTS.md`, 3.2)
   - A2a : base, migrations, tests, `npm test` en CI
   - A2b : requêtes, stores `useTasks` et `useSettings`, tests CRUD
3. A3 : design tokens + composants, en trois PR
   - A3a : tokens, Carte, Pilule, Case, BoutonDoux, écran de démo
   - A3b : Jauge, ajoutée à la démo, sans dépendance
   - A3c : Anneau (`react-native-svg`), ajouté à la démo
4. A4 : navigation, en deux PR pour tenir la limite de 400 lignes
   - A4a : onglets, détail d'une tâche, retour, zones sûres, démo sortie du bundle
   - A4b : la navigation reprend au redémarrage là où elle était
5. A5 : build APK sur tag

Un ticket = une branche = une PR. L'agent peut fusionner sa propre PR quand la CI est verte et que la vérification indépendante ne laisse aucun défaut bloquant. Le mainteneur garde la main sur `LICENSE`, `CODE_OF_CONDUCT.md` et `AGENTS.md`.

Cette règle est celle d'`AGENTS.md` (6.4), depuis la PR 7, fusionnée par le propriétaire le 2026-12-31. Ses mots le même jour : « à partir de maintenant tu peux merger toi meme », « Oui, modifie §6.4 », puis « Merge toi meme les PRs sur ce repo ». Les PR 8 et 9, fusionnées par l'agent juste avant la PR 7, l'ont été sur sa parole. `docs/planification.md` n'est pas aligné (lignes 43, 50 et 154) : `QUESTIONS.md` 13.

## État

**Où on en est, le 2026-12-31** : PR 1 à 13 fusionnées, `main` à `36d4f4e`, 291 tests. A1 à A4 sont fusionnés (A4 : PR 12 et 13). A5 est la PR 14, pas encore fusionnée : c'est le dernier ticket de la Phase 0. Les tags d'essai `v0.0.0-test.1` et `.2` ont donné chacun un APK en clé de debug ; le prochain est `.3`.

**A5 : ce qui reste au propriétaire.** Personne d'autre ne peut le faire. Le mode d'emploi est dans `docs/release.md`.

1. Installer l'APK d'essai ([run de `v0.0.0-test.2`](https://github.com/tourneur-maxime/cortex/actions/runs/53000203755)) sur son téléphone : c'est le critère « installable ». Personne n'a encore vu l'app tourner.
2. Créer la clé de signature, la sauvegarder hors du dépôt, déposer les quatre secrets.
3. Pousser un tag d'essai neuf, pour prouver la clé. Le chemin « vraie clé » n'a jamais tourné : les secrets n'existent pas encore.
4. Avant le premier APK **distribué** : trancher `QUESTIONS.md` 4 et 7. La migration 001 ne se corrige plus ensuite.

Reste aussi à l'agent, avant le premier APK distribué : les paquets signalés par `npm audit` (`QUESTIONS.md` 12), que la PR 14 ne traite pas.

**A3 est fusionné, pas « fait »** au sens d'`AGENTS.md` (7) : aucun essai sur un appareil réel. La revue de complétion d'A3 a rendu MINEUR. Ses défauts sont traités par la PR 11, fusionnée.

Les deux résidus rattachés à A4 sont soldés par la PR 12 : les écrans et la barre d'onglets évitent l'encoche et la barre système (prouvé par les tests, pas vu sur un téléphone), et la démo n'est plus dans l'export Android de production (vérifié par recherche de ses textes, et le lint refuse de l'y remettre par un import).

Ce qui reste, par ticket :

- A5 (premier APK) : essai sur un téléphone, écoute avec TalkBack et VoiceOver, et les modules natifs qu'aucun build n'a encore exercés : `react-native-svg`, `react-native-screens`, `react-native-safe-area-context`. Le retour matériel, le geste de retour et la barre d'onglets en très gros caractères sont à essayer là : les tests n'en vérifient que les réglages.
- A5 : mesurer sur un téléphone le temps de lecture au démarrage. L'app attend une seconde au plus avant de s'ouvrir sur Aujourd'hui (`LOAD_LIMIT_MS`, `app/src/navigation/position.ts`), et cette seconde couvre aussi l'ouverture de la base et ses migrations.
- B1, B2, B3, B6 : remplacer le contenu provisoire des quatre écrans. B3 garde l'écran neutre et le retour quand la tâche n'existe plus.
- B4 : animation de l'anneau, teinte à 80 %, bouts ronds qui se touchent au-delà d'environ 96 %, largeur du texte central pour un titre long.
- B6 : contrôle réseau complet. Le test no-network devra tenir compte du code de téléchargement que `react-native-svg` embarque dans l'app (`fetchText`, `SvgUri`, `SvgFromUri`, `Image`) et des SVG fournis en texte (`SvgXml`), qui peuvent citer une image distante. Cortex n'appelle rien de cela et le lint en interdit l'import (`QUESTIONS.md` 11).
- B6 : le test no-network n'existe pas encore. `AGENTS.md` (ligne 32) et `CONTRIBUTING.md` (ligne 27) en parlent au présent, comme leurs listes de « fait » et `docs/architecture.md` (ligne 169). Laissés tels quels : ils deviendront exacts avec B6.
- D1 (README) : le `README.md` décrit au présent des choses pas encore livrées, l'IA sur l'appareil (C3, C4) et l'installation par APK signé (A5) ou F-Droid (D3). Phrases antérieures à la PR 11, non modifiées.

Limites connues de la garde de style du lint (critère « aucun style ad hoc » d'A3). Elle laisse passer au moins ceci, que la revue de PR doit voir :

- une couleur en `#` ou par son nom dans `boxShadow` ;
- une valeur négative ou calculée, un pourcentage, une clé entre guillemets ;
- `start`, `end`, `letterSpacing`, `elevation`, `zIndex`, `transform`, et `opacity` posé en attribut SVG.

### Journal

- 2026-12-30 : socle documentaire posé (commit initial, seul commit hors PR).
- 2026-12-30 : document d'architecture fourni par le propriétaire, posé dans `docs/architecture.md` ; A2 suit son schéma (section 4).
- 2026-12-30 : A1 (PR 1) et liens du dépôt (PR 2) fusionnés, `main` à `d5e29d0`.
- 2026-12-31 : PR 1 à 6 fusionnées, `main` à `4914c22` (la PR 6 a rattrapé A2b). Aucun écran ne lit encore les stores.
- 2026-12-31 : A3a fusionné (PR 8), `main` à `495d0d5`. Pas encore vu sur un téléphone. Deux questions avec défaut appliqué (`QUESTIONS.md` 1 et 9).
- 2026-12-31 : A3b (Jauge) fusionné (PR 9), `main` à `a52c4bd`, 158 tests. Pas encore vu sur un téléphone.
- 2026-12-31 : A3c (Anneau) fusionné (PR 10), `main` à `d9e7609`, 205 tests. L'anneau est fixe. Pas encore vu sur un téléphone. Deux questions avec défaut appliqué (`QUESTIONS.md` 10 et 11).
- 2026-12-31 : à la question « J'installe `react-native-svg` malgré la dépendance `mdn-data` en CC0-1.0 ? », le propriétaire répond « Oui, installe-le ». CC0-1.0 n'est pas dans la liste d'`AGENTS.md` (3.5). Constaté sur npm : `react-native-svg` 15.16.0 (MIT, version prévue par Expo 58) dépend de `css-tree` 1.1.3 (MIT), qui dépend de `mdn-data` 2.0.14 (CC0-1.0). Installé dans A3c, noté dans `docs/licences-dependances.md`.
- 2026-12-31 : PR 3 fusionnée (documents d'origine : dossier de lancement et concept). En cas de contradiction, `docs/architecture.md` et `docs/planification.md` font foi.
- 2026-12-31 : PR 11 fusionnée, `main` à `4959876`. Le propriétaire demande d'enchaîner les tickets de la Phase 0 : A4 commence (`QUESTIONS.md` 14 et 15).
- 2026-12-31 : A4 fusionné (PR 12 et 13), `main` à `36d4f4e`, 291 tests.
- 2026-12-31 : identifiant Android définitif. Mots du propriétaire : « A5 utilisera io.github.tourneurmaxime.cortex comme identifiant définitif ». Posé dans `app/app.json`. En changer après une distribution donnerait une autre app, sans les données de la première.
- La base n'a pas encore tourné sur un téléphone : seul le moteur SQLite de Node a exécuté le SQL. Essai prévu avec le premier APK (A5), ou avant par le propriétaire.
- Sauvegarde Android vers Google Drive coupée (`allowBackup: false`). Sauvegarde iCloud : à traiter au premier build iOS (`QUESTIONS.md` 8).
- L'installation part de la racine, contrairement au README (voir `QUESTIONS.md` 3).
- 2026-12-30 : dépôt GitHub fourni par le propriétaire (« Voici le repo: https://github.com/tourneur-maxime/cortex ») ; la question 2 est close.

## Environnement

- Node v24.14.1, npm 11.11.0.
- Pas de JDK, pas de SDK Android, pas de Xcode, Mac sans droits admin.
- Aucun build natif local : le build APK passe par GitHub Actions, sur tag (`docs/release.md`).

## Écarts entre documents

À trancher plus tard (voir `QUESTIONS.md` quand ils bloquent).

- Levé (onglets) : A4 et `docs/architecture.md` (section 3) prévoient Aujourd'hui / Inbox / Réglages, puis Énergie et Jardin en V1.5+ ; les esquisses montrent l'état V1.5+.
- A4 et A5 sont en P0 dans le backlog mais absents de la Phase 0 du planning, qui place les onglets en Phase 1 (`QUESTIONS.md` 14).
- Architecture 4.8 demande un fichier `.sql` par migration. A2a utilise un fichier `.ts` qui ne contient que le SQL (`001_initial_schema.ts`) : Metro n'embarque pas les `.sql` sans transformateur ajouté.
- Architecture 3 cite `db/schema.sql`. Il n'existe pas : la migration 001 est le schéma, une copie pourrait en diverger.
- Architecture 2 prévoit NativeWind v4. Le code utilise `StyleSheet` et les tokens, et le `README.md` le dit (`QUESTIONS.md` 1).
