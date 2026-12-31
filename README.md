# Cortex 🧠

> Le copilote de vie open source pour cerveaux TDAH. 100 % local, 100 % offline, 0 donnée envoyée.

**Cortex** externalise les fonctions exécutives que le TDAH rend coûteuses : démarrer, estimer le temps, se souvenir, prioriser, ne pas s'oublier. Une intelligence artificielle qui tourne **entièrement sur ton téléphone**, une capture en 3 secondes, un temps rendu visible, et jamais une once de culpabilité.

[![CI](https://github.com/tourneur-maxime/cortex/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/tourneur-maxime/cortex/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE) ![Platform](https://img.shields.io/badge/platform-Android%20%7C%20iOS-lightgrey)

---

## ✨ Ce que fait Cortex

| Module | Description | Disponible |
| --- | --- | --- |
| **Capture 3 s** | Vide ta tête au micro ou au clavier, l'IA classe cette nuit en charge | MVP |
| **Aujourd'hui** | Un seul écran : LA chose du moment, le reste attend sagement | MVP |
| **Micro-étapes** | Les gros murs découpés en marches de 5 min, la 1re trivialement facile | MVP |
| **Anneau de temps** | Le temps devient visible et physique, avec TES durées réelles | MVP |
| **IA locale (opt-in)** | Découpe, classe, estime — modèles GGUF sur l'appareil, hors ligne | v1.0 |
| **Timeline** | Ta journée comme une bande qu'on remplit, anti time blindness | v1.5 |
| **Énergie** | 1 geste, des patterns détectés localement, la planification s'adapte | v1.5 |
| **Mémoire externe** | "Où j'ai mis quoi, qui c'était déjà" — recherche sémantique offline | v1.5 |
| **Mode urgence** | Brain dump de crise trié en 3 colonnes dont "pas ta responsabilité" | v2.0 |
| **Gardien d'hyperfocus** | Interruptions bienveillantes, ta place est gardée | v2.0 |
| **Body doubling** | Compagnon IA local ou sessions humaines P2P chiffrées | v2.0 |
| **Jardin** | Récompenses que TU choisis, zéro streak, zéro honte | v2.0 |
| **Sync E2E** | Tes appareils, chiffré de bout en bout, jamais de cloud requis | v3.0 |

## 🔒 Nos 3 piliers

1. **Local-first absolu** — Tes données ne quittent jamais le téléphone. L'IA tourne sur l'appareil (llama.cpp, whisper.cpp). L'app fonctionne intégralement en mode avion. Un test automatisé en CI est prévu pour le vérifier, il n'est pas encore en place.
2. **Open source, co-conçu** — Licence MIT, roadmap publique, design fait *avec* des personnes TDAH, pas pour elles.
3. **Zéro culpabilité** — Pas de séries brisées, pas de classements, pas de rouge agressif. Chaque matin recommence à zéro, fièrement.

> ⚠️ **Cortex n'est pas un dispositif médical.** Il accompagne l'organisation quotidienne, il ne diagnostique pas, ne soigne pas et ne donne aucun conseil de traitement.

## 📲 Installation (utilisateurs)

- **F-Droid** : recherchez « Cortex » *(lien à venir à la v1.0)*
- **APK direct** : téléchargez le dernier APK signé depuis les [Releases GitHub](../../releases), autorisez « installer depuis des sources inconnues » (première fois seulement).

L'IA locale est optionnelle : sans elle, l'app reste 100 % fonctionnelle (règles et heuristiques). Elle se télécharge en Wi-Fi, sur ton téléphone, si tu la veux.

## 🛠️ Développement

```bash
git clone https://github.com/tourneur-maxime/cortex.git
cd cortex/app
npm install
npx expo start
```

- Stack : React Native + Expo, TypeScript strict, SQLite, Zustand, `StyleSheet` et design tokens (choix encore ouvert : [QUESTIONS.md](QUESTIONS.md), question 1).
- IA : `llama.rn` (llama.cpp) et `whisper.rn` (whisper.cpp), modèles GGUF Q4 téléchargeables opt-in.
- Voir [docs/architecture.md](docs/architecture.md) et [CONTRIBUTING.md](CONTRIBUTING.md).

## 🗺️ Roadmap

La roadmap détaillée et les jalons sont publics : voir [docs/planification.md](docs/planification.md). Priorités 2027 : MVP sans IA (février) → v1.0 publique avec IA opt-in (avril) → v1.5 temps/énergie/mémoire (juillet) → v2.0 crise/présence (octobre) → v3.0 personnalisation/sync (décembre).

## 🤝 Contribuer

Les contributions non-code sont des contributions de première classe : tests utilisateurs TDAH, design, rédaction, traduction, documentation. Voir [CONTRIBUTING.md](CONTRIBUTING.md).

## 📜 Licence

Code sous [MIT](LICENSE). Les modèles d'IA embarqués optionnels gardent leurs licences respectives (Gemma, Qwen, Llama), listées dans le manifeste de téléchargement.

---

### English summary

**Cortex** is an open-source, local-first companion app for ADHD brains: 3-second brain dumps, AI that runs entirely on-device (llama.cpp + whisper.cpp), visible time, micro-steps, and zero guilt mechanics. No accounts, no cloud, works fully offline — a CI test to assert that nothing leaves the phone is planned, not in place yet. MIT-licensed, co-designed with ADHD users. Install via F-Droid or signed APKs from GitHub Releases.