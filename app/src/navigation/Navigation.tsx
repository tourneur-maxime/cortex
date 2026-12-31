import { colors, pairs } from '@cortex/design-tokens';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { ComponentProps } from 'react';

import { Aujourdhui } from '../screens/Aujourdhui';
import { Inbox } from '../screens/Inbox';
import { Reglages } from '../screens/Reglages';
import { TaskDetail } from '../screens/TaskDetail';
import { BarreOnglets } from './BarreOnglets';
import type { StackParams, TabParams } from './routes';

const Tabs = createBottomTabNavigator<TabParams>();
const Stack = createNativeStackNavigator<StackParams>();

const theme = {
  ...DefaultTheme,
  colors: {
    primary: colors.ink,
    background: pairs.page.background,
    card: pairs.control.background,
    text: pairs.page.text,
    border: colors.line,
    notification: colors.ink,
  },
};

/** Retour matériel d'Android : un autre onglet ramène au premier, le premier quitte l'app. */
function Onglets() {
  return (
    <Tabs.Navigator
      backBehavior="firstRoute"
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <BarreOnglets {...props} />}
    >
      <Tabs.Screen name="Aujourdhui" component={Aujourdhui} options={{ title: 'Aujourd’hui' }} />
      <Tabs.Screen name="Inbox" component={Inbox} options={{ title: 'Inbox' }} />
      <Tabs.Screen name="Reglages" component={Reglages} options={{ title: 'Réglages' }} />
    </Tabs.Navigator>
  );
}

type Props = Pick<
  ComponentProps<typeof NavigationContainer<StackParams>>,
  'ref' | 'initialState' | 'onStateChange'
>;

/** Sans `linking` : aucun lien ouvert hors de l'app ne mène à un écran. */
export function Navigation(props: Props) {
  return (
    <NavigationContainer<StackParams> {...props} theme={theme}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Onglets" component={Onglets} />
        <Stack.Screen name="TaskDetail" component={TaskDetail} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
