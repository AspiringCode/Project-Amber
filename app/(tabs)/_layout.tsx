import { createMaterialTopTabNavigator } from '@react-navigation/material-top-tabs';
import { withLayoutContext } from 'expo-router';
import { router } from 'expo-router';
import { Home, FolderOpen, Plus, List, Share2, Settings } from 'lucide-react-native';
import { TouchableOpacity, View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../src/styles/ThemeProvider';

const { Navigator } = createMaterialTopTabNavigator();
const MaterialTopTabs = withLayoutContext(Navigator);

export default function TabLayout() {
    const { colors } = useAppTheme();
    const insets = useSafeAreaInsets();

    return (
        <MaterialTopTabs
            tabBarPosition="bottom"
            screenOptions={{
                tabBarActiveTintColor: colors.primary,
                tabBarInactiveTintColor: colors.textTertiary,
                tabBarShowIcon: true,
                tabBarShowLabel: false,
                tabBarIndicatorStyle: { height: 0 },
                tabBarStyle: {
                    backgroundColor: colors.card,
                    borderTopWidth: 1,
                    borderTopColor: colors.border,
                    paddingBottom: insets.bottom,
                    height: 56 + insets.bottom,
                    elevation: 0,
                    shadowOpacity: 0,
                    overflow: 'visible',
                },
                tabBarItemStyle: {
                    height: 56,
                    paddingVertical: 0,
                    justifyContent: 'center',
                },
            }}
        >
            <MaterialTopTabs.Screen
                name="index"
                options={{ tabBarIcon: ({ color }: { color: string }) => <Home size={24} color={color} /> }}
            />
            <MaterialTopTabs.Screen
                name="projects"
                options={{ tabBarIcon: ({ color }: { color: string }) => <FolderOpen size={24} color={color} /> }}
            />
            <MaterialTopTabs.Screen
                name="new-session"
                options={{
                    tabBarButton: () => (
                        <View style={styles.fabSlot}>
                            <TouchableOpacity
                                activeOpacity={0.85}
                                onPress={() => router.push('/(tabs)/projects')}
                                style={[styles.fab, { backgroundColor: colors.primary }]}
                            >
                                <Plus size={26} color="#FFFFFF" />
                            </TouchableOpacity>
                        </View>
                    ),
                }}
            />
            <MaterialTopTabs.Screen
                name="sessions"
                options={{ tabBarIcon: ({ color }: { color: string }) => <List size={24} color={color} /> }}
            />
            <MaterialTopTabs.Screen
                name="export"
                options={{ tabBarIcon: ({ color }: { color: string }) => <Share2 size={24} color={color} /> }}
            />
            <MaterialTopTabs.Screen
                name="settings"
                options={{ tabBarIcon: ({ color }: { color: string }) => <Settings size={24} color={color} /> }}
            />
        </MaterialTopTabs>
    );
}

const styles = StyleSheet.create({
    fabSlot: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'visible',
    },
    fab: {
        width: 52,
        height: 52,
        borderRadius: 26,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 20,
        shadowColor: '#F59E0B',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.45,
        shadowRadius: 8,
        elevation: 10,
    },
});
