import {
  borderWidth,
  colors,
  pairs,
  spacing,
  tabBar,
  touchTarget,
  typography,
} from '@cortex/design-tokens';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

/** Onglets en texte. En très gros caractères, ils passent sur deux lignes au lieu d'être coupés. */
export function BarreOnglets({ state, descriptors, navigation, insets }: BottomTabBarProps) {
  const { bottom, left, right } = insets;
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { paddingBottom: bottom, paddingLeft: left, paddingRight: right }]}
    >
      {state.routes.map(({ key, name }, index) => {
        const selected = index === state.index;
        const open = () => {
          const { defaultPrevented } = navigation.emit({
            type: 'tabPress',
            target: key,
            canPreventDefault: true,
          });
          if (!selected && !defaultPrevented) navigation.navigate(name);
        };
        return (
          <Pressable
            key={key}
            // VoiceOver n'annonce rien pour « tab » : React Native n'y associe aucun trait iOS.
            accessibilityRole={Platform.OS === 'ios' ? 'button' : 'tab'}
            accessibilityState={{ selected }}
            onPress={open}
            style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
          >
            <View style={[styles.indicator, selected && styles.indicatorActive]} />
            <Text style={[styles.label, selected && styles.labelActive]}>
              {descriptors[key]?.options.title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderTopWidth: borderWidth,
    borderTopColor: colors.line,
    backgroundColor: pairs.control.background,
  },
  tab: { ...touchTarget, flexGrow: 1, alignItems: 'center', paddingBottom: spacing.md },
  pressed: { backgroundColor: pairs.controlPressed.background },
  indicator: { alignSelf: 'stretch', height: tabBar.indicatorHeight, marginBottom: spacing.sm },
  indicatorActive: { backgroundColor: tabBar.indicator },
  label: { ...typography.body, paddingHorizontal: spacing.sm, color: pairs.control.text },
  labelActive: { fontWeight: tabBar.activeWeight },
});
