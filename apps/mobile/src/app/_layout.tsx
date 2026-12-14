import React, { useEffect } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Tabs } from 'expo-router/js-tabs';
import StripHost from '../components/StripHost';
import { StripHud, StripTouch } from '../components/StripHud';
import { runner } from '../game/runner';
import { colors, fonts } from '../theme';

const TAB_ICONS: Record<string, string> = {
  index: '⚔',
  survivors: '☻',
  expeditions: '⌖',
  outpost: '⌂',
  codex: '☰',
};

/**
 * Three fixed bands: the battle strip on top, the active tab in the middle,
 * and the tab bar at the bottom. The strip lives outside the navigator,
 * so it never unmounts and the fight keeps running while you navigate.
 */
export default function RootLayout() {
  const { width } = useWindowDimensions();
  useEffect(() => runner.start(), []);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <SafeAreaView edges={['top']} style={styles.root}>
        <View style={[styles.column, { maxWidth: 520 }]}>
          <StripTouch>
            <StripHost width={Math.min(width, 520)} />
          </StripTouch>
          <StripHud />
          <View style={styles.screens}>
            <Tabs
              screenOptions={({ route }) => ({
                headerShown: false,
                sceneStyle: { backgroundColor: colors.bg },
                tabBarStyle: { backgroundColor: colors.panelDark, borderTopColor: colors.rust, borderTopWidth: 2 },
                tabBarActiveTintColor: colors.accent,
                tabBarInactiveTintColor: colors.muted,
                tabBarLabelStyle: { fontFamily: fonts.mono, fontSize: 10 },
                tabBarIcon: ({ color }) => (
                  <Text style={{ color, fontSize: 18 }}>{TAB_ICONS[route.name] ?? '•'}</Text>
                ),
              })}
            >
              <Tabs.Screen name="index" options={{ title: 'Squad' }} />
              <Tabs.Screen name="survivors" options={{ title: 'Survivors' }} />
              <Tabs.Screen name="expeditions" options={{ title: 'Expeditions' }} />
              <Tabs.Screen name="outpost" options={{ title: 'Outpost' }} />
              <Tabs.Screen name="codex" options={{ title: 'Codex' }} />
            </Tabs>
          </View>
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.panelDark, alignItems: 'center' },
  column: { flex: 1, width: '100%' },
  screens: { flex: 1 },
});
