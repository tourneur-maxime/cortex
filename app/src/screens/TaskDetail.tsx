import { pairs, spacing, touchTarget, typography } from '@cortex/design-tokens';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';

import { BoutonDoux } from '../components/BoutonDoux';
import { Page } from '../components/Page';
import { useTaskDetail } from '../lib/useTaskDetail';
import { detailClosed } from '../lib/useToday';
import type { Mark } from '../lib/writes';
import type { StackProps } from '../navigation/routes';

const TEXT = {
  waiting: 'Ta tâche arrive.',
  slow: 'Ta tâche prend son temps. Tu peux revenir plus tard.',
  refused: 'Ta tâche n’a pas pu s’afficher. Rien n’a été effacé.',
  gone: 'Cette tâche n’est plus ici.',
  open: 'Tu peux t’arrêter quand tu veux.',
  done: 'Tu l’as faite.',
  dropped: 'Tu l’as laissée de côté.',
};
const SLOW = 'L’enregistrement prend son temps.';
const NOT_CHANGED = 'Ce changement n’a pas pu s’enregistrer. Ta tâche n’a pas bougé.';
const NOT_CHANGED_BUT = 'Un changement n’a pas pu s’enregistrer. Voici ta tâche telle qu’elle est.';
const NOT_REMOVED = 'La suppression n’a pas pu se faire. Ta tâche est toujours là.';

const question = (steps: number) => {
  const and = steps === 0 ? '' : steps === 1 ? ' et son étape' : ` et ses ${steps} étapes`;
  return `Supprimer cette tâche${and} ? Ce sera définitif.`;
};

/** Une tâche, son statut, sa suppression. Les défaillances : `useTaskDetail`. */
export function TaskDetail(props: StackProps<'TaskDetail'>) {
  // Une autre tâche sur le même écran repart de zéro : une confirmation ouverte ne la viserait pas.
  return <Detail key={props.route.params.taskId} {...props} />;
}

function Detail({ navigation, route }: StackProps<'TaskDetail'>) {
  const detail = useTaskDetail(route.params.taskId);
  const { state, task, status, removal, busy, confirm, setStatus } = detail;
  const text = TEXT[state];

  // Lu aussi à voix haute : le bouton touché a disparu, rien d'autre ne dit ce que la tâche est devenue.
  const said = useRef(text);
  useEffect(() => {
    if (said.current !== text) AccessibilityInfo.announceForAccessibility(text);
    said.current = text;
  }, [text]);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // Un second toucher, ou une réponse tardive, l'écran déjà quitté, ne demande pas un second retour.
  const leave = () => {
    if (!mounted.current || !navigation.isFocused()) return;
    detailClosed();
    navigation.goBack();
  };
  const remove = async () => {
    if (await detail.remove()) leave();
  };

  return (
    <Page fullScreen title={task?.title ?? 'Une tâche'} text={text}>
      {/* En premier : il ne bouge pas quand les autres boutons changent. */}
      <BoutonDoux label="Revenir" onPress={leave} />
      {state === 'refused' && <BoutonDoux label="Réessayer" onPress={() => void detail.read()} />}
      {task && (
        <>
          {task.status === 'open' ? (
            <>
              <BoutonDoux
                variant="primary"
                label="C’est fait"
                disabled={busy}
                onPress={() => void setStatus('done')}
              />
              <BoutonDoux
                variant="secondary"
                label="Je la laisse de côté"
                disabled={busy}
                onPress={() => void setStatus('dropped')}
              />
            </>
          ) : (
            <BoutonDoux
              label="Je la reprends"
              disabled={busy}
              onPress={() => void setStatus('open')}
            />
          )}
          <Suite mark={status} refused={detail.moved ? NOT_CHANGED_BUT : NOT_CHANGED} />
          {detail.confirming ? (
            <>
              {/* La phrase prend la place du bouton touché, les deux réponses viennent dessous. */}
              <Avis text={question(detail.stepCount)} />
              <BoutonDoux label="Je la garde" disabled={busy} onPress={() => confirm(false)} />
              <BoutonDoux
                variant="secondary"
                label="Je la supprime"
                disabled={busy}
                onPress={() => void remove()}
              />
            </>
          ) : (
            <BoutonDoux
              variant="secondary"
              label="Supprimer cette tâche"
              disabled={busy}
              onPress={() => confirm(true)}
            />
          )}
          <Suite mark={removal} refused={NOT_REMOVED} />
        </>
      )}
    </Page>
  );
}

/** Ce qu'une écriture devient, sous son bouton. */
function Suite({ mark, refused }: { mark: Mark | undefined; refused: string }) {
  if (mark === 'slow') return <Avis key={mark} text={SLOW} />;
  return mark === 'refused' && <Avis key={mark} text={refused} />;
}

/** Lu aussi à voix haute à son arrivée. */
function Avis({ text }: { text: string }) {
  useEffect(() => AccessibilityInfo.announceForAccessibility(text), [text]);
  return <Text style={styles.avis}>{text}</Text>;
}

const styles = StyleSheet.create({
  // Aussi haut qu'un bouton, même sur une ligne : rien d'actif n'arrive sous le doigt.
  avis: {
    ...typography.body,
    ...touchTarget,
    paddingVertical: spacing.sm,
    color: pairs.page.text,
  },
});
