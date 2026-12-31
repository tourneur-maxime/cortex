import { BoutonDoux } from '../components/BoutonDoux';
import { Page } from '../components/Page';
import type { StackProps } from '../navigation/routes';

/**
 * Écran provisoire, jusqu'à B3. Il ne lit pas encore la tâche : un `taskId` sans tâche donne le même
 * écran neutre, et le retour marche.
 */
export function TaskDetail({ navigation }: StackProps<'TaskDetail'>) {
  // Un second toucher, l'écran déjà quitté, ne demande pas un second retour.
  const leave = () => navigation.isFocused() && navigation.goBack();
  return (
    <Page fullScreen title="Une tâche" text="Le détail de cette tâche s’affichera ici.">
      <BoutonDoux label="Revenir" onPress={leave} />
    </Page>
  );
}
