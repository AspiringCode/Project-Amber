import { createMaterialTopTabNavigator } from '@react-navigation/material-top-tabs';
import { withLayoutContext, router } from 'expo-router';
import { Home, Settings, Database, FolderHeart } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Plus } from 'lucide-react-native';
import { colors } from '../../src/styles/theme';

const { Navigator } = createMaterialTopTabNavigator();
const MaterialTopTabs = withLayoutContext(Navigator);

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  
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
          paddingHorizontal: 12, // increase horizontal padding so they squeeze closer together away from center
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
          title: 'Home',
          tabBarIcon: ({ color }: { color: string }) => <Home size={22} color={color} />,
        }}
      />
      <MaterialTopTabs.Screen
        name="projects"
        options={{
          title: 'Projects',
          tabBarIcon: ({ color }: { color: string }) => <FolderHeart size={22} color={color} />,
        }}
      />
      <MaterialTopTabs.Screen
        name="raw"
        options={{
          title: 'Raw Data',
          tabBarIcon: ({ color }: { color: string }) => <Database size={22} color={color} />,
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

      {/* Floating Action Button */}
      <View pointerEvents="box-none" style={[styles.fabContainer, { bottom: insets.bottom + 8 }]}>
        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.fab}
          onPress={() => router.push('/projects?selectMode=true')}
        >
          <Plus size={24} color={colors.primaryText} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fabContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
  fab: {
    backgroundColor: colors.primary,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
    borderWidth: 4,
    borderColor: colors.background, // Adds a cutout effect against the tab bar
  }
});
