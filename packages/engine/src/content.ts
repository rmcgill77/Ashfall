import type { SkillDef, Stats, UnitDef } from './types';

/**
 * Phase 0 content: three survivors, three skills, and an even mix of
 * raiders, mutants and machines. Later phases move this into packages/content.
 */

const base: Stats = {
  maxHp: 100,
  attack: 10,
  tech: 10,
  armor: 10,
  speed: 10,
  accuracy: 0.95,
  evasion: 0.05,
  critChance: 0.1,
  critMult: 1.5,
};

const stats = (s: Partial<Stats>): Stats => ({ ...base, ...s });

export const SKILLS: Record<string, SkillDef> = {
  holdTheLine: {
    id: 'holdTheLine',
    name: 'Hold the Line',
    cooldown: 90,
    initialCooldown: 10,
    reach: 'ranged',
    target: 'self',
    condition: { type: 'always' },
    effects: [
      { type: 'taunt', ticks: 40 },
      { type: 'shield', pctMaxHp: 0.25, ticks: 60 },
    ],
    anim: 'cast',
  },
  markedShot: {
    id: 'markedShot',
    name: 'Marked Shot',
    cooldown: 60,
    initialCooldown: 25,
    reach: 'ranged',
    target: 'enemyHighestHp',
    condition: { type: 'always' },
    effects: [
      { type: 'damage', stat: 'attack', mult: 2.2 },
      { type: 'mark', ticks: 50 },
    ],
    anim: 'attack',
  },
  patchUp: {
    id: 'patchUp',
    name: 'Patch Up',
    cooldown: 35,
    reach: 'ranged',
    target: 'allyLowestHpPct',
    condition: { type: 'allyBelowPct', pct: 0.7 },
    effects: [{ type: 'heal', stat: 'tech', mult: 2.4 }],
    anim: 'cast',
  },
};

export const SURVIVORS: Record<string, UnitDef> = {
  bulwark: {
    id: 'bulwark',
    name: 'Bulwark',
    sprite: 'bulwark',
    row: 'front',
    reach: 'melee',
    threat: 6,
    stats: stats({ maxHp: 190, attack: 9, armor: 32, speed: 8, evasion: 0.03 }),
    skills: ['holdTheLine'],
  },
  sharpshooter: {
    id: 'sharpshooter',
    name: 'Sharpshooter',
    sprite: 'sharpshooter',
    row: 'back',
    reach: 'ranged',
    threat: 1.5,
    stats: stats({ maxHp: 85, attack: 17, armor: 6, speed: 9, accuracy: 0.98, critChance: 0.2, critMult: 1.8 }),
    skills: ['markedShot'],
  },
  medic: {
    id: 'medic',
    name: 'Medic',
    sprite: 'medic',
    row: 'back',
    reach: 'ranged',
    threat: 1.2,
    stats: stats({ maxHp: 80, attack: 6, tech: 16, armor: 6, speed: 11 }),
    skills: ['patchUp'],
  },
};

export const ENEMIES: Record<string, UnitDef> = {
  raider: {
    id: 'raider',
    name: 'Raider',
    sprite: 'raider',
    row: 'front',
    reach: 'melee',
    threat: 1,
    stats: stats({ maxHp: 60, attack: 9, armor: 8, speed: 9 }),
    skills: [],
  },
  crawler: {
    id: 'crawler',
    name: 'Mutant Crawler',
    sprite: 'crawler',
    row: 'front',
    reach: 'melee',
    threat: 1,
    stats: stats({ maxHp: 42, attack: 7, armor: 2, speed: 14, evasion: 0.12 }),
    skills: [],
  },
  drone: {
    id: 'drone',
    name: 'Scrap Drone',
    sprite: 'drone',
    row: 'back',
    reach: 'ranged',
    threat: 1,
    stats: stats({ maxHp: 38, attack: 8, armor: 14, speed: 10, accuracy: 0.9 }),
    skills: [],
  },
  brute: {
    id: 'brute',
    name: 'Mutant Brute',
    sprite: 'brute',
    row: 'front',
    reach: 'melee',
    threat: 1,
    stats: stats({ maxHp: 300, attack: 16, armor: 20, speed: 7 }),
    skills: [],
    size: 'large',
  },
};

export const DEFAULT_SQUAD = ['bulwark', 'sharpshooter', 'medic'] as const;

export const SURVIVOR_NAMES: Record<string, string> = {
  bulwark: 'Dax',
  sharpshooter: 'Wren',
  medic: 'Juno',
};
