import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { initializeMockData } from '../src/store/storage';
import { ThemeProvider, useAppTheme } from '../src/styles/ThemeProvider';

export default function RootLayout() {
  return (
    <ThemeProvider>
      <RootNavigator />
    </ThemeProvider>
  );
}

function RootNavigator() {
  const { colors } = useAppTheme();

  useEffect(() => {
    initializeMockData();
    void (async () => {
      try {
        const { resumePendingTranscriptions } = await import('../src/api/pendingTranscriptions');
        await resumePendingTranscriptions();
      } catch {
        // Best-effort background recovery.
      }
    })();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Stack
        screenOptions={{
          headerShown: false,
          gestureEnabled: true,
          gestureDirection: 'horizontal',
          fullScreenGestureEnabled: true,
          contentStyle: {
            backgroundColor: colors.background,
          },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="export/[projectId]" options={{ headerShown: false }} />
        <Stack.Screen name="export/sessions" options={{ headerShown: false }} />
        <Stack.Screen name="export/formats" options={{ headerShown: false }} />
        <Stack.Screen name="export/preview" options={{ headerShown: false }} />
        <Stack.Screen name="export/coming-soon" options={{ headerShown: false }} />
        <Stack.Screen name="privacy" options={{ headerShown: false, presentation: 'modal' }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
