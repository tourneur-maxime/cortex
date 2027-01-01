import { pairs, spacing, typography } from '@cortex/design-tokens';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Anneau } from '../components/Anneau';
import { BoutonDoux } from '../components/BoutonDoux';
import { Carte } from '../components/Carte';
import { Case } from '../components/Case';
import { ChampTexte } from '../components/ChampTexte';
import { Jauge } from '../components/Jauge';
import { Pilule } from '../components/Pilule';

/** Vitrine des composants de base, affichée en développement seulement. */
export function Demo() {
  const [checked, setChecked] = useState(false);
  const [selected, setSelected] = useState(false);
  const [note, setNote] = useState('');
  const [energy, setEnergy] = useState<number | null>(null);

  return (
    <View style={styles.demo}>
      <Text accessibilityRole="header" style={styles.title}>
        Carte
      </Text>
      <Carte>
        <Text style={styles.text}>Une carte simple, en tirets.</Text>
      </Carte>
      <Carte variant="solid">
        <Text style={styles.text}>La chose du moment, mise en avant.</Text>
      </Carte>
      <Carte variant="dotted">
        <Text style={styles.text}>Le reste attend sagement.</Text>
      </Carte>

      <Text accessibilityRole="header" style={styles.title}>
        Pilule
      </Text>
      <View style={styles.row}>
        <Pilule label="5 min" />
        <Pilule label="Maintenant" filled />
        <Pilule
          label="Pilule à toucher"
          selected={selected}
          onPress={() => setSelected(!selected)}
        />
      </View>

      <Text accessibilityRole="header" style={styles.title}>
        Case
      </Text>
      <Case label="Ouvrir le carnet" checked={checked} onChange={setChecked} />
      <Case label="Remplir la gourde" checked={!checked} onChange={(next) => setChecked(!next)} />

      <Text accessibilityRole="header" style={styles.title}>
        ChampTexte
      </Text>
      <ChampTexte
        label="Un champ à remplir"
        placeholder="Ce que tu veux"
        value={note}
        onChange={setNote}
      />
      <ChampTexte label="Un champ au repos" value="Rien à faire" disabled onChange={() => {}} />

      <Text accessibilityRole="header" style={styles.title}>
        Jauge
      </Text>
      <Jauge label="Ton énergie, là, maintenant" value={energy} onChange={setEnergy} />

      <Text accessibilityRole="header" style={styles.title}>
        Anneau
      </Text>
      <Anneau
        progress={0.4}
        label="Minuteur d’exemple, 12 minutes restantes"
        title="12:00"
        caption="restantes"
      />

      <Text accessibilityRole="header" style={styles.title}>
        BoutonDoux
      </Text>
      <BoutonDoux label="Je fais juste l’étape 2" variant="primary" onPress={() => {}} />
      <BoutonDoux label="Encore 15 min" onPress={() => {}} />
      <BoutonDoux label="Laisse-moi, c’est voulu" variant="secondary" onPress={() => {}} />
      <BoutonDoux label="Au repos pour l’instant" disabled onPress={() => {}} />
    </View>
  );
}

const styles = StyleSheet.create({
  demo: { alignSelf: 'stretch', gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.title, marginTop: spacing.lg, color: pairs.page.text },
  text: { ...typography.body, color: pairs.card.text },
});
