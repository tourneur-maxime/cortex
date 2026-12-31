import { borderWidth, pairs, radii, spacing, touchTarget, typography } from '@cortex/design-tokens';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type Props = {
  label: string;
  filled?: boolean;
  /** Avec `onPress`, la pilule devient un bouton. */
  onPress?: () => void;
};

export function Pilule({ label, filled = false, onPress }: Props) {
  const [rest, active] = filled
    ? [pairs.filled, pairs.filledPressed]
    : [pairs.control, pairs.controlPressed];
  const pill = ({ background, text }: { background: string; text: string }) => (
    <View style={[styles.pill, { backgroundColor: background }]}>
      <Text style={[typography.small, { color: text }]}>{label}</Text>
    </View>
  );

  return (
    <View style={styles.row}>
      {onPress ? (
        <Pressable accessibilityRole="button" onPress={onPress} style={styles.target}>
          {({ pressed }) => pill(pressed ? active : rest)}
        </Pressable>
      ) : (
        pill(rest)
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Garde la largeur du texte dans une colonne, sans imposer l'alignement vertical dans une rangée.
  row: { flexDirection: 'row' },
  target: { ...touchTarget, flexShrink: 1, alignItems: 'center', justifyContent: 'center' },
  pill: {
    flexShrink: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderWidth,
    borderColor: pairs.control.text,
    borderRadius: radii.full,
  },
});
