# Publier un APK

Un tag `v*` lance `.github/workflows/release-apk.yml` : l'APK est construit, signé, contrôlé, puis déposé comme artefact du run. Pas de release GitHub, pas de compte Expo.

1. Mets `expo.version` et `expo.android.versionCode` à jour dans `app/app.json`, par une PR.
2. Sur `main` à jour : `git tag v0.1.0`, puis `git push origin v0.1.0`.
3. Sur GitHub, connecté : Actions, « APK signé », le run du tag (environ 15 minutes). L'APK est en bas de la page, son empreinte dans le résumé. Il expire au bout de 90 jours.
4. Vérifie le fichier : `shasum -a 256 cortex-v0.1.0.apk` donne le « SHA-256 de l'APK » du résumé.
5. Pour l'installer, il faut un téléphone Android : ouvre le fichier depuis son navigateur, Android demande d'autoriser ce navigateur à installer des apps. Aucun APK de Cortex n'a encore été installé, et le propriétaire n'a pas d'Android (`QUESTIONS.md` 20).

`versionCode` vaut majeur × 1 000 000 + mineur × 1 000 + correctif + 1 : `0.0.0` donne `1`, `0.0.1` donne `2`, `0.1.0` donne `1001`. Il monte à chaque version, ce qu'Android exige pour une mise à jour. Le run refuse toute autre valeur, et toute version qui dépasserait 2 100 000 000, le maximum de Google Play.

## Règle des tags

| Tag | Quatre secrets | Aucun secret | Un à trois secrets |
| --- | --- | --- | --- |
| Version, `v1.2.3`, sur un commit de `main` | Vraie clé | Refusé | Refusé |
| Essai, `v1.2.3-test.1`, sur toute branche | Vraie clé, fichier `…-ESSAI-vraie-cle` | Clé de debug, fichier `…-ESSAI-cle-de-debug-non-distribuable` | Refusé |
| Toute autre forme, ou version hors de `main` | Refusé | Refusé | Refusé |

Le numéro du tag, essai compris, est celui d'`app.json`. La clé de debug est publique : un tel APK ne se distribue pas. Android refuse de le remplacer par un APK signé avec la vraie clé : il faut désinstaller l'essai, ce qui **efface ses données**.

## Permissions

Le run compare les permissions de l'APK à `scripts/release/expected-permissions.txt` et échoue au moindre écart. Les retraits sont dans `app/app.json` (`android.blockedPermissions`).

| Permission | Dans l'APK | Pourquoi |
| --- | --- | --- |
| `…cortex.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | Oui | Ajoutée par AndroidX, propre à Cortex : empêche les autres apps de lui envoyer des messages internes. Rien n'est demandé à l'utilisateur. |
| `INTERNET` | Retirée | Venait du gabarit d'Expo et d'`expo-file-system`. À rétablir, justifiée, avec le téléchargement des modèles (`AGENTS.md`, 4.3). Sans elle, `expo run:android` ne joint pas Metro ; Expo Go n'est pas concerné. |
| `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `SYSTEM_ALERT_WINDOW`, `VIBRATE` | Retirées | Venaient du gabarit, les deux premières aussi d'`expo-file-system`. Aucun usage : la base est dans le dossier privé de l'app. |

## Créer la clé de signature (propriétaire seulement)

**Perdre cette clé, ou son mot de passe, empêche toute mise à jour de l'app installée** : chacun devrait la désinstaller, donc perdre ses données. Lance ces commandes toi-même, sans agent, une par une. Donne à chaque demande le même mot de passe, long, en lettres et chiffres sans accent. D'abord un dossier à toi seul, hors du dépôt :
```bash
umask 077 && mkdir -p ~/cortex-cle && cd ~/cortex-cle
```
La clé et son certificat, valables 27 ans :
```bash
/usr/bin/openssl req -x509 -newkey rsa:4096 -sha256 -days 10000 -subj "/CN=Cortex" -keyout cle.pem -out certificat.pem
```
Le fichier que Gradle sait lire. L'alias n'est pas un mot du projet, car GitHub masque la valeur d'un secret partout dans les journaux :
```bash
/usr/bin/openssl pkcs12 -export -name cle-de-release -inkey cle.pem -in certificat.pem -out cortex.p12
```
Les quatre secrets. Pour les deux derniers, `gh` demande la valeur : colle le mot de passe, le même.
```bash
base64 -i cortex.p12 | gh secret set ANDROID_KEYSTORE_BASE64 --repo tourneur-maxime/cortex
```
```bash
gh secret set ANDROID_KEY_ALIAS --body cle-de-release --repo tourneur-maxime/cortex
```
```bash
gh secret set ANDROID_KEYSTORE_PASSWORD --repo tourneur-maxime/cortex
```
```bash
gh secret set ANDROID_KEY_PASSWORD --repo tourneur-maxime/cortex
```
Range `cortex.p12` et son mot de passe dans ton gestionnaire de mots de passe, plus une copie sur un support hors ligne : GitHub ne rend pas un secret déposé. Retélécharge la copie, compare son `shasum -a 256` à celui de l'original, puis efface le dossier local :
```bash
rm -r ~/cortex-cle
```
Pousse enfin un tag d'essai neuf (`v0.0.0-test.N`) : l'étape « Contrôle de la clé » dit en une minute si la clé et les secrets sont bons.

**Prouvé** : en CI, Java 17 ouvre un PKCS12 écrit par OpenSSL avec les algorithmes par défaut de LibreSSL, l'`openssl` de macOS, clé privée comprise (`scripts/release/sign-build.test.mjs`, sur la clé de debug publique). **Pas prouvé** : ces commandes n'ont jamais tourné sur un Mac avec une vraie clé, et le chemin « vraie clé » du workflow n'a jamais tourné. Voie de secours, pas exécutée non plus, si le contrôle refuse la clé : `keytool` dans Docker, à la place des deux commandes `openssl`.
```bash
docker run --rm -it -v ~/cortex-cle:/cle eclipse-temurin:17 keytool -genkeypair -storetype PKCS12 -keystore /cle/cortex.p12 -alias cle-de-release -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Cortex"
```
