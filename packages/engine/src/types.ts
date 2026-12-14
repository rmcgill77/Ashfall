export type Side = 'squad' | 'enemy';
export type Row = 'front' | 'mid' | 'back';
export type Reach = 'melee' | 'ranged';
export type AnimState = 'idle' | 'walk' | 'attack' | 'cast' | 'hit' | 'death';
export type BattlePhase = 'advance' | 'fight' | 'victory' | 'wipe';

export interface Stats {
  maxHp: number;
  /** Power for weapon attacks. */
  attack: number;
  /** Power for gadgets, explosives and healing. */
  tech: number;
  armor: number;
  /** Action gauge fill per tick; at 100 the unit acts. 10 = one action per second. */
  speed: number;
  /** Base chance to hit, 0..1. */
  accuracy: number;
  /** Subtracted from the attacker's accuracy, 0..1. */
  evasion: number;
  critChance: number;
  critMult: number;
}

export type SkillTarget =
  | 'enemyLowestHp'
  | 'enemyHighestHp'
  | 'allyLowestHpPct'
  | 'self';

export type SkillEffect =
  | { type: 'damage'; stat: 'attack' | 'tech'; mult: number }
  | { type: 'heal'; stat: 'attack' | 'tech'; mult: number }
  | { type: 'taunt'; ticks: number }
  | { type: 'shield'; pctMaxHp: number; ticks: number }
  | { type: 'mark'; ticks: number };

/** When an active skill may fire. Mirrors the tactics rules in the design doc. */
export type SkillCondition =
  | { type: 'always' }
  | { type: 'allyBelowPct'; pct: number }
  | { type: 'enemiesAtLeast'; count: number };

export interface SkillDef {
  id: string;
  name: string;
  /** Cooldown in ticks (10 ticks = 1 second). */
  cooldown: number;
  /** Ticks before the first use in a fight. */
  initialCooldown?: number;
  reach: Reach;
  target: SkillTarget;
  condition: SkillCondition;
  effects: SkillEffect[];
  anim: 'attack' | 'cast';
}

export interface UnitDef {
  id: string;
  name: string;
  /** Sprite key the renderer uses. */
  sprite: string;
  row: Row;
  reach: Reach;
  /** How much enemies want to hit this unit. */
  threat: number;
  stats: Stats;
  skills: string[];
  /** Big units (elites, bosses) take more room and use bigger sprites. */
  size?: 'small' | 'large';
}

export type StatusKind = 'taunt' | 'mark' | 'shield';

export interface Status {
  kind: StatusKind;
  ticksLeft: number;
  /** Shield points left, for shields. */
  amount?: number;
  /** For taunt: who the affected unit must attack. */
  sourceUid?: number;
}

export interface Unit {
  uid: number;
  side: Side;
  def: UnitDef;
  name: string;
  row: Row;
  /** Position within the row, from 0. */
  slot: number;
  stats: Stats;
  hp: number;
  gauge: number;
  cooldowns: Record<string, number>;
  statuses: Status[];
  alive: boolean;
  /** Strip position in logical pixels (320x96 canvas), feet anchor. */
  x: number;
  y: number;
  homeX: number;
  anim: AnimState;
  animStart: number;
  /** Ticks left in a one-shot animation before going back to idle. */
  animTicks: number;
  /** For melee attacks: horizontal distance to lunge toward the target. */
  lungeDx: number;
}

export type BattleEvent =
  | { type: 'hit'; tick: number; src: number; tgt: number; amount: number; crit: boolean; absorbed: number; skill?: string }
  | { type: 'miss'; tick: number; src: number; tgt: number }
  | { type: 'heal'; tick: number; src: number; tgt: number; amount: number; skill?: string }
  | { type: 'skill'; tick: number; src: number; skill: string; name: string }
  | { type: 'status'; tick: number; tgt: number; kind: StatusKind }
  | { type: 'death'; tick: number; uid: number; side: Side }
  | { type: 'waveStart'; tick: number; wave: number }
  | { type: 'waveClear'; tick: number; wave: number; scrap: number }
  | { type: 'levelUp'; tick: number; level: number }
  | { type: 'wipe'; tick: number; wave: number }
  | { type: 'regroup'; tick: number; wave: number };

export interface UnitSnapshot {
  uid: number;
  side: Side;
  sprite: string;
  name: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  shield: number;
  alive: boolean;
  anim: AnimState;
  animStart: number;
  lungeDx: number;
  reach: Reach;
  large: boolean;
  taunting: boolean;
  marked: boolean;
}

export interface BattleSnapshot {
  tick: number;
  phase: BattlePhase;
  wave: number;
  squadLevel: number;
  /** Background scroll in logical pixels; grows while the squad walks. */
  scroll: number;
  scrap: number;
  kills: number;
  units: UnitSnapshot[];
}
