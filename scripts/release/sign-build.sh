#!/usr/bin/env bash
# Usage : sign-build.sh check | build
#   check : ouvre le keystore des secrets avec keytool, avant le long build.
#   build : même contrôle, puis assembleRelease avec ce keystore (clé de debug si SIGNING=debug).
# Le keystore vit dans RUNNER_TEMP, jamais dans l'arbre, et disparaît à la sortie du script.
# Les mots de passe restent dans l'environnement : keytool les lit par :env, Gradle par getenv.
set -euo pipefail

export CORTEX_KEYSTORE_FILE="${RUNNER_TEMP:?}/cortex-signing.keystore"
trap 'rm -f "$CORTEX_KEYSTORE_FILE"' EXIT
umask 077

fail() {
  echo "::error title=Clé de signature::$1 Voir docs/release.md."
  exit 1
}

if [ "${SIGNING:?}" = debug ]; then
  cp app/android/app/debug.keystore "$CORTEX_KEYSTORE_FILE"
  export ANDROID_KEYSTORE_PASSWORD=android ANDROID_KEY_ALIAS=androiddebugkey ANDROID_KEY_PASSWORD=android
else
  printf '%s' "$ANDROID_KEYSTORE_BASE64" | base64 --decode >"$CORTEX_KEYSTORE_FILE" 2>/dev/null ||
    fail "ANDROID_KEYSTORE_BASE64 n'est pas du base64 valide."
fi
unset ANDROID_KEYSTORE_BASE64

store=(-keystore "$CORTEX_KEYSTORE_FILE" -storepass:env ANDROID_KEYSTORE_PASSWORD)
keytool -J-Duser.language=en -list "${store[@]}" >/dev/null 2>&1 ||
  fail "Le keystore ne s'ouvre pas : fichier abîmé, ou ANDROID_KEYSTORE_PASSWORD faux."
certificate=$(keytool -J-Duser.language=en -list -v "${store[@]}" -alias "$ANDROID_KEY_ALIAS" 2>/dev/null) ||
  fail "ANDROID_KEY_ALIAS ne désigne aucune clé de ce keystore."
# Une demande de certificat, jetée aussitôt, exige la clé privée : elle prouve son mot de passe.
request=$(keytool -J-Duser.language=en -certreq "${store[@]}" -alias "$ANDROID_KEY_ALIAS" \
  -keypass:env ANDROID_KEY_PASSWORD 2>&1) || fail "ANDROID_KEY_PASSWORD n'ouvre pas la clé."
# keytool ignore un mot de passe de clé différent sur un PKCS12 ; Gradle échouerait 20 minutes plus tard.
[[ "$request" != *"Different store and key passwords"* ]] ||
  fail "Keystore PKCS12 : ANDROID_KEY_PASSWORD doit être égal à ANDROID_KEYSTORE_PASSWORD."
if [ "$SIGNING" != debug ] && [[ "$certificate" == *"CN=Android Debug"* ]]; then
  fail "Le keystore déposé est une clé de debug Android, refusée."
fi

fingerprint=$(sed -n 's/^.*SHA256: //p' <<<"$certificate" | head -n 1 | tr -d ':' | tr 'A-F' 'a-f')
[ ${#fingerprint} -eq 64 ] || fail "Empreinte du certificat illisible."
echo "Certificat attendu (SHA-256) : $fingerprint"
[ "${1:?}" = build ] || exit 0

echo "CERTIFICATE_SHA256=$fingerprint" >>"${GITHUB_ENV:?}"
cd app/android
./gradlew assembleRelease --no-daemon --console=plain
