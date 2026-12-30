# Concept maximal : app mobile open source pour personnes TDAH

> Vision produit d'origine, conservée pour mémoire. Les choix arrêtés sont dans [architecture.md](architecture.md) et [planification.md](planification.md).

*Nom de code provisoire : **Cortex*** (libre à toi de le changer).

---

## 1. Vision en une phrase

> Un copilote de vie **100 % local, open source et conçu par/pour des cerveaux TDAH**, qui externalise les fonctions exécutives (initiation, mémoire, temps, organisation) sans jamais ajouter de charge mentale, de culpabilité ni d'envoi de données dans le cloud.

Trois piliers non négociables :

1. **Local-first absolu** : aucune donnée ne quitte le téléphone par défaut. L'IA tourne sur l'appareil (NPU/CPU), d'où l'intérêt de l'IA locale.
2. **Open source et co-conçu** : licence permissive (MIT ou Apache-2.0), roadmap publique, design participatif avec des personnes TDAH réelles (pas "accessible by design" vu de l'extérieur).
3. **Zéro culpabilité** : pas de séries brisées, pas de honte, pas de design addictif. L'app s'adapte au cerveau, pas l'inverse.

---

## 2. Les problèmes TDAH à attaquer (et le module correspondant)

| Difficulté TDAH | Module de l'app |
| --- | --- |
| Paralysie d'initiation ("je sais quoi faire mais je n'arrive pas à démarrer") | Démarrage en 2 secondes, micro-étapes générées, body doubling |
| Time blindness (le temps est abstrait) | Temps **visible et physique** (anneaux, dureté, couleurs), estimation apprise |
| Mémoire de travail ("out of sight, out of mind") | Capture zéro friction + surface de rappel contextuelle |
| Object permanence : si je ne vois pas l'objet, il n'existe plus | Un seul écran "Aujourd'hui" obligatoire, tout le reste est caché |
| Hyperfocus (oublier de manger, boire, dormir) | Gardien d'hyperfocus bienveillant |
| Émotions : rejet, honte, écrasement | Ton bienveillant, journal sans jugement, redémarrage sans coût |
| Charge mentale / fonctions exécutives en veille | IA locale qui découpe, ordonne, estime à ta place |
| Dopamine : récompenses floues ou tardives | Boucles de récompense courtes, visibles, choisies par l'utilisateur |

---

## 3. Modules fonctionnels (le concept poussé au maximum)

### 3.1 Capture zéro friction : "vider la tête en 3 secondes"

- Widget d'écran verrouillé, raccourci bouton volume, partage depuis n'importe quelle app.
- **Dictée vocale hors ligne** (whisper.cpp / Vosk) : "acheter du pain, rappeler maman, idée de projet…" → tout atterrit dans l'Inbox.
- L'IA locale **classe, découpe et étiquette** ensuite, en tâche de fond, quand le téléphone charge la nuit. L'utilisateur n'a rien à faire.
- Règle d'or : **capturer avant de penser**. Le tri est délégué à l'IA, jamais exigé de l'utilisateur dans l'instant.

### 3.2 Découpe de tâches par l'IA locale ("le mur d'invisibilité")

Le gros problème TDAH : une tâche comme "faire la déclaration d'impôts" est un mur flou. L'app propose :

- "Transforme ça en étapes de 5 minutes" → l'IA locale génère 4 micro-étapes concrètes, la première étant toujours trivialement facile ("ouvrir le site, c'est tout").
- Chaque étape a une **estimation de durée** apprise localement : l'IA compare la durée prévue vs réelle de tes tâches passées et recalcule tes coefficients personnels (tu sous-estimes de 40 % ? l'app le sait, sans le dire avec méchanceté).
- L'utilisateur peut accepter, modifier ou ignorer — jamais de propositions bloquantes.

### 3.3 Le temps rendu tangible (anti time blindness)

- Anneau de progression **continu** pendant une tâche (pas un simple minuteur) : la couleur vire quand on approche de la fin.
- Timeline visuelle de la journée : la journée est une bande horizontale qu'on remplit ; on *voit* la place restante.
- Compte à rebours flottant "il te reste X pour partir" pour les départs (rendez-vous, transports).
- Mode "combien de temps ça a vraiment pris ?" : statistiques douces, jamais accusatrices.

### 3.4 Body doubling : IA locale et/ou humain

Le body doubling (travailler en présence de quelqu'un) est très utilisé par la communauté TDAH, même si la preuve d'efficacité reste limitée et mixte ([arXiv 2509.12153](https://arxiv.org/html/2509.12153v2), [Ecstasis](https://ecstasis.app/blog/body-doubling-adhd-focus)). L'app le propose sans promettre de résultat clinique :

- **Compagnon IA local** : une présence discrète qui "travaille à côté de toi" (feedback de présence, pas de tuteur qui surveille). Tout tourne sur l'appareil.
- **Body doubling P2P humain** : sessions de co-working en pair-à-pair chiffré entre utilisateurs opt-in (aucun serveur central ne voit le contenu, seulement la disponibilité). Communauté open source = réseau naturel.
- Réglages fins : certaines personnes sont *distraites* par une présence, d'autres concentrées — l'app laisse choisir et apprend ce qui marche pour qui.

### 3.5 Gardien d'hyperfocus

- Détection locale (capteurs d'usage, pas contenu) : "ça fait 2 h que tu es dans cette app de travail, il est 20 h 40, tu n'as pas signalé manger."
- Interruptions **bienveillantes et paramétrables** : une carte douce, pas une alarme agressive.
- Mode "m'oublie pas" : rappels eau/repas/pause silencieux pendant les longues sessions.

### 3.6 Énergie et "spoons"

- Suivi d'énergie en 1 geste (glisser un curseur, pas remplir un formulaire), en lien avec le sommeil, la prise de traitement (rappels simples, sans conseil médical), le cycle hebdomadaire.
- L'IA locale détecte tes patterns ("tes lundis sont à plat", "ton énergie chute vers 15 h") et **décale la planification** : les tâches coûteuses sont proposées aux créneaux où tu as historiquement de l'énergie.

### 3.7 Mémoire externe ("où j'ai mis quoi, qui c'était déjà ?")

- Notes, objets ("clés de la cave : dans la boîte à gauche"), personnes ("Julie = la comptable de l'asso"), procédures personnelles ("comment renouveler mon abonnement").
- **RAG local** : petits embeddings sur l'appareil (par ex. un modèle type sentence-transformers quantifié) + recherche sémantique 100 % offline. "C'était quoi déjà le nom du gars qui réparait les vélos ?" → réponse instantanée, aucune donnée envoyée.

### 3.8 Mode urgence : "brain dump de crise"

Un gros bouton rouge quand tout déborde :

1. L'utilisateur gueule tout dans le micro (ou tape en vrac).
2. L'IA locale trie en 3 colonnes : *Maintenant / Cette semaine / Pas ma responsabilité*.
3. Une seule chose est proposée à faire tout de suite : la plus petite.

### 3.9 Boucles de récompense saines

- Récompenses **choisies** par l'utilisateur (plutôt que des points abstraits) : chaque tâche terminée débloque quelque chose qu'on a soi-même défini (15 min de jeu, un épisode, une pause).
- Pas de streaks qui cassent, pas de classements. Le "score" du jour se remet à zéro chaque matin, fièrement : *today is a new brain*.
- Jauges visuelles de progression (jardin qui pousse, constellation qui se remplit) — esthétique importante pour la dopamine, mais jamais punitive à l'inverse.

### 3.10 Accessibilité neuroinclusive de base

- Mode "surcharge sensorielle" : UI réduite, grisaille, notifications coupées.
- Mode texte seul, tailles typographiques généreuses, navigation à une main.
- Tout doit être utilisable **sans lire** (icônes + voix) et sans écrire (voix + choix).

---

## 4. L'IA locale : architecture concrète

### 4.1 Pourquoi locale, précisément

- **Confidentialité** : données de santé, humeurs, traitements, notes intimes. Une app TDAH cloud est une red flag pour beaucoup d'utilisateurs ([ZTABS](https://ztabs.co/blog/on-device-llms-mobile-2026) : "données sensibles → on-device").
- **Latence** : le copilote doit répondre instantanément pendant une crise de paralysis ([Zylos Research](https://zylos.ai/research/2026-01-10-edge-ai-on-device-llms/) : 40–100 ms par tour pour de petits modèles fine-tunés).
- **Hors ligne** : le TDAH ne s'arrête pas dans le métro.
- **Coût nul** : pas d'API à payer, cohérent avec l'open source.

### 4.2 Stack IA embarquée

| Composant | Options open source |
| --- | --- |
| LLM embarqué | Gemma 3 1B / Gemma 3n, Llama 3.2 1B, Qwen3-0.6B/1.7B, Phi-4-mini, SmolLM3 — quantifiés GGUF (~500 Mo à ~2 Go), exécutés via llama.cpp ou ExecuTorch ([Ertas AI](https://www.ertas.ai/blog/best-models-on-device-mobile-ai-2026), [Octomil](https://docs.octomil.com/blog/on-device-llm-inference-2025-2026/)) |
| Speech-to-text | whisper.cpp (multilingue, FR inclus) ou Vosk |
| Embeddings/RAG local | Modèle d'embeddings quantifié + index vectoriel local (SQLite-VSS ou FAISS embarqué) |
| Runtime mobile | llama.cpp (Android/iOS), MediaPipe LLM Inference (Android), ML Kit GenAI / Gemini Nano via AICore sur Pixel récents, Apple Foundation Models sur iOS 26+ en option native |
| Fine-tuning perso | Phase avancée : adaptation légère sur l'appareil (LoRA embarqué) pour apprendre le style et les patterns de l'utilisateur, sans jamais exfiltrer |

### 4.3 Stratégie de dégradation gracieuse (crucial)

- **Niveau 0 (tout téléphone)** : règles + heuristiques. L'app reste 100 % fonctionnelle sans IA.
- **Niveau 1** : petits modèles "à tâche" (270M–0,6B) : classification, découpe de tâches, extraction. Rapides et légers ([distil labs](https://www.distillabs.ai/learn/on-device-llm-inference-in-2026/) : un 350M fine-tuné atteint l'équivalence d'un modèle 120× plus gros sur des tâches ciblées).
- **Niveau 2** : LLM 1–4B quantifié pour la génération (découpes, reformulations, compagnon de body doubling).
- **Téléchargement de modèles opt-in**, progressive (le core de l'app pèse < 50 Mo ; l'IA se télécharge en Wi-Fi si l'utilisateur la veut).

### 4.4 Ce que l'IA fait (et ne fait pas)

Fait : découper, estimer, classer, rappeler, reformuler gentiment, répondre "où j'ai mis…", tenir compagnie.
Ne fait pas : diagnostic, conseil médical, dosage de traitement, jugement. Affichage systématique d'une frontière claire "accompagnement, pas soin".

---

## 5. Stack technique et sync

- **Front** : React Native + Expo (communauté large, bindings llama.cpp/ExecuTorch existants) ou Kotlin Multiplatform si on vise la performance native. Flutter est moins pratique pour l'IA embarquée.
- **Données** : SQLite local, sync optionnelle **E2E-chiffrée** entre appareils du même utilisateur via CRDT (Automerge/Yjs) ou sync chiffrée type Zg-E2EE — jamais de serveur qui lit les données.
- **Réseau social** : P2P (WebRTC) pour le body doubling humain, sans serveur central de contenu.
- **Monétisation compatible open source** : aucun tracking, pas de pub. Options : dons (GitHub Sponsors/OpenCollective), financement participatif, services payants auto-hébergeables pour des associations ou des ergothérapeutes — jamais de version "premium IA" payante qui casserait l'équité.

---

## 6. Éthique, limites, pièges à éviter

1. **Pas un dispositif médical.** Aucune promesse de soin, disclaimer clair, pas de feature "diagnostic".
2. **Le body doubling n'a pas de preuve clinique solide** : le présenter comme une stratégie à essayer, pas comme un traitement ([Ecstasis](https://ecstasis.app/blog/body-doubling-adhd-focus), [Terra Tides](https://terratides.org/adhd/body-doubling-adhd/)).
3. **La gamification peut devenir le problème** : concevoir les récompenses avec des utilisateurs réels, surveiller l'usage compulsif de l'app elle-même (l'app qui veut être ouverte tout le temps est un échec).
4. **La batterie** : l'IA locale doit être paresseuse (batch nocturne en charge, jamais de calcul continu en journée).
5. **Le biais du designer neurotypique** : recruter un panel de testeurs TDAH dès le MVP, publier les enseignements en open access.

---

## 7. Roadmap

- **MVP (2–3 mois)** : Inbox + capture vocale offline (whisper.cpp), écran "Aujourd'hui" unique, minuteur visuel, tâches avec micro-étapes *manuelles*. Sans IA encore — le cœur doit tenir debout seul.
- **V1** : IA locale niveau 1 (découpe automatique de tâches, classement d'Inbox, estimations apprises). Open source public, CI de builds APK/F-Droid.
- **V1.5** : RAG local ("où j'ai mis…"), suivi d'énergie, planification par énergie.
- **V2** : compagnon de body doubling IA + sessions P2P humaines, gardien d'hyperfocus.
- **V3** : fine-tuning perso embarqué, sync E2E multi-appareils, extensions de la communauté (thèmes, "recettes" de routines partageables).

Distribution : F-Droid et APK direct en priorité (public sensible à la vie privée), puis stores.

---

## 8. Paysage existant (pour se positionner)

- [ADHDLife](https://github.com/ASThome00/adhdlife/releases) : local-only, no-cloud, Android/APK — philosophie très proche, encore embryonnaire sur mobile.
- [Assistant AuDHD](https://github.com/ServOMorph/Appli_TSA_SDI_TDAH) : PWA React/TypeScript francophone, planification et énergie, stockage local IndexedDB.
- [ADHD-Focus](https://github.com/raveuk/ADHD-Focus) : Android natif, Pomodoro + habitudes, techniques éprouvées.
- [awesome-adhd](https://github.com/XargsUK/awesome-adhd) : liste curatée d'outils — bonne source d'inspiration et futur canal de diffusion.

**Le différenciateur de ton concept** : aucune de ces apps n'a d'*IA locale* comme colonne vertébrale. C'est le pari à tenir : un copilote intelligent qui ne parle jamais au cloud.