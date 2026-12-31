import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps, NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

/** Le premier est celui du démarrage. Un nom retiré d'ici écarte la position qui le citait. */
export const tabNames = ['Aujourdhui', 'Inbox', 'Reglages'] as const;
export type TabName = (typeof tabNames)[number];

/** Les onglets, sans paramètre. */
export type TabParams = Record<TabName, undefined>;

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
