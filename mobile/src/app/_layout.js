import { useEffect } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Syne_800ExtraBold } from '@expo-google-fonts/syne/800ExtraBold';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { start, useStore } from '../core/store';
import { Alarm, Toast } from '../ui/kit';
import { useScreenOn } from '../ui/awake';
import { C } from '../ui/theme';

SplashScreen.preventAutoHideAsync();

export default function Layout() {
  const [fonts, fontError] = useFonts({ Syne_800ExtraBold, DMSans_400Regular, DMSans_500Medium, DMSans_700Bold });
  const { ready, me } = useStore();
  useScreenOn();
  const shown = ready && (fonts || fontError);
  useEffect(() => { start(); }, []);
  useEffect(() => { if (shown) SplashScreen.hideAsync(); }, [shown]);
  if (!shown) return <View style={{ flex: 1, backgroundColor: C.black }} />;
  const sheet = { presentation: 'modal', contentStyle: { backgroundColor: C.carbon } };
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.black } }}>
        {/* First, so that signing in or out always lands here; it sends each role to its own start screen. */}
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Protected guard={!me}><Stack.Screen name="sign-in" options={{ animation: 'fade' }} /></Stack.Protected>
        <Stack.Protected guard={!!me}>
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen name="order/[id]" />
          <Stack.Screen name="table/[id]" options={sheet} />
          <Stack.Screen name="bill/[id]" options={sheet} />
          <Stack.Screen name="item/[id]" options={sheet} />
          <Stack.Screen name="booking" options={sheet} />
          <Stack.Screen name="alerts" options={sheet} />
          <Stack.Screen name="me" options={sheet} />
        </Stack.Protected>
        <Stack.Protected guard={!!me && me.role === 'admin'}>
          <Stack.Screen name="menu" />
          <Stack.Screen name="dish/[id]" options={sheet} />
          <Stack.Screen name="staff" />
          <Stack.Screen name="person" options={sheet} />
          <Stack.Screen name="past" />
          <Stack.Screen name="message" options={sheet} />
        </Stack.Protected>
      </Stack>
      <Toast />
      <Alarm />
    </SafeAreaProvider>
  );
}
