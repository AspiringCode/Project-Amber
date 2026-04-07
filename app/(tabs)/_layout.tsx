import { createMaterialTopTabNavigator } from '@react-navigation/material-top-tabs';
import { router, withLayoutContext } from 'expo-router';
import { Home, FolderOpen, Plus, Share2, Settings } from 'lucide-react-native';
import { TouchableOpacity, View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../src/styles/ThemeProvider';

const { Navigator } = createMaterialTopTabNavigator();
const MaterialTopTabs = withLayoutContext(Navigator, undefined, true);

export default function TabLayout() {
    const { colors } = useAppTheme();
    const insets = useSafeAreaInsets();

    return (
        <View style={styles.root}>
            <MaterialTopTabs
                initialRouteName="index"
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
                        height: 60 + insets.bottom,
                        elevation: 0,
                        shadowOpacity: 0,
                    },
                    tabBarItemStyle: {
                        height: 60,
                        flex: 1,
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
                    name="export"
                    options={{ tabBarIcon: ({ color }: { color: string }) => <Share2 size={24} color={color} /> }}
                />
                <MaterialTopTabs.Screen
                    name="settings"
                    options={{ tabBarIcon: ({ color }: { color: string }) => <Settings size={24} color={color} /> }}
                />
            </MaterialTopTabs>

            <View pointerEvents="box-none" style={styles.fabOverlay}>
                <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => router.push('/session/capture' as any)}
                    style={[styles.fab, {
                        backgroundColor: colors.primary,
                        bottom: insets.bottom - 2,
                    }]}
                >
                    <Plus size={28} color="#FFFFFF" />
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        width: '100%',
    },
    fabOverlay: {
        ...StyleSheet.absoluteFillObject,
        pointerEvents: 'box-none',
    },
    fab: {
        position: 'absolute',
        left: '50%',
        width: 58,
        height: 58,
        borderRadius: 29,
        marginLeft: -29,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#F59E0B',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.45,
        shadowRadius: 8,
        elevation: 10,
    },
});
