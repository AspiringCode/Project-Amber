import { createMaterialTopTabNavigator } from '@react-navigation/material-top-tabs';
import { withLayoutContext } from 'expo-router';
import { FolderHeart, Activity, Settings } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { View } from 'react-native';

import { useAppTheme } from '../../src/styles/ThemeProvider';

const { Navigator } = createMaterialTopTabNavigator();
const MaterialTopTabs = withLayoutContext(Navigator);

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <MaterialTopTabs
        tabBarPosition="bottom"
        screenOptions={{
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textTertiary,
          tabBarShowIcon: true,
          tabBarShowLabel: true,
          tabBarIndicatorStyle: { top: 0, backgroundColor: colors.primary, height: 2 },
          tabBarStyle: {
            backgroundColor: colors.card,
            elevation: 0,
            shadowOpacity: 0,
            paddingBottom: insets.bottom,
          },
          tabBarItemStyle: {
            flexDirection: 'column',
            paddingVertical: 8,
            paddingHorizontal: 12,
          },
          tabBarLabelStyle: {
            textTransform: 'none',
            fontSize: 10,
            marginTop: 4,
          },
        }}>
        <MaterialTopTabs.Screen
          name="index"
          options={{
            title: 'Projects',
            tabBarIcon: ({ color }: { color: string }) => <FolderHeart size={22} color={color} />,
          }}
        />
        <MaterialTopTabs.Screen
          name="activity"
          options={{
            title: 'Activity',
            tabBarIcon: ({ color }: { color: string }) => <Activity size={22} color={color} />,
          }}
        />
        <MaterialTopTabs.Screen
          name="settings"
          options={{
            title: 'Settings',
            tabBarIcon: ({ color }: { color: string }) => <Settings size={22} color={color} />,
          }}
        />
      </MaterialTopTabs>
    </View>
  );
}
