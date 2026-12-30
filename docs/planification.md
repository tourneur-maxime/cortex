# Cortex — planification complète sur 12 mois

Hypothèses : **toi + un agent de code en temps plein**, démarrage lundi 4 janvier 2027, objectif v3.0 complète mi-décembre 2027. Le dossier de lancement (stack, backlog, schéma) reste la référence technique ; ce document est la référence temporelle.

---

## 1. Vue d'ensemble

```mermaid
gantt
  title Cortex 2027
  dateFormat YYYY-MM-DD
  section Fondations
  P0 Setup repo CI schema:done, p0, 2027-01-04, 5d
  section MVP
  P1 Coeur sans IA:p1, 2027-01-11, 47d
  M1 MVP fonctionnel:milestone, m1, 2027-02-26, 0d
  P2 Beta panel TDAH:p2, 2027-03-01, 19d
  M2 Valide par le panel:milestone, m2, 2027-03-19, 0d
  section IA et lancement
  P3 IA opt-in et release:crit, p3, 2027-03-22, 40d
  M3 v1.0 publique F-Droid:milestone, m3, 2027-04-30, 0d
  P4 V1.5 IA energie RAG:p4, 2027-05-03, 68d
  M4 v1.5:milestone, m4, 2027-07-09, 0d
  section V2 et V3
  P5 V2 urgence gardien bodydoubling:p5, 2027-07-12, 82d
  M5 v2.0:milestone, m5, 2027-10-01, 0d
  P6 V3 finetuning sync communaute:p6, 2027-10-04, 74d
  M6 v3.0:milestone, m6, 2027-12-17, 0d
```

- **Cadence de release** : v0.x chaque fin de phase, v1.0 publique fin avril, puis v1.5, v2.0, v3.0. Les correctifs sortent au fil de l'eau.
- **Buffers intégrés** : chaque phase contient ~15 % de marge ; août est volontairement allégé (congés, maintenance, dettes techniques).

---

## 2. Répartition toi / agent

| Toi (humain, ~40 h/sem) | Agent (code, en parallèle) |
| --- | --- |
| Décisions produit et priorisation du backlog | Implémentation des tickets (1 ticket = 1 branche = 1 PR) |
| Adaptation des esquisses en design précis | Tests unitaires + tests de migration + tests no-network |
| Revue de **chaque** PR (jamais de merge sans toi) | CI, refactors, docs techniques, préparation des releases |
| Tests manuels sur un vrai téléphone, chaque vendredi | Génération de variantes design à partir des tokens |
| Recrutement et animation du panel testeurs TDAH | Analyse des retours du panel (regroupement, synthèse) |
| Rédaction : README, posts, échanges communauté | Rédaction technique : ADR, notes de release |
| Distribution : F-Droid, APK, stores plus tard | Veille : montées de version llama.rn/whisper.rn/Expo |

**Règles de collaboration avec l'agent** (à mettre dans `AGENTS.md` du dépôt dès le jour 1) :
1. Un PR ≤ 400 lignes, tests verts, aucun merge sans ta revue.
2. Le dossier de lancement + `docs/copy-tone.md` sont fournis en contexte à chaque session ; le ton éditorial est contrôlé comme du code.
3. Toute dépendance nouvelle exige une note de licence avant installation.
4. La couche `ai/` est la seule autorisée à toucher llama.rn / whisper.rn.
5. Vendredi : démo sur téléphone réel, sinon la semaine n'est pas close.

---

## 3. Phase 0 — Fondations (4 → 8 janvier, 1 semaine)

- Init monorepo, CI lint/typecheck verte, licence MIT, README v0, `AGENTS.md`.
- Schéma SQLite + migrations + stores Zustand.
- Design tokens + composants de base (Carte, Anneau, Jauge, Pilule, Case, BoutonDoux).
- **Sortie** : CI verte, composants de base démontrables.

## 4. Phase 1 — MVP cœur sans IA (11 janvier → 26 février, 7 semaines)

| Semaine | Contenu (tickets du dossier) |
| --- | --- |
| S2 (11 janv) | Navigation tabs, écran Aujourd'hui v1 (B1) |
| S3 (18 janv) | Capture clavier + Inbox heuristique (B2) |
| S4 (25 janv) | Tâches + micro-étapes manuelles + chronométrage (B3) |
| S5 (1 févr) | Anneau de temps + notification persistante (B4) |
| S6 (8 févr) | Onboarding 3 questions (B5) + Réglages/export (B6) |
| S7 (15 févr) | Test no-network en CI, polish, accessibilité de base |
| S8 (22 févr) | Stabilisation, buffer, revue de ton éditorial |

**M1 (26 février) — MVP fonctionnel** : le parcours capture → inbox → tâche → anneau → terminé marche hors ligne, sur ton téléphone, sans IA. Si M1 glisse, P3 s'allonge, pas P2.

## 5. Phase 2 — Beta privée avec le panel TDAH (1er → 19 mars, 3 semaines)

- 5 testeurs TDAH recrutés avant le 26 février (protocole `docs/research-protocol.md`).
- S9 : distribution APK + sessions d'observation (1 h chacune).
- S10 : synthèse des retours, top 10 des frictions, tickets créés.
- S11 : itération sur les frictions bloquantes uniquement.
- **M2 (19 mars) — validé par le panel** : ≥ 4 testeurs sur 5 refont le parcours complet sans aide ; zéro retour de culpabilisation.

## 6. Phase 3 — IA opt-in + release publique (22 mars → 30 avril, 6 semaines)

| Semaine | Contenu |
| --- | --- |
| S12 (22 mars) | Interface `AiEngine` + fallback heuristique complet (C1) |
| S13 (29 mars) | Téléchargement GGUF opt-in Wi-Fi depuis les releases GitHub (C2) |
| S14 (5 avr) | llama.rn : `splitTask` + `classifyCapture` (C3) |
| S15 (12 avr) | whisper.rn : dictée capture (C4) |
| S16 (19 avr) | Job nocturne en charge, gestion batterie (C5) |
| S17 (26 avr) | Release v1.0 : metadata F-Droid, README bilingue, annonce |

**M3 (30 avril) — v1.0 publique** : F-Droid + APK, IA opt-in fonctionnelle, l'app reste 100 % utilisable sans modèle.

## 7. Phase 4 — V1.5 : IA complète + énergie + mémoire (3 mai → 9 juillet, 10 semaines)

- **S18-S20 (mai)** : estimations personnelles apprises (`actual_min` → coefficient), timeline de journée (écran 6), planning par énergie.
- **S21-S23 (fin mai-juin)** : suivi énergie 1 geste (écran 11), patterns locaux, vue semaine.
- **S24-S26 (juin-début juil)** : mémoire externe RAG (écran 12) : embeddings quantifiés, index, recherche sémantique offline.
- **M4 (9 juillet) — v1.5** : les 4 écrans temps/énergie/mémoire sont utilisés par ≥ 60 % du panel chaque semaine.

## 8. Phase 5 — V2 : crise + présence (12 juillet → 1er octobre, 12 semaines)

- **S27-S28 (juillet)** : mode urgence brain dump (écran 7) — priorité absolue, c'est l'écran le plus demandé par les panels.
- **S29-S30 (fin juillet)** : gardien d'hyperfocus (écran 10) — capteurs d'usage, interruptions bienveillantes.
- **S31-S34 (août, allégé)** : jardin et récompenses (écran 13), dettes techniques, montées de version, congés.
- **S35-S38 (septembre)** : body doubling IA (écran 8) puis P2P humain (écran 9) — WebRTC, signalisation des statuts seuls, modération.
- **M5 (1er octobre) — v2.0** : les 15 écrans des esquisses sont tous livrés.

## 9. Phase 6 — V3 : personnalisation + sync + communauté (4 octobre → 17 décembre, 11 semaines)

- **S39-S41 (octobre)** : fine-tuning léger embarqué (LoRA sur l'appareil) : le compagnon et les découpages apprennent le style de l'utilisateur.
- **S42-S44 (novembre)** : sync E2E multi-appareils (Automerge sur SQLite), export/import complet.
- **S45-S47 (décembre)** : extensions communauté (thèmes, recettes de routines partageables), documentation contributeurs, good first issues, roadmap publique 2028.
- **M6 (17 décembre) — v3.0** : la vision complète du concept est livrée et maintenue par une communauté qui a des prises documentées.

---

## 10. Jalons et critères d'acceptation

| Jalon | Date | Critères |
| --- | --- | --- |
| M1 MVP fonctionnel | 26 févr | Parcours complet hors ligne, sans IA, zéro octet sorti (test CI) |
| M2 Validé panel | 19 mars | ≥ 4/5 testeurs autonomes, zéro retour de honte |
| M3 v1.0 publique | 30 avr | F-Droid + APK signé, IA opt-in, N0 heuristique complet |
| M4 v1.5 | 9 juil | Temps/énergie/mémoire utilisés chaque semaine par le panel |
| M5 v2.0 | 1er oct | 15 écrans des esquisses livrés, body doubling P2P sécurisé |
| M6 v3.0 | 17 déc | Fine-tuning perso, sync E2E, ≥ 2 contributeurs externes |

---

## 11. Calendrier des risques

| Période | Risque | Parade |
| --- | --- | --- |
| Janvier | Le schéma change trop souvent | Migrations versionnées dès P0, refactor SQL interdit sans ADR |
| Mars | Le panel casse des hypothèses majeures | P2 ne touche pas au périmètre : on itère, on n'ajoute pas |
| Avril | llama.rn/whisper.rn instables sur vieux téléphones | L'IA reste opt-in : M3 ne dépend jamais d'elle |
| Mai-juin | Envoûtement par le RAG | Timebox 3 semaines, version "recherche par mots-clés + trigrammes" acceptable |
| Août | Disponibilité réduite | Phase volontairement allégée : jardin, dettes, congés |
| Septembre | WebRTC P2P complexe | M5 peut sortir sans le P2P humain, décalé en V2.1 octobre |
| Décembre | Épuisement de fin d'année | V3.0 date butoir 17 déc avec 1 semaine de buffer intégré |

---

## 12. Rituels hebdomadaires (toutes les semaines, sans exception)

- **Lundi (30 min)** : tu choisis les tickets de la semaine, tu écris le brief pour l'agent.
- **Au fil de l'eau** : l'agent ouvre des PR ; tu revues à chaud (≤ 24 h).
- **Vendredi (1 h)** : démo sur téléphone réel, merge ou report, mise à jour du backlog, note de semaine publique si la phase est ouverte.
- **Fin de phase** : rétrospective + ajustement de la phase suivante avant de démarrer.