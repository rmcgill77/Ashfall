import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '../theme';

export function Placeholder({ title, lines }: { title: string; lines: string[] }) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.note}>Coming in Phase 1. The fight above keeps running while you look around.</Text>
      {lines.map((l) => (
        <Text key={l} style={styles.line}>
          · {l}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 16, backgroundColor: colors.bg },
  title: { color: colors.text, fontFamily: fonts.mono, fontSize: 18, fontWeight: '700', letterSpacing: 2, marginBottom: 8 },
  note: { color: colors.muted, marginBottom: 12, lineHeight: 20 },
  line: { color: colors.muted, fontFamily: fonts.mono, fontSize: 13, marginBottom: 6 },
});
