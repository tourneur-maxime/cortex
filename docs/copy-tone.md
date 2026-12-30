# Ton éditorial Cortex

Ce document fait **autorité** : toute chaîne de caractères visible par l'utilisateur est relue contre ces règles, en revue de PR, comme du code. Un écran techniquement parfait mais culpabilisant est refusé.

## Principe fondateur

> L'utilisateur TDAH reçoit déjà toute la journée assez de messages du type « tu aurais dû ». Cortex n'en ajoute jamais un seul.

## Les 6 règles

1. **Jamais de passé culpabilisant.** Le passé n'apparaît pas à l'écran comme une dette. Chaque matin recommence à zéro, explicitement.
2. **Jamais d'injonction.** On propose, on ne donne pas d'ordre. L'utilisateur a toujours une porte de sortie honnête (« laisse-moi, c'est voulu »).
3. **Toujours garder la place.** Toute interruption promet de restituer le contexte exact.
4. **Pas de fausse urgence.** Pas de badge rouge, pas de vibration agressive, pas de compteur qui panique. L'urgence visuelle est un choix de l'utilisateur, pas de l'app.
5. **Les statistiques décrivent, elles ne jugent pas.** « Ce type de tâche te prend 1,4× le temps prévu » est un fait utile ; « tu sous-estimes toujours » est une accusation.
6. **L'app assume ses limites.** Le body doubling dit « à essayer » ; l'app dit « accompagnement, pas un soin ».

## Table de conversion

| ❌ Interdit | ✅ Cortex |
| --- | --- |
| « Tu as échoué / raté / oublié » | « Cette tâche t'attend toujours, sans jugement » |
| « Série brisée ! » | « Aujourd'hui est un nouveau jour » |
| « En retard sur ton objectif » | « Le reste attend sagement » |
| « Tu devrais faire… » | « Une idée si tu veux : … » |
| « 3 rappels ignorés » | « Tu préfères moins de rappels ? » |
| « Ta semaine était mauvaise » | « Ta semaine, vue simplement » |
| « Il faut terminer cette étape » | « Je fais juste l'étape 2 ? » |

## Micro-règles de forme

- Phrases courtes (≤ 15 mots pour l'UI, ≤ 25 pour les explications).
- Tutoiement systématique, vocabulaire concret, pas de jargon produit.
- Emoji : maximum 1 par écran, jamais dans les notifications de rappel.
- Boutons : verbe + bénéfice quand possible (« Je vais manger — l'attente me garde ma place »).
- Notifications : jamais de point d'exclamation, jamais de son dur par défaut.

## Checklist revue UI (à cocher dans chaque PR visuelle)

- [ ] Aucun mot de la liste interdite (`échec`, `raté`, `retard`, `oublié`, `devrais`, `il faut`, `brisé`)
- [ ] Chaque interruption propose une sortie honnête
- [ ] Chaque statistique décrit sans accuser
- [ ] Aucune urgence visuelle non demandée par l'utilisateur
- [ ] Les limites (pas un soin, body doubling non prouvé) restent visibles là où c'est pertinent
