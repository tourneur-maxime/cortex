import { pairs, spacing, touchTarget, typography } from '@cortex/design-tokens';
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text, type TextStyle, View } from 'react-native';

import { BoutonDoux } from '../components/BoutonDoux';
import { Carte } from '../components/Carte';
import { ChampTexte } from '../components/ChampTexte';
import { Page } from '../components/Page';
import { hasMore, isBlank, type Notice, useDraft } from '../lib/capture';
import { cardKey, useInbox } from '../lib/useInbox';
import { isWriting, useWrites } from '../lib/writes';

const INTRO = 'Tout ce qui te passe par la tête peut se poser ici.';
const FIELD = 'Ce que tu as en tête';
const HINT = 'Une idée par ligne';
const SAVE = 'Je pose ça ici';
const NOTICE: Record<Notice, string> = {
  saved: 'C’est capturé ✓',
  slow: 'L’enregistrement prend son temps. Voici ton texte en attendant.',
  refused: 'Ton texte n’a pas pu s’enregistrer. Il est revenu dans le champ.',
};
const MORE = 'La suite est encore dans le champ.';
const READING = {
  waiting: 'Ta liste arrive.',
  slow: 'Ta liste prend son temps. Tu peux revenir plus tard, elle s’affichera dès que possible.',
  refused: 'Ta liste n’a pas pu s’afficher. Rien n’a été effacé.',
};
const EMPTY = 'Rien de posé ici pour l’instant.';
const PLAN = 'À faire maintenant';
const PLANNED = 'C’est prévu pour maintenant.';
const PLANNING_SLOWLY = 'L’enregistrement prend son temps.';
const NOT_PLANNED = 'Ce n’est pas enregistré. Ton texte est toujours ici.';

/** Le champ et la liste vivent à part : taper une lettre ne redessine pas la liste. */
export function Inbox() {
  return (
    <Page title="Inbox" text={INTRO}>
      <Saisie />
      <Captures />
    </Page>
  );
}

function Saisie() {
  const draft = useDraft();
  const { text, sent, notice, write, save } = draft;
  return (
    <>
      <ChampTexte label={FIELD} placeholder={HINT} value={text} onChange={write} />
      {/* Garde l'appui sur un bouton au repos : sinon la page le prend et ferme le clavier. */}
      <View onStartShouldSetResponder={() => true}>
        <BoutonDoux
          variant="primary"
          label={SAVE}
          disabled={sent !== null || isBlank(text)}
          onPress={() => void save()}
        />
      </View>
      {notice && <Avis key={notice} text={NOTICE[notice]} />}
      {hasMore(draft) && <Avis text={MORE} />}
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

/** Lu aussi à voix haute : rien d'autre ne dit au lecteur d'écran ce que le texte est devenu. */
function Avis({ text, style = styles.onPage }: { text: string; style?: TextStyle }) {
  useEffect(() => AccessibilityInfo.announceForAccessibility(text), [text]);
  return <Text style={style}>{text}</Text>;
}

/** Les captures, et leur passage en tâche. Les défaillances : `useInbox`. */
function Captures() {
  const { reading, read, cards, more, plan } = useInbox();

  if (reading !== 'done')
    return (
      <>
        <Text style={styles.onPage}>{READING[reading]}</Text>
        {reading === 'refused' && <BoutonDoux label="Réessayer" onPress={() => void read()} />}
      </>
    );
  if (cards.length === 0) return <Text style={styles.onPage}>{EMPTY}</Text>;
  return (
    <>
      {cards.map(({ id, raw, waiting }) => (
        <Carte key={id}>
          <Text style={styles.onCard}>{raw}</Text>
          <Suite id={id} raw={raw} waiting={waiting} onPlan={() => void plan(id)} />
        </Carte>
      ))}
      {more && <BoutonDoux label="Voir la suite" onPress={more} />}
    </>
  );
}

type SuiteProps = { id: string; raw: string; waiting: boolean; onPlan: () => void };
/** Sous une capture : le bouton, ou ce qu'elle est devenue. */
function Suite({ id, raw, waiting, onPlan }: SuiteProps) {
  const mark = useWrites(({ marks }) => marks[cardKey(id)]);
  if (mark === 'missing') return null;
  if (!waiting) return <Avis text={PLANNED} style={styles.planned} />;
  return (
    <>
      <BoutonDoux
        label={PLAN}
        accessibilityLabel={`${PLAN} : ${raw}`}
        disabled={isWriting(mark)}
        onPress={onPlan}
      />
      {mark === 'slow' && <Avis key={mark} text={PLANNING_SLOWLY} style={styles.onCard} />}
      {mark === 'refused' && <Avis key={mark} text={NOT_PLANNED} style={styles.onCard} />}
    </>
  );
}

const styles = StyleSheet.create({
  onPage: { ...typography.body, color: pairs.page.text },
  onCard: { ...typography.body, color: pairs.card.text },
  // Aussi haut que le bouton qu'il remplace : les cartes du dessous ne bougent pas.
  planned: {
    ...typography.body,
    ...touchTarget,
    paddingVertical: spacing.sm,
    color: pairs.card.text,
  },
});
