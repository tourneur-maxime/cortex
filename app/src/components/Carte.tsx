import { borderWidth, colors, pairs, radii, spacing, touchTarget } from '@cortex/design-tokens';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

type Props = {
  /** `solid` met en avant, `dotted` est secondaire. */
  variant?: 'dashed' | 'solid' | 'dotted';
  /** Avec `onPress`, toute la carte devient un bouton. Elle ne contient alors aucun autre contrôle. */
  onPress?: () => void;
  /** Pour un repli : ouvert ou fermé, annoncé par les lecteurs d'écran. */
  expanded?: boolean;
  children: ReactNode;
};

export function Carte({ variant = 'dashed', onPress, expanded, children }: Props) {
  const rest = variant === 'solid' ? pairs.cardSolid : pairs.card;
  const look = ({ background }: { background: string }) => [
    styles.card,
    { borderStyle: variant, backgroundColor: background },
  ];
  if (!onPress) return <View style={look(rest)}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      onPress={onPress}
      style={({ pressed }) => [look(pressed ? pairs.controlPressed : rest), touchTarget]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    padding: spacing.md,
    borderWidth,
    borderColor: colors.line,
    borderRadius: radii.md,
  },
});
