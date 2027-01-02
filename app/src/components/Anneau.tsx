import { pairs, ring, typography } from '@cortex/design-tokens';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

type Props = {
  /** Part remplie, de 0 à 1. Hors bornes : ramenée à la plus proche ; `NaN` : anneau vide. */
  progress: number;
  /** Lu à la place du texte central : il dit donc aussi ce que ce texte montre. */
  label: string;
  /** Court : une seule ligne, dans l'anneau. */
  title: string;
  caption?: string;
  /** Près de la fin : l'arc prend la teinte `ring.arcEnd`. */
  ending?: boolean;
};

/** Au-delà, l'écart est invisible et les deux bouts de l'arc se confondraient : cercle entier. */
const FULL = 0.9999;

/** Arc qui part du haut et tourne dans le sens des aiguilles d'une montre. */
function arcPath(fraction: number, center: number, radius: number): string {
  const angle = fraction * 2 * Math.PI;
  const x = center + radius * Math.sin(angle);
  const y = center - radius * Math.cos(angle);
  return `M ${center} ${center - radius} A ${radius} ${radius} 0 ${fraction > 0.5 ? 1 : 0} 1 ${x} ${y}`;
}

/** Entier annoncé : 0 pour un anneau vide seulement, 100 pour un anneau plein seulement. */
function percent(fraction: number): number {
  if (fraction <= 0 || fraction >= 1) return fraction * 100;
  return Math.min(99, Math.max(1, Math.round(fraction * 100)));
}

/** Anneau de progression. Il ne sait rien du temps : ce qui avance est dans `useRing` (`lib/useTimer.ts`). */
export function Anneau({ progress, label, title, caption, ending = false }: Props) {
  const fraction = Number.isNaN(progress) ? 0 : Math.min(1, Math.max(0, progress));
  const { size, radius, strokeWidth } = ring;
  const center = size / 2;
  const arc = ending ? ring.arcEnd : ring.arc;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      // Entier : React Native n'en lit pas d'autre côté natif.
      accessibilityValue={{ min: 0, max: 100, now: percent(fraction) }}
      style={styles.ring}
    >
      <Svg width={size} height={size} style={styles.drawing}>
        <Circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={fraction > FULL ? arc : ring.track}
          strokeWidth={strokeWidth}
        />
        {/* À 0, pas d'arc du tout : ses bouts ronds laisseraient un point. */}
        {fraction > 0 && fraction <= FULL && (
          <Path
            d={arcPath(fraction, center, radius)}
            fill="none"
            stroke={arc}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        )}
      </Svg>
      <Text numberOfLines={1} maxFontSizeMultiplier={ring.maxFontScale} style={styles.title}>
        {title}
      </Text>
      {caption !== undefined && (
        <Text numberOfLines={1} maxFontSizeMultiplier={ring.maxFontScale} style={styles.caption}>
          {caption}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    width: ring.size,
    height: ring.size,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawing: { position: 'absolute' },
  title: { ...typography.title, maxWidth: ring.centerWidth, color: pairs.page.text },
  caption: { ...typography.small, maxWidth: ring.centerWidth, color: pairs.page.text },
});
