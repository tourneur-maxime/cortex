import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { openDatabase } from './src/db/open';

export default function App() {
  useEffect(() => {
    // Crée ou migre la base au démarrage. En cas de refus, elle reste intacte et l'écran s'affiche.
    openDatabase().catch((error: unknown) => console.error('Ouverture de la base refusée', error));
  }, []);

  return (
    <View style={styles.container}>
      <Text>Bienvenue dans Cortex.</Text>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
