import { borderWidth, pairs, radii, spacing, touchTarget, typography } from '@cortex/design-tokens';
import { Pressable, StyleSheet, Text } from 'react-native';

type Props = {
  label: string;
  onPress: () => void;
  /** `primary` pour l'action du moment, `secondary` (tirets) pour la porte de sortie. */
  variant?: 'default' | 'primary' | 'secondary';
  disabled?: boolean;
};

export function BoutonDoux({ label, onPress, variant = 'default', disabled = false }: Props) {
  const [rest, active] =
    variant === 'primary'
      ? [pairs.filled, pairs.filledPressed]
      : [pairs.control, pairs.controlPressed];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          borderStyle: variant === 'secondary' ? 'dashed' : 'solid',
          backgroundColor: (pressed ? active : rest).background,
        },
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.label, { color: (disabled ? pairs.disabled : rest).text }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    ...touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderWidth,
    borderColor: pairs.control.text,
    borderRadius: radii.lg,
  },
  disabled: { backgroundColor: pairs.disabled.background, borderColor: pairs.disabled.text },
  label: { ...typography.body, textAlign: 'center' },
});
