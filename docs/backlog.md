# Cortex — backlog GitHub Issues prêt à coller

*Format : chaque bloc est une issue complète (titre, labels, milestone, description, critères d'acceptation). Milestones = phases du plan : `P0 Fondations`, `P1 MVP`, `P2 Beta`, `P3 IA-release`, `P4 V1.5`, `P5 V2`, `P6 V3`. Labels suggérés : `epic:A` à `epic:H`, `good first issue`, `panel-feedback`, `ia`, `ui`.*

---

## Epic A — Fondations (P0)

### A1. Init monorepo Expo + TypeScript strict + CI lint
**Labels** : `epic:A` · **Milestone** : P0 Fondations
Init `cortex/` avec `app/` (Expo blank-typescript), `packages/design-tokens/`, ESLint + Prettier, workflow CI lint/typecheck verte.
**Critères** : clone → `npm ci && npm run lint && npm run typecheck` passe en CI sur PR.

### A2. Schéma SQLite + migrations + stores Zustand
**Labels** : `epic:A` · **Milestone** : P0
Créer `app/src/db/` : schéma v1 (tasks, steps, captures, energy_logs, memories, rewards, settings), migrations versionnées, index. Stores `useTasks`, `useSettings`.
**Critères** : tests de migration (v0→v1) verts ; CRUD tâches opérationnel via le store ; aucune écriture sans migration.

### A3. Design tokens + composants de base
**Labels** : `epic:A`, `ui` · **Milestone** : P0
`packages/design-tokens/` (couleurs papier/encre/lignes, typo base 17, targets ≥ 48 px) + composants : Carte, Anneau, Jauge, Pilule, Case, BoutonDoux.
**Critères** : chaque composant a un story-like écran de démo et respecte les tokens ; aucun style ad hoc dans les écrans.

### A4. Navigation : tabs + stack tâche
**Labels** : `epic:A` · **Milestone** : P0
react-navigation : tabs Aujourd'hui / Inbox / Réglages + stack TaskDetail.
**Critères** : navigation persiste au redémarrage ; retour prévisible partout.

### A5. CI : build APK signé sur tag
**Labels** : `epic:A` · **Milestone** : P0
GitHub Actions : expo prebuild + Gradle assembleRelease sur tag `v*`, artefact APK, secrets de signature.
**Critères** : un tag test produit un APK signé installable.

## Epic B — Cœur MVP (P1)

### B1. Écran Aujourd'hui
**Labels** : `epic:B`, `ui` · **Milestone** : P1 MVP
LA chose du moment + 2 suivantes + « +N cachées ». Ordre selon énergie historique du créneau (heuristique v0). Réouverture = zéro culpabilité.
**Critères** : jamais plus de 4 tâches visibles ; le repli s'ouvre en 1 tap ; texte validé contre copy-tone.

### B2. Capture clavier + Inbox heuristique
**Labels** : `epic:B` · **Milestone** : P1 MVP
Capture multi-lignes vrac → `captures`. Tri heuristique niveau 0 (mots-clés, timestamps, récurrence) → buckets. Bouton « Tout accepter ».
**Critères** : capture en < 3 s ; fonctionne en mode avion ; le tri explique sa décision en ≤ 1 ligne.

### B3. Tâches + micro-étapes manuelles + chronométrage
**Labels** : `epic:B` · **Milestone** : P1 MVP
CRUD tâches/étapes, réordonnancement, chrono écrivant `actual_min`, statuts open/done/dropped.
**Critères** : durée réelle alimente les données ; supprimer ne casse pas les steps ; mode avion complet.

### B4. Anneau de temps
**Labels** : `epic:B`, `ui` · **Milestone** : P1 MVP
Anneau SVG animé, notification persistante discrète, teinte changeante à 80 %, Pause/Fini.
**Critères** : anneau fluide à 60 fps sur un téléphone milieu de gamme ; reprise exacte après kill de l'app.

### B5. Onboarding 3 questions
**Labels** : `epic:B`, `ui` · **Milestone** : P1 MVP
Cases à cocher « ce qui te coûte le plus », skip partout, pré-réglage de l'écran Aujourd'hui et des rappels.
**Critères** : aucun compte, aucune permission ; onboarding terminé en < 60 s ou skippé.

### B6. Réglages + export JSON + test no-network
**Labels** : `epic:B` · **Milestone** : P1 MVP
Export des données (JSON), section données « tout est sur ce téléphone », test automatisé no-network en CI.
**Critères** : export réimportable ; CI échoue si un octet réseau sort hors `ai/models.ts`.

## Epic C — IA locale opt-in (P3)

### C1. Interface AiEngine + fallback heuristique
**Labels** : `epic:C`, `ia` · **Milestone** : P3 IA-release
Interface `AiEngine` (classifyCapture, splitTask, estimateMinutes, embed, ready) avec `heuristic.ts` complet.
**Critères** : l'app MVP entière fonctionne via heuristicEngine seul ; aucun import IA hors `ai/`.

### C2. Téléchargement GGUF opt-in
**Labels** : `epic:C`, `ia` · **Milestone** : P3
`models.ts` : manifeste (nom, taille, licence, sha256), téléchargement Wi-Fi only depuis les releases du dépôt, reprise interrompue.
**Critères** : impossible en données mobiles sans confirmation ; checksum vérifié ; espace disque vérifié avant téléchargement.

### C3. llama.rn : splitTask + classifyCapture
**Labels** : `epic:C`, `ia` · **Milestone** : P3
Intégration GGUF Q4 (Qwen 0.6B ou Gemma 3 1B) pour découpe (1re étape trivialement facile) et tri d'inbox avec justification.
**Critères** : réponse < 3 s sur téléphone milieu de gamme ; qualité validée sur 20 tâches réelles du panel.

### C4. whisper.rn : dictée capture
**Labels** : `epic:C`, `ia` · **Milestone** : P3
Modèle small/base multilingue local, bouton micro sur l'écran capture.
**Critères** : FR intelligible en environnement calme ; transcription 100 % locale ; latence < durée de la dictée.

### C5. Jobs nocturnes + batterie
**Labels** : `epic:C`, `ia` · **Milestone** : P3
Traitement captures/estimations en charge la nuit (expo-task-manager), file d'attente annulable.
**Critères** : aucun calcul LLM sur batterie (test) ; batterie < 2 % par nuit de traitement.

## Epic D — Communauté (P2-P3, parallèle)

### D1. README bilingue + CONTRIBUTING + CoC + AGENTS.md
**Labels** : `epic:D`, `docs` · **Milestone** : P2 Beta
Contenus prêts (voir documents du projet) à coller à la racine.
**Critères** : un contributeur externe comprend le projet en < 10 min.

### D2. Panel 5 testeurs TDAH
**Labels** : `epic:D` · **Milestone** : P2 Beta
Recrutement selon `docs/research-protocol.md`, sessions S9-S11, synthèse en tickets `panel-feedback`.
**Critères** : M2 — ≥ 4/5 refont le parcours sans aide ; zéro retour de culpabilité.

### D3. Soumission F-Droid
**Labels** : `epic:D` · **Milestone** : P3
Metadata F-Droid, builds reproductibles vérifiés, politique anti-tracking documentée.
**Critères** : paquet accepté ou statut précis connu avant v1.0.

### D4. Diffusion
**Labels** : `epic:D`, `docs` · **Milestone** : P3
Post de lancement (r/TDAH francophone, communautés, awesome-adhd), note de release v1.0.
**Critères** : ≥ 10 issues externes ouvertes dans le mois suivant.

## Epics E-H (résumé, à détailler en début de phase)

- **E (P4)** : estimations personnelles, timeline de journée, énergie 1 geste + patterns, RAG local (« où j'ai mis »).
- **F (P5)** : mode urgence brain dump, gardien d'hyperfocus, jardin/récompenses, body doubling IA puis P2P WebRTC.
- **G (P6)** : fine-tuning perso embarqué (LoRA), sync E2E multi-appareils (Automerge), extensions communauté.
- **H (transverse)** : accessibilité neuroinclusive (mode surcharge, texte seul, navigation vocale), i18n FR/EN, audits perfs et batterie à chaque milestone.