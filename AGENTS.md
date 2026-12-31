# AGENTS.md — Cortex

## 1. Le projet en 30 secondes

Cortex est une app mobile open source (React Native + Expo, TypeScript strict) pour personnes TDAH. **Local-first absolu** : aucune donnée ne quitte le téléphone, l'IA (llama.cpp, whisper.cpp) tourne sur l'appareil, l'app fonctionne 100 % hors ligne. **Zéro culpabilité** : le ton de l'UI est contrôlé comme du code.

## 2. Sources de vérité (à lire avant toute tâche)

| Fichier | Contenu |
| --- | --- |
| `docs/architecture.md` | Stack, arborescence, modèle de données, couche IA |
| `docs/planification.md` | Phases, jalons, ce qui est dans le périmètre actuel |
| `docs/copy-tone.md` | Règles de rédaction UI — obligatoires pour tout texte visible |
| `docs/research-protocol.md` | Protocole panel testeurs TDAH |
| `CONTRIBUTING.md` | Règles de PR et définition de « fait » |

Si une instruction de l'utilisateur contredit ces documents, signale-le et demande avant d'agir.

## 3. Règles de code

1. **TypeScript strict**, ESLint + Prettier verts obligatoires avant chaque commit.
2. **1 ticket = 1 branche = 1 PR** ≤ 400 lignes de diff (hors tests et fichiers générés). Si le ticket dépasse, découpe-le et signale-le.
3. Commits conventionnels : `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`.
4. Composants de base (`app/src/components/`) et tokens (`packages/design-tokens/`) d'abord : ne crée jamais un style ad hoc quand un composant existe.
5. Aucune dépendance sans note de licence (MIT, Apache-2.0, BSD, ISC OK ; le reste : demande).
6. Toute migration SQLite est versionnée, additive et testée. Ne modifie jamais une migration déjà publiée : écris la suivante.

## 4. Règles IA (les plus importantes)

1. `llama.rn` et `whisper.rn` ne peuvent être importés **que** dans `app/src/ai/`. Jamais dans un écran ou un composant.
2. Toute capacité IA a **deux implémentations** derrière l'interface `AiEngine` : `local.ts` (modèle présent) et `heuristic.ts` (fallback niveau 0). Un écran ne connaît jamais la différence.
3. Aucun appel réseau hors du téléchargement opt-in de modèles (`app/src/ai/models.ts`, Wi-Fi only). Le test no-network en CI échoue sinon.
4. Aucun calcul LLM lourd en journée sur batterie : les traitements volumineux vont dans les jobs nocturnes (téléphone en charge).
5. Modèles GGUF servis depuis les releases GitHub du projet, pas depuis un CDN tiers. Licences listées dans `models.ts`.

## 5. Ton éditorial (contrôlé comme du code)

Interdits absolus dans les textes d'UI : « échec », « en retard », « série brisée », « tu devrais », « il fallait », « oublié encore », ton culpabilisant, alertes sonores dures, rouge agressif.

Ton attendu : bienveillant, factuel, court, jamais condescendant. Exemples :

- ❌ « Tu as raté 3 rappels cette semaine. » → ✅ « La place est gardée. On reprend quand tu veux. »
- ❌ « Série de 12 jours perdue ! » → ✅ « Aujourd'hui est un nouveau jour. »
- ❌ « En retard sur cet objectif. » → ✅ « Cette tâche t'attend toujours, sans jugement. »

## 6. Workflow

1. Prends le ticket assigné, crée la branche `feat/<ticket>-<slug>`.
2. Implémente + tests (unitaires, migration si schéma, no-network si réseau).
3. Ouvre la PR : description courte, captures d'écran si visuel, checklist de `CONTRIBUTING.md` cochée.
4. L'agent peut fusionner sa propre PR quand la CI est verte et que la vérification indépendante ne laisse aucun défaut bloquant. Le mainteneur garde la main sur `LICENSE`, `CODE_OF_CONDUCT.md` et ce fichier.
5. Ne commence jamais un ticket hors périmètre de la phase courante (voir `docs/planification.md`). Une bonne idée hors périmètre devient une issue, pas un commit.

## 7. Définition de « fait »

- [ ] CI verte (lint, typecheck, tests, no-network)
- [ ] Testé sur appareil réel (signalé dans la PR par le reviewer humain)
- [ ] Textes d'UI vérifiés contre `docs/copy-tone.md`
- [ ] Docs mises à jour si le comportement documenté change

## 8. Interdits

- Ajouter de la télémétrie, de l'analytics, du tracking, quoi qu'il arrive, même « anonyme ».
- Demander une permission système sans justification écrite dans le ticket.
- Introduire un compte utilisateur, une authentification ou un serveur requis.
- Promettre un effet médical, un diagnostic ou un conseil de traitement, dans le code comme dans les textes.
- Modifier `LICENSE`, `CODE_OF_CONDUCT.md` ou ce fichier sans validation explicite du mainteneur humain.

## 9. Quand tu bloques

Si une spec est ambiguë, que le ticket contredit la planification, ou que deux documents se contredisent : **arrête-toi et pose la question dans la PR**, avec ta proposition préférée. Mieux vaut une question qu'une hypothèse silencieuse.