import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useGame, type SquadMember } from '../game/store';
import { colors, fonts } from '../theme';

/** Squad tab: the live squad list, proving the strip and menus share one game state. */
export default function SquadScreen() {
  const squad = useGame((s) => s.squad);
  const level = useGame((s) => s.level);
  const kills = useGame((s) => s.kills);
  const log = useGame((s) => s.log);

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={{ padding: 12, paddingBottom: 24 }}>
      <View style={styles.headerRow}>
        <Text style={styles.h1}>ACTIVE SQUAD</Text>
        <Text style={styles.meta}>
          LV {level} · {kills} KILLS
        </Text>
      </View>
      {squad.map((m) => (
        <MemberCard key={m.uid} m={m} />
      ))}

      <Text style={[styles.h1, { marginTop: 16 }]}>FIELD LOG</Text>
      <View style={styles.log}>
        {log.length === 0 && <Text style={styles.logLine}>Waiting for contact…</Text>}
        {log.map((l) => (
          <Text
            key={l.id}
            style={[styles.logLine, l.tone === 'good' && { color: colors.good }, l.tone === 'bad' && { color: colors.bad }]}
          >
            {l.text}
          </Text>
        ))}
      </View>
      <Text style={styles.hint}>Double-tap the strip (or tap 1x) to switch between 1x and 2x speed.</Text>
    </ScrollView>
  );
}

function MemberCard({ m }: { m: SquadMember }) {
  const pct = m.maxHp > 0 ? m.hp / m.maxHp : 0;
  const shieldPct = m.maxHp > 0 ? Math.min(1, m.shield / m.maxHp) : 0;
  const barColor = pct > 0.5 ? colors.good : pct > 0.25 ? colors.accent : colors.bad;
  return (
    <View style={[styles.card, !m.alive && styles.cardDown]}>
      <View style={styles.cardTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{m.name}</Text>
          <Text style={styles.cls}>
            {m.className} · {m.role}
          </Text>
        </View>
        <Text style={[styles.state, { color: m.alive ? colors.good : colors.bad }]}>{m.alive ? 'ACTIVE' : 'DOWN'}</Text>
      </View>
      <View style={styles.barBg}>
        <View style={[styles.barFill, { width: `${pct * 100}%`, backgroundColor: barColor }]} />
        {shieldPct > 0 && <View style={[styles.shield, { width: `${shieldPct * 100}%` }]} />}
      </View>
      <View style={styles.statsRow}>
        <Text style={styles.stat}>
          HP {m.hp}/{m.maxHp}
          {m.shield > 0 ? ` +${m.shield}` : ''}
        </Text>
        <Text style={styles.stat}>ATK {m.attack}</Text>
        <Text style={styles.stat}>ARM {m.armor}</Text>
        <Text style={styles.stat}>SPD {m.speed}</Text>
      </View>
      <Text style={styles.skill}>Skill: {m.skill}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 },
  h1: { color: colors.text, fontFamily: fonts.mono, fontSize: 14, fontWeight: '700', letterSpacing: 2 },
  meta: { color: colors.muted, fontFamily: fonts.mono, fontSize: 12 },
  card: {
    backgroundColor: colors.panel,
    borderWidth: 2,
    borderColor: colors.border,
    padding: 10,
    marginBottom: 8,
  },
  cardDown: { opacity: 0.6, borderColor: colors.bad },
  cardTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  name: { color: colors.text, fontSize: 16, fontWeight: '700' },
  cls: { color: colors.muted, fontSize: 12, marginTop: 2 },
  state: { fontFamily: fonts.mono, fontSize: 11, fontWeight: '700' },
  barBg: { height: 8, backgroundColor: '#0d0a09', borderWidth: 1, borderColor: '#000', overflow: 'hidden' },
  barFill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  shield: { position: 'absolute', left: 0, bottom: 0, height: 3, backgroundColor: colors.shield },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  stat: { color: colors.text, fontFamily: fonts.mono, fontSize: 11 },
  skill: { color: colors.accent, fontSize: 12, marginTop: 4 },
  log: { backgroundColor: colors.panelDark, borderWidth: 2, borderColor: colors.border, padding: 8, marginTop: 6 },
  logLine: { color: colors.muted, fontFamily: fonts.mono, fontSize: 12, marginBottom: 3 },
  hint: { color: colors.muted, fontSize: 11, marginTop: 12, textAlign: 'center' },
});
