import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { initializeMockData } from '../src/store/storage';
import { colors } from '../src/styles/theme';

export default function RootLayout() {
  useEffect(() => {
    initializeMockData();
  }, []);

  return (
    <Stack
      screenOptions={{
        headerStyle: {
          backgroundColor: colors.background,
        },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: {
          fontWeight: '600',
        },
        contentStyle: {
          backgroundColor: colors.background,
        },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Amber', headerShown: false }} />
    </Stack>
  );
}
