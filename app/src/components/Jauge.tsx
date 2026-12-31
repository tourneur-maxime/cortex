import {
  borderWidth,
  gauge,
  pairs,
  radii,
  spacing,
  touchTarget,
  typography,
} from '@cortex/design-tokens';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type Props = {
  /** Affiché au-dessus de la jauge et lu par les lecteurs d'écran. */
  label: string;
  /** De 1 à 5. `null`, ou toute autre valeur : aucun niveau choisi. */
  value: number | null;
  onChange: (level: number) => void;
};

/** Boutons radio plutôt que `adjustable` : « rien de choisi » s'annonce, et chaque niveau se touche. */
export function Jauge({ label, value, onChange }: Props) {
  return (
    // Sans `accessible` : iOS fondrait les cinq niveaux en un seul élément.
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.gauge}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.levels}>
        {gauge.fillHeights.map((height, index) => {
          const level = index + 1;
          const checked = level === value;
          return (
            <Pressable
              key={level}
              accessibilityRole="radio"
              accessibilityLabel={`Niveau ${level} sur ${gauge.fillHeights.length}`}
              accessibilityState={{ checked }}
              onPress={() => onChange(level)}
              style={styles.target}
            >
              {({ pressed }) => (
                <View style={[styles.cell, checked && styles.selected, pressed && styles.pressed]}>
                  <View style={[styles.fill, { height }]} />
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gauge: { gap: spacing.sm },
  label: { ...typography.body, color: pairs.page.text },
  // Cibles côte à côte, sans écart : cinq fois 48 tiennent sur un écran de 320, marges comprises.
  levels: { flexDirection: 'row' },
  target: { ...touchTarget, alignItems: 'center', justifyContent: 'center' },
  cell: {
    ...gauge.cell,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    borderWidth,
    borderColor: pairs.control.text,
    borderRadius: radii.md,
    backgroundColor: pairs.control.background,
  },
  selected: { borderWidth: gauge.selectedBorderWidth },
  pressed: { backgroundColor: pairs.controlPressed.background },
  fill: { backgroundColor: gauge.fill },
});
