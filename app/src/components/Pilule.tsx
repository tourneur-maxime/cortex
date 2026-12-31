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

  if (!onPress) return pill(rest);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.target}>
      {({ pressed }) => pill(pressed ? active : rest)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: {
    ...touchTarget,
    alignSelf: 'flex-start',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderWidth,
    borderColor: pairs.control.text,
    borderRadius: radii.full,
  },
});
