import { pairs, typography } from '@cortex/design-tokens';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';

import { BoutonDoux } from '../components/BoutonDoux';
import { Carte } from '../components/Carte';
import { ChampTexte } from '../components/ChampTexte';
import { Page } from '../components/Page';
import { isBlank, type Notice, useDraft } from '../lib/capture';
import { useReading } from '../lib/useReading';
import { useCaptures } from '../stores/useCaptures';

const INTRO = 'Tout ce qui te passe par la tête peut se poser ici.';
const FIELD = 'Ce que tu as en tête';
const HINT = 'Une idée par ligne';
const SAVE = 'Je pose ça ici';
const NOTICE: Record<Notice, string> = {
  saved: 'C’est capturé ✓',
  slow: 'L’enregistrement prend son temps. Voici ton texte en attendant.',
  refused: 'Ton texte n’a pas pu s’enregistrer. Il est revenu dans le champ.',
};
const READING = {
  waiting: 'Ta liste arrive.',
  slow: 'Ta liste prend son temps. Tu peux revenir plus tard, elle s’affichera dès que possible.',
  refused: 'Ta liste n’a pas pu s’afficher. Rien n’a été effacé.',
};
const EMPTY = 'Rien de posé ici pour l’instant.';

/** Combien de captures s'affichent d'un coup : rien ne les retire encore, la liste ne fait que grandir. */
export const BATCH = 50;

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
  const { text, sent, notice, write, save } = useDraft();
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
function Avis({ text }: { text: string }) {
  useEffect(() => AccessibilityInfo.announceForAccessibility(text), [text]);
  return <Text style={styles.onPage}>{text}</Text>;
}

function Captures() {
  const { reading, read } = useReading({
    store: useCaptures,
    failure: 'Captures non lues',
    onLeave: useDraft.getState().leave,
  });
  const captures = useCaptures((state) => state.captures);
  const [limit, setLimit] = useState(BATCH);

  if (reading !== 'done')
    return (
      <>
        <Text style={styles.onPage}>{READING[reading]}</Text>
        {reading === 'refused' && <BoutonDoux label="Réessayer" onPress={() => void read()} />}
      </>
    );
  if (captures.length === 0) return <Text style={styles.onPage}>{EMPTY}</Text>;
  return (
    <>
      {captures.slice(0, limit).map(({ id, raw }) => (
        <Carte key={id}>
          <Text style={styles.onCard}>{raw}</Text>
        </Carte>
      ))}
      {captures.length > limit && (
        <BoutonDoux label="Voir la suite" onPress={() => setLimit(limit + BATCH)} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  onPage: { ...typography.body, color: pairs.page.text },
  onCard: { ...typography.body, color: pairs.card.text },
});
