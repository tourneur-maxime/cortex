# Licences des dépendances

Règle 5 d'`AGENTS.md` : une dépendance directe est sous MIT, Apache-2.0, BSD ou ISC, et elle a sa ligne ici. Versions et licences relevées dans les `package.json` installés, le 2026-12-30.

| Dépendance | Version | Licence | Déclarée dans | Usage |
| --- | --- | --- | --- | --- |
| `expo` | 58.1.5 | MIT | `app` | Framework et outils de l'app |
| `expo-status-bar` | 58.0.6 | MIT | `app` | Barre d'état du système |
| `react` | 19.3.0 | MIT | `app` | Composants d'interface |
| `react-native` | 0.88.2 | MIT | `app` | Rendu natif iOS et Android |
| `@types/react` | 19.3.4 | MIT | `app` (dev) | Types TypeScript de React |
| `typescript` | 6.0.3 | Apache-2.0 | racine, `app`, `design-tokens` (dev) | Typage |
| `eslint` | 9.39.5 | MIT | racine (dev) | Lint |
| `eslint-config-expo` | 58.0.4 | MIT | racine (dev) | Règles ESLint d'Expo |
| `eslint-config-prettier` | 10.2.0 | MIT | racine (dev) | Coupe les règles ESLint qui contredisent Prettier |
| `prettier` | 3.10.3 | MIT | racine (dev) | Mise en forme |

Les icônes de `app/assets/` viennent du template `expo-template-blank-typescript` 58.0.41 (MIT, 650 Industries).

## Télémétrie des outils

Le code de Cortex n'ajoute aucune télémétrie. Expo CLI, l'outil de développement, envoie par défaut des données d'usage anonymes. Pour la couper, ajoute à ton profil de shell :

```bash
export EXPO_NO_TELEMETRY=1
```

La CI définit déjà cette variable (`.github/workflows/ci.yml`).
