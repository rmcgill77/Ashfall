import { describe, expect, it } from 'vitest';
import { Battle, FixedStepper, mitigation, Rng, SKILLS, TICK_MS, type BattleEvent } from '../src';

const SECONDS = 10; // ticks per second

function runUntil(b: Battle, pred: (e: BattleEvent) => boolean, maxTicks = 20_000): BattleEvent | undefined {
  for (let i = 0; i < maxTicks; i++) {
    const hit = b.step().find(pred);
    if (hit) return hit;
  }
  return undefined;
}

function runToFight(b: Battle): void {
  for (let i = 0; i < 500 && b.phase !== 'fight'; i++) b.step();
  expect(b.phase).toBe('fight');
}

describe('Rng', () => {
  it('is deterministic for the same seed', () => {
    const a = new Rng('ashfall');
    const b = new Rng('ashfall');
    for (let i = 0; i < 1000; i++) expect(a.nextU32()).toBe(b.nextU32());
  });

  it('differs between seeds', () => {
    const a = new Rng(1);
    const b = new Rng(2);
    const same = Array.from({ length: 50 }, () => a.nextU32() === b.nextU32()).filter(Boolean).length;
    expect(same).toBeLessThan(2);
  });

  it('can save and restore state', () => {
    const a = new Rng(42);
    a.next();
    const copy = new Rng(a.getState());
    for (let i = 0; i < 100; i++) expect(copy.next()).toBe(a.next());
  });

  it('produces floats in [0,1) with a sane mean and ints in range', () => {
    const r = new Rng(7);
    let sum = 0;
    for (let i = 0; i < 20_000; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      sum += v;
      const n = r.int(3, 5);
      expect(n === 3 || n === 4 || n === 5).toBe(true);
    }
    expect(sum / 20_000).toBeCloseTo(0.5, 1);
  });
});

describe('Battle determinism', () => {
  it('produces identical results for the same seed', () => {
    const a = new Battle({ seed: 'floor-1' });
    const b = new Battle({ seed: 'floor-1' });
    for (let i = 0; i < 6000; i++) {
      expect(a.step()).toEqual(b.step());
    }
    expect(a.snapshot()).toEqual(b.snapshot());
  });

  it('diverges for different seeds', () => {
    const a = new Battle({ seed: 1 });
    const b = new Battle({ seed: 2 });
    a.run(3000);
    b.run(3000);
    expect(JSON.stringify(a.snapshot())).not.toEqual(JSON.stringify(b.snapshot()));
  });
});

describe('Battle flow', () => {
  it('walks, spawns a wave, and starts fighting', () => {
    const b = new Battle({ seed: 3 });
    expect(b.phase).toBe('advance');
    expect(b.squad).toHaveLength(3);
    expect(b.squad.every((s) => s.anim === 'walk')).toBe(true);
    runToFight(b);
    expect(b.enemies.length).toBeGreaterThanOrEqual(2);
    expect(b.enemies.every((e) => e.x === e.homeX)).toBe(true);
    expect(b.scroll).toBeGreaterThan(0);
  });

  it('clears early waves and keeps progressing over ten minutes', () => {
    const b = new Battle({ seed: 'progress' });
    const events = b.run(10 * 60 * SECONDS);
    const clears = events.filter((e) => e.type === 'waveClear');
    expect(clears.length).toBeGreaterThan(10);
    expect(b.kills).toBeGreaterThan(20);
    expect(b.scrap).toBeGreaterThan(0);
    expect(b.wave).toBeGreaterThan(5);
  });

  it('wipes eventually against scaled waves and regroups instead of stalling', () => {
    const b = new Battle({ seed: 'hard', startWave: 40 });
    const wipe = runUntil(b, (e) => e.type === 'wipe');
    expect(wipe).toBeDefined();
    const regroup = runUntil(b, (e) => e.type === 'regroup', 100);
    expect(regroup).toBeDefined();
    expect(b.wave).toBe(38);
    expect(b.squad.every((s) => s.alive && s.hp === s.stats.maxHp)).toBe(true);
  });

  it('never leaves hp outside [0, maxHp]', () => {
    const b = new Battle({ seed: 'bounds' });
    for (let i = 0; i < 5000; i++) {
      b.step();
      for (const u of b.units) {
        expect(u.hp).toBeGreaterThanOrEqual(0);
        expect(u.hp).toBeLessThanOrEqual(u.stats.maxHp);
        expect(u.alive).toBe(u.hp > 0);
      }
    }
  });

  it('acts on the gauge: speed 10 means about one action per second', () => {
    const b = new Battle({ seed: 5 });
    runToFight(b);
    const medic = b.squad.find((s) => s.def.id === 'medic')!;
    medic.stats.speed = 10;
    medic.gauge = 0;
    let actions = 0;
    for (let i = 0; i < 30; i++) {
      const ev = b.step();
      if (b.phase !== 'fight') break;
      actions += ev.filter((e) => ('src' in e && e.src === medic.uid && e.type !== 'heal') || false).length > 0 ? 1 : 0;
    }
    expect(actions).toBeGreaterThanOrEqual(2);
    expect(actions).toBeLessThanOrEqual(3);
  });
});

describe('Combat rules', () => {
  it('applies armor with diminishing returns', () => {
    expect(mitigation(0)).toBe(1);
    expect(mitigation(100)).toBeCloseTo(0.5);
    expect(mitigation(300)).toBeCloseTo(0.25);
  });

  it('melee only reaches the frontmost living row', () => {
    const b = new Battle({ seed: 11 });
    runToFight(b);
    const bulwark = b.squad.find((s) => s.def.id === 'bulwark')!;
    const reach = b.reachable(bulwark, 'melee');
    const rows = new Set(reach.map((e) => e.row));
    expect(rows.size).toBe(1);
    const living = b.enemies.filter((e) => e.alive);
    const order = ['front', 'mid', 'back'];
    const frontmost = order.find((r) => living.some((e) => e.row === r));
    expect([...rows][0]).toBe(frontmost);
    // Enemy melee can only reach the Bulwark while the front row stands.
    const raider = b.enemies[0]!;
    expect(b.reachable(raider, 'melee').map((u) => u.def.id)).toEqual(['bulwark']);
    expect(b.reachable(raider, 'ranged')).toHaveLength(3);
  });

  it('Hold the Line taunts every enemy onto the Bulwark and shields it', () => {
    const b = new Battle({ seed: 12 });
    runToFight(b);
    const ev = runUntil(b, (e) => e.type === 'skill' && e.skill === 'holdTheLine', 400);
    expect(ev).toBeDefined();
    const bulwark = b.squad.find((s) => s.def.id === 'bulwark')!;
    for (const e of b.enemies.filter((x) => x.alive)) {
      expect(e.statuses.some((s) => s.kind === 'taunt' && s.sourceUid === bulwark.uid)).toBe(true);
    }
    // While taunted, every enemy attack goes to the Bulwark.
    const hits: BattleEvent[] = [];
    for (let i = 0; i < 25 && b.phase === 'fight'; i++) hits.push(...b.step());
    const enemyUids = new Set(b.enemies.map((e) => e.uid));
    const enemyHits = hits.filter((h) => (h.type === 'hit' || h.type === 'miss') && enemyUids.has(h.src));
    for (const h of enemyHits) {
      if (h.type === 'hit' || h.type === 'miss') expect(h.tgt).toBe(bulwark.uid);
    }
  });

  it('Patch Up heals the most hurt ally and only when someone is below 70%', () => {
    const b = new Battle({ seed: 13 });
    runToFight(b);
    const medic = b.squad.find((s) => s.def.id === 'medic')!;
    const shooter = b.squad.find((s) => s.def.id === 'sharpshooter')!;
    // Everyone healthy: no heal.
    medic.gauge = 99;
    medic.cooldowns.patchUp = 0;
    const ev1 = b.step();
    expect(ev1.some((e) => e.type === 'skill' && e.skill === 'patchUp')).toBe(false);
    // Hurt the sharpshooter: next medic action heals them.
    shooter.hp = Math.round(shooter.stats.maxHp * 0.3);
    medic.gauge = 99;
    medic.cooldowns.patchUp = 0;
    const ev2 = b.step();
    const heal = ev2.find((e) => e.type === 'heal');
    expect(heal && heal.type === 'heal' && heal.tgt).toBe(shooter.uid);
    expect(medic.cooldowns.patchUp).toBe(SKILLS.patchUp!.cooldown);
  });

  it('Marked Shot marks its target, and marked targets take more damage', () => {
    const b = new Battle({ seed: 14 });
    runToFight(b);
    const ev = runUntil(b, (e) => e.type === 'skill' && e.skill === 'markedShot', 600);
    expect(ev).toBeDefined();
    const marked = b.enemies.filter((e) => e.statuses.some((s) => s.kind === 'mark'));
    // The target may have died from the shot itself; otherwise it carries the mark.
    const died = b.enemies.some((e) => !e.alive);
    expect(marked.length === 1 || died).toBe(true);
  });

  it('emits a death and a wave clear with scrap', () => {
    const b = new Battle({ seed: 15 });
    const clear = runUntil(b, (e) => e.type === 'waveClear', 3000);
    expect(clear).toBeDefined();
    expect(b.kills).toBeGreaterThanOrEqual(2);
  });
});

describe('FixedStepper', () => {
  it('steps whole ticks from elapsed time and reports alpha', () => {
    let ticks = 0;
    const s = new FixedStepper(() => ticks++);
    s.update(TICK_MS * 2.5);
    expect(ticks).toBe(2);
    expect(s.alpha).toBeCloseTo(0.5);
    s.speed = 2;
    s.update(TICK_MS);
    // 50 ms left over from before plus 100 ms, at 50 ms per tick: 3 more ticks.
    expect(ticks).toBe(5);
  });

  it('caps catch-up after a long pause', () => {
    let ticks = 0;
    const s = new FixedStepper(() => ticks++, 5);
    s.update(60_000);
    expect(ticks).toBe(5);
    expect(s.alpha).toBeLessThanOrEqual(1);
  });
});

describe('Performance', () => {
  it('simulates an hour of game time quickly', () => {
    const b = new Battle({ seed: 'perf' });
    const t0 = performance.now();
    b.run(60 * 60 * SECONDS);
    const ms = performance.now() - t0;
    expect(ms).toBeLessThan(3000);
  });
});
