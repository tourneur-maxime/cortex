# Licences des dépendances

Règle 5 d'`AGENTS.md` : une dépendance directe est sous MIT, Apache-2.0, BSD ou ISC, et elle a sa ligne ici. Versions et licences relevées dans les `package.json` installés, le 2026-12-30, le 2026-12-31 pour les outils de test des composants, `react-native-svg` et la navigation, le 2027-01-01 pour `expo-system-ui`.

| Dépendance | Version | Licence | Déclarée dans | Usage |
| --- | --- | --- | --- | --- |
| `@react-navigation/bottom-tabs` | 7.24.0 | MIT | `app` | Barre d'onglets |
| `@react-navigation/native` | 7.5.5 | MIT | `app` | Navigation entre écrans |
| `@react-navigation/native-stack` | 7.22.0 | MIT | `app` | Pile d'écrans (détail d'une tâche) |
| `expo` | 58.1.5 | MIT | `app` | Framework et outils de l'app |
| `expo-sqlite` | 58.0.20 | MIT | `app` | Base de données locale |
| `expo-status-bar` | 58.0.6 | MIT | `app` | Barre d'état du système |
| `expo-system-ui` | 58.0.7 | MIT | `app` | Applique le thème clair d'`app.json` sur Android ; aucun import dans le code |
| `react` | 19.3.0 | MIT | `app` | Composants d'interface |
| `react-native` | 0.88.2 | MIT | `app` | Rendu natif iOS et Android |
| `react-native-safe-area-context` | 5.11.1 | MIT | `app` | Zones sûres : encoche, barre système |
| `react-native-screens` | 4.31.0 | MIT | `app` | Écrans natifs, demandés par la navigation |
| `react-native-svg` | 15.16.0 | MIT | `app` | Dessin de l'Anneau (SVG natif) |
| `zustand` | 5.1.1 | MIT | `app` | État des écrans (stores) |
| `@testing-library/react-native` | 14.2.0 | MIT | `app` (dev) | Tests des composants |
| `@types/jest` | 30.0.0 | MIT | `app` (dev) | Types TypeScript de Jest |
| `@types/node` | 24.19.5 | MIT | `app` (dev) | Types de `node:sqlite`, moteur des tests de la base |
| `@types/react` | 19.3.4 | MIT | `app` (dev) | Types TypeScript de React |
| `jest` | 30.5.2 | MIT | `app` (dev) | Lanceur de tests |
| `jest-expo` | 58.0.18 | MIT | `app` (dev) | Réglages de Jest pour Expo |
| `test-renderer` | 1.3.0 | MIT | `app` (dev) | Rendu des composants dans les tests |
| `typescript` | 6.0.3 | Apache-2.0 | racine, `app`, `design-tokens` (dev) | Typage |
| `eslint` | 9.39.5 | MIT | racine (dev) | Lint |
| `eslint-config-expo` | 58.0.4 | MIT | racine (dev) | Règles ESLint d'Expo |
| `eslint-config-prettier` | 10.2.0 | MIT | racine (dev) | Coupe les règles ESLint qui contredisent Prettier |
| `prettier` | 3.10.3 | MIT | racine (dev) | Mise en forme |

Les icônes de `app/assets/` viennent du template `expo-template-blank-typescript` 58.0.41 (MIT, 650 Industries).

`expo-system-ui` 58.0.7 ajoute un seul paquet indirect, `@react-native/normalize-colors` 0.88.1 (MIT). Son autre dépendance, `debug` (MIT), était déjà installée.

## Exception acceptée : `mdn-data` (CC0-1.0)

`react-native-svg` 15.16.0 dépend de `css-tree` 1.1.3 (MIT), qui dépend de `mdn-data` 2.0.14, sous CC0-1.0. Cette licence n'est pas dans la liste d'`AGENTS.md` (3.5). À la question « J'installe `react-native-svg` malgré la dépendance `mdn-data` en CC0-1.0 ? », le propriétaire a répondu le 2026-12-31 : « Oui, installe-le ». Les autres paquets arrivés avec `react-native-svg` sont sous MIT, BSD ou ISC.

## Télémétrie des outils

Le code de Cortex n'ajoute aucune télémétrie. Expo CLI, l'outil de développement, envoie par défaut des données d'usage anonymes. Pour la couper, ajoute à ton profil de shell :

```bash
export EXPO_NO_TELEMETRY=1
```

La CI définit déjà cette variable (`.github/workflows/ci.yml`).
