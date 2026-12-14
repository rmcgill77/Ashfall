import { ENEMIES, SKILLS, SURVIVORS, SURVIVOR_NAMES, DEFAULT_SQUAD } from './content';
import { Rng } from './rng';
import type {
  AnimState,
  BattleEvent,
  BattlePhase,
  BattleSnapshot,
  Row,
  SkillDef,
  Stats,
  Status,
  StatusKind,
  Unit,
  UnitDef,
} from './types';

/** Simulation rate: 10 ticks per second of game time. */
export const TICK_RATE = 10;
export const TICK_MS = 1000 / TICK_RATE;

/** Logical strip size in pixels. */
export const STRIP_W = 320;
export const STRIP_H = 96;

const ROW_ORDER: Row[] = ['front', 'mid', 'back'];
const SQUAD_ROW_X: Record<Row, number> = { front: 132, mid: 108, back: 84 };
const ENEMY_ROW_X: Record<Row, number> = { front: 188, mid: 214, back: 240 };
const SLOT_DX = 20;
const SLOT_Y = [84, 76, 92];
const MAX_PER_ROW = 3;

const ATTACK_ANIM_TICKS = 4;
const CAST_ANIM_TICKS = 5;
const HIT_ANIM_TICKS = 3;
const VICTORY_TICKS = 15;
const WIPE_TICKS = 30;
/** Ticks of quiet walking before the next group shows up. */
const QUIET_WALK_TICKS = 15;
const WALK_SCROLL_PER_TICK = 2;
const ENEMY_APPROACH_PER_TICK = 6;
const WAVES_PER_LEVEL = 2;

export interface BattleOptions {
  seed: number | string;
  /** Survivor class ids, front to back. Defaults to Bulwark, Sharpshooter, Medic. */
  squad?: readonly string[];
  startWave?: number;
}

export class Battle {
  readonly rng: Rng;
  tick = 0;
  phase: BattlePhase = 'advance';
  wave: number;
  squadLevel = 1;
  scroll = 0;
  scrap = 0;
  kills = 0;
  units: Unit[] = [];

  private nextUid = 1;
  private phaseTicks = 0;
  private wavesCleared = 0;
  private events: BattleEvent[] = [];

  constructor(opts: BattleOptions) {
    this.rng = new Rng(opts.seed);
    this.wave = Math.max(1, opts.startWave ?? 1);
    const squad = opts.squad ?? DEFAULT_SQUAD;
    const rowCounts: Record<Row, number> = { front: 0, mid: 0, back: 0 };
    for (const id of squad) {
      const def = SURVIVORS[id];
      if (!def) throw new Error(`Unknown survivor class: ${id}`);
      const slot = rowCounts[def.row]++;
      const u = this.makeUnit(def, 'squad', def.row, slot);
      u.name = SURVIVOR_NAMES[id] ?? def.name;
      this.units.push(u);
    }
    this.startAdvance();
  }

  get squad(): Unit[] {
    return this.units.filter((u) => u.side === 'squad');
  }

  get enemies(): Unit[] {
    return this.units.filter((u) => u.side === 'enemy');
  }

  /** Advance the simulation by one tick and return what happened in it. */
  step(): BattleEvent[] {
    this.events = [];
    this.tick++;
    this.phaseTicks++;
    this.tickStatusesAndAnims();

    switch (this.phase) {
      case 'advance':
        this.stepAdvance();
        break;
      case 'fight':
        this.stepFight();
        break;
      case 'victory':
        if (this.phaseTicks >= VICTORY_TICKS) this.finishVictory();
        break;
      case 'wipe':
        if (this.phaseTicks >= WIPE_TICKS) this.regroup();
        break;
    }
    return this.events;
  }

  /** Run many ticks at once (tests, offline catch-up). */
  run(ticks: number): BattleEvent[] {
    const all: BattleEvent[] = [];
    for (let i = 0; i < ticks; i++) all.push(...this.step());
    return all;
  }

  snapshot(): BattleSnapshot {
    return {
      tick: this.tick,
      phase: this.phase,
      wave: this.wave,
      squadLevel: this.squadLevel,
      scroll: this.scroll,
      scrap: this.scrap,
      kills: this.kills,
      units: this.units.map((u) => ({
        uid: u.uid,
        side: u.side,
        sprite: u.def.sprite,
        name: u.name,
        x: u.x,
        y: u.y,
        hp: u.hp,
        maxHp: u.stats.maxHp,
        shield: shieldOf(u),
        alive: u.alive,
        anim: u.anim,
        animStart: u.animStart,
        lungeDx: u.lungeDx,
        reach: u.def.reach,
        large: u.def.size === 'large',
        taunting: u.side === 'squad' && this.isTaunting(u),
        marked: hasStatus(u, 'mark'),
      })),
    };
  }

  // ---------------------------------------------------------------- phases

  private startAdvance(): void {
    this.phase = 'advance';
    this.phaseTicks = 0;
    for (const u of this.squad) {
      if (u.alive) this.setAnim(u, 'walk', 0);
    }
    this.emit({ type: 'waveStart', tick: this.tick, wave: this.wave });
  }

  private stepAdvance(): void {
    this.scroll += WALK_SCROLL_PER_TICK;
    if (this.phaseTicks === QUIET_WALK_TICKS) this.spawnWave();
    if (this.phaseTicks <= QUIET_WALK_TICKS) return;

    let allArrived = true;
    for (const e of this.enemies) {
      if (e.x > e.homeX) {
        e.x = Math.max(e.homeX, e.x - ENEMY_APPROACH_PER_TICK);
        if (e.x > e.homeX) allArrived = false;
      }
      if (e.x === e.homeX && e.anim === 'walk') this.setAnim(e, 'idle', 0);
    }
    if (allArrived) this.startFight();
  }

  private startFight(): void {
    this.phase = 'fight';
    this.phaseTicks = 0;
    for (const u of this.units) {
      if (!u.alive) continue;
      this.setAnim(u, 'idle', 0);
      // Stagger the first actions so the fight does not open in lockstep.
      u.gauge = this.rng.int(0, 60);
      for (const id of u.def.skills) {
        u.cooldowns[id] = SKILLS[id]?.initialCooldown ?? 0;
      }
    }
  }

  private stepFight(): void {
    const ready: Unit[] = [];
    for (const u of this.units) {
      if (!u.alive) continue;
      u.gauge += u.stats.speed;
      if (u.gauge >= 100) ready.push(u);
    }
    ready.sort((a, b) => b.gauge - a.gauge || a.uid - b.uid);
    for (const u of ready) {
      if (!u.alive || this.phase !== 'fight') continue;
      u.gauge -= 100;
      this.act(u);
      this.checkFightOver();
    }
  }

  private checkFightOver(): void {
    if (this.phase !== 'fight') return;
    if (this.enemies.every((e) => !e.alive)) {
      this.phase = 'victory';
      this.phaseTicks = 0;
      const scrap = 5 + this.wave * 3;
      this.scrap += scrap;
      this.emit({ type: 'waveClear', tick: this.tick, wave: this.wave, scrap });
      for (const u of this.squad) if (u.alive) this.setAnim(u, 'idle', 0);
    } else if (this.squad.every((s) => !s.alive)) {
      this.phase = 'wipe';
      this.phaseTicks = 0;
      this.emit({ type: 'wipe', tick: this.tick, wave: this.wave });
      for (const e of this.enemies) if (e.alive) this.setAnim(e, 'idle', 0);
    }
  }

  private finishVictory(): void {
    this.units = this.units.filter((u) => u.side === 'squad');
    this.wavesCleared++;
    if (this.wavesCleared % WAVES_PER_LEVEL === 0) {
      this.squadLevel++;
      for (const u of this.squad) this.applyLevel(u);
      this.emit({ type: 'levelUp', tick: this.tick, level: this.squadLevel });
    }
    // Phase 0 stand-in for the Med Bay: patch everyone up between fights.
    for (const u of this.squad) {
      if (!u.alive) {
        u.alive = true;
        u.hp = Math.round(u.stats.maxHp * 0.35);
      } else {
        u.hp = Math.min(u.stats.maxHp, u.hp + Math.round(u.stats.maxHp * 0.25));
      }
      u.statuses = [];
      u.gauge = 0;
      u.x = u.homeX;
    }
    this.wave++;
    this.startAdvance();
  }

  private regroup(): void {
    this.units = this.units.filter((u) => u.side === 'squad');
    for (const u of this.squad) {
      u.alive = true;
      u.hp = u.stats.maxHp;
      u.statuses = [];
      u.gauge = 0;
    }
    this.wave = Math.max(1, this.wave - 2);
    this.emit({ type: 'regroup', tick: this.tick, wave: this.wave });
    this.startAdvance();
  }

  // ---------------------------------------------------------------- waves

  private spawnWave(): void {
    const w = this.wave;
    const rng = this.rng;
    const kinds: string[] = [];
    let count = Math.min(5, 2 + Math.floor((w - 1) / 3) + (rng.chance(0.3) ? 1 : 0));
    if (w % 5 === 0) {
      kinds.push('brute');
      count = Math.max(1, count - 2);
    }
    const pool = ['raider', 'crawler', 'drone'];
    for (let i = 0; i < count; i++) kinds.push(rng.pick(pool));

    const scale = Math.pow(1.09, w - 1);
    const rowCounts: Record<Row, number> = { front: 0, mid: 0, back: 0 };
    for (const kind of kinds) {
      const def = ENEMIES[kind];
      if (!def) continue;
      let row = def.row;
      if (rowCounts[row] >= MAX_PER_ROW) row = row === 'back' ? 'mid' : 'mid';
      if (rowCounts[row] >= MAX_PER_ROW) continue;
      const slot = rowCounts[row]++;
      const u = this.makeUnit(def, 'enemy', row, slot);
      u.stats = {
        ...u.stats,
        maxHp: Math.round(def.stats.maxHp * scale),
        attack: def.stats.attack * scale,
        tech: def.stats.tech * scale,
        armor: def.stats.armor + (w - 1) * 0.5,
      };
      u.hp = u.stats.maxHp;
      // Start off screen and walk in, staggered a little.
      u.x = u.homeX + 120 + slot * 14 + rng.int(0, 16);
      this.setAnim(u, 'walk', 0);
      this.units.push(u);
    }
  }

  // ---------------------------------------------------------------- actions

  private act(u: Unit): void {
    for (const id of u.def.skills) {
      const skill = SKILLS[id];
      if (!skill || (u.cooldowns[id] ?? 0) > 0) continue;
      if (!this.conditionMet(u, skill)) continue;
      const target = this.skillTarget(u, skill);
      if (!target) continue;
      this.useSkill(u, skill, target);
      return;
    }
    const target = this.basicTarget(u);
    if (!target) return;
    this.startAttackAnim(u, target, 'attack');
    this.dealDamage(u, target, 'attack', 1);
  }

  private useSkill(u: Unit, skill: SkillDef, target: Unit): void {
    u.cooldowns[skill.id] = skill.cooldown;
    this.emit({ type: 'skill', tick: this.tick, src: u.uid, skill: skill.id, name: skill.name });
    this.startAttackAnim(u, target, skill.anim);
    for (const fx of skill.effects) {
      switch (fx.type) {
        case 'damage':
          if (target.alive) this.dealDamage(u, target, fx.stat, fx.mult, skill.id);
          break;
        case 'heal':
          this.heal(u, target, fx.stat, fx.mult, skill.id);
          break;
        case 'taunt':
          for (const e of this.foesOf(u)) {
            this.addStatus(e, { kind: 'taunt', ticksLeft: fx.ticks, sourceUid: u.uid });
          }
          break;
        case 'shield':
          this.addStatus(target, {
            kind: 'shield',
            ticksLeft: fx.ticks,
            amount: Math.round(target.stats.maxHp * fx.pctMaxHp),
          });
          break;
        case 'mark':
          if (target.alive) this.addStatus(target, { kind: 'mark', ticksLeft: fx.ticks });
          break;
      }
    }
  }

  private conditionMet(u: Unit, skill: SkillDef): boolean {
    const c = skill.condition;
    switch (c.type) {
      case 'always':
        return true;
      case 'allyBelowPct':
        return this.alliesOf(u).some((a) => a.hp / a.stats.maxHp < c.pct);
      case 'enemiesAtLeast':
        return this.foesOf(u).length >= c.count;
    }
  }

  private skillTarget(u: Unit, skill: SkillDef): Unit | undefined {
    switch (skill.target) {
      case 'self':
        return u;
      case 'allyLowestHpPct':
        return minBy(this.alliesOf(u), (a) => a.hp / a.stats.maxHp);
      case 'enemyLowestHp':
        return minBy(this.reachable(u, skill.reach), (e) => e.hp);
      case 'enemyHighestHp':
        return minBy(this.reachable(u, skill.reach), (e) => -e.hp);
    }
  }

  private basicTarget(u: Unit): Unit | undefined {
    const candidates = this.reachable(u, u.def.reach);
    if (candidates.length === 0) return undefined;
    const taunt = u.statuses.find((s) => s.kind === 'taunt');
    if (taunt) {
      const forced = candidates.find((c) => c.uid === taunt.sourceUid);
      if (forced) return forced;
    }
    if (u.side === 'squad') return minBy(candidates, (e) => e.hp);
    return this.rng.weighted(candidates, (c) => c.def.threat);
  }

  /** Living foes this unit can hit. Melee only reaches the frontmost occupied row. */
  reachable(u: Unit, reach: 'melee' | 'ranged'): Unit[] {
    const foes = this.foesOf(u);
    if (reach === 'ranged') return foes;
    for (const row of ROW_ORDER) {
      const inRow = foes.filter((f) => f.row === row);
      if (inRow.length > 0) return inRow;
    }
    return [];
  }

  private dealDamage(src: Unit, tgt: Unit, stat: 'attack' | 'tech', mult: number, skill?: string): void {
    const rng = this.rng;
    const hitChance = clamp(src.stats.accuracy - tgt.stats.evasion, 0.3, 1);
    if (!rng.chance(hitChance)) {
      this.emit({ type: 'miss', tick: this.tick, src: src.uid, tgt: tgt.uid });
      return;
    }
    let dmg = src.stats[stat] * mult * rng.range(0.95, 1.05);
    dmg *= mitigation(tgt.stats.armor);
    if (hasStatus(tgt, 'mark')) dmg *= 1.15;
    const crit = rng.chance(src.stats.critChance);
    if (crit) dmg *= src.stats.critMult;
    let amount = Math.max(1, Math.round(dmg));

    let absorbed = 0;
    const shield = tgt.statuses.find((s) => s.kind === 'shield');
    if (shield && shield.amount) {
      absorbed = Math.min(shield.amount, amount);
      shield.amount -= absorbed;
      amount -= absorbed;
      if (shield.amount <= 0) tgt.statuses = tgt.statuses.filter((s) => s !== shield);
    }

    tgt.hp = Math.max(0, tgt.hp - amount);
    this.emit({ type: 'hit', tick: this.tick, src: src.uid, tgt: tgt.uid, amount, crit, absorbed, skill });

    if (tgt.hp <= 0) {
      this.kill(tgt);
    } else if (tgt.anim === 'idle' || tgt.anim === 'hit') {
      this.setAnim(tgt, 'hit', HIT_ANIM_TICKS);
    }
  }

  private heal(src: Unit, tgt: Unit, stat: 'attack' | 'tech', mult: number, skill?: string): void {
    if (!tgt.alive) return;
    const raw = Math.round(src.stats[stat] * mult * this.rng.range(0.95, 1.05));
    const amount = Math.min(raw, tgt.stats.maxHp - tgt.hp);
    tgt.hp += amount;
    this.emit({ type: 'heal', tick: this.tick, src: src.uid, tgt: tgt.uid, amount, skill });
  }

  private kill(u: Unit): void {
    u.alive = false;
    u.hp = 0;
    u.statuses = [];
    u.gauge = 0;
    u.lungeDx = 0;
    this.setAnim(u, 'death', 0);
    this.emit({ type: 'death', tick: this.tick, uid: u.uid, side: u.side });
    if (u.side === 'enemy') {
      this.kills++;
      this.scrap += 2;
    }
  }

  private startAttackAnim(u: Unit, target: Unit, anim: 'attack' | 'cast'): void {
    const melee = anim === 'attack' && u.def.reach === 'melee';
    // Melee attackers lunge to just in front of their target.
    u.lungeDx = melee ? target.x - u.x + (u.side === 'squad' ? -14 : 14) : 0;
    this.setAnim(u, anim, anim === 'attack' ? ATTACK_ANIM_TICKS : CAST_ANIM_TICKS);
  }

  // ---------------------------------------------------------------- helpers

  private tickStatusesAndAnims(): void {
    for (const u of this.units) {
      if (u.statuses.length) {
        for (const s of u.statuses) s.ticksLeft--;
        u.statuses = u.statuses.filter((s) => s.ticksLeft > 0);
      }
      if (this.phase === 'fight') {
        for (const id in u.cooldowns) {
          const cd = u.cooldowns[id] ?? 0;
          if (cd > 0) u.cooldowns[id] = cd - 1;
        }
      }
      if (u.animTicks > 0) {
        u.animTicks--;
        if (u.animTicks === 0 && u.alive) {
          u.lungeDx = 0;
          this.setAnim(u, 'idle', 0);
        }
      }
    }
  }

  private isTaunting(u: Unit): boolean {
    return this.enemies.some((e) => e.alive && e.statuses.some((s) => s.kind === 'taunt' && s.sourceUid === u.uid));
  }

  private addStatus(u: Unit, status: Status): void {
    u.statuses = u.statuses.filter((s) => s.kind !== status.kind);
    u.statuses.push(status);
    this.emit({ type: 'status', tick: this.tick, tgt: u.uid, kind: status.kind });
  }

  private foesOf(u: Unit): Unit[] {
    return this.units.filter((o) => o.side !== u.side && o.alive);
  }

  private alliesOf(u: Unit): Unit[] {
    return this.units.filter((o) => o.side === u.side && o.alive);
  }

  private setAnim(u: Unit, anim: AnimState, ticks: number): void {
    u.anim = anim;
    u.animStart = this.tick;
    u.animTicks = ticks;
  }

  private emit(e: BattleEvent): void {
    this.events.push(e);
  }

  private makeUnit(def: UnitDef, side: 'squad' | 'enemy', row: Row, slot: number): Unit {
    const rowX = side === 'squad' ? SQUAD_ROW_X : ENEMY_ROW_X;
    const large = def.size === 'large';
    const homeX = rowX[row] + (side === 'squad' ? -slot : slot) * SLOT_DX + (large ? 8 : 0);
    const u: Unit = {
      uid: this.nextUid++,
      side,
      def,
      name: def.name,
      row,
      slot,
      stats: { ...def.stats },
      hp: def.stats.maxHp,
      gauge: 0,
      cooldowns: {},
      statuses: [],
      alive: true,
      x: homeX,
      y: SLOT_Y[slot % SLOT_Y.length] ?? 84,
      homeX,
      anim: 'idle',
      animStart: this.tick,
      animTicks: 0,
      lungeDx: 0,
    };
    return u;
  }

  private applyLevel(u: Unit): void {
    const m = Math.pow(1.08, this.squadLevel - 1);
    const s = u.def.stats;
    const pct = u.hp / u.stats.maxHp;
    const next: Stats = {
      ...s,
      maxHp: Math.round(s.maxHp * m),
      attack: s.attack * m,
      tech: s.tech * m,
      armor: s.armor + (this.squadLevel - 1),
    };
    u.stats = next;
    u.hp = Math.round(next.maxHp * pct);
  }
}

/** Armor gives diminishing returns: 100 armor halves damage, 300 quarters it. */
export function mitigation(armor: number): number {
  return 100 / (100 + Math.max(0, armor));
}

function hasStatus(u: Unit, kind: StatusKind): boolean {
  return u.statuses.some((s) => s.kind === kind);
}

function shieldOf(u: Unit): number {
  return u.statuses.find((s) => s.kind === 'shield')?.amount ?? 0;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function minBy<T>(items: T[], key: (t: T) => number): T | undefined {
  let best: T | undefined;
  let bestKey = Infinity;
  for (const it of items) {
    const k = key(it);
    if (k < bestKey) {
      best = it;
      bestKey = k;
    }
  }
  return best;
}
