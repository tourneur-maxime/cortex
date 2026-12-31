import { borderWidth, colors, pairs, radii, spacing } from '@cortex/design-tokens';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

type Props = {
  /** `solid` met en avant, `dotted` est secondaire. */
  variant?: 'dashed' | 'solid' | 'dotted';
  children: ReactNode;
};

export function Carte({ variant = 'dashed', children }: Props) {
  const { background } = variant === 'solid' ? pairs.cardSolid : pairs.card;
  return (
    <View style={[styles.card, { borderStyle: variant, backgroundColor: background }]}>
      {children}
    </View>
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
