# Publier un APK

Un tag `v*` lance `.github/workflows/release-apk.yml`. Le run construit l'APK, le signe, le contrôle, puis le dépose comme artefact du run. Il ne crée pas de release GitHub. Aucun compte Expo n'est requis.

## Publier

1. Dans `app/app.json`, mets `expo.version` et `expo.android.versionCode` à jour, par une PR.
2. Sur `main` à jour : `git tag v0.1.0 && git push origin v0.1.0`.
3. Sur GitHub : Actions, « APK signé », le run du tag. L'APK est en bas de la page, l'empreinte dans le résumé. Il faut être connecté à GitHub. L'artefact expire (90 jours par défaut).
4. Vérifie le fichier téléchargé : `shasum -a 256 cortex-v0.1.0.apk` donne le « SHA-256 de l'APK » du résumé.

`versionCode` se déduit de la version : majeur × 1 000 000 + mineur × 1 000 + correctif (`0.1.0` donne `1000`, `1.2.3` donne `1002003`). Seule exception, `0.0.0` donne `1`, car Android refuse `0`. Il monte donc toujours avec la version, ce qu'Android exige pour une mise à jour. Le run refuse toute autre valeur.

## Règle des tags

| Tag | Quatre secrets | Aucun secret | Un à trois secrets |
| --- | --- | --- | --- |
| Version, `v1.2.3` | Vraie clé | Refusé | Refusé |
| Essai, `v1.2.3-test.1` | Vraie clé, fichier marqué `ESSAI-vraie-cle` | Clé de debug, fichier marqué `ESSAI-cle-de-debug-non-distribuable` | Refusé |
| Toute autre forme | Refusé | Refusé | Refusé |

Le numéro du tag, essai compris, est celui d'`app.json`. La règle est dans `scripts/release/plan.mjs`, avec ses tests.

La clé de debug est publique : n'importe qui peut signer avec. Un APK d'essai ne se distribue pas. Android refuse aussi de remplacer un APK signé en debug par un APK signé avec la vraie clé : il faut d'abord désinstaller l'essai, ce qui **efface ses données**.

## Permissions

La liste attendue est `scripts/release/expected-permissions.txt`. Le run la compare à celle de l'APK construit et échoue au moindre écart.

| Permission | Dans l'APK | Pourquoi |
| --- | --- | --- |
| `…cortex.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | Oui | Ajoutée par AndroidX, propre à Cortex : elle empêche les autres apps de lui envoyer certains messages internes. Rien n'est demandé à l'utilisateur. |
| `INTERNET` | Retirée | Venait du gabarit et d'`expo-file-system`. Cortex n'appelle rien. À rétablir, avec sa justification, au ticket du téléchargement des modèles (`AGENTS.md`, 4.3). |
| `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE` | Retirées | Venaient du gabarit et d'`expo-file-system`. La base est dans le dossier privé de l'app. |
| `SYSTEM_ALERT_WINDOW`, `VIBRATE` | Retirées | Venaient du gabarit. Aucun usage. |

Le retrait se fait dans `app/app.json` (`android.blockedPermissions`). Il vaut aussi pour un build de développement local (`expo run:android`), qui ne pourra pas joindre Metro sans `INTERNET`. Expo Go n'est pas concerné.

## Créer la clé de signature (propriétaire seulement)

**Perdre cette clé, ou son mot de passe, empêche toute mise à jour de l'app déjà installée.** Chaque utilisateur devrait désinstaller, donc perdre ses données. Garde le fichier `cortex.p12` et le mot de passe dans ton gestionnaire de mots de passe, plus une copie hors ligne. Jamais dans le dépôt. GitHub ne rend pas un secret déposé : ce n'est pas une sauvegarde.

Ces commandes se lancent dans ton terminal, sans passer par un agent. Choisis un seul mot de passe, long, en lettres et chiffres sans accent : `openssl` le demande à chaque étape.

```bash
umask 077 && mkdir -p ~/cortex-cle && cd ~/cortex-cle
/usr/bin/openssl req -x509 -newkey rsa:4096 -sha256 -days 10000 -subj "/CN=Cortex" -keyout cle.pem -out certificat.pem
/usr/bin/openssl pkcs12 -export -name cortex -inkey cle.pem -in certificat.pem -out cortex.p12
/usr/bin/openssl pkcs12 -in cortex.p12 -nokeys -info   # doit afficher « friendlyName: cortex »
rm cle.pem certificat.pem
```

`cle.pem` est chiffré par le mot de passe pendant qu'il existe. Dépose ensuite les quatre secrets. Les trois derniers se collent quand `gh` les demande, et n'entrent donc pas dans l'historique du terminal :

```bash
base64 -i cortex.p12 | gh secret set ANDROID_KEYSTORE_BASE64 --repo tourneur-maxime/cortex
gh secret set ANDROID_KEY_ALIAS --repo tourneur-maxime/cortex          # cortex
gh secret set ANDROID_KEYSTORE_PASSWORD --repo tourneur-maxime/cortex  # le mot de passe
gh secret set ANDROID_KEY_PASSWORD --repo tourneur-maxime/cortex       # le même
```

Puis pousse un tag d'essai neuf (`v0.0.0-test.N`) : l'étape « Contrôle de la clé » dit en une minute si la clé et les secrets sont bons, avant toute version.

**Ce qui est prouvé, et ce qui ne l'est pas.** Le Mac n'a pas de JDK, donc pas de `keytool`. La voie `openssl` ci-dessus n'a jamais été exécutée de bout en bout. Elle s'appuie sur deux faits lus à la source : le format par défaut de Java 17 est PKCS12, et les algorithmes par défaut du LibreSSL de macOS (certificat en RC2-40, clé en 3DES, contrôle en SHA-1) sont ceux que Java écrivait lui-même par défaut avant sa version 16, et que Java 17 sait encore lire. Si l'étape « Contrôle de la clé » la refuse, la voie de secours est `keytool`, l'outil que la documentation d'Android emploie, dans un conteneur Docker. Elle n'a pas été exécutée non plus :

```bash
docker run --rm -it -v ~/cortex-cle:/cle eclipse-temurin:17 keytool -genkeypair -keystore /cle/cortex.p12 \
  -storetype PKCS12 -alias cortex -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Cortex"
```

Tant qu'aucun APK n'est distribué, changer de clé ne coûte rien.
