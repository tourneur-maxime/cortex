import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';

import { openDatabase } from './src/db/open';
import { Navigation } from './src/navigation/Navigation';

export default function App() {
  useEffect(() => {
    // Crée ou migre la base au démarrage. En cas de refus, elle reste intacte et l'écran s'affiche.
    openDatabase().catch((error: unknown) => console.error('Ouverture de la base refusée', error));
  }, []);

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <Navigation />
      <StatusBar style="auto" />
    </SafeAreaProvider>
  );
}
