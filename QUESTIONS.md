# Questions au propriétaire

## 2

Où créer le dépôt GitHub ? Il faut choisir le compte ou l'organisation (le README porte `VOTRE_ORG`), le nom et la visibilité (public ou privé).

- Avec un dépôt distant : les PR sont possibles et la CI s'exécute.
- Sans dépôt distant : pas de PR ni de CI exécutée, A1 ne peut être que « vert en local ».

Défaut : dépôt local seulement, rien n'est publié.

## 3

D'où un contributeur installe-t-il le projet ? Le README et `CONTRIBUTING.md` disent `cd cortex/app && npm install`. Le ticket A1 lance tout depuis la racine (`npm ci && npm run lint && npm run typecheck`).

Cas concret, vérifié sur un clone : quelqu'un suit le README. L'installation réussit, l'app et le typage fonctionnent. Mais ESLint et Prettier ne sont pas installés : `npm run lint` n'existe pas dans `app/`, et échoue à la racine (`eslint: command not found`). Il ne peut pas vérifier sa PR avant de l'envoyer.

- Installer depuis la racine : une seule installation donne l'app et toutes les vérifications, comme en CI. Le README et `CONTRIBUTING.md` sont à corriger (`cd cortex && npm ci`, puis `cd app && npx expo start`).
- Garder l'installation depuis `app/` : les documents restent tels quels, mais il faut déclarer les outils et les scripts aussi dans `app/`. Le paquet `design-tokens` reste alors hors des vérifications lancées depuis `app/`.

Dans les deux cas, `CONTRIBUTING.md` cite `npm test`, qui n'existe pas encore.

Défaut : on installe depuis la racine, le README sera corrigé dans une PR docs après accord.
