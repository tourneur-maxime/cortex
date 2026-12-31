// Signe `release` avec le keystore désigné par CORTEX_KEYSTORE_FILE (scripts/release/sign-build.sh).
// Sans cette variable, le gabarit d'Expo reste tel quel : clé de debug, pour un essai local.
// Les mots de passe se lisent dans l'environnement : ni sur la ligne de commande, ni dans un fichier.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// Ajouté par app/plugins/with-release-signing.js';
const SIGNING = `
${MARK}
if (System.getenv('CORTEX_KEYSTORE_FILE')) {
    android {
        signingConfigs {
            cortex {
                storeFile file(System.getenv('CORTEX_KEYSTORE_FILE'))
                storePassword System.getenv('ANDROID_KEYSTORE_PASSWORD')
                keyAlias System.getenv('ANDROID_KEY_ALIAS')
                keyPassword System.getenv('ANDROID_KEY_PASSWORD')
            }
        }
        buildTypes {
            release {
                signingConfig signingConfigs.cortex
            }
        }
    }
}
`;

module.exports = (config) =>
  withAppBuildGradle(config, (gradle) => {
    if (!gradle.modResults.contents.includes(MARK)) gradle.modResults.contents += SIGNING;
    return gradle;
  });
