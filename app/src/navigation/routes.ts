import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps, NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

/** Les onglets, sans paramètre. */
export type TabParams = { Aujourdhui: undefined; Inbox: undefined; Reglages: undefined };

/** La pile racine : le détail couvre les onglets, sa sortie retrouve celui qui était ouvert. */
export type StackParams = {
  Onglets: NavigatorScreenParams<TabParams> | undefined;
  TaskDetail: { taskId: string };
};

export type TabProps<Name extends keyof TabParams> = CompositeScreenProps<
  BottomTabScreenProps<TabParams, Name>,
  NativeStackScreenProps<StackParams>
>;
export type StackProps<Name extends keyof StackParams> = NativeStackScreenProps<StackParams, Name>;
