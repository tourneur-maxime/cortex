# Cortex — plan

## Ce qui t'attend

1. Débloquer le tri de l'Inbox (B2b), garé jusqu'à ta réponse (`QUESTIONS.md` 27), et répondre, si tu veux, sur l'anneau de B4 (`QUESTIONS.md` 56 à 60) : il est codé sur leurs défauts, Pause et Fini compris.
2. Choisir comment essayer l'app sur un téléphone, personne ne l'a encore vue tourner (20), et que faire du contrôle local instable (51).
3. Valider ce qui est construit sur des défauts : les textes (26, 31, 36, 38, 49, 52), puis les choix de B3 et B5 (6, 32, 34, 35, 37, 39 à 48, 50) ; et, pour B6 à venir, où va ta copie, sa relecture et ses textes (62 à 64).
4. Avant le premier APK distribué : entrées 4, 7 et 61 (ta copie de données aura-t-elle un mot de passe ?), puis ta clé de signature (`docs/release.md`).
5. Les autres, sans urgence : les restes à supprimer ou non (54) et la ligne d'attribution des descriptions de PR (55), puis 1, 3, 5, 8 à 19, 22 à 25, 28 à 30, 33. Prochain numéro libre : 65.

**À signaler** : le test no-network qu'`AGENTS.md` (4.3, 6.2 et 7) suppose existe depuis la PR 43 (B6a). Il ne prouve pas tout : « Conception de B6 », « B6a ».

**État au 2027-01-02** : PR 1 à 41 fusionnées, sauf la 14, fermée. Le code est celui de `a210b07` (PR 41) ; la PR 42 ne change que des documents. La PR 43 (B6a, test no-network) est codée : avec elle, 1318 tests de l'app et 38 des scripts (4 sautés sans JDK). B3 (PR 26 à 35), B5 (PR 36) et B4 limité à l'anneau, à la teinte et à Pause/Fini (PR 40 et 41) sont terminés côté code : fusionnés, pas faits, faute d'essai sur appareil (`AGENTS.md`, 7). B6 : B6a codé, trois PR de code à venir (« Conception de B6 »).

## But

Phase 1 « MVP cœur sans IA » de `docs/planification.md`, tickets B1 à B6 de `docs/backlog.md`. La Phase 0 (A1 à A5) est fusionnée : voir sa rétrospective.

## Ordre de travail

**Séance ouverte le 2027-01-01.** Mots du propriétaire : « Continue d'avancer, on verra les questions plus tard ». La suite est l'interprétation de la session (pas ses mots) : la Phase 1 reprend sur le défaut écrit de chaque entrée ouverte. Cela ferme l'entrée 21, et aucune autre.

- Borne de la séance : B3, découpé en PR de 400 lignes au plus, puis B5. B5 passe donc avant B4, contre l'ordre du backlog : choix de la session du 2027-01-01, pas une décision du propriétaire. Borne atteinte le 2027-01-02 (PR 36).
- B4 : limité à l'anneau, à la teinte et à Pause/Fini. Sa notification reste garée : nouvelle permission système et nouveau paquet. C'est le défaut de l'ancienne entrée 53, que la session applique en lisant ainsi ton « Continue d'avancer » du 2027-01-02 (ci-dessous) ; tu ne l'as pas confirmé toi-même.
- B2b reste garé : le défaut de l'entrée 27 est d'attendre sa réponse.
- B6 : pas avant une entrée de `QUESTIONS.md`, avec un défaut, sur le chiffrement de l'export. L'entrée 61 remplit cette condition (2027-01-02).
- Aucune persistance de brouillon (défaut de l'entrée 32).

**2027-01-02, après B3 et B5.** Mots du propriétaire : « Continue d'avancer ». La suite est l'interprétation de la session (pas ses mots) : le défaut de l'entrée 53 s'applique, donc B4 limité à l'anneau, à la teinte et à Pause/Fini, et la notification de fin reste garée. Cela ferme l'entrée 53, et aucune autre : les autres restent ouvertes sur leur défaut.

**2027-01-02, après B4.** La suite est B6, selon « Conception de B6 ». La session la lit sous la même phrase, « Continue d'avancer » : c'est son interprétation (pas les mots du propriétaire). B2b attend toujours la réponse à l'entrée 27.

Dans l'ordre du backlog, sauf B5 avant B4. Avant chaque ticket, relire les entrées de `QUESTIONS.md` citées.

1. B1 : écran Aujourd'hui (fusionné, pas fait ; entrées 9, 22 à 26 et 33)
2. B2, coupé en deux (entrées 4 et 7) :
   - B2a, capture au clavier (fusionné, pas fait ; entrées 28 à 33) : le socle (champ de texte, requêtes, store), puis l'écran Inbox, deux PR pour rester sous 400 lignes ;
   - B2b, tri, explication en une ligne et « Tout accepter » : **garé**, `AGENTS.md` (4.2) et le planning se contredisent (entrée 27).
3. B3 : tâches, micro-étapes, chronométrage, en dix PR dans l'ordre B3a à B3e (« Conception de B3 » ; entrées à relire : 4, 6, 25, 32 et 34 à 46)
4. B4 : anneau de temps limité, en deux PR de code, terminé côté code avec la PR 41, pas fait (« Conception de B4 » ; entrées à relire : 10, 11, 12, 20, 45 et 56 à 60). La notification persistante est garée.
5. B5 : accueil du premier lancement, avant B4 (fusionné, pas fait ; entrées 32 et 47 à 50)
6. B6 : réglages, export JSON, test no-network : quatre PR de code, la première codée (B6a, PR 43 ; « Conception de B6 » ; entrées à relire : 7, 8, 11, 20 et 61 à 64)

Un ticket = une branche = une PR. L'agent peut fusionner sa propre PR quand la CI est verte et que la vérification indépendante ne laisse aucun défaut bloquant. Le mainteneur garde la main sur `LICENSE`, `CODE_OF_CONDUCT.md` et `AGENTS.md`.

Cette règle est celle d'`AGENTS.md` (6.4), depuis la PR 7, fusionnée par le propriétaire le 2026-12-31. Ses mots le même jour : « à partir de maintenant tu peux merger toi meme », « Oui, modifie §6.4 », puis « Merge toi meme les PRs sur ce repo ». Les PR 8 et 9, fusionnées par l'agent juste avant la PR 7, l'ont été sur sa parole. `docs/planification.md` n'est pas aligné (lignes 43, 50 et 154) : `QUESTIONS.md` 13.

## Conception de B3

Faite le 2027-01-01, avant tout code. Les choix de cette section sont ceux de la session, pas tes mots : ceux qui te reviennent ont une entrée (34 à 37) avec un défaut.

### Constat

- Une tâche créée sans rangement prend « inbox » (`app/src/db/queries/tasks.ts:40`).
- Aujourd'hui ne lit que « maintenant » (`app/src/lib/today.ts:30`).
- L'onglet Inbox ne montre que les captures (`Captures`, dans `app/src/screens/Inbox.tsx`).
- Aucun écran ne crée de tâche : l'action `create` de `app/src/stores/useTasks.ts` n'est appelée que par les tests.
- Aucun document ne dit où créer une tâche à la main : `docs/planification.md:77` ne décrit que le chemin capture, inbox, tâche (`QUESTIONS.md` 34 et 35).

B3 remplit l'écran `TaskDetail` existant et ne crée aucun écran.

### Découpage en dix PR

Tailles estimées, hors tests.

| PR | Contenu | Fichiers principaux | Lignes |
| --- | --- | --- | --- |
| B3a | Étapes : requêtes et état | `db/queries/steps.ts`, `stores/useTasks.ts` | ~220 |
| B3b | Détail d'une tâche, statuts, suppression, patron d'écriture | `lib/writes.ts`, `lib/useTaskDetail.ts`, `screens/TaskDetail.tsx` | ~290 |
| B3c | Création depuis l'Inbox ; retour arrière d'une coche, dans un commit séparable | `screens/Inbox.tsx`, `screens/Aujourdhui.tsx` | ~250 |
| B3d | Quatre PR : afficher, ajouter et cocher les étapes ; corriger les restes de leur vérification ; déplacer et retirer ; renommer (tâche, étape) | `lib/draft.ts`, `lib/useTaskDetail.ts`, `screens/TaskDetail.tsx` | ~400, ~250, ~280, ~200 |
| B3e | Chrono et durée prévue, trois PR : données et état (migration 002) ; écran du chrono ; écran de la durée prévue | `db/queries/timer.ts`, `stores/useTasks.ts` ; `lib/useTimer.ts`, `screens/TaskDetail.tsx` | ~300, ~300, ~100 |

B3a et B3b ne s'atteignent dans l'app qu'après B3c : jusque-là, seuls les tests les prouvent.

### Patron d'écriture commun

`lib/writes.ts` porte les écritures de B3. Les marques `saving`, `slow` et `refused` sont gardées hors de React, pour survivre au départ de l'écran. Aucun texte n'annonce un fait avant le COMMIT. `useToday` n'y est pas migré, sauf « Je la remets » (B3c).

| Point de défaillance | Ce qui se passe |
| --- | --- |
| La base refuse | Tout est annulé ; un message s'affiche sous le contrôle, sous la liste et ses boutons pour une étape cochée, déplacée, renommée ou retirée (`QUESTIONS.md` 39) ; le même bouton réessaie |
| Écriture lente (plus d'1 s) ou muette | « L'enregistrement prend son temps. » ; pas de second essai ; « Revenir » marche |
| Départ de l'écran | L'écriture va au bout ; un refus arrivé pendant l'absence attend ; un refus déjà vu s'efface au départ |
| Ligne disparue | L'app relit, puis montre l'écran neutre |
| Double appui | Verrou synchrone par clé : une seule écriture |
| App arrêtée | Tout ou rien : la transaction est validée en entier ou pas du tout |
| Texte saisi | Brouillon en mémoire, rendu au champ après un refus, jamais écrit en base (`QUESTIONS.md` 32) |

### Suppression

La migration 001 fait déjà partir les étapes avec la tâche (`ON DELETE CASCADE`, `app/src/db/migrations/001_initial_schema.ts:24`) et refuse la suppression tant qu'une capture pointe vers la tâche. Le code détache la capture puis supprime la tâche, dans une seule transaction (`app/src/db/queries/tasks.ts:144-147`), ce qui est déjà testé (`app/src/stores/useTasks.test.ts`). Aucune migration n'est nécessaire pour cela (`QUESTIONS.md` 4 et 6).

Piège : la capture détachée garde `processed = 1` et ne revient pas dans l'Inbox. Aucun texte ne doit promettre le contraire (`QUESTIONS.md` 35).

### Chrono

- Migration 002, additive : table `timer` à ligne unique (`id` contraint à 1, `task_id` avec `ON DELETE CASCADE`, `started_at`).
- Préférée à une clé dans `settings` : la base garantit un seul chrono, la ligne part avec la tâche, l'arrêt et `actual_min` s'écrivent dans la même transaction, la relecture passe par `useReading`.
- Unité mesurée : la tâche, pas l'étape (B3e).
- Lancer un chrono pendant qu'un autre tourne arrête l'autre.
- Horloge du téléphone reculée : rien n'est compté, et le texte le dit. Horloge avancée : indétectable par l'app, d'où le bouton « Ne pas le compter » (`QUESTIONS.md` 37).
- « Ne pas le compter » vient après l'arrêt (37) : le temps est déjà écrit, le bouton rend à la tâche sa durée d'avant. Plus possible si l'app s'est arrêtée entre-temps, si un autre arrêt a eu lieu ou si cette durée a changé : le temps reste compté. Une tâche faite ou laissée de côté arrête son chrono, et son temps compte (37). Une tâche qui n'est plus ouverte ne lance pas de chrono.
- L'heure retenue est celle de l'appui, pas celle où la base répond. `actual_min` garde le temps exact, seul l'affichage arrondit (42). Durée prévue : de 1 minute à un jour (43).
- La durée prévue s'affiche sous le temps passé, jamais comparée à lui : ni reste, ni pourcentage, ni couleur. Levé par B4 pendant que l'anneau tourne (« Conception de B4 »). C'est un choix de la session, adossé au ton d'`AGENTS.md` (5) : aucun document ne l'impose, et `docs/copy-tone.md` (règle 5) admet une comparaison qui décrit sans juger. Elle se fixe, se change et s'efface quel que soit le statut, comme le nom (46). Un champ vide n'efface rien : effacer a son bouton.
- À l'écran, des minutes, pas des secondes : rien ne défile (`docs/copy-tone.md`, règle 4). Ce nombre est celui que l'arrêt garderait. Aucune écriture tant que le chrono tourne.

### Retour arrière d'une coche (`QUESTIONS.md` 25)

- Sur Aujourd'hui, sous la liste : « Tu as coché : », le titre, « Je la remets ». Sans minuteur.
- Dans le détail : « Je la reprends ».

### À signaler

- Réordonner les étapes se fait par les boutons « Monter » et « Descendre » : aucune bibliothèque de geste (B3d).
- B3c emploie `processed` pour un geste manuel, alors que `docs/architecture.md:97` dit « traité par l'IA nocturne » : la ligne est complétée dans B3c.
- L'esquisse 4 porte deux emoji pour un maximum d'un par écran (`docs/copy-tone.md`) : l'écran de B3 s'en tient au maximum.
- Le MINEUR « confirmation ambiguë » de B2a est corrigé dans B3d, pour l'Inbox comme pour les étapes.

## Conception de B4

Faite le 2027-01-02, avant tout code. Les choix sont ceux de la session, pas tes mots : ceux qui te reviennent ont une entrée (56 à 60) avec un défaut. État : tout est codé, l'anneau et sa teinte (PR 40), Pause et Fini (PR 41). Fusionné, pas fait : il manque l'essai sur appareil (`QUESTIONS.md` 20).

En une phrase : l'anneau est une vue du chrono de B3. Il s'affiche quand le chrono tourne sur la tâche ouverte et qu'elle a une durée prévue. Ni table, ni permission, ni paquet de plus. Le JavaScript de `react-native-svg`, déjà installé, revient avec lui dans l'export de production (mesuré le 2027-01-02), sur le défaut de l'entrée 11.

### Modèle

- Un seul temps, celui qui alimente déjà `actual_min`. Part restante = 1 − (`actual_min` + séance en cours) / `estimated_min`, sans arrondi. Compter la séance seule ferait repartir l'anneau de zéro après chaque pause.
- Sans durée prévue : le chrono d'aujourd'hui, inchangé, pas d'anneau (« Ajouter une durée prévue » est juste dessous). Durée prévue hors bornes en base : pas d'anneau (`QUESTIONS.md` 56).
- Durée atteinte ou dépassée : piste vide et « 31 min passées. La durée prévue est atteinte. », sans compter le surplus. Une tâche reprise à 40 min sur 25 s'ouvre dans cet état (56).
- Horloge reculée, ou heure de départ illisible en base : pas d'anneau, le texte de B3 reste. L'horloge qui recule pendant qu'il tourne l'ôte à son réveil suivant (2 s environ pour 25 min prévues, une minute avec « réduire les animations » ou la durée atteinte), ou dès que l'écran se redessine ; d'ici là il garde la valeur d'avant le recul, jamais une autre.

### Pause et Fini

- Pause = `stopTimer` : le temps va dans `actual_min`, relancer reprend l'anneau au même point. L'anneau s'en va pendant la pause et « Temps passé : 12 min. » reste, avant comme après un arrêt de l'app ; au repos, aucune comparaison (57). Le bouton garde la place du chrono, au-dessus de l'anneau : c'est le même, sous le doigt qui l'a lancé. Il dit « Je fais une pause » quand l'anneau est là, « J'arrête le chrono » sinon (57). Écartés : un anneau gelé grâce à `lastStop` (perdu si Android ferme l'app) ; une vraie pause en base (migration 003).
- Fini = `setStatus('done')`, qui arrête le chrono et compte le temps dans la même transaction (`setStatusAndTimer`, `app/src/db/queries/timer.ts`). Un second « C'est fait » est répété sous l'anneau tant qu'il tourne, même libellé que celui du haut, qui sort de l'écran dès quelques étapes (57). Même clé d'écriture, même exclusion, une place à lui. Il est lu « C'est fait : Ranger le bureau » (59).
- « Ne pas le compter » ne change pas. La reprise après un arrêt de l'app est déjà garantie par `timer.started_at` et `actual_min`. La page, elle, se rouvre en haut : `app/src/navigation/position.ts` n'enregistre que l'écran et la tâche (lu dans le code), donc l'anneau peut être plus bas que l'écran (`QUESTIONS.md` 45).

### Place et animation

- Dans le bloc chrono du détail, sous les étapes (suit l'entrée 45). Aucune route nouvelle. Écarté : un écran à part comme l'esquisse, car `app/src/navigation/position.ts` ne restaure que `TaskDetail`. Prix : sur une longue liste, l'anneau est plus bas que l'écran.
- Recalcul au minuteur dans un composant feuille (`Minuteur`, `app/src/screens/TaskDetail.tsx`) : ses pas ne redessinent ni le détail ni la liste. Le réveil de B3, un par minute, les redessine toujours. `Anneau` reste pur, ses tests ne changent pas, `progress` reçoit la part restante.
- `Animated` écarté : son pilote natif n'accepte que `style`, et les tests d'`Anneau` interdisent transformation et opacité.
- Pas = le temps pour avancer de 0,5 dp, borné entre 1 s et 10 s : 25 min prévues, un réveil toutes les 1,9 s environ ; 1 min, un par seconde. S'y ajoute un réveil à l'instant où le nombre, la teinte ou la phrase change : 800 en tout sur 25 min, compté par un test. Jamais deux réveils en moins d'une seconde, quoi que dise l'horloge : un de ces changements peut donc se voir jusqu'à une seconde après (59). Plus de pas rapide une fois la durée atteinte. Aucun réveil en arrière-plan, écran quitté, chrono arrêté ou arrêt en cours d'écriture.
- « Réduire les animations » du téléphone : un pas par minute, quand le nombre change, plus un à 80 % et un à 100 %. De même tant que le système n'a pas répondu, ou s'il refuse.
- Lecteur d'écran : l'anneau se lit « Il reste 13 min sur 25. » quand on le parcourt. L'anneau fait deux annonces au plus par séance, à 80 % et à 100 % ; « Le chrono tourne. » de B3 reste au lancement, en plus. Ce qui était franchi à l'ouverture ne se dit pas, ni ce qui l'est une seconde fois (durée allongée) ; les deux franchis en arrière-plan : seule la fin se dit, au retour (59). Ce qui a été annoncé est gardé en mémoire : app arrêtée puis durée allongée, une annonce peut revenir dans la même séance (59).
- Critère « 60 fps » du backlog : non prouvé, à mesurer sur téléphone (`QUESTIONS.md` 20). Le backlog demande aussi un anneau « animé » : l'anneau avance par petits pas (un toutes les 1,9 s pour 25 min), pas en continu (20).

### Teinte, temps et textes

- À 80 % du temps passé, la teinte change : nouveau token `ring.arcEnd`, nouvelle prop `ending` sur `Anneau`. Défaut (58) : encre `#1f2937`, 11,9:1 sur la piste, 3,04:1 contre l'arc gris, déjà dans la palette. C'est la seule qui se voit sans percevoir les couleurs. Écartés : sarcelle `#115e59` (1,57:1 contre l'arc gris) ; ambre, que le test « aucune couleur ne tire vers le rouge » (`app/src/tokens.test.tsx`) refuserait une fois `ring.arcEnd` ajouté à sa liste. La longueur de l'arc et le nombre donnent la même information.
- Minutes restantes, pas mm:ss : cohérent avec B3 et avec « pas de compteur qui panique » (`docs/copy-tone.md`, règle 4) (59).
- B4 lève le choix « jamais comparée » de B3 seulement pendant que l'anneau tourne ; au repos rien ne change. Avec l'anneau, sa phrase remplace « Le chrono tourne : N min. » ; « Temps passé avant » reste.
- Nombre = prévu − passé, arrondi, au moins 1 tant que la durée n'est pas atteinte. Au centre : « 13 min » et « restantes » (ou « restante »), puis « 31 min » et « passées » (ou « passée ») ; à partir de 100, le nombre seul : « 100 min » dépasserait les 88 de large en gros caractères (`QUESTIONS.md` 10).
- Sous l'anneau : « Il reste 13 min sur 25. », puis « 31 min passées. La durée prévue est atteinte. » À voix haute seulement : « Tu approches de la durée prévue. » à 80 %, « La durée prévue est atteinte. » à 100 %. La phrase garde la place de la plus longue possible, jusqu'à 99 999 min passées (69 jours) (59) : rien ne bouge dessous, au prix d'une ligne vide sur beaucoup d'écrans. Boutons : « Je fais une pause » et « C'est fait ».
- Écran, son, vibration : rien (60). L'écran s'éteint selon le téléphone ; au retour l'anneau est juste. `VIBRATE` reste bloquée (`app/app.json`). Option notée : `expo-keep-awake` (MIT, déjà installé par `expo`, aucune permission dans son manifeste Android) deviendrait une dépendance directe.

### Points de défaillance attendus du code

Aucune transaction nouvelle. Attentes touchées : écriture du chrono, écriture du statut, lecture du réglage de mouvement réduit. Les réponses de l'anneau sont en tête d'`app/src/lib/useTimer.ts`, celles de Pause et Fini en tête d'`app/src/lib/useTaskDetail.ts`.

| Point de défaillance | Ce que le code doit traiter |
| --- | --- |
| Double appui sur « Je lance le chrono » | Le second appui ne doit pas tomber sur « C'est fait » |
| L'anneau apparaît ou part | Il pousse les boutons : aucun appui ne doit changer de cible |
| Pause et Fini au même instant | Une seule écriture |
| Fini refusé ou lent | Son texte s'affiche en haut, hors de vue : le répéter près de l'anneau, sans seconde annonce. Celui de la pause y est déjà, en bas du bloc du chrono |
| Base muette | L'anneau se fige à l'appui, et repart si l'arrêt est refusé |
| Écran quitté pendant l'écriture | L'écriture va au bout, comme en B3 |
| Réglage de mouvement réduit refusé, muet ou reçu après démontage | Un pas par minute ; une réponse tardive ne change rien à un écran démonté |
| 80 % atteint pendant une écriture lente | Le temps est figé : rien ne s'annonce. Arrêt refusé : le refus se dit, puis ce qui a été franchi |

### Découpage

| PR | Contenu | Lignes hors tests |
| --- | --- | --- |
| Conception | Cette section et les entrées 56 à 60 (PR 39) | documents |
| L'anneau et sa teinte (PR 40, fusionnée) | Token, prop `ending`, calcul pur dans `app/src/lib/timer.ts`, pas réglable, composant feuille dans `TaskDetail.tsx`. Utilisable seule avec les boutons actuels, sans écriture nouvelle | ~200 |
| Pause et Fini (PR 41, fusionnée) | Libellé, second « C'est fait », refus près de l'anneau | ~120 |

La dernière PR permet de renoncer au second bouton sans toucher à l'anneau.

### Hors périmètre

- Notification de fin : garée par la session, qui applique le défaut de l'ancienne entrée 53 (interprétation du 2027-01-02). L'option est notée dans l'entrée 60.
- Coefficient « 1,4× » de l'esquisse : estimations apprises, placées en V1.5 (`docs/planification.md`, ligne 102).
- « étape 2/4 » de l'esquisse : le chrono mesure la tâche, pas l'étape (« Conception de B3 »).
- Durées toutes prêtes : aucun document n'en prévoit (`QUESTIONS.md` 56).

### À juger seulement sur téléphone

Avec `QUESTIONS.md` 20 : la fluidité et les 60 fps, la batterie, les sauts visibles sur 1 à 5 min, la lisibilité de la teinte, la relecture spontanée de la barre de progression par VoiceOver et TalkBack, la largeur du texte central (elle tient par le calcul avec la police du Mac, à 0,4 près pour « 99 min » à 125 % ; pas mesurée avec celle d'Android), et les bouts ronds (l'anneau paraît plein pendant les premiers 3,6 %, soit 54 s sur 25 min).

### Contradictions des documents

L'anneau se vide, comme dans l'esquisse. Des minutes, et non « 14:12 » (59). L'arc `#6b7280` des tokens est gardé contre le `#9ca3af` de l'esquisse. La notification du backlog et du planning est garée.

## Conception de B6

Faite le 2027-01-02, avant tout code. Les choix sont ceux de la session, pas tes mots : ceux qui te reviennent ont une entrée (61 à 64) avec un défaut.

Le ticket (`docs/backlog.md`, lignes 63 et 64) : Réglages, export JSON, section « tout est sur ce téléphone », test no-network en CI. Critères : l'export est réimportable ; la CI échoue si un octet réseau sort hors `ai/models.ts`.

### Découpage

La PR 42 (documents), puis quatre PR de code, notées B6a à B6d. Tailles estimées, hors tests.

| PR | Contenu | Lignes |
| --- | --- | --- |
| B6a (PR 43, codée) | Test no-network, quatre couches | ~230, réel : 396 modifiées, `.md` compris, hors tests et liste figée (52) |
| B6b | Réglages : la carte « Données » | ~50 |
| B6c | Lecture complète de la base et aller-retour | ~80 |
| B6d | Le bouton d'export | ~230 |

### B6a : test no-network

Codé (PR 43). Chaque couche a été essayée sur un changement fait exprès, hors du dépôt : elle tombe.

1. **Lint** (`eslint.config.js`, dans `npm run lint`). `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon`, `expo/fetch`, ainsi que `Linking`, `Share`, `Image`, `ImageBackground`, `NativeModules`, `Networking` et `TurboModuleRegistry` de React Native, et `expo-asset`, interdits dans le code de l'app hors tests. Exception par chemin pour `app/src/ai/models.ts`, sans effet aujourd'hui : le fichier n'existe pas.
2. **Jest** (`app/jest.network.ts`, dans `npm test`). Chaque tentative (`fetch`, TCP, UDP, DNS, faux `XMLHttpRequest`, `WebSocket`, `EventSource` et `sendBeacon`, et les faux natifs `Networking`, `WebSocketModule`, `ImageLoader`, `ExpoFetchModule` et `Linking`) est notée puis refusée, et zéro est exigé après chaque test et en fin de fichier. Avant, un `catch` pouvait avaler le refus : le test restait vert.
3. **Bundle** (`npm run test:no-network`, étape de CI). Export Android et source map : aucune API réseau dans le code de l'app hors `models.ts`, et les modules réseau des dépendances égaux à `scripts/no-network/expected-network-modules.txt`. Critère : un mot du réseau dans le chemin du module ou dans son code livré, sans ses commentaires (les deux listes de mots sont dans `check-bundle.mjs`). 50 modules sur 1004 : React Native 24, Expo 14, `@expo/devtools` 4, `expo-asset` 3, `react-native-svg` 3, `expo-sqlite` 1, `whatwg-fetch` 1.
4. **Configuration** (même commande, et `npm test`). `INTERNET` reste bloquée dans `app/app.json` et absente des permissions attendues.

Limites :

- « Zéro API réseau dans le bundle » est impossible : React Native et Expo en embarquent, comme le `fetchText` de `react-native-svg` (`fetchData.ts`). La liste figée les couvre (`QUESTIONS.md` 11).
- Non prouvé : le code natif, iOS, et un nom d'API calculé que nul test n'exécute (`QUESTIONS.md` 8 et 20). La liste figée dit quels modules réseau sont là, pas que l'app ne s'en sert pas : une fonction d'une dépendance qui télécharge sous un nom anodin passerait, si aucun test ne l'exécute. `expo-asset` (`Asset.loadAsync`) était ce cas : le lint et le bundle le refusent maintenant par son nom, mais Jest ne le note pas. Passeraient aussi un paquet dont seul le natif touche au réseau sans qu'aucun mot de son JavaScript le dise, un processus enfant ou un worker lancé par un test, et l'adresse donnée à un `<Image>` rendu sous Jest (le lint et le bundle refusent `Image`).
- Sur Android, la vraie preuve est l'absence d'`INTERNET`. Elle n'est contrôlée sur l'APK que sur tag (20). Le ticket C2 (téléchargement de modèles) rétablira cette permission, et changera alors la couche 4.

Deviennent vraies avec B6a, sans y toucher : dans `AGENTS.md`, « Le test no-network en CI échoue sinon » (4.3), « no-network si réseau » (6.2) et « CI verte (lint, typecheck, tests, no-network) » (7) ; dans `CONTRIBUTING.md`, la règle 4, qui nomme maintenant la commande, et « Tests verts en CI (unitaires + migration + no-network) ». `docs/architecture.md` (ligne 184, « tout octet sortant ») reste plus fort que la preuve (11). Durée de CI ajoutée : 18 s pour l'étape, mesurées le 2027-01-02. `npm test` prend 53 s, contre 35 à 56 s sur les trois derniers jobs de `main` ; le job entier 116 s, contre 73 à 103 s.

### B6b : Réglages

- Une carte « Données » : « Tout est sur ce téléphone. Cortex n'envoie rien. » (64). Composants existants, démo gardée en développement.
- Réserve : pas prouvé sur iPhone, la base y est probablement dans la sauvegarde iCloud (`QUESTIONS.md` 8).
- Hors de B6b : IA (hors phase, `AGENTS.md` 6.5), réglages de confort et lien vers le code source (le ticket ne les demande pas, `docs/backlog.md`, ligne 63), revoir les réponses de l'accueil (`QUESTIONS.md` 48).

### B6c : lecture complète et aller-retour

- `app/src/db/dump.ts`. Format : `{ app: "cortex", format: 1, schema: <user_version>, exported_at, tables: { ... } }`.
- Lecture dans une seule transaction, par la file unique ; conversion en JSON après.
- Les tables sont lues dans `sqlite_schema` : celle d'une future migration serait exportée sans y penser. Un test compare aux huit tables connues.
- `ORDER BY rowid` ; les BLOB passent par `hex()` et `unhex()`, en SQL.
- `app/src/db/testing/restore.ts`, fonction de test, relit le JSON dans une base vide et migrée. « Réimportable » est ainsi prouvé par un aller-retour sous Jest (huit tables remplies, BLOB nul et vide, emoji, trou de `rowid`, chrono en marche), sans écran (63).

### B6d : le bouton d'export

- `app/src/lib/fichier.ts`, seul à importer `expo-file-system` (gardé par le lint), `app/src/lib/useExport.ts`, et le bouton dans Réglages.
- Seule dépendance ajoutée : `expo-file-system` `~58.0.18` (MIT). `expo` en dépend déjà (`package-lock.json`) : il serait donc déjà compilé dans l'APK (APK non ouvert). À déclarer et à noter dans `docs/licences-dependances.md`.
- Le paquet contient du téléchargement : importé dans une copie d'essai, il ajoute cinq modules à la liste figée de B6a (`File.js`, `NetworkTasks.js`, `NetworkTasks.types.js`, `index.js`, `legacyWarnings.js`), à relire puis à figer avec cette PR (11). Son manifeste Android déclare `INTERNET` et les deux permissions de stockage, toutes trois bloquées dans `app/app.json`.
- Destination : un dossier choisi par toi (62). Nom : `cortex-2027-01-02-143005.json`.
- Ordre : sélecteur (hors de la file d'écriture), lecture de la base, création, écriture, relecture, puis annonce.

Points de défaillance que le code devra traiter :

| Point de défaillance | Ce qui se passe |
| --- | --- |
| Double appui | Verrou posé avant le sélecteur |
| Sélecteur annulé | Retour au repos, sans texte |
| App arrêtée derrière le sélecteur | Rien n'est écrit |
| La base refuse | Le refus s'affiche, aucun fichier n'est créé |
| Base ou écriture muette | « La copie prend son temps. » après 1 s, pas de second essai |
| Disque plein ou dossier retiré | Le fichier partiel est supprimé ; si c'est impossible, le texte le dit |
| App arrêtée pendant l'écriture | Fichier tronqué, donc illisible ; rien n'avait été annoncé |
| Relecture différente | Traitée comme une écriture ratée |
| Écran quitté | La copie va au bout, son message attend |

### Import

Pas d'écran dans B6 (`QUESTIONS.md` 63) : `docs/planification.md` (ligne 118) place « export/import complet » en Phase 6. Pour le futur ticket :

- remplacement plutôt que fusion, en une seule transaction ;
- refus si le JSON est tronqué, le fichier trop gros, le `format` inconnu, le `schema` plus récent, une table ou une colonne inconnue, ou un `id` absent (7) ;
- un `schema` plus ancien est accepté ; les clés étrangères sont contrôlées au COMMIT ; le chrono n'est pas repris ;
- confirmation calme : « Cette copie prendra la place de ce qui est ici. », « Je garde ce qui est ici ».

### Contradictions des documents

- `docs/architecture.md` (ligne 196) demande le « chiffrement du fichier d'export » avant la V1.5. Ailleurs : « l'utilisateur possède tout » (ligne 152), « Export en un tap » (`docs/esquisses.html`, ligne 611) et, pour l'index de la mémoire, « exportable en clair si l'utilisateur le veut » (ligne 560). Voir 61.
- `AGENTS.md` (1) dit qu'aucune donnée ne quitte le téléphone. Ici Cortex n'envoie rien : tu choisis toi-même un dossier. Si une autre app synchronise ce dossier, c'est elle qui envoie (62).
- `docs/backlog.md` range le test no-network dans B6 (semaine 6 du planning) ; `docs/planification.md` (ligne 74) le place en semaine 7. La session le fait avec B6, comme le backlog (11).

### Hors périmètre et preuves

- Écran d'import : `QUESTIONS.md` 63. Base chiffrée : V1.5 (`docs/architecture.md`). Réponses de l'accueil : 48.
- À prouver sur un téléphone (`QUESTIONS.md` 20) : le sélecteur réel, les dossiers qu'Android refuse, l'écriture sans permission de stockage, le nom final du fichier, la durée sur une grosse base.

### Après B6

Ce que la Phase 1 laisse, faisable sans décision de ta part :

- trous de test de l'Inbox et coût de `lines.ts` (« Ce qui reste, par ticket » ; prévus jusqu'ici avec B2b) ;
- accessibilité de base : état `disabled` de `Case`, annonces manquantes ;
- revue de ton (`docs/planification.md`, ligne 75).

Restent en attente : B2b (27), la notification de B4 (60), les essais sur appareil (20).

## État

**Où on en est, le 2027-01-02** : les PR 1 à 41 sont fusionnées, sauf la 14 (fermée sans fusion, remplacée par la 15 après un faux positif de détection de secrets sur une valeur de test). Les PR 37 à 39 ne changent que des documents. B1 (PR 19) est fusionné, pas fait. B2a (PR 21 et 22) aussi : aucun essai sur appareil ; le clavier, les lecteurs d'écran et « moins de 3 s » ne sont pas prouvés (`QUESTIONS.md` 20 et 30). B2b est garé (27). La borne de la nuit a été atteinte avec B2a ; ta réponse du 2027-01-01 relance la suite, dans la borne écrite sous « Ordre de travail ». Les PR 25 (conception de B3), 26 (B3a, étapes : requêtes et état), 27 (B3b, détail, statuts, suppression, patron d'écriture), 28 (B3c, création depuis l'Inbox, retour arrière d'une coche), 29 (B3d, première PR : afficher, ajouter et cocher les étapes), 30 (B3d, deuxième PR : les restes de la vérification de la 29), 31 (B3d, troisième PR : déplacer et retirer une étape) et 32 (B3d, quatrième PR : renommer une étape et la tâche, nettoyer les titres) sont fusionnées, `main` à `3e3e8c5` : B3d est terminé côté code, fusionné, pas fait. La PR 33 (B3e : chrono et durée prévue, données et état) est fusionnée, `main` à `255d611`. La PR 34 (B3e : écran du chrono) est fusionnée, `main` à `fb80d16`. La PR 35 (B3e : écran de la durée prévue) est fusionnée, `main` à `677b12b` : B3 est terminé côté code en dix PR, de la 26 à la 35, sans compter la conception (PR 25). Il est fusionné, pas fait : il lui manque l'essai sur appareil (20). La PR 36 (B5, l'accueil) est fusionnée le 2027-01-02, `main` à `1da701c`, 1153 tests : B5 est terminé côté code, fusionné, pas fait. La borne de la séance a été atteinte avec B5, puis B4 limité a suivi (ancienne entrée 53, fermée le 2027-01-02) : conception (PR 39), l'anneau et sa teinte (PR 40), Pause et Fini (PR 41). Il est terminé côté code : fusionné, pas fait. Le code est celui de `a210b07` (PR 41), 1301 tests ; la PR 42 ne change que des documents. B6a, le test no-network, est codé (PR 43). La suite est B6b, selon « Conception de B6 » : l'entrée 61 remplit la condition posée sur le chiffrement de l'export. B2b attend toujours la réponse à l'entrée 27. Prochain numéro libre de `QUESTIONS.md` : 65. Les tags `v0.0.0-test.N` donnent un APK signé avec la clé de debug. Personne ne l'a installé.

Sur l'alerte GitGuardian de la PR 15, mots du propriétaire le 2026-12-31 : « Je l'ai classée » (faux positif classé par lui). Le contrôle est alors passé à l'état « ignoré », pas « vert », et la PR a été fusionnée dans cet état.

**A1 à A5 sont fusionnés, pas « faits »** au sens d'`AGENTS.md` (7) : aucun essai sur un appareil réel, et le propriétaire n'a pas de téléphone Android (2027-01-01, journal). Une autre voie d'essai est à trouver (`QUESTIONS.md` 20). A5 n'a qu'un critère partiel : un tag d'essai produit un APK signé en clé de debug ; « installable » et le chemin « vraie clé » n'ont jamais été prouvés. La revue de complétion d'A3 a rendu MINEUR, défauts traités par la PR 11, fusionnée.

**Ce que l'APK de production contient.** La démo est exclue du bundle de production. La jauge n'y est donc pas. Anneau et le code JavaScript de `react-native-svg` y sont depuis la PR 40 (le détail d'une tâche dessine l'anneau) ; `BoutonDoux`, `Page` et les tokens y sont, et avec B1 Carte, Case et Pilule, avec B2a ChampTexte (constaté sur un export Android local, l'APK n'a pas été ouvert). La partie native de `react-native-svg`, chargement d'image compris, est compilée dans l'APK (`QUESTIONS.md` 11). Réglages est provisoire ; le détail d'une tâche ne l'est plus (B3b). Aujourd'hui reste vide tant que « À faire maintenant » (B3c) n'a pas été touché dans l'Inbox. Installer l'APK prouverait le démarrage, la navigation et la persistance, pas les composants absents (`QUESTIONS.md` 16).

### Avant le premier APK distribué

À l'agent :

- Fait le 2027-01-01, `npm audit` (`QUESTIONS.md` 12) : rien ne se corrige sans revenir à d'anciennes versions ou en forcer que leurs paquets n'ont pas prévues. Les chiffres ne bougent pas : 28 ou 29 paquets signalés, 7 avec `--omit=dev`. Aucune des failles n'est dans le code de l'app. À relancer à chaque montée de version d'Expo, et juste avant le premier APK distribué.
- Fait le 2027-01-01, `expo-system-ui` installé : l'avertissement du prebuild a disparu et le projet Android généré porte le réglage « clair ». Le thème du gabarit reste `DayNight` : c'est ce paquet qui le force en clair au démarrage de l'écran. La barre d'état garde des icônes sombres, même si le téléphone est en mode sombre (prouvé par un test). À voir sur un appareil : le résultat à l'écran, et la couleur de l'écran de lancement, affiché avant ce réglage.
- Ouvert, faute d'appareil (`QUESTIONS.md` 20) : mesurer le temps de lecture au démarrage sur un téléphone. L'app attend une seconde au plus avant de s'ouvrir sur Aujourd'hui (`LOAD_LIMIT_MS`, `app/src/navigation/position.ts`), et cette seconde couvre aussi l'ouverture de la base et ses migrations.

À toi, avant le premier APK distribué (le reste de ce qui t'attend est en tête du fichier ; mode d'emploi : `docs/release.md`) :

- Créer la clé de signature, la sauvegarder hors du dépôt, déposer les quatre secrets, puis pousser un tag d'essai neuf. Le chemin « vraie clé » n'a jamais tourné.
- Trancher `QUESTIONS.md` 4 et 7 (règle de la migration 001 : « Schéma », plus bas), et 61 (mot de passe de la copie).

Sans porteur, tant que `QUESTIONS.md` 20 est ouverte : installer l'APK d'un tag d'essai sur un téléphone Android. C'est le critère « installable » d'A5. L'essai dira aussi si l'app démarre sans la permission `INTERNET`, retirée.

### Ce qui reste, par ticket

Les deux résidus rattachés à A4 sont soldés par la PR 12 : les écrans et la barre d'onglets évitent l'encoche et la barre système (prouvé par les tests, pas vu sur un téléphone), et la démo n'est plus dans l'export Android de production (vérifié par recherche de ses textes, et le lint refuse de l'y remettre par un import).

- A5 (premier APK) : essai sur un téléphone (`QUESTIONS.md` 20), écoute avec TalkBack et VoiceOver, et les modules natifs compilés dans l'APK d'essai mais jamais exécutés. `react-native-screens` et `react-native-safe-area-context` s'essaient avec cet APK ; `react-native-svg` aussi, avec un APK construit après la PR 40 : lancer le chrono d'une tâche qui a une durée prévue (`QUESTIONS.md` 16). Le retour matériel, le geste de retour et la barre d'onglets en très gros caractères sont à essayer là : les tests n'en vérifient que les réglages. Le reste : « Avant le premier APK distribué ».
- B1, aucun essai sur appareil. Restes :
  - l'ordre selon l'énergie du créneau, sans données aujourd'hui (`QUESTIONS.md` 23) ;
  - base muette : la file de lectures n'a pas de plafond (11 en file après 10 retours, toutes exécutées, état final correct) : ce que cela fait sur un téléphone se juge avec `QUESTIONS.md` 20 ;
  - la dernière correction (dans `useToday.ts` et `useReading.ts` : un refus arrivé pendant l'absence reste affiché au retour) a été fusionnée sans contrôle préalable, puis contrôlée après coup (« Écarts de procédure ») ;
  - sur iPhone, un passage bref hors de l'app (état « inactive ») compte comme un départ et efface le texte d'une coche refusée, et aussi « C'est capturé ✓ » (B2a) (`QUESTIONS.md` 33) ;
  - une tâche cochée gardée 500 ms s'annonce `checked`, et `Case` n'a pas d'état `disabled` (`app/src/components/Case.tsx`) : à écouter sur un appareil (20) ;
  - le 2027-01-01, pendant la mise au point, un processus Jest est mort une fois en SIGSEGV : cause inconnue. Pas revu alors en 35 passages sur la branche, 35 sur `main` et 24 lancements indépendants (description de la PR 19). Un worker Jest est de nouveau mort en SIGSEGV le 2027-01-02 (« Contrôle local instable », plus bas ; `QUESTIONS.md` 51).
- B2a, aucun essai sur appareil. Restes :
  - au clavier ouvert, l'appui du premier coup et le champ jamais masqué : seuls les réglages sont prouvés ;
  - une capture ne se modifie pas et ne se retire pas (`QUESTIONS.md` 29) ; le texte pas encore enregistré se perd si l'app s'arrête (32) ;
  - « moins de 3 s » : à mesurer sur un appareil (`QUESTIONS.md` 20), après avoir choisi le point de départ du compte (30) ;
  - « fonctionne en mode avion » (critère de B2), « mode avion complet » (B3), et de même B5 : non essayé sur appareil, à juger avec `QUESTIONS.md` 20. Prouvé : dans toutes les suites de l'app, que la CI lance, chaque tentative réseau est notée et refusée, et zéro est exigé après chaque test (`app/jest.network.ts`) ; le test no-network de la CI ne trouve aucune API réseau dans le code livré de l'app (« Conception de B6 », B6a).
- B2a, MINEUR de la seconde passe de vérification (2027-01-01), non corrigés. B3 s'est terminé sans les reprendre : ils se reprennent avec B2b (`QUESTIONS.md` 27) :
  - des caractères de direction et de liaison sont coupés en bord de ligne (`app/src/lib/lines.ts`) : aucune lettre ne manque, mais un texte en hébreu ou en arabe avec marques de direction peut s'afficher autrement, ce qui contredit « tel quel » (`app/src/db/queries/captures.ts:6`) ;
  - la coupe de fin de ligne a un coût quadratique (`END`, `app/src/lib/lines.ts`) : sous Node, 183 ms pour une ligne de 10 000 espaces internes, 4,6 s pour 50 000 ; la durée sur un téléphone se mesure avec `QUESTIONS.md` 20 ;
  - trou de test : rien ne tombe si le message de lenteur et le texte montré s'effacent en quittant l'écran ;
  - trou de test : rien ne tombe si `restore` supprime les lignes vides et les retraits de la saisie en cours ;
  - trou de test : rien ne tombe si `\u202a-\u202e` ne sont plus traités comme invisibles ;
  - à savoir : une ligne retapée à l'identique pendant une écriture refusée ne revient qu'une fois ;
  - à savoir : l'ordre des lignes peut changer au retour (`a,b,c` envoyé et `b` retapé donnent `a,c,b`) ;
  - à savoir : le champ n'est pas verrouillé pendant l'enregistrement (choix de l'implémenteur, pour ne pas fermer le clavier : déduit, non essayé sur appareil, `QUESTIONS.md` 20) ;
  - à savoir : le vidage du champ pendant une composition au clavier (correction automatique, saisie asiatique) n'est pas prouvable sous Jest (`QUESTIONS.md` 20) ;
  - le 2027-01-01, au premier `npm test` d'une vérification, deux tests ont dépassé 5 s (`app/App.test.tsx`, `app/src/tokens.test.tsx`) pendant que d'autres suites tournaient ; pas revus en quatre relances. D'autres dépassements ont été mesurés le 2027-01-02 (ci-dessous).
- Contrôle local instable (`QUESTIONS.md` 51). Mesuré par la revue de complétion le 2027-01-02, machine à 10 cœurs, cinq `npm test` sur `1da701c`, le premier pendant que lint, typage et format tournaient :
  - 2 verts (1153 tests) ;
  - 2 rouges par `Exceeded timeout of 5000 ms for a test` (2 puis 3 tests, parmi « rouvert au lancement au-dessus de Reglages » dans `app/src/screens/TaskDetail.test.tsx`, « fixer : champ vide » dans `TaskDetail.duree.test.tsx`, « lancer puis arrêter » dans `TaskDetail.chrono.test.tsx`) ;
  - 1 rouge par un worker Jest mort en SIGSEGV sur `app/App.restart.test.tsx` (1152 tests réussis, cause non établie).
  - Les fichiers relancés seuls sont verts (3 sur 3, et 5 sur 5 pour `App.restart.test.tsx`). La CI est verte sur la même pointe. Charge de la machine au départ des passages : 11 à 25 ; un des passages rouges est parti d'une charge de 11.
- B2b : garé (`QUESTIONS.md` 27). Jusque-là, rien n'est trié automatiquement : ce qui est capturé reste dans l'Inbox, et n'arrivera sur Aujourd'hui que par ton geste, avec le bouton de B3c (`QUESTIONS.md` 35).
- B3b et B3c, aucun essai sur appareil : la place exacte des boutons sous le doigt et la lecture à voix haute ne sont prouvées que par les réglages (`QUESTIONS.md` 20).
- B3c, restes :
  - un refus ou une lenteur ajoute un texte sous le bouton et pousse les cartes du dessous, sans retenir les appuis : à juger sur un appareil (`QUESTIONS.md` 20) ;
  - les textes de la saisie (lenteur, refus, départ de « C'est capturé ✓ ») déplacent aussi les cartes, sans garde (`app/src/lib/useInbox.ts`) : à juger sur un appareil (20) ;
  - après « Je la remets », « + N choses cachées » et « Je m'y mets → » répondent tout de suite, seules les cases attendent : à juger sur un appareil (20) ;
  - « Tu as coché : » apparaît sans annonce à voix haute, le code n'en demande aucune (`app/src/screens/Aujourdhui.tsx`) : à écouter sur un appareil (20) ;
  - une tâche terminée ou laissée de côté depuis son détail ne se retrouve plus une fois le détail quitté (`QUESTIONS.md` 25).
- B3d, aucun essai sur appareil (`QUESTIONS.md` 20). Restes :
  - sur une longue liste, le texte d'une coche refusée peut être hors de l'écran (39) ;
  - un statut lent, refusé ou changé pousse les cases : elles ne répondent pas pendant 500 ms, sans le dire (20) ;
  - page qui ne rétrécit pas, et texte dont la hauteur ne change pas : seuls les réglages sont prouvés (20) ;
  - la plus grande hauteur atteinte par la page reste acquise jusqu'à la sortie (`app/src/screens/TaskDetail.tsx`, `Contenu`) : un blanc peut rester en bas, petit après « Je la garde », grand après « J'ai fini de changer » ou de nombreux refus réessayés ; à juger sur un appareil (20) ;
  - renommer : le clavier ne s'ouvre pas tout seul, il faut toucher le champ ; clavier ouvert, les deux réponses et le texte d'un refus peuvent être cachés : à juger sur un appareil (20) ;
  - « Renommer cette tâche » est en bas et le titre en haut : sur une longue liste, le nouveau titre peut être hors de l'écran, et rien ne le dit à voix haute (20) ;
  - un champ « Renommer » laissé ouvert l'est encore au retour, même sans rien y avoir changé : à juger sur un appareil (20) ;
  - sur une longue liste, l'étape choisie peut être hors de l'écran quand « Monter » ou « Retirer » se touchent (40) ;
  - après une réponse lente ou un refus, « Monter », « Descendre » et « Je la retire » sont actifs mais ignorent les appuis pendant 500 ms, sans le dire : à juger sur un appareil (20) ;
  - après « Monter » ou « Descendre », la nouvelle place n'est pas dite à voix haute ; dans ce mode, une étape faite ne se distingue pas d'une autre (20) ;
  - toucher une case pendant que la base se tait ne fait rien, et `Case` ne l'annonce pas `disabled` : à juger sur un appareil (20) ;
  - toucher « J'ajoute ces étapes » au repos peut fermer le clavier, l'Inbox l'évite : à juger sur un appareil (20) ;
  - dans l'Inbox, « C'est capturé ✓ » et « La suite est encore dans le champ. » font deux annonces de suite : à écouter sur un appareil (20).
- B3e, durée prévue, aucun essai sur appareil (`QUESTIONS.md` 20). Restes, à juger sur un appareil :
  - le clavier à chiffres réel : seul le réglage est prouvé (`number-pad`), et il peut ne pas avoir de touche pour se fermer ;
  - clavier ouvert, le champ, ses boutons et le texte d'un refus peuvent être cachés ;
  - une espace collée au bord (« 25 » suivi d'un blanc) laisse « J'enregistre cette durée » inactif, et l'espace ne se voit pas.
- B3e, chrono, aucun essai sur appareil (`QUESTIONS.md` 20). Restes :
  - à juger sur un appareil : les minutes au retour d'arrière-plan et après la fermeture de l'app par le système ; le lecteur d'écran, qui doit lire le temps quand on le parcourt, sans l'annoncer chaque minute ; « C'est fait » avec un chrono en cours, qui fait deux annonces de suite ; un refus arrivé pendant que l'app est en arrière-plan, affiché au retour mais pas redit à voix haute ;
  - cocher dans Aujourd'hui une tâche chronométrée arrêterait le chrono sans le dire : hors d'atteinte par le parcours ordinaire, seule la première tâche s'ouvre et elle n'a pas de case (44) ; à reprendre si Aujourd'hui change ;
  - `lastStop` ne garde que le dernier arrêt, en mémoire : ensuite, aucun écran ne permet de corriger la durée comptée (37) ;
  - sur une longue liste d'étapes, le chrono est plus bas que l'écran (45) ; l'anneau de B4 aussi.
- B5, aucun essai sur appareil (`QUESTIONS.md` 20). Restes :
  - le « pré-réglage de l'écran Aujourd'hui et des rappels » du ticket n'est pas fait : les réponses sont gardées, rien ne les lit (48) ;
  - à juger sur un appareil : les deux boutons sur un petit écran ou en gros caractères (il faut peut-être défiler), la place du lecteur d'écran quand l'accueil laisse l'app, et « moins de 60 s » ;
  - prouvé par le réglage seulement (20) : l'app qui ignore les appuis 500 ms après l'accueil. Déduit, non essayé : le retour d'Android quitte l'app depuis l'accueil, qui revient au lancement suivant ;
  - à mesurer avec `LOAD_LIMIT_MS` : si créer la base au premier lancement prend plus d'une seconde, l'accueil n'arrive qu'au deuxième (50).
- B6 : B6a codé (PR 43), B6b à B6d à venir (« Conception de B6 ») ; le contenu provisoire de Réglages part avec elles.
- B4, aucun essai sur appareil (`QUESTIONS.md` 20). Hors du code : la notification de fin (garée, « Ordre de travail »). À écouter sur un appareil : les deux « C'est fait ». Ce qui s'y juge aussi, dont les 60 fps non prouvés, les bouts ronds et la largeur du texte central, est sous « Conception de B4 ».
- B6 : contrôle réseau complet. `react-native-svg` sait aller chercher une image (`fetchText`, `SvgUri`, `SvgFromUri`, `Image`, et un SVG fourni en texte, `SvgXml`). Son JavaScript est dans l'export Android de production depuis l'anneau de B4 (`fetchText` et `SvgUri` retrouvés le 2027-01-02). Sa partie native est compilée dans l'APK. Cortex n'appelle rien de cela et le lint en interdit l'import (`QUESTIONS.md` 11) : la liste figée du test no-network contient ses trois modules (« Conception de B6 »).
- D1 (README) : le `README.md` décrit au présent des choses pas encore livrées, l'IA sur l'appareil (C3, C4) et l'installation par APK signé (A5) ou F-Droid (D3). Phrases antérieures à la PR 11, non modifiées.

### Limites de la garde de style du lint

Critère « aucun style ad hoc » d'A3. Mesuré le 2027-01-02, ESLint sur un extrait passé en entrée standard : un nombre en dur et une couleur par son nom dans `color` sont refusés. Ces formes passent :

- une couleur en `#` ou par son nom dans `boxShadow` ;
- une valeur négative ou calculée, un pourcentage, une clé entre guillemets ;
- `start`, `end`, `letterSpacing`, `elevation`, `zIndex`, `transform`, et `opacity` posé en attribut SVG.

### Revue de complétion et écarts restants

- 2026-12-31 : revue de complétion de la Phase 0 par un agent sans contexte, verdict MINEUR : aucun défaut dans le code, des documents périmés et des restes sans porteur (sections ci-dessus et liste ci-dessous).

Écarts de documents non corrigés, MINEUR :

- `README.md` (ligne 40) et son résumé anglais renvoient aux « Releases GitHub » ; `docs/release.md` dit que l'APK est un artefact de run, sans release (`QUESTIONS.md` 19).
- `README.md` (ligne 15) annonce le micro et le tri par l'IA pour le MVP ; `docs/planification.md` les place plus tard (`QUESTIONS.md` 19).
- `CONTRIBUTING.md` (ligne 9) renvoie vers des discussions GitHub désactivées et des `good first issue` qui n'existent pas (`QUESTIONS.md` 19).
- `CODE_OF_CONDUCT.md` (ligne 19) : adresse de signalement incomplète (`QUESTIONS.md` 17).
- Licences de dépendances indirectes hors de la liste d'`AGENTS.md` (3.5) (`QUESTIONS.md` 18).

### Écarts de procédure

- PR 19 (B1) : deux passes de vérification, MINEUR puis MINEUR. La dernière correction a été fusionnée sans vérification indépendante préalable ; la vérification de B2a l'a contrôlée après coup et confirmée juste.
- `ChampTexte` (B2a) a été ajouté sans l'issue avec maquette que demande `CONTRIBUTING.md`. Raison : séance sans toi, et le ticket exigeait une saisie sur plusieurs lignes qu'aucun composant ne faisait. La liste des composants de base vit dans `CONTRIBUTING.md`, section « Design system » : `ChampTexte` est à y ajouter (`Page` y manque aussi).

### Résidus hors dépôt

Inventaire du 2027-01-02, relevé avant la PR 37. Rien n'a été supprimé : la suppression, sur le Mac comme sur GitHub, attend ton accord (`QUESTIONS.md` 54).

- Sur le Mac, sous `/tmp` : les dossiers `verif26` à `verif36` (724 à 726 Mo chacun, environ 8 Go), leurs dossiers voisins (`verif26b`, `verif31-mut` et autres), des journaux et scripts `verif3*` et `v35-*`. Avec ces voisins, `du` compte 15 Go pour `verif26` à `verif36` et `v35-*`. Restent aussi des dossiers plus anciens : `cx`, `verif17`, `verif19*`, `verif22*` et `revue-nuit*`.
- Sur GitHub : 40 branches distantes hors `main` le 2027-01-02 avant la PR 42, 41 avec elle (35 avant la PR 37), et les tags d'essai `v0.0.0-test.1` à `.4` (le prochain : `.5`).
- 18 caches Actions, environ 5,0 Go, dont 2 caches Gradle (`setup-java-Linux-x64-gradle`) d'environ 1,2 Go chacun. Chaque PR peut en ajouter.
- Un APK de debug en artefact par tag d'essai, gardé 90 jours.
- Descriptions de PR : les PR 1 à 21 et 23 à 36 finissent par « Generated with Claude Code ». Ne l'ont pas : la 22 (ligne retirée par un agent, sans demande) et les 37 à 42. Aucun commit n'a d'attribution (`QUESTIONS.md` 55).

### Journal

- 2026-12-30 : socle documentaire posé (commit initial, seul commit hors PR).
- 2026-12-30 : document d'architecture fourni par le propriétaire, posé dans `docs/architecture.md` ; A2 suit son schéma (section 4).
- 2026-12-30 : dépôt GitHub fourni par le propriétaire (« Voici le repo: https://github.com/tourneur-maxime/cortex ») ; la question 2 est close.
- 2026-12-30 : A1 (PR 1) et liens du dépôt (PR 2) fusionnés, `main` à `d5e29d0`.
- 2026-12-30 : la base n'a pas encore tourné sur un téléphone : seul le moteur SQLite de Node a exécuté le SQL. L'essai dépend de `QUESTIONS.md` 20.
- 2026-12-30 : sauvegarde Android vers Google Drive coupée (`allowBackup: false`). Sauvegarde iCloud : à traiter au premier build iOS (`QUESTIONS.md` 8).
- 2026-12-30 : l'installation part de la racine, contrairement au README (voir `QUESTIONS.md` 3).
- 2026-12-31 : PR 3 fusionnée (documents d'origine : dossier de lancement et concept). En cas de contradiction, `docs/architecture.md` et `docs/planification.md` font foi.
- 2026-12-31 : PR 1 à 6 fusionnées, `main` à `4914c22` (la PR 6 a rattrapé A2b). Aucun écran ne lit encore les stores.
- 2026-12-31 : A3a fusionné (PR 8), `main` à `495d0d5`. Pas encore vu sur un téléphone. Deux questions avec défaut appliqué (`QUESTIONS.md` 1 et 9).
- 2026-12-31 : A3b (Jauge) fusionné (PR 9), `main` à `a52c4bd`, 158 tests. Pas encore vu sur un téléphone.
- 2026-12-31 : à la question « J'installe `react-native-svg` malgré la dépendance `mdn-data` en CC0-1.0 ? », le propriétaire répond « Oui, installe-le ». CC0-1.0 n'est pas dans la liste d'`AGENTS.md` (3.5). Constaté sur npm : `react-native-svg` 15.16.0 (MIT, version prévue par Expo 58) dépend de `css-tree` 1.1.3 (MIT), qui dépend de `mdn-data` 2.0.14 (CC0-1.0). Installé dans A3c, noté dans `docs/licences-dependances.md`.
- 2026-12-31 : A3c (Anneau) fusionné (PR 10), `main` à `d9e7609`, 205 tests. L'anneau est fixe. Pas encore vu sur un téléphone. Deux questions avec défaut appliqué (`QUESTIONS.md` 10 et 11).
- 2026-12-31 : PR 11 fusionnée, `main` à `4959876`. Le propriétaire demande d'enchaîner les tickets de la Phase 0 : A4 commence (`QUESTIONS.md` 14 et 15).
- 2026-12-31 : A4a fusionné (PR 12), `main` à `015d38f`, 243 tests. Pas encore vu sur un téléphone.
- 2026-12-31 : A4b fusionné (PR 13), `main` à `36d4f4e`, 291 tests. Pas encore vu sur un téléphone.
- 2026-12-31 : identifiant Android définitif. Mots du propriétaire : « A5 utilisera io.github.tourneurmaxime.cortex comme identifiant définitif ». Posé dans `app/app.json`. En changer après une distribution donnerait une autre app, sans les données de la première.
- 2026-12-31 : A5 fusionné (PR 15, qui remplace la PR 14), `main` à `398691a`, 291 tests de l'app et 24 tests des scripts. Pas encore installé sur un téléphone.
- 2026-12-31 : PR 16 fusionnée (clôture de la Phase 0), `main` à `9e01603`.
- 2027-01-01 : mots du propriétaire : « Je n'ai pas d'android, continue d'avancer ». Il ne peut donc pas installer l'APK. Le critère « installable » d'A5 et l'essai sur appareil réel d'`AGENTS.md` (7) restent non prouvés, et le travail continue sans eux (`QUESTIONS.md` 20).
- 2027-01-01 : mots du propriétaire : « Retrospective, puis on continue, je vais me coucher donc n'attends plus de reponse mon bon Claudio ».
- 2027-01-01, interprétation de la session (pas ses mots) : la rétrospective s'écrit, puis la Phase 1 s'ouvre avec B1 et suit l'ordre du backlog. Cela vaut accord pour sortir de la Phase 0 au sens d'`AGENTS.md` (6.5).
- 2027-01-01 : PR 17 fusionnée (restes de la Phase 0), `main` à `60e8741`, 292 tests de l'app.
- 2027-01-01 : PR 18 fusionnée (rétrospective de la Phase 0, ouverture de la Phase 1), `main` à `000b766`.
- 2027-01-01 : B1 fusionné (PR 19), puis la structure de ce fichier (PR 20), `main` à `3c1fb09`, 378 tests. Pas encore vu sur un téléphone.
- 2027-01-01 : B2a fusionné (PR 21 et 22), 480 tests de l'app ; `main` à `91c7aa2`. Pas encore vu sur un téléphone.
- 2027-01-01 : PR 23 (clôture de la nuit, `PLAN.md` et `QUESTIONS.md` seuls) : corrections de la revue de complétion des PR 17 à 22, verdict MINEUR, aucun défaut dans le code.
- 2027-01-01 : mots du propriétaire : « Continue d'avancer, on verra les questions plus tard ».
- 2027-01-01, interprétation de la session (pas ses mots) : la suite de la Phase 1 part, sur le défaut écrit de chaque entrée ouverte. L'entrée 21 est fermée et retirée de `QUESTIONS.md` ; les autres restent ouvertes. Borne de la séance : « Ordre de travail ».
- 2027-01-01 : PR 24 fusionnée (décision de continuer), `main` à `580c4d3`.
- 2027-01-01 : conception de B3 écrite (« Conception de B3 ») ; entrées 34 à 37 ouvertes.
- 2027-01-01 : PR 25 (cette conception) et PR 26 (B3a) fusionnées, `main` à `2c36a47`.
- 2027-01-01 : B3b en PR ; entrée 38 ouverte (textes de l'écran absents de la 36).
- 2027-01-01 : PR 27 (B3b) fusionnée, `main` à `fe1d113`. B3c en PR, sur les défauts des entrées 25, 34 et 35.
- 2027-01-01 : PR 28 (B3c) fusionnée, `main` à `996fceb`. B3d coupé en deux, première moitié en PR.
- 2027-01-01 : PR 29 (B3d, première PR) fusionnée, `main` à `3111be8`. Les six points mineurs de sa vérification font une PR à part : B3d en compte trois, B3 sept. Entrée 39 ouverte.
- 2027-01-01 : PR 30 (B3d, deuxième PR) fusionnée, `main` à `4ec576c`. La moitié restante est coupée pour tenir la taille : déplacer et retirer en PR, renommer ensuite. B3d compte quatre PR, B3 huit. Entrée 40 ouverte.
- 2027-01-01 : PR 31 (B3d, troisième PR) fusionnée, `main` à `8b2368c`, 801 tests. Renommer en PR, entrée 41 ouverte.
- 2027-01-01 : PR 32 (B3d, quatrième PR) fusionnée, `main` à `3e3e8c5`, 866 tests. B3e coupé en deux, données et état en PR : B3 compte neuf PR. Entrées 42 et 43 ouvertes.
- 2027-01-01 : PR 33 (B3e, première PR) fusionnée, `main` à `255d611`, 939 tests. Écran du chrono en PR, durée prévue coupée pour tenir la taille : B3 compte dix PR. Entrées 44 et 45 ouvertes.
- 2027-01-02 : PR 34 (B3e, deuxième PR) fusionnée, `main` à `fb80d16`. Durée prévue en PR, la dernière de B3. Entrée 46 ouverte.
- 2027-01-02 : PR 35 (B3e, troisième PR) fusionnée, `main` à `677b12b`, 1115 tests : B3 est terminé côté code, pas fait. B5 en PR, avant B4 (« Ordre de travail »). Entrées 47 à 50 ouvertes.
- 2027-01-02 : PR 36 (B5, l'accueil) fusionnée, `main` à `1da701c`, 1153 tests. B5 terminé côté code, pas fait. Borne de la séance atteinte.
- 2027-01-02 : revue de complétion MINEUR, écarts de documents corrigés par la PR 37. Entrées 51 et 52 ouvertes.
- 2027-01-02 : seconde passe de la revue de complétion MINEUR, quatre phrases corrigées dans la PR 37. Entrées 53 et 54 ouvertes.
- 2027-01-02 : PR 38 (alignement final, documents seulement). Entrée 55 ouverte. Fin de séance.
- 2027-01-02 : mots du propriétaire : « Continue d'avancer ».
- 2027-01-02, interprétation de la session (pas ses mots) : le défaut de l'entrée 53 s'applique, B4 limité. L'entrée 53 est fermée et retirée de `QUESTIONS.md` ; les autres restent ouvertes.
- 2027-01-02 : conception de B4 écrite (« Conception de B4 », PR 39) ; entrées 56 à 60 ouvertes.
- 2027-01-02 : PR 39 fusionnée, `main` à `d3440fa`. L'anneau et sa teinte en PR 40, sur les défauts des entrées 56 à 60.
- 2027-01-02 : PR 40 fusionnée, `main` à `8a588ad`, 1262 tests. Pause et Fini en PR 41, sur les défauts des entrées 57 et 59 : B4 limité est terminé côté code avec elle.
- 2027-01-02 : PR 41 fusionnée, `main` à `a210b07`, 1301 tests. B4 limité terminé côté code, fusionné, pas fait.
- 2027-01-02 : revue de complétion de B4 MINEUR, écarts de documents corrigés par la PR 42, qui écrit aussi la conception de B6. Entrées 61 à 64 ouvertes.
- 2027-01-02 : PR 42 fusionnée. B6a, le test no-network en quatre couches, en PR 43.

## Rétrospective de la Phase 0

Écrite le 2027-01-01, d'après le journal, `git log` et les PR.

- **Livré** (17 PR : 16 fusionnées, 1 fermée ; 292 tests de l'app, 24 des scripts dont 4 sautés sans JDK)
  - A1 : le projet s'installe et la CI contrôle lint et typage.
  - A2 : l'app a une base locale pour les tâches et les réglages.
  - A3 : six composants et leurs tokens, visibles dans la démo.
  - A4 : trois onglets, le détail d'une tâche, la reprise au même endroit.
  - A5 : un tag d'essai construit un APK signé en clé de debug.
- **Ce qui a marché**
  - Casser le code exprès pour voir un test tomber (PR 4, 5, 9 à 12).
  - La vérification indépendante avant fusion, de A3 à A5 : des défauts corrigés à temps.
  - Le build contrôle les permissions de l'APK lui-même.
- **Ce qui a coûté**
  - PR 5 fusionnée dans la branche d'A2a, pas dans `main` : PR 6 de rattrapage.
  - Détection de secrets sur des valeurs de test : PR 14 refaite en PR 15, fusionnée avec ce contrôle « ignoré ».
  - Des documents périmés, relevés par la revue de complétion.
  - Les composants d'A3, sauf `BoutonDoux`, sont absents de l'APK de production.
- **Non prouvé**
  - Aucun essai sur appareil : A1 à A5 sont « fusionnés, pas faits ».
  - Le critère « installable » d'A5.
  - Personne n'a vu l'app démarrer sur un téléphone.
- **Calendrier** : le planning place la Phase 0 du 4 au 8 janvier ; elle est fusionnée au 2027-01-01.

Règles que la session s'applique en Phase 1 :

- `PLAN.md` est mis à jour dans la PR de chaque ticket.
- Aucune valeur qui ressemble à un secret dans les tests.
- Chaque ticket dit « fusionné, pas fait » tant qu'il n'est pas essayé.

Un ticket est garé avec une entrée de `QUESTIONS.md`, sans forcer. Le suivant ne démarre que s'il n'en dépend pas. Causes liées au contenu :

- une nouvelle dépendance dont une licence, même indirecte, sort de la liste d'`AGENTS.md` (3.5) ;
- une nouvelle permission système ;
- un fichier réservé au mainteneur.

Schéma : un agent ne modifie pas la migration 001 sans ta décision sur les entrées 4 et 7 de `QUESTIONS.md`. Elle devient définitivement intouchable au premier APK distribué. Tout besoin de schéma d'un ticket passe par une migration 002 additive.

Causes liées à la fusion :

- un `BLOQUANT` après la seconde passe de vérification ;
- un contrôle qui n'est pas vert.

Borne de la nuit du 2027-01-01, choisie par la session pour ménager le quota : B1 puis B2 au plus, une vérification indépendante par ticket. B3 à B6 attendent un nouveau message du propriétaire. Borne atteinte avec B2a. Le message est arrivé le 2027-01-01 : la borne en cours est sous « Ordre de travail ».

## Environnement

- Node v24.14.1, npm 11.11.0.
- Pas de JDK, pas de SDK Android, pas de Xcode, Mac sans droits admin.
- Aucun build natif local : le build APK passe par GitHub Actions, sur tag (`docs/release.md`).

## Écarts entre documents

À trancher plus tard (voir `QUESTIONS.md` quand ils bloquent).

- Levé (onglets) : A4 et `docs/architecture.md` (section 3) prévoient Aujourd'hui / Inbox / Réglages, puis Énergie et Jardin en V1.5+ ; les esquisses montrent l'état V1.5+.
- A4 et A5 sont en P0 dans le backlog mais absents de la Phase 0 du planning, qui place les onglets en Phase 1 (`QUESTIONS.md` 14).
- Architecture 4.8 demande un fichier `.sql` par migration. A2a utilise un fichier `.ts` qui ne contient que le SQL (`001_initial_schema.ts`) : Metro n'embarque pas les `.sql` sans transformateur ajouté.
- Architecture 3 cite `db/schema.sql`. Il n'existe pas : la migration 001 est le schéma, une copie pourrait en diverger.
- Architecture 2 prévoit NativeWind v4. Le code utilise `StyleSheet` et les tokens, et le `README.md` le dit (`QUESTIONS.md` 1).
