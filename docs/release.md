# Publier un APK

Un tag `v*` lance `.github/workflows/release-apk.yml` : l'APK est construit, signé, contrôlé, puis déposé comme artefact du run. Pas de release GitHub, pas de compte Expo.

## Publier

1. Mets `expo.version` et `expo.android.versionCode` à jour dans `app/app.json`, par une PR.
2. Sur `main` à jour : `git tag v0.1.0 && git push origin v0.1.0`.
3. Sur GitHub, connecté : Actions, « APK signé », le run du tag (environ 15 minutes). L'APK est en bas de la page, son empreinte dans le résumé. Il expire au bout de 90 jours.
4. Vérifie le fichier : `shasum -a 256 cortex-v0.1.0.apk` donne le « SHA-256 de l'APK » du résumé.

Pour l'installer, télécharge-le depuis le navigateur du téléphone et ouvre-le. Android demande d'autoriser ce navigateur à installer des apps.

`versionCode` vaut majeur × 1 000 000 + mineur × 1 000 + correctif : `0.1.0` donne `1000`, `1.2.3` donne `1002003`. Seule exception, `0.0.0` donne `1`, car Android refuse `0`. Il monte donc avec la version, ce qu'Android exige pour une mise à jour. Le run refuse toute autre valeur.

## Règle des tags

| Tag | Quatre secrets | Aucun secret | Un à trois secrets |
| --- | --- | --- | --- |
| Version, `v1.2.3` | Vraie clé | Refusé | Refusé |
| Essai, `v1.2.3-test.1` | Vraie clé, fichier `…-ESSAI-vraie-cle` | Clé de debug, fichier `…-ESSAI-cle-de-debug-non-distribuable` | Refusé |
| Toute autre forme | Refusé | Refusé | Refusé |

Le numéro du tag, essai compris, est celui d'`app.json`. La clé de debug est publique : n'importe qui peut signer avec, un tel APK ne se distribue pas. Android refuse de le remplacer par un APK signé avec la vraie clé : il faut désinstaller l'essai, ce qui **efface ses données**.

## Permissions

Le run compare les permissions de l'APK construit à `scripts/release/expected-permissions.txt`, et échoue au moindre écart. Les retraits sont dans `app/app.json` (`android.blockedPermissions`).

| Permission | Dans l'APK | Pourquoi |
| --- | --- | --- |
| `…cortex.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | Oui | Ajoutée par AndroidX, propre à Cortex : empêche les autres apps de lui envoyer des messages internes. Rien n'est demandé à l'utilisateur. |
| `INTERNET` | Retirée | Venait du gabarit d'Expo et d'`expo-file-system`. À rétablir, justifiée, avec le téléchargement des modèles (`AGENTS.md`, 4.3). Sans elle, un build local `expo run:android` ne joint pas Metro ; Expo Go n'est pas concerné. |
| `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE` | Retirées | Même origine. La base est dans le dossier privé de l'app. |
| `SYSTEM_ALERT_WINDOW`, `VIBRATE` | Retirées | Venaient du gabarit. Aucun usage. |

## Créer la clé de signature (propriétaire seulement)

**Perdre cette clé, ou son mot de passe, empêche toute mise à jour de l'app installée** : chacun devrait la désinstaller, donc perdre ses données. Garde `cortex.p12` et son mot de passe dans ton gestionnaire de mots de passe, plus une copie hors ligne. Jamais dans le dépôt. GitHub ne rend pas un secret déposé : ce n'est pas une sauvegarde.

Lance ces commandes dans ton terminal, sans agent. Donne à chaque demande le même mot de passe, long, en lettres et chiffres sans accent.

```bash
umask 077 && mkdir -p ~/cortex-cle && cd ~/cortex-cle
/usr/bin/openssl req -x509 -newkey rsa:4096 -sha256 -days 10000 -subj "/CN=Cortex" -keyout cle.pem -out certificat.pem
/usr/bin/openssl pkcs12 -export -name cortex -inkey cle.pem -in certificat.pem -out cortex.p12
rm cle.pem certificat.pem
base64 -i cortex.p12 | gh secret set ANDROID_KEYSTORE_BASE64 --repo tourneur-maxime/cortex
gh secret set ANDROID_KEY_ALIAS --repo tourneur-maxime/cortex          # colle : cortex
gh secret set ANDROID_KEYSTORE_PASSWORD --repo tourneur-maxime/cortex  # colle le mot de passe
gh secret set ANDROID_KEY_PASSWORD --repo tourneur-maxime/cortex       # le même
```

Pousse ensuite un tag d'essai neuf (`v0.0.0-test.N`) : l'étape « Contrôle de la clé » dit en une minute si la clé et les secrets sont bons.

**Prouvé** : Java 17 ouvre un PKCS12 écrit par `openssl` avec les algorithmes par défaut du LibreSSL de macOS, clé privée comprise (`scripts/release/sign-build.test.mjs`, joué en CI sur la clé de debug publique). **Pas prouvé** : ces commandes elles-mêmes, que personne n'a lancées sur un Mac, et la signature d'un APK avec la vraie clé. Voie de secours si le contrôle refuse la clé, pas exécutée non plus : `keytool`, l'outil de la documentation d'Android, dans Docker.

```bash
docker run --rm -it -v ~/cortex-cle:/cle eclipse-temurin:17 keytool -genkeypair -storetype PKCS12 \
  -keystore /cle/cortex.p12 -alias cortex -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Cortex"
```
