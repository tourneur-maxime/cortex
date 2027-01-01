import { pairs, spacing, touchTarget, typography } from '@cortex/design-tokens';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import { useStore } from 'zustand';

import { BoutonDoux } from '../components/BoutonDoux';
import { Carte } from '../components/Carte';
import { Case } from '../components/Case';
import { ChampTexte } from '../components/ChampTexte';
import { Page } from '../components/Page';
import { hasMore } from '../lib/draft';
import { isBlank } from '../lib/lines';
import { type stepsDraft, useTaskDetail } from '../lib/useTaskDetail';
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
const NO_STEP = 'Pas encore d’étape. La première peut être toute petite.';
const notTicked = (step: string) =>
  `« ${step} » : la case n’a pas pu s’enregistrer. L’étape n’a pas changé.`;
const ADDED = {
  saved: 'C’est ajouté.',
  more: 'C’est ajouté. La suite est encore dans le champ.',
  slow: 'L’enregistrement prend son temps. Voici ton texte en attendant.',
  refused: 'Tes étapes n’ont pas pu s’enregistrer. Le texte est revenu dans le champ.',
};

const question = (steps: number) => {
  const and = steps === 0 ? '' : steps === 1 ? ' et son étape' : ` et ses ${steps} étapes`;
  return `Supprimer cette tâche${and} ? Ce sera définitif.`;
};

/** Une tâche, son statut, ses étapes, sa suppression. Les défaillances : `useTaskDetail`. */
export function TaskDetail(props: StackProps<'TaskDetail'>) {
  // Une autre tâche sur le même écran repart de zéro : une confirmation ouverte ne la viserait pas.
  return <Detail key={props.route.params.taskId} {...props} />;
}

function Detail({ navigation, route }: StackProps<'TaskDetail'>) {
  const detail = useTaskDetail(route.params.taskId);
  const { state, task, steps, status, removal, busy, confirm, setStatus } = detail;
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
        <Contenu>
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
          <Suite
            mark={status}
            refused={detail.moved ? NOT_CHANGED_BUT : NOT_CHANGED}
            instead={detail.moved ? NOT_CHANGED : NOT_CHANGED_BUT}
          />
          {steps.length === 0 ? (
            <Text style={styles.avis}>{NO_STEP}</Text>
          ) : (
            <Carte>
              {steps.map(({ id, title, checked }) => (
                <Case
                  key={id}
                  label={title}
                  checked={checked}
                  onChange={(done) => void detail.check(id, done)}
                />
              ))}
            </Carte>
          )}
          {/* Sous la liste : sous une case, ces textes pousseraient les suivantes sous le doigt. */}
          {detail.ticking && <Avis text={SLOW} />}
          {detail.unticked.map(({ id, title }) => (
            <Avis key={id} text={notTicked(title)} />
          ))}
          <Ajout draft={detail.draft} busy={busy} onAdd={() => void detail.addSteps()} />
          {detail.confirming ? (
            <>
              {/* La phrase prend la place du bouton touché, les deux réponses viennent dessous. */}
              <Avis text={question(steps.length)} />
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
        </Contenu>
      )}
    </Page>
  );
}

/** Ne rétrécit jamais : page défilée en bas, elle glisserait, et une case arriverait sous le doigt. */
function Contenu({ children }: { children: ReactNode }) {
  const [tallest, setTallest] = useState(0);
  return (
    <View
      style={[styles.content, { minHeight: tallest }]}
      onLayout={({ nativeEvent: { layout } }) =>
        setTallest((height) => Math.max(height, layout.height))
      }
    >
      {children}
    </View>
  );
}

type AjoutProps = { draft: ReturnType<typeof stepsDraft>; busy: boolean; onAdd: () => void };
/** À part : taper une lettre ne redessine pas la tâche. */
function Ajout({ draft, busy, onAdd }: AjoutProps) {
  const typing = useStore(draft);
  const { text, sent, notice, write } = typing;
  return (
    <>
      <ChampTexte
        label="Ajouter des étapes"
        placeholder="Une étape par ligne"
        value={text}
        onChange={write}
      />
      <BoutonDoux label="J’ajoute ces étapes" disabled={busy || isBlank(text)} onPress={onAdd} />
      {notice && <Avis key={notice} text={ADDED[hasMore(typing) ? 'more' : notice]} />}
      {notice === 'slow' && (
        <Carte variant="dotted">
          <Text selectable style={styles.onCard}>
            {sent}
          </Text>
        </Carte>
      )}
    </>
  );
}

type SuiteProps = { mark: Mark | undefined; refused: string; instead?: string };
/** Ce qu'une écriture devient, sous son bouton. */
function Suite({ mark, refused, instead }: SuiteProps) {
  if (mark === 'slow') return <Avis key={mark} text={SLOW} />;
  return mark === 'refused' && <Avis key={mark} text={refused} instead={instead} />;
}

/** Lu aussi à voix haute à son arrivée. `instead` peut le remplacer : la place est déjà celle du plus haut. */
function Avis({ text, instead }: { text: string; instead?: string }) {
  useEffect(() => AccessibilityInfo.announceForAccessibility(text), [text]);
  if (instead === undefined) return <Text style={styles.avis}>{text}</Text>;
  return (
    <View style={styles.pile}>
      <Text style={[styles.avis, styles.layer]}>{text}</Text>
      <View aria-hidden style={[styles.layer, styles.hidden]}>
        <Text style={styles.avis}>{instead}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg },
  // Deux textes l'un sur l'autre : la ligne prend la hauteur du plus haut.
  pile: { flexDirection: 'row' },
  layer: { width: '100%' },
  hidden: { marginLeft: '-100%', opacity: 0 },
  onCard: { ...typography.body, color: pairs.card.text },
  // Aussi haut qu'un bouton, même sur une ligne : rien d'actif n'arrive sous le doigt.
  avis: {
    ...typography.body,
    ...touchTarget,
    paddingVertical: spacing.sm,
    color: pairs.page.text,
  },
});
