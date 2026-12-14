import { create } from 'zustand';
import type { BattlePhase } from '@ashfall/engine';

/** Menu-facing game state. Updated a few times per second, never per frame. */

export interface SquadMember {
  uid: number;
  name: string;
  classId: string;
  className: string;
  role: string;
  skill: string;
  hp: number;
  maxHp: number;
  shield: number;
  alive: boolean;
  attack: number;
  armor: number;
  speed: number;
}

export interface LogLine {
  id: string;
  text: string;
  tone: 'plain' | 'good' | 'bad';
}

export interface GameState {
  wave: number;
  phase: BattlePhase;
  level: number;
  scrap: number;
  kills: number;
  speed: 1 | 2;
  squad: SquadMember[];
  log: LogLine[];
}

export const useGame = create<GameState>(() => ({
  wave: 1,
  phase: 'advance',
  level: 1,
  scrap: 0,
  kills: 0,
  speed: 1,
  squad: [],
  log: [],
}));
