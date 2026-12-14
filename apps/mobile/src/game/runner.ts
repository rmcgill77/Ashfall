import { AppState } from 'react-native';
import { makeMutable } from 'react-native-reanimated';
import {
  Battle,
  FixedStepper,
  SURVIVORS,
  SKILLS,
  type BattleEvent,
  type BattleSnapshot,
  type UnitSnapshot,
} from '@ashfall/engine';
import atlas from './atlas.json';
import { useGame, type LogLine } from './store';

/**
 * Bridges the pure-TS engine (JS thread, 10 Hz) to the strip renderer (UI thread, 60 fps).
 * Each tick publishes a RenderFrame into a Reanimated shared value; the strip
 * interpolates between the previous and current tick on the UI thread.
 */

export interface RenderUnit {
  sprite: string;
  x0: number;
  x1: number;
  y: number;
  anim: string;
  animStart: number;
  lunge: number;
  alive: boolean;
  hpPct: number;
  shieldPct: number;
  enemy: boolean;
  large: boolean;
  ranged: boolean;
  taunting: boolean;
  marked: boolean;
}

export interface Floater {
  /** Glyph indices into the font row. */
  glyphs: number[];
  /** Font row: dmg, crit, heal or miss. */
  kind: 'dmg' | 'crit' | 'heal' | 'miss';
  x: number;
  y: number;
  born: number;
}

export interface RenderFrame {
  seq: number;
  tick: number;
  scroll0: number;
  scroll1: number;
  units: RenderUnit[];
  floaters: Floater[];
  /** Real milliseconds per tick at the current speed. */
  tickMs: number;
}

export const MAX_UNITS = 8;
export const MAX_FLOATERS = 10;
const FLOATER_LIFE_TICKS = 10;
const STORE_INTERVAL_MS = 250;

export const renderFrame = makeMutable<RenderFrame>({
  seq: 0,
  tick: 0,
  scroll0: 0,
  scroll1: 0,
  units: [],
  floaters: [],
  tickMs: 100,
});

const glyphChars = atlas.glyphs.dmg.chars;
const toGlyphs = (text: string) => [...text].map((ch) => glyphChars.indexOf(ch)).filter((i) => i >= 0);

class GameRunner {
  battle = new Battle({ seed: `ashfall-${Date.now()}` });
  private stepper = new FixedStepper(() => this.tick());
  private prev: BattleSnapshot = this.battle.snapshot();
  private floaters: Floater[] = [];
  private log: LogLine[] = [];
  private lastStore = 0;
  private raf: number | null = null;
  private last = 0;
  private seq = 0;
  private started = false;

  start(): void {
    if (this.started) return;
    this.started = true;
    this.resume();
    AppState.addEventListener('change', (s) => (s === 'active' ? this.resume() : this.pause()));
  }

  setSpeed(speed: 1 | 2): void {
    this.stepper.speed = speed;
    useGame.setState({ speed });
    this.publish();
  }

  toggleSpeed(): void {
    this.setSpeed(this.stepper.speed === 1 ? 2 : 1);
  }

  private resume(): void {
    if (this.raf !== null) return;
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = now - this.last;
      this.last = now;
      this.stepper.update(dt);
      if (now - this.lastStore > STORE_INTERVAL_MS) {
        this.lastStore = now;
        this.pushStore();
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private pause(): void {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  private tick(): void {
    const events = this.battle.step();
    const snap = this.battle.snapshot();
    this.handleEvents(events, snap);
    this.publish(snap);
    this.prev = snap;
  }

  private publish(snap: BattleSnapshot = this.battle.snapshot()): void {
    const prevX = new Map(this.prev.units.map((u) => [u.uid, u.x]));
    const units = snap.units.slice(0, MAX_UNITS).map((u) => toRenderUnit(u, prevX.get(u.uid) ?? u.x));
    renderFrame.value = {
      seq: ++this.seq,
      tick: snap.tick,
      scroll0: this.prev.scroll <= snap.scroll ? this.prev.scroll : snap.scroll,
      scroll1: snap.scroll,
      units,
      floaters: this.floaters.slice(-MAX_FLOATERS),
      tickMs: this.stepper.tickMs,
    };
  }

  private handleEvents(events: BattleEvent[], snap: BattleSnapshot): void {
    const byUid = new Map(snap.units.map((u) => [u.uid, u]));
    const head = (uid: number) => {
      const u = byUid.get(uid);
      if (!u) return null;
      const size = u.large ? 40 : 24;
      return { x: u.x, y: u.y - size + 2 };
    };
    for (const e of events) {
      if (e.type === 'hit') {
        const p = head(e.tgt);
        // A hit fully soaked by a shield shows nothing; the shield bar shrinking says it.
        if (p && e.amount > 0) this.addFloater(String(e.amount), e.crit ? 'crit' : 'dmg', p.x, p.y, e.tick);
      } else if (e.type === 'miss') {
        const p = head(e.tgt);
        if (p) this.addFloater('MISS', 'miss', p.x, p.y, e.tick);
      } else if (e.type === 'heal' && e.amount > 0) {
        const p = head(e.tgt);
        if (p) this.addFloater(`+${e.amount}`, 'heal', p.x, p.y, e.tick);
      }
      const line = describe(e, byUid);
      if (line) this.log.push({ id: `${e.tick}-${this.log.length}-${e.type}`, text: line, tone: toneOf(e) });
    }
    if (this.log.length > 40) this.log = this.log.slice(-20);
    this.floaters = this.floaters.filter((f) => snap.tick - f.born < FLOATER_LIFE_TICKS);
  }

  private addFloater(text: string, kind: Floater['kind'], x: number, y: number, born: number): void {
    // Nudge stacked numbers so simultaneous hits on one target stay readable.
    const same = this.floaters.filter((f) => f.born === born && Math.abs(f.x - x) < 4).length;
    this.floaters.push({ glyphs: toGlyphs(text), kind, x: x + same * 3, y: y - same * 6, born });
  }

  private pushStore(): void {
    const b = this.battle;
    useGame.setState({
      wave: b.wave,
      phase: b.phase,
      level: b.squadLevel,
      scrap: b.scrap,
      kills: b.kills,
      squad: b.squad.map((u) => ({
        uid: u.uid,
        name: u.name,
        classId: u.def.id,
        className: SURVIVORS[u.def.id]?.name ?? u.def.name,
        role: roleOf(u.def.id),
        skill: SKILLS[u.def.skills[0] ?? '']?.name ?? '',
        hp: u.hp,
        maxHp: u.stats.maxHp,
        shield: u.statuses.find((s) => s.kind === 'shield')?.amount ?? 0,
        alive: u.alive,
        attack: Math.round(u.stats.attack),
        armor: Math.round(u.stats.armor),
        speed: u.stats.speed,
      })),
      log: this.log.slice(-8).reverse(),
    });
  }
}

function toRenderUnit(u: UnitSnapshot, x0: number): RenderUnit {
  return {
    sprite: u.sprite,
    x0,
    x1: u.x,
    y: u.y,
    anim: u.anim,
    animStart: u.animStart,
    lunge: u.lungeDx,
    alive: u.alive,
    hpPct: u.maxHp > 0 ? u.hp / u.maxHp : 0,
    shieldPct: u.maxHp > 0 ? Math.min(1, u.shield / u.maxHp) : 0,
    enemy: u.side === 'enemy',
    large: u.large,
    ranged: u.reach === 'ranged',
    taunting: u.taunting,
    marked: u.marked,
  };
}

function roleOf(classId: string): string {
  return { bulwark: 'Tank · Front', sharpshooter: 'Ranged DPS · Back', medic: 'Healer · Back' }[classId] ?? '';
}

function describe(e: BattleEvent, byUid: Map<number, UnitSnapshot>): string | null {
  const name = (uid: number) => byUid.get(uid)?.name ?? '?';
  switch (e.type) {
    case 'skill':
      return `${name(e.src)} used ${e.name}`;
    case 'death':
      return e.side === 'squad' ? `${name(e.uid)} is down!` : `${name(e.uid)} destroyed`;
    case 'waveStart':
      return `Wave ${e.wave}: moving out`;
    case 'waveClear':
      return `Wave ${e.wave} cleared (+${e.scrap} scrap)`;
    case 'levelUp':
      return `Squad reached level ${e.level}`;
    case 'wipe':
      return `Squad wiped on wave ${e.wave}`;
    case 'regroup':
      return `Regrouped, falling back to wave ${e.wave}`;
    default:
      return null;
  }
}

function toneOf(e: BattleEvent): LogLine['tone'] {
  if (e.type === 'wipe' || (e.type === 'death' && e.side === 'squad')) return 'bad';
  if (e.type === 'waveClear' || e.type === 'levelUp') return 'good';
  return 'plain';
}

export const runner = new GameRunner();
