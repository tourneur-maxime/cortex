# Cortex — plan

## But

Phase 0 « Fondations » de `docs/planification.md`, tickets A1 à A5 de `docs/backlog.md`.

## Ordre de travail

1. A1 : monorepo Expo + TypeScript strict + CI lint
2. A2 : schéma SQLite
3. A3 : design tokens + composants
4. A4 : navigation
5. A5 : build APK sur tag

Un ticket = une branche = une PR. Jamais de fusion sans le propriétaire (`AGENTS.md`).

## État

- 2026-12-30 : socle documentaire posé (commit initial, seul commit hors PR).
- 2026-12-30 : document d'architecture fourni par le propriétaire, posé dans `docs/architecture.md` ; A2 suit son schéma (section 4).
- 2026-12-30 : A1 implémenté sur la branche `feat/A1-init-monorepo`, vert en local, CI à exécuter sur la PR. En attente de revue du propriétaire.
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
