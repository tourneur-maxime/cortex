# Cortex — dossier de lancement du développement

> Document d'origine, conservé pour mémoire. En cas d'écart, [architecture.md](architecture.md) (schéma, stack, arborescence) et [planification.md](planification.md) (phases, périmètre du MVP) font foi.

Tout ce qu'il faut pour créer le dépôt et commencer à coder dès aujourd'hui : décisions verrouillées, arborescence, modèle de données, backlog priorisé, snippets de démarrage, CI, gouvernance open source et plan de la première semaine.

---

## 1. Décisions techniques verrouillées

| Domaine | Choix | Pourquoi |
| --- | --- | --- |
| Framework mobile | **React Native + Expo** (TypeScript strict) | Écosystème le plus large, bindings IA existants, builds reproductibles sans service propriétaire |
| État global | **Zustand** | Léger, sans boilerplate, parfait pour une app local-first |
| Base locale | **expo-sqlite** + migrations SQL versionnées | Fiable, testable, compatible index vectoriel léger en table |
| Styling | **NativeWind v4** (Tailwind) | Design tokens partagés, itération rapide sur les esquisses |
| LLM embarqué | **llama.rn** (bindings llama.cpp pour RN), modèles GGUF Q4 téléchargeables opt-in | Référence open source éprouvée sur iOS/Android |
| Speech-to-text | **whisper.rn** (whisper.cpp), modèle small ou base multilingue | Dictée FR hors ligne, fonctionne sur la majorité des téléphones |
| Sync multi-appareils (V3) | **Automerge** ou sync E2E maison sur top du SQLite | Local-first strict, le cloud n'est jamais requis |
| Navigation | react-navigation (stack + tabs), sans MemoryRouter | Standard RN |
| Tests | Jest + React Native Testing Library ; E2E avec **Maestro** | Maestro est simple, scriptable en YAML, tourne en CI |
| CI/CD | **GitHub Actions** : expo prebuild + Gradle (Android) → APK signé en artefact | Pas de service tiers, compatible F-Droid, même philosophie qu'ADHDLife |

**Règles de code dès le jour 1** : TypeScript strict, ESLint + Prettier imposés en CI, commits conventionnels (`feat:`, `fix:`), aucune dépendance sans licence open source validée.

---

## 2. Arborescence du dépôt

```
cortex/
├── app/                        # Application React Native (Expo)
│   ├── src/
│   │   ├── navigation/         # Tabs : Aujourd'hui, Inbox, Énergie, Jardin, Réglages
│   │   ├── screens/            # 1 fichier par écran des esquisses
│   │   │   ├── TodayScreen.tsx
│   │   │   ├── CaptureScreen.tsx
│   │   │   ├── InboxScreen.tsx
│   │   │   ├── TaskDetailScreen.tsx
│   │   │   ├── FocusRingScreen.tsx
│   │   │   ├── DayTimelineScreen.tsx
│   │   │   ├── EmergencyScreen.tsx
│   │   │   ├── BodyDoubleScreen.tsx
│   │   │   ├── HyperfocusGuardScreen.tsx
│   │   │   ├── EnergyScreen.tsx
│   │   │   ├── MemoryScreen.tsx
│   │   │   ├── GardenScreen.tsx
│   │   │   └── SettingsScreen.tsx
│   │   ├── components/         # UI réutilisable (Carte, Anneau, Jauge, Pilule…)
│   │   ├── stores/             # Zustand : useTasks, useEnergy, useSettings
│   │   ├── db/                 # schéma, migrations, requêtes
│   │   ├── ai/                 # couche IA : llama, whisper, embeddings, jobs nocturnes
│   │   │   ├── engine.ts       # interface unique : classify(), splitTask(), embed()
│   │   │   ├── local.ts        # implémentation llama.rn / whisper.rn
│   │   │   ├── heuristic.ts    # fallback sans modèle (niveau 0)
│   │   │   └── models.ts       # manifeste des modèles GGUF téléchargeables
│   │   └── lib/                # utilitaires, dates, i18n
│   └── app.json
├── packages/
│   └── design-tokens/          # couleurs, typographie, spacing, ton éditorial
├── docs/
│   ├── architecture.md         # ce document, section 1-4
│   ├── copy-tone.md            # règles de rédaction bienveillante
│   └── research-protocol.md    # protocole de test avec utilisateurs TDAH
├── .github/workflows/ci.yml    # lint + tests + build APK
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
├── LICENSE                     # MIT
└── README.md
```

Principe clé : **la couche `ai/` est interchangeable**. Chaque capacité IA a deux implémentations (`local.ts` et `heuristic.ts`) derrière la même interface. Le niveau 0 doit toujours exister.

---

## 3. Modèle de données (SQLite, migrations v1)

```sql
-- Tâches et micro-étapes
CREATE TABLE tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  bucket TEXT NOT NULL DEFAULT 'inbox',   -- inbox | now | week | someday | idea
  status TEXT NOT NULL DEFAULT 'open',    -- open | done | dropped
  estimated_min INTEGER,                  -- estimation initiale
  actual_min REAL,                        -- durée réelle (chronométrage)
  created_at TEXT NOT NULL,
  done_at TEXT,
  notes TEXT
);

CREATE TABLE steps (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id),
  title TEXT NOT NULL,
  position INTEGER NOT NULL,
  estimated_min INTEGER,
  status TEXT NOT NULL DEFAULT 'open',
  generated_by TEXT NOT NULL DEFAULT 'user'  -- user | ai
);

-- Captures brutes (brain dump, dictées)
CREATE TABLE captures (
  id TEXT PRIMARY KEY,
  raw TEXT NOT NULL,                      -- transcription ou texte
  source TEXT NOT NULL,                   -- voice | keyboard | share
  processed INTEGER NOT NULL DEFAULT 0,   -- traité par l'IA nocturne ?
  created_at TEXT NOT NULL
);

-- Énergie
CREATE TABLE energy_logs (
  id TEXT PRIMARY KEY,
  level INTEGER NOT NULL CHECK (level BETWEEN 1 AND 5),
  logged_at TEXT NOT NULL
);

-- Mémoire externe (RAG local)
CREATE TABLE memories (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,                     -- object | person | procedure | note
  content TEXT NOT NULL,
  embedding BLOB,                         -- vecteur quantifié (embeddings locaux)
  created_at TEXT NOT NULL
);

-- Récompenses choisies par l'utilisateur
CREATE TABLE rewards (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  cost_tasks INTEGER NOT NULL DEFAULT 3,  -- nb de tâches pour débloquer
  claimed_at TEXT,
  week_key TEXT NOT NULL                  -- reset hebdomadaire, jamais de streak
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL                     -- JSON : ton, fréquence rappels, onboarding, IA opt-in
);
```

Index à créer dès v1 : `tasks(bucket, status)`, `captures(processed)`, `memories(embedding)` (recherche par similarité en mémoire, le volume reste faible sur un téléphone).

---

## 4. Couche IA : interface unique et dégradation gracieuse

```typescript
// app/src/ai/engine.ts
export interface AiEngine {
  classifyCapture(raw: string): Promise<{ bucket: Bucket; reason: string }>;
  splitTask(title: string): Promise<Step[]>;        // 1re étape trivialement facile
  estimateMinutes(task: Task): number;              // coefficient personnel appris
  embed(text: string): Promise<Float32Array>;
  ready(): boolean;                                  // modèle chargé ?
}

// Sélection à l'exécution : local si modèle présent, sinon heuristique.
// Aucun écran ne connaît la différence.
export const ai: AiEngine = modelDownloaded ? localEngine : heuristicEngine;
```

- **Niveau 0 (heuristicEngine)** : règles + mots-clés + timestamps. Zéro dépendance, zéro téléchargement.
- **Niveau 1** : modèles à tâche (classification, extraction) — rapides, < 500 Mo au total.
- **Niveau 2** : LLM 1–4B GGUF Q4 (Qwen 0.6B/1.7B ou Gemma 3 1B) pour `splitTask` et le compagnon de body doubling.
- **Jobs nocturnes** : `classifyCapture` et `splitTask` tournent en arrière-plan quand le téléphone est en charge ; jamais de calcul LLM en journée sur batterie.
- Le manifeste des modèles (`models.ts`) pointe vers des GGUF auto-hébergés dans les releases GitHub du projet (pas de CDN tiers).

---

## 5. MVP : périmètre exact

**Dedans (objectif : publier sur F-Droid + APK en 3 mois)**

1. Onboarding (3 questions, skip) — écran 0
2. Écran Aujourd'hui : LA chose + 2 suivantes, repli, zéro culpabilité — écran 1
3. Capture : clavier + widget ; dictée vocale avec whisper.rn — écran 2
4. Inbox avec tri heuristique (niveau 0) puis IA opt-in — écran 3
5. Tâches + micro-étapes (manuelles puis IA) — écran 4
6. Anneau de temps + chronométrage + coefficient personnel — écran 5
7. Réglages : données locales, export, opt-in IA — écran 14

**Dehors (V1.5+, ne pas coder dans le MVP)** : timeline de journée, mode urgence, body doubling (IA et humain), gardien d'hyperfocus, énergie, mémoire RAG, jardin, sync E2E. Le MVP doit tenir debout **sans IA** : c'est la condition de sortie.

**Critères de sortie du MVP**

- [ ] Un nouvel utilisateur fait capture → inbox → tâche → anneau → terminé, sans doc, en moins de 5 minutes.
- [ ] Tout fonctionne en mode avion du premier lancement au dernier usage.
- [ ] Aucun octet sort du téléphone (vérifié par un test réseau automatisé en CI).
- [ ] APK signé construit automatiquement à chaque tag.

---

## 6. Backlog priorisé (prêt à coller dans GitHub Issues)

**Epic A — Fondations (P0)**
- [ ] A1. Init monorepo Expo + TypeScript strict + ESLint/Prettier + CI lint
- [ ] A2. Schéma SQLite + migrations + tests de migration
- [ ] A3. Design tokens (packages/design-tokens) + composants de base (Carte, Anneau, Jauge, Pilule, Bouton)
- [ ] A4. Navigation : tabs Aujourd'hui / Inbox / Réglages + stack tâche
- [ ] A5. CI : build APK signé sur tag (expo prebuild + Gradle, comme la pipeline d'ADHDLife)

**Epic B — Cœur MVP (P0)**
- [ ] B1. Écran Aujourd'hui (LA chose + suivantes + repli)
- [ ] B2. Capture clavier + Inbox avec tri heuristique
- [ ] B3. Tâches + micro-étapes manuelles + chronométrage
- [ ] B4. Anneau de temps (SVG animé, notification persistante discrète)
- [ ] B5. Onboarding 3 questions + réglages initiaux
- [ ] B6. Export des données (JSON) + "zéro réseau" testé en CI

**Epic C — IA locale opt-in (P1)**
- [ ] C1. Interface `AiEngine` + fallback heuristique complet
- [ ] C2. Téléchargement GGUF opt-in (Wi-Fi only) depuis les releases du dépôt
- [ ] C3. Intégration llama.rn : `splitTask`, `classifyCapture`
- [ ] C4. whisper.rn : dictée capture, transcription locale
- [ ] C5. Job nocturne (traitement en charge) + batterie respectée

**Epic D — Communauté (P1, en parallèle)**
- [ ] D1. README bilingue FR/EN, CONTRIBUTING, Code of Conduct, licence MIT
- [ ] D2. Recrutement panel de 5 testeurs TDAH (protocole docs/research-protocol.md)
- [ ] D3. Soumission F-Droid (metadata, builds reproductibles)
- [ ] D4. Liste awesome-adhd : proposer l'app une fois le MVP sorti

---

## 7. Snippets de démarrage

**Init du projet (jour 1)**

```bash
npx create-expo-app@latest cortex --template blank-typescript
cd cortex
npx expo install expo-sqlite expo-task-manager expo-notifications
npm i zustand nativewind tailwindcss react-navigation @react-navigation/native-stack @react-navigation/bottom-tabs
npm i llama.rn whisper.rn          # couches IA (niveau 2)
npm i -D jest @testing-library/react-native eslint prettier
```

**CI minimale (`.github/workflows/ci.yml`)**

```yaml
name: ci
on: [push, pull_request]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm }
      - run: npm ci
      - run: npm run lint && npm run typecheck && npm test
      - name: No-network test (le MVP ne doit rien envoyer)
        run: npm run test:no-network
  android-apk:
    needs: check
    if: startsWith(github.ref, 'refs/tags/v')
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: npm }
      - run: npm ci && npx expo prebuild --platform android
      - run: cd android && ./gradlew assembleRelease
      - uses: actions/upload-artifact@v4
        with: { name: cortex-apk, path: android/app/build/outputs/apk/release/*.apk }
```

**Règle d'or de la couche `ai/`** : aucun composant d'écran n'importe `llama.rn` ou `whisper.rn` directement. Tout passe par `engine.ts`, sinon l'audit "zéro réseau" casse.

---

## 8. Fondations design (issues des esquisses)

**Tokens** : fond papier `#fafaf9`, encre `#1f2937`, lignes douces `#9ca3af`, surfaces `#f3f4f6` ; une seule couleur d'accent par mode (le gardien passe en texte, jamais en rouge agressif). Typographie généreuse (base 17, min 15), targets tactiles ≥ 48 px.

**Ton éditorial (docs/copy-tone.md) — à faire respecter en revue de code** :
- Jamais : "tu as échoué", "série brisée", "en retard", notifications sonores dures.
- Toujours : "la place est gardée", "le reste attend sagement", "aujourd'hui est un nouveau jour".
- L'app ne se plaint jamais, ne culpabilise jamais, ne dit jamais "il fallait".

**Composants de base à coder avant les écrans** : `Carte`, `AnneauTemps`, `JaugeEnergie`, `Pilule`, `Case`, `BoutonDoux`. Ils couvrent 90 % des 15 esquisses.

---

## 9. Plan de la semaine 1

| Jour | Livrable |
| --- | --- |
| 1 | Init repo, CI lint/typecheck verte, arborescence, licence + README v0 |
| 2 | Schéma SQLite + migrations + tests ; stores Zustand de base |
| 3 | Design tokens + composants de base (Carte, Pilule, Case, BoutonDoux) |
| 4 | Écran Aujourd'hui (données mockées puis branchées) |
| 5 | Capture clavier + Inbox heuristique ; tri heuristique v0 (règles + timestamps) |
| 6 | Anneau de temps (SVG + chrono) ; chronométrage écrit `actual_min` |
| 7 | Revue : démo interne du parcours capture → tâche → anneau ; ticket du premier test réseau "zéro octet sorti" |

---

## 10. Gouvernance open source et éthique

- **Licence MIT** pour le code ; les modèles GGUF gardent leurs licences respectives (Gemma, Qwen, Llama) — les lister explicitement dans le manifeste.
- **CONTRIBUTING** : accessible aux non-codeurs (tests utilisateurs, rédaction, design) ; le design co-conçu avec des TDAH est une contribution de première classe.
- **Frontières médicales** : mention visible dans l'app ("accompagnement, pas un soin"), aucun conseil de dosage, aucun diagnostic.
- **Body doubling** : présenté comme stratégie à essayer, la limite de preuve scientifique est assumée dans l'UI (écran 8 des esquisses).
- **Anti-addictif mesuré** : une métrique interne anonyme et locale détecte l'usage compulsif de l'app elle-même et propose de se taire.

---

## 11. Risques et mitigations

| Risque | Mitigation |
| --- | --- |
| llama.rn/whisper.rn instables sur certains téléphones | L'IA est opt-in et remplaçable ; le niveau 0 heuristique couvre tout le MVP |
| Batterie / chauffe | LLM uniquement en charge la nuit, modèles à tâche le jour, jamais d'inférence continue |
| Périmètre qui explose | Le MVP "sans IA" est une condition de sortie stricte ; tout le reste est taggé V1.5+ |
| Ton culpabilisant qui se glisse dans une itération | docs/copy-tone.md relu systématiquement en revue de code UI |
| Charge de mainteneur open source | Démarrer avec une roadmap publique et des good first issues dès le jour 1 |

---

## 12. Métriques de succès (MVP + 3 mois)

- Parcours capture → tâche → terminé utilisé au moins 3 fois par semaine par ≥ 60 % du panel de testeurs.
- 100 % des sessions fonctionnent hors ligne (test automatisé).
- Zéro report de "l'app m'a fait sentir coupable" dans les interviews du panel.
- Dépôt : ≥ 10 issues externes ouvertes, ≥ 2 contributeurs non-initiaux.