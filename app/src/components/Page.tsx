import { pairs, spacing, typography } from '@cortex/design-tokens';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = {
  title: string;
  text: string;
  /** Sans barre d'onglets dessous : la page évite alors elle-même la barre système du bas. */
  fullScreen?: boolean;
  children?: ReactNode;
};

/**
 * Le cadre d'un écran : titre, phrase, contenu qui défile, hors de l'encoche et du clavier. Sur iOS, la
 * liste s'écarte du clavier d'elle-même ; sur Android, le cadre se réduit d'autant.
 */
export function Page({ title, text, fullScreen = false, children }: Props) {
  const { top, bottom, left, right } = useSafeAreaInsets();
  const safe = {
    paddingTop: top,
    paddingBottom: fullScreen ? bottom : 0,
    paddingLeft: left,
    paddingRight: right,
  };
  return (
    <View style={[styles.page, safe]}>
      <KeyboardAvoidingView
        behavior="padding"
        enabled={Platform.OS === 'android'}
        style={styles.frame}
      >
        {/* `handled` : clavier ouvert, un bouton répond au premier appui ; ailleurs, l'appui le ferme. */}
        <ScrollView
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          <Text style={styles.text}>{text}</Text>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: pairs.page.background },
  frame: { flex: 1 },
  content: { gap: spacing.lg, padding: spacing.xl },
  title: { ...typography.title, color: pairs.page.text },
  text: { ...typography.body, color: pairs.page.text },
});
