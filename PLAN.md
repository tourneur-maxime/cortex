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
4. A4 : navigation
5. A5 : build APK sur tag

Un ticket = une branche = une PR. L'agent peut fusionner sa propre PR quand la CI est verte et que la vérification indépendante ne laisse aucun défaut bloquant. Le mainteneur garde la main sur `LICENSE`, `CODE_OF_CONDUCT.md` et `AGENTS.md`.

Origine de cette règle : le 2026-12-31, le propriétaire a autorisé l'agent à fusionner (« à partir de maintenant tu peux merger toi meme », puis « Oui, modifie §6.4 »). Les PR 8 et suivantes sont fusionnées par l'agent sur cette parole. `AGENTS.md` (6.4) dit la même chose depuis la PR 7, fusionnée le 2026-12-31 (`main` à `dea9811`). `docs/planification.md` n'est pas encore aligné (ligne 43 : « jamais de merge sans toi » ; ligne 50 : « aucun merge sans ta revue »).

## État

- 2026-12-30 : socle documentaire posé (commit initial, seul commit hors PR).
- 2026-12-30 : document d'architecture fourni par le propriétaire, posé dans `docs/architecture.md` ; A2 suit son schéma (section 4).
- 2026-12-30 : A1 (PR 1) et liens du dépôt (PR 2) fusionnés, `main` à `d5e29d0`.
- 2026-12-31 : PR 1 à 6 fusionnées, `main` à `4914c22` (la PR 6 a rattrapé A2b). Aucun écran ne lit encore les stores.
- 2026-12-31 : A3a fusionné (PR 8), `main` à `495d0d5`. Pas encore vu sur un téléphone. Deux questions avec défaut appliqué (`QUESTIONS.md` 1 et 9).
- 2026-12-31 : A3b (Jauge) fusionné (PR 9), `main` à `a52c4bd`, 158 tests. Pas encore vu sur un téléphone.
- 2026-12-31 : A3c (Anneau) en PR 10, branche `feat/A3c-anneau`. Sa fusion termine le ticket A3. L'anneau est fixe : l'animation et la teinte à 80 % restent à B4. `react-native-svg` est un module natif : aucun build ni téléphone ne l'a encore exercé. Deux questions avec défaut appliqué (`QUESTIONS.md` 10 et 11).
- 2026-12-31 : à la question « J'installe `react-native-svg` malgré la dépendance `mdn-data` en CC0-1.0 ? », le propriétaire répond « Oui, installe-le ». CC0-1.0 n'est pas dans la liste d'`AGENTS.md` (3.5). Constaté sur npm : `react-native-svg` 15.16.0 (MIT, version prévue par Expo 58) dépend de `css-tree` 1.1.3 (MIT), qui dépend de `mdn-data` 2.0.14 (CC0-1.0). Installé dans A3c, noté dans `docs/licences-dependances.md`.
- Reste de la Phase 0, une fois A3c fusionné : A4, A5.
- A4 : gérer les zones sûres (encoche, barre système) quand la navigation installera `react-native-safe-area-context`.
- A4 : sortir du bundle de production le code de la démo, embarqué sans être affiché.
- B6 : le test no-network devra tenir compte du code de téléchargement que `react-native-svg` embarque dans l'app (`fetchText`, `SvgUri`, `SvgFromUri`, `Image`). Cortex ne l'appelle pas et le lint en interdit l'import (`QUESTIONS.md` 11).
- 2026-12-31 : PR 3 fusionnée (documents d'origine : dossier de lancement et concept). En cas de contradiction, `docs/architecture.md` et `docs/planification.md` font foi.
- La base n'a pas encore tourné sur un téléphone : seul le moteur SQLite de Node a exécuté le SQL. Essai prévu avec le premier APK (A5), ou avant par le propriétaire.
- Sauvegarde Android vers Google Drive coupée (`allowBackup: false`). Sauvegarde iCloud : à traiter au premier build iOS (`QUESTIONS.md` 8).
- L'installation part de la racine, contrairement au README (voir `QUESTIONS.md` 3).
- 2026-12-30 : dépôt GitHub fourni par le propriétaire (« Voici le repo: https://github.com/tourneur-maxime/cortex ») ; la question 2 est close.

## Environnement

- Node v24.14.1, npm 11.11.0.
- Pas de JDK, pas de SDK Android, pas de Xcode, Mac sans droits admin.
- Aucun build natif local : le build APK passera par GitHub Actions (A5).

## Écarts entre documents

À trancher plus tard (voir `QUESTIONS.md` quand ils bloquent).

- Levé (onglets) : A4 et `docs/architecture.md` (section 3) prévoient Aujourd'hui / Inbox / Réglages, puis Énergie et Jardin en V1.5+ ; les esquisses montrent l'état V1.5+.
- A4 et A5 sont en P0 dans le backlog mais absents de la Phase 0 du planning.
- Architecture 4.8 demande un fichier `.sql` par migration. A2a utilise un fichier `.ts` qui ne contient que le SQL (`001_initial_schema.ts`) : Metro n'embarque pas les `.sql` sans transformateur ajouté.
- Architecture 3 cite `db/schema.sql`. Il n'existe pas : la migration 001 est le schéma, une copie pourrait en diverger.
- Architecture 2 prévoit NativeWind v4. A3a utilise `StyleSheet` et les tokens (`QUESTIONS.md` 1).
