import { BoutonDoux } from '../components/BoutonDoux';
import { Page } from '../components/Page';
import type { TabProps } from '../navigation/routes';

/** Écran provisoire, jusqu'à B1. Le bouton montre la pile, avec un identifiant d'exemple. */
export function Aujourdhui({ navigation }: TabProps<'Aujourdhui'>) {
  return (
    <Page title="Aujourd’hui" text="Ta journée s’affichera ici, une chose à la fois.">
      <BoutonDoux
        label="Ouvrir une tâche d’exemple"
        onPress={() => navigation.navigate('TaskDetail', { taskId: 'exemple' })}
      />
    </Page>
  );
}
