import React, { useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useGame } from '../game/store';
import { runner } from '../game/runner';
import { colors, fonts } from '../theme';

const PHASE_LABEL = {
  advance: 'Moving',
  fight: 'Fighting',
  victory: 'Cleared',
  wipe: 'Squad down',
} as const;

/** Thin status line under the strip; double-tap the strip area to toggle 1x / 2x. */
export function StripTouch({ children }: { children: React.ReactNode }) {
  const lastTap = useRef(0);
  return (
    <Pressable
      accessibilityLabel="Battle strip. Double-tap to change speed."
      onPress={() => {
        const now = Date.now();
        if (now - lastTap.current < 300) {
          runner.toggleSpeed();
          lastTap.current = 0;
        } else lastTap.current = now;
      }}
    >
      {children}
    </Pressable>
  );
}

export function StripHud() {
  const wave = useGame((s) => s.wave);
  const phase = useGame((s) => s.phase);
  const scrap = useGame((s) => s.scrap);
  const speed = useGame((s) => s.speed);
  return (
    <View style={styles.hud}>
      <Text style={styles.label}>
        RUINS · WAVE <Text style={styles.value}>{wave}</Text>
      </Text>
      <Text style={[styles.label, phase === 'wipe' && { color: colors.bad }]}>{PHASE_LABEL[phase]}</Text>
      <Text style={styles.label}>
        SCRAP <Text style={styles.value}>{scrap}</Text>
      </Text>
      <Pressable onPress={() => runner.toggleSpeed()} hitSlop={8}>
        <Text style={[styles.speed, speed === 2 && styles.speedOn]}>{speed}x</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  hud: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: colors.panelDark,
    borderBottomWidth: 2,
    borderBottomColor: colors.rust,
  },
  label: { color: colors.muted, fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1 },
  value: { color: colors.text, fontWeight: '700' },
  speed: {
    color: colors.muted,
    fontFamily: fonts.mono,
    fontSize: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: colors.muted,
  },
  speedOn: { color: colors.accent, borderColor: colors.accent },
});
