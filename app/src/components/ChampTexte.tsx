import {
  borderWidth,
  colors,
  pairs,
  radii,
  spacing,
  textField,
  touchTarget,
  typography,
} from '@cortex/design-tokens';
import { StyleSheet, Text, TextInput, View } from 'react-native';

type Props = {
  /** Affiché au-dessus du champ et lu par les lecteurs d'écran : il reste quand l'indication part. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Affichée tant que le champ est vide. */
  placeholder?: string;
  disabled?: boolean;
  /** Un nombre entier : clavier à chiffres, une seule ligne. Rien n'est filtré, un collage passe tel quel. */
  numeric?: boolean;
};

/** Plusieurs lignes : « Entrée » va à la ligne. Correction et suggestions : celles du téléphone. */
export function ChampTexte({
  label,
  value,
  onChange,
  placeholder,
  disabled = false,
  numeric = false,
}: Props) {
  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        multiline={!numeric}
        keyboardType={numeric ? 'number-pad' : undefined}
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        editable={!disabled}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={pairs.placeholder.text}
        style={[styles.field, disabled && styles.disabled]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  label: { ...typography.body, color: pairs.page.text },
  field: {
    ...touchTarget,
    ...typography.body,
    ...textField,
    padding: spacing.md,
    borderWidth,
    borderColor: colors.line,
    borderRadius: radii.md,
    textAlignVertical: 'top',
    color: pairs.control.text,
    backgroundColor: pairs.control.background,
  },
  disabled: {
    borderColor: pairs.disabled.text,
    color: pairs.disabled.text,
    backgroundColor: pairs.disabled.background,
  },
});
