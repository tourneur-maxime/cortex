import {
  borderWidth,
  checkboxSize,
  pairs,
  radii,
  spacing,
  touchTarget,
  typography,
} from '@cortex/design-tokens';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type Props = {
  /** Affiché à côté de la case et lu par les lecteurs d'écran. */
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

/** Toute la rangée se touche, pas seulement le carré. */
export function Case({ label, checked, onChange }: Props) {
  const box = checked ? pairs.filled : pairs.control;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={styles.row}
    >
      <View style={[styles.box, { backgroundColor: box.background }]}>
        {checked && (
          <Text allowFontScaling={false} style={[styles.mark, { color: box.text }]}>
            ✓
          </Text>
        )}
      </View>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { ...touchTarget, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    width: checkboxSize,
    height: checkboxSize,
    borderWidth,
    borderColor: pairs.control.text,
    borderRadius: radii.sm,
  },
  mark: { ...typography.small, lineHeight: checkboxSize - 2 * borderWidth },
  label: { ...typography.body, flexShrink: 1, color: pairs.control.text },
});
