# Architecture Cortex

## 1. Principes d'architecture

1. **Local-first strict** : SQLite est la seule source de vérité. Aucun écran n'appelle le réseau. L'unique trafic réseau autorisé est le téléchargement opt-in de modèles GGUF (`app/src/ai/models.ts`, Wi-Fi only).
2. **IA interchangeable** : chaque capacité IA vit derrière l'interface `AiEngine`, avec deux implémentations (`local.ts`, `heuristic.ts`). Le niveau 0 heuristique couvre 100 % de l'app.
3. **Écrans idiots, logique testable** : les écrans consomment des stores Zustand ; la logique (heuristiques, estimations, patterns) vit dans `lib/` et `ai/`, testée sans UI.
4. **Paresse par défaut** : l'IA lourde ne calcule que la nuit, téléphone en charge. Le jour, seuls les modèles à tâche (< 500 Mo) tournent, à la demande.

## 2. Stack verrouillée

| Domaine | Choix |
| --- | --- |
| Framework | React Native + Expo, TypeScript strict |
| État | Zustand |
| Données | expo-sqlite, migrations SQL versionnées additives |
| Styling | NativeWind v4 + tokens (`packages/design-tokens`) |
| LLM | llama.rn (llama.cpp), GGUF Q4 : Qwen 0.6B/1.7B ou Gemma 3 1B |
| STT | whisper.rn (whisper.cpp), modèle small/base multilingue |
| Navigation | react-navigation (bottom-tabs + native-stack) |
| Tests | Jest + RNTL ; E2E Maestro ; test no-network maison |
| CI | GitHub Actions : lint + tests + build APK signé sur tag |

## 3. Arborescence du dépôt

```
cortex/
├── app/                        # Application React Native (Expo)
│   ├── src/
│   │   ├── navigation/         # Tabs : Aujourd'hui, Inbox, Réglages (+ Énergie, Jardin en V1.5+)
│   │   ├── screens/            # 1 fichier par écran (15 écrans des esquisses)
│   │   ├── components/         # Carte, Anneau, Jauge, Pilule, Case, BoutonDoux…
│   │   ├── stores/             # Zustand : useTasks, useCaptures, useEnergy, useSettings
│   │   ├── db/                 # schema.sql, migrations/, queries/
│   │   ├── ai/                 # SEULE couche autorisée à importer llama.rn/whisper.rn
│   │   │   ├── engine.ts       # interface AiEngine unique
│   │   │   ├── local.ts        # implémentation modèles (niveau 1-2)
│   │   │   ├── heuristic.ts    # fallback sans modèle (niveau 0)
│   │   │   ├── models.ts       # manifeste GGUF + téléchargement opt-in (seul trafic réseau)
│   │   │   └── jobs/           # traitements nocturnes (expo-task-manager)
│   │   └── lib/                # dates, coefficients, i18n, utilitaires
│   └── app.json
├── packages/design-tokens/     # couleurs, typo, spacing
├── docs/                       # architecture, copy-tone, research-protocol, planification
├── .github/workflows/ci.yml
├── .github/workflows/release-apk.yml  # APK sur tag v* (docs/release.md)
├── AGENTS.md · CONTRIBUTING.md · CODE_OF_CONDUCT.md · LICENSE · README.md
```

## 4. Modèle de données (schéma complet v1)

Base : `cortex.db` (SQLite via expo-sqlite), WAL activé, `foreign_keys = ON`.

### 4.1 `tasks` — tâches

| Colonne | Type | Contraintes | Rôle |
| --- | --- | --- | --- |
| `id` | TEXT | PRIMARY KEY | UUID v4 |
| `title` | TEXT | NOT NULL | Libellé court |
| `bucket` | TEXT | NOT NULL DEFAULT 'inbox', CHECK ∈ (inbox, now, week, someday, idea) | Emplacement courant |
| `status` | TEXT | NOT NULL DEFAULT 'open', CHECK ∈ (open, done, dropped) | `dropped` ≠ supprimé : abandon sans jugement |
| `estimated_min` | INTEGER | NULL | Durée prévue : minutes entières de 1 à 1 440 (contrôle du code, `lib/timer.ts`), ou rien ; se change et s'efface à tout moment |
| `actual_min` | REAL | NULL | Durée réelle mesurée par le chrono |
| `energy_cost` | INTEGER | NULL, CHECK 1-5 | Coût énergétique estimé |
| `due_at` | TEXT | NULL | Échéance ISO 8601 (rare, non punitive) |
| `recurrence_rule` | TEXT | NULL | RFC 5545 simplifié (daily/weekly/…) |
| `notes` | TEXT | NULL | Notes libres |
| `created_at` | TEXT | NOT NULL | ISO 8601 UTC |
| `updated_at` | TEXT | NOT NULL | Mis à jour à chaque écriture |
| `done_at` | TEXT | NULL | Horodatage de complétion |

**Index** : `idx_tasks_bucket_status ON tasks(bucket, status)` ; `idx_tasks_done_at ON tasks(done_at)`.

### 4.2 `steps` — micro-étapes d'une tâche

| Colonne | Type | Contraintes | Rôle |
| --- | --- | --- | --- |
| `id` | TEXT | PRIMARY KEY | UUID v4 |
| `task_id` | TEXT | NOT NULL REFERENCES tasks(id) ON DELETE CASCADE | Parent |
| `title` | TEXT | NOT NULL | Libellé de l'étape |
| `position` | INTEGER | NOT NULL | Ordre dans la tâche |
| `estimated_min` | INTEGER | NULL | Durée estimée |
| `actual_min` | REAL | NULL | Durée réelle |
| `status` | TEXT | NOT NULL DEFAULT 'open', CHECK ∈ (open, done) | |
| `generated_by` | TEXT | NOT NULL DEFAULT 'user', CHECK ∈ (user, ai) | Provenance |
| `created_at` | TEXT | NOT NULL | |

**Index** : `idx_steps_task ON steps(task_id, position)`.

### 4.3 `captures` — brain dumps bruts

| Colonne | Type | Contraintes | Rôle |
| --- | --- | --- | --- |
| `id` | TEXT | PRIMARY KEY | UUID v4 |
| `raw` | TEXT | NOT NULL | Texte ou transcription vocale |
| `source` | TEXT | NOT NULL, CHECK ∈ (voice, keyboard, share, emergency) | Origine |
| `processed` | INTEGER | NOT NULL DEFAULT 0 | 1 = traité par l'IA nocturne, ou changé en tâche à la main |
| `task_id` | TEXT | NULL REFERENCES tasks(id) | Lien vers la tâche créée après tri |
| `created_at` | TEXT | NOT NULL | |

**Index** : `idx_captures_processed ON captures(processed)`.

### 4.4 `energy_logs` — énergie (spoons)

| Colonne | Type | Contraintes | Rôle |
| --- | --- | --- | --- |
| `id` | TEXT | PRIMARY KEY | UUID v4 |
| `level` | INTEGER | NOT NULL CHECK BETWEEN 1 AND 5 | Niveau déclaré |
| `logged_at` | TEXT | NOT NULL | ISO 8601 UTC |

**Index** : `idx_energy_logged ON energy_logs(logged_at)`.

### 4.5 `memories` — mémoire externe (RAG local)

| Colonne | Type | Contraintes | Rôle |
| --- | --- | --- | --- |
| `id` | TEXT | PRIMARY KEY | UUID v4 |
| `kind` | TEXT | NOT NULL, CHECK ∈ (object, person, procedure, note) | Type de souvenir |
| `content` | TEXT | NOT NULL | Texte en langage naturel |
| `embedding` | BLOB | NULL | Vecteur quantifié int8 (dim. selon modèle d'embeddings) |
| `created_at` | TEXT | NOT NULL | |
| `updated_at` | TEXT | NOT NULL | |

**Index** : `idx_memories_kind ON memories(kind)`. Recherche par similarité en mémoire (volume téléphone < 10 000 entrées), mots-clés + trigrammes en fallback sans embeddings.

### 4.6 `rewards` — récompenses choisies

| Colonne | Type | Contraintes | Rôle |
| --- | --- | --- | --- |
| `id` | TEXT | PRIMARY KEY | UUID v4 |
| `label` | TEXT | NOT NULL | « 15 min de jeu » |
| `cost_tasks` | INTEGER | NOT NULL DEFAULT 3 | Tâches nécessaires |
| `progress_tasks` | INTEGER | NOT NULL DEFAULT 0 | Compteur hebdo (reset, jamais de streak) |
| `claimed_at` | TEXT | NULL | Dernière réclamation |
| `week_key` | TEXT | NOT NULL | Semaine ISO, clé du reset hebdomadaire |

### 4.7 `settings` — réglages clé/valeur

| Colonne | Type | Contraintes | Rôle |
| --- | --- | --- | --- |
| `key` | TEXT | PRIMARY KEY | ex. `onboarding_done`, `tone_level`, `ai_opt_in`, `night_jobs_enabled` |
| `value` | TEXT | NOT NULL | JSON encodé |

Accueil (B5) : `onboarding_done` vaut `true` une fois l'accueil quitté. `onboarding_answers` liste les cases cochées (`start`, `time`, `belongings`, `overload`), vide si aucune, `null` si la question est passée. Les deux s'écrivent dans la même transaction ; aucun écran ne lit encore les réponses.

Navigation (A4) : `navigation` garde où reprendre, `{ version, tab, taskId }` (`app/src/navigation/position.ts`). Une valeur illisible ou d'une autre version est écartée : départ sur Aujourd'hui.

### 4.8 Règles de migration

- Une migration = un fichier `NNN_description.sql` + test aller-retour.
- Migrations additives uniquement ; ne jamais modifier une migration publiée.
- Export JSON = dump de toutes les tables (l'utilisateur possède tout), réimportable intégralement.

### 4.9 `timer` — chrono en cours (migration 002)

| Colonne | Type | Contraintes | Rôle |
| --- | --- | --- | --- |
| `id` | INTEGER | PRIMARY KEY, CHECK ∈ (1) | Une ligne au plus : un seul chrono à la fois |
| `task_id` | TEXT | NOT NULL REFERENCES tasks(id) ON DELETE CASCADE | Tâche mesurée, pas l'étape |
| `started_at` | TEXT | NOT NULL | ISO 8601 UTC |

Pas de ligne : aucun chrono ne tourne. À l'arrêt, la ligne part et son temps s'ajoute à `tasks.actual_min`, dans la même transaction.

## 5. Couche IA

```typescript
export interface AiEngine {
  ready(): boolean;
  classifyCapture(raw: string): Promise<{ bucket: Bucket; reason: string }>;
  splitTask(title: string): Promise<Step[]>;   // 1re étape trivialement facile
  estimateMinutes(task: Task): number;          // coefficient personnel appris
  embed(text: string): Promise<Float32Array>;
}
```

- **Niveau 0 — `heuristic.ts`** : mots-clés, expressions temporelles, récurrences détectées, moyenne mobile des `actual_min`. Zéro dépendance, zéro téléchargement.
- **Niveau 1 — modèles à tâche** (< 500 Mo) : classification et extraction, rapides, utilisables en journée.
- **Niveau 2 — LLM 1-4B GGUF Q4** : `splitTask`, compagnon de body doubling. Nuit + charge uniquement (sauf demande explicite).
- **Coefficients personnels** : `coefficient = moyenne(actual_min / estimated_min)` par catégorie de tâche, calculé sur l'appareil, plafonné, affiché sans jugement.
- **Jobs nocturnes** : file d'attente `captures.processed = 0` traitée quand `battery > 80 % && charging && wifi`. Annulable, reprise où elle s'était arrêtée.

## 6. Politique réseau et batterie

- **Test no-network en CI** : instrumentation réseau détectant tout octet sortant hors `models.ts`. Le test échoue la build sinon.
- **Téléchargement de modèles** : Wi-Fi only par défaut, confirmation en données mobiles, checksum sha256, espace disque vérifié, suppression possible à tout moment.
- **Batterie** : aucun job LLM sur batterie ; objectif < 2 % de batterie par nuit de traitement ; les modèles à tâche < 1 % par journée type.

## 7. Sync E2E (V3)

- Replication locale → locale : changelog par table (`updated_at` + log d'opérations), transporté chiffré de bout en bout (clé dérivée d'une phrase secrète, jamais stockée en clair), via Automerge ou transport maison.
- Aucun serveur ne peut lire les données : le serveur de relais n'a accès qu'à des blobs chiffrés.
- Conflits : résolution CRDT au niveau champ, dernière écriture par champ avec horloge hybride.

## 8. Sécurité

- Base SQLite chiffrée au repos (SQLCipher ou équivalent) dès V1.5 ; avant, chiffrement du fichier d'export.
- Aucune permission système sans justification écrite dans le ticket (micro = capture vocale uniquement, activé à l'usage).
- Journal d'audit des accès réseau dans les builds de debug.

## 9. Écritures des écrans de tâche

`app/src/lib/writes.ts` lance les écritures de ces écrans, sauf la saisie des captures et des étapes, que `app/src/lib/draft.ts` lance et suit, et la coche d'Aujourd'hui (`app/src/lib/useToday.ts`). Il dit où en sont les siennes, hors de React : une marque survit à l'écran quitté, pas à l'arrêt de l'app.

- Une écriture à la fois par clé : un second appui est ignoré tant que la première n'a pas répondu.
- Sans réponse après 1 s, la marque passe à « lent » : pas de second essai.
- Refusée, la marque passe à « refusé » : rien n'a changé en base, le même bouton réessaie. Quitter l'écran efface les refus déjà affichés.
- Ligne disparue : marque « manquant », l'écran relit la base.
- Aucune marque ne dit « enregistré » : c'est le store des données qui le montre, après COMMIT.
- `writes.ts` ne garde pas le texte saisi. Pour les captures et les étapes, `app/src/lib/draft.ts` le remet dans le champ après un refus.