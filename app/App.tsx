import { pairs, spacing, typography } from '@cortex/design-tokens';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { openDatabase } from './src/db/open';
import { Demo } from './src/screens/Demo';

export default function App() {
  useEffect(() => {
    // Crée ou migre la base au démarrage. En cas de refus, elle reste intacte et l'écran s'affiche.
    openDatabase().catch((error: unknown) => console.error('Ouverture de la base refusée', error));
  }, []);

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <Text style={styles.welcome}>Bienvenue dans Cortex.</Text>
      {__DEV__ && <Demo />}
      <StatusBar style="auto" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: pairs.page.background },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
  },
  welcome: { ...typography.body, color: pairs.page.text },
});
