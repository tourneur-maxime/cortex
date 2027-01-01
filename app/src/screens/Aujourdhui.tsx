import { pairs, spacing, typography } from '@cortex/design-tokens';
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';

import { BoutonDoux } from '../components/BoutonDoux';
import { Carte } from '../components/Carte';
import { Case } from '../components/Case';
import { Page } from '../components/Page';
import { Pilule } from '../components/Pilule';
import { formatDay } from '../lib/today';
import { useToday } from '../lib/useToday';
import { isWriting } from '../lib/writes';
import type { TabProps } from '../navigation/routes';
import type { Task } from '../stores/useTasks';

const READING = {
  waiting: 'Ta liste arrive.',
  slow: 'Ta liste prend son temps. Tu peux revenir plus tard, elle s’affichera dès que possible.',
  refused: 'Ta liste n’a pas pu s’afficher. Rien n’a été effacé.',
};
const DAY = 'Une seule chose à la fois. Le reste attend sagement.';
const EMPTY = 'Rien ne t’attend ici pour l’instant. Tu peux refermer l’app tranquillement.';
const ALL_DONE = 'C’est tout pour aujourd’hui. Tu peux en rester là.';
const NOT_SAVED = 'La case n’a pas pu s’enregistrer. Ta tâche est toujours là.';
const SLOW = 'L’enregistrement prend son temps.';
const NOT_BACK = 'Ta tâche n’a pas pu revenir. Elle est toujours cochée.';

const count = (hidden: number) => `+ ${hidden} ${hidden > 1 ? 'choses cachées' : 'chose cachée'}`;
const foldLabel = (hidden: number, opened: boolean) =>
  opened ? [...(hidden ? [count(hidden)] : []), 'Replier'].join(' · ') : count(hidden);

/** LA chose du moment, deux suivantes, le reste replié. Les défaillances : `useToday`. */
export function Aujourdhui({ navigation }: TabProps<'Aujourdhui'>) {
  const today = useToday();
  const { now, reading, read, plan, opened, toggle, ticked, refused, check, undo } = today;
  const title = formatDay(now);

  if (reading !== 'done')
    return (
      <Page title={title} text={READING[reading]}>
        {reading === 'refused' && <BoutonDoux label="Réessayer" onPress={() => void read()} />}
      </Page>
    );

  const { main, next, revealed, hidden, foldable, someDone } = plan;
  const back = undo && (
    <Carte variant="dotted">
      <Text style={styles.text}>Tu as coché :</Text>
      <Text style={styles.text}>{undo.task.title}</Text>
      <BoutonDoux
        label="Je la remets"
        disabled={isWriting(undo.mark)}
        onPress={() => void today.putBack(undo.task.id)}
      />
      {undo.mark === 'slow' && <Avis key="slow" text={SLOW} />}
      {undo.mark === 'refused' && <Avis key="refused" text={NOT_BACK} />}
    </Carte>
  );
  if (!main)
    return (
      <Page title={title} text={someDone ? ALL_DONE : EMPTY}>
        {back}
      </Page>
    );

  const boxes = (tasks: Task[]) =>
    tasks.length > 0 && (
      <Carte>
        {tasks.map(({ id, title: label }) => (
          <View key={id}>
            <Case label={label} checked={ticked(id)} onChange={() => void check(id)} />
            {refused(id) && <Avis text={NOT_SAVED} />}
          </View>
        ))}
      </Carte>
    );

  return (
    <Page title={title} text={DAY}>
      <Carte variant="solid">
        <Text accessibilityLabel="La chose du moment" style={styles.label}>
          LA chose du moment
        </Text>
        <View style={styles.row}>
          <Text style={styles.main}>{main.title}</Text>
          {main.estimated_min ? <Pilule filled label={`${main.estimated_min} min`} /> : null}
        </View>
        <BoutonDoux
          label="Je m’y mets →"
          onPress={() => navigation.navigate('TaskDetail', { taskId: main.id })}
        />
      </Carte>
      {boxes(next)}
      {foldable && (
        <Carte variant="dotted" onPress={toggle} expanded={opened}>
          <Text style={styles.text}>{foldLabel(hidden, opened)}</Text>
        </Carte>
      )}
      {/* Sous le repli, qui reste ainsi sous le doigt : un second appui replie, il ne coche rien. */}
      {boxes(revealed)}
      {back}
    </Page>
  );
}

/** Lu aussi à voix haute : la case se décoche sans que le lecteur d'écran le dise. */
function Avis({ text }: { text: string }) {
  useEffect(() => AccessibilityInfo.announceForAccessibility(text), [text]);
  return <Text style={styles.text}>{text}</Text>;
}

const styles = StyleSheet.create({
  // Un titre long passe seul sur sa ligne, la durée dessous : rien ne se coupe sur un petit écran.
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  label: { ...typography.small, color: pairs.cardSolid.text },
  main: { ...typography.title, flexShrink: 1, flexGrow: 1, color: pairs.cardSolid.text },
  text: { ...typography.body, color: pairs.card.text },
});
