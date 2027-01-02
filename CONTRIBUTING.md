# Contribuer à Cortex

Merci de ton intérêt ! Cortex est un projet **open source et co-conçu** : les personnes TDAH qui testent, dessinent, écrivent ou traduisent contribuent autant que celles qui codent.

## 🧭 Avant de commencer

- Lis le [README](README.md) pour la vision et les 3 piliers.
- Lis [`docs/copy-tone.md`](docs/copy-tone.md) : **le ton éditorial est contrôlé comme du code**. Toute UI qui culpabilise sera refusée en revue, quelle que soit sa qualité technique.
- Choisis un ticket labellisé `good first issue` ou demande sur les discussions.

## 💻 Contributions code

### Setup

```bash
git clone https://github.com/tourneur-maxime/cortex.git
cd cortex/app && npm install
npx expo start          # développer
npm run lint && npm run typecheck && npm test   # vérifier
```

### Règles non négociables

1. **1 ticket = 1 branche = 1 PR**, ≤ 400 lignes de diff (hors tests et générés).
2. TypeScript strict, ESLint et Prettier doivent passer en CI.
3. Tout écran doit rester **100 % fonctionnel sans IA** : n'importe jamais `llama.rn`/`whisper.rn` hors de `app/src/ai/`. Tout passe par `engine.ts`.
4. **Aucun appel réseau** dans le code produit hors de `app/src/ai/models.ts` (téléchargement opt-in). Un test no-network en CI échoue sinon (`npm run test:no-network`, à la racine).
5. Nouvelle dépendance = note de licence (MIT, Apache-2.0, BSD, ISC OK ; AGPL discuté en issue ; tout non-OS refusé).
6. Commits conventionnels : `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`.

### Définition de « fait »

- [ ] Tests verts en CI (unitaires + migration + no-network)
- [ ] Testé à la main sur un vrai téléphone (pas seulement l'émulateur)
- [ ] Textes d'UI relus contre `docs/copy-tone.md`
- [ ] Captures d'écran dans la PR si changement visuel

### Design system

Les composants de base (Carte, Anneau, Jauge, Pilule, Case, BoutonDoux) vivent dans `app/src/components/` et les tokens dans `packages/design-tokens/`. Utilise-les avant d'en créer de nouveaux ; une proposition de composant passe par une issue avec maquette.

## 🎨 Contributions non-code

- **Tests utilisateurs** : rejoins le panel TDAH (protocole dans `docs/research-protocol.md`, consentement éclairé, sessions rémunérées quand le budget le permet).
- **Design** : esquisses, icônes, thèmes ; ouvre une issue avec tes propositions.
- **Rédaction / traduction** : les textes d'UI et le README bilingue FR/EN ont besoin de relectures.
- **Documentation** : chaque éclaircissement de `docs/` est un vrai apport.

## 🐛 Signaler un bug

Ouvre une issue avec : version de l'app, appareil + version d'OS, étapes de reproduction, comportement attendu vs observé. **Ne joins jamais de capture contenant tes données personnelles** — l'app est locale, tes données t'appartiennent.
