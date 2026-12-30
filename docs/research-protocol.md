# Protocole de recherche utilisateur — panel TDAH

Version 1.0 — utilisé pour la Phase 2 (beta privée, mars 2027) et réutilisé à chaque phase majeure.

## Objectif

Vérifier que Cortex réduit réellement la charge et la paralysie, sans jamais ajouter de culpabilité. Le protocole est simple, répétitif et sans équipement : il doit pouvoir être rejoué par des contributeurs non chercheurs.

## Recrutement

- **5 testeurs minimum**, autodéclarés TDAH (diagnostiqués ou non — le diagnostic n'est pas exigé, on le note simplement).
- Mix de profils : étudiants, actifs, parents ; utilisateurs confirmés et non-utilisateurs d'apps de productivité.
- Canaux : communautés TDAH francophones (subreddits, Discord body doubling, associations), en toute transparence sur le projet open source.
- **Consentement écrit** avant la première session : données locales, aucune captation d'écran sans accord, droit de retrait à tout moment, pas de contrepartie exigée (rémunération symbolique si budget).

## Session 1 — Observation (1 h, à distance ou en présentiel)

1. **(5 min)** Sans aide : « installe et découvre l'app comme chez toi ». On note où l'utilisateur hésite.
2. **(15 min)** Parcours guidé : capture vocale → inbox → tâche → micro-étapes → anneau → terminé. On note chaque friction sans aider avant 60 s d'hésitation.
3. **(10 min)** Tâche réelle de la vie du testeur passée dans l'app.
4. **(15 min)** Interview semi-directive : « raconte-moi la dernière fois que tu as abandonné une app de ce genre ». « Qu'est-ce qui te ferait supprimer Cortex ? »
5. **(10 min)** Réglages : faire modifier un rappel, activer le mode surcharge sensorielle, exporter ses données.
6. **(5 min)** Debrief libre.

## Grille d'observation (remplie à chaud)

| Moment | Réaction observée | Friction (blocante / gênante / mineure) | Verbatim exact |
| --- | --- | --- | --- |
| Premier lancement | | | |
| Capture | | | |
| Inbox / tri | | | |
| Micro-étapes | | | |
| Anneau / temps | | | |
| Réglages / export | | | |

Question critique notée à chaque session : **« As-tu ressenti de la culpabilité ou du jugement à un moment ? »** Toute réponse non nulle est un bug de ton, prioritaire.

## Session 2 — Usage réel (2 semaines plus tard)

Le testeur garde l'app 2 semaines, puis entretien de 30 min : ce qui est resté, ce qui a été abandonné, la dernière session utile, la dernière session abandonnée. Métrique clé : le parcours complet a-t-il été utilisé ≥ 3 fois par semaine ?

## Synthèse

- Regrouper les frictions par écran, trier par fréquence × gravité.
- Top 10 des frictions → tickets GitHub (labels `panel-feedback`, phase en cours).
- Les verbatims sur le ton éditorial sont transmis à `docs/copy-tone.md` (une règle nouvelle = une entrée dans la table de conversion).
- La synthèse anonymisée est publiée dans le dépôt : la recherche est une contribution visible.

## Éthique

- Aucune donnée du panel ne quitte l'équipe sans anonymisation.
- Les sessions ne sont pas enregistrées sans accord explicite et révocable.
- Cortex n'est pas un soin : si un testeur exprime une détresse, on l'oriente vers des ressources appropriées et on arrête la session.