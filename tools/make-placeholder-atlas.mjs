// Generates the Phase 0 placeholder sprite atlas and its manifest.
// Everything is drawn from code so the prototype has no art licensing questions.
// Real art packs replace this later; the manifest format stays the same.
//
// Usage: node tools/make-placeholder-atlas.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outPng = path.join(root, 'apps/mobile/assets/atlas.png');
const outJson = path.join(root, 'apps/mobile/src/game/atlas.json');

// ------------------------------------------------------------------ palette
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];
const P = {
  outline: hex('#1a1412'),
  skin: hex('#d9a066'),
  skinDark: hex('#a86f45'),
  hair: hex('#4a3426'),
  steel: hex('#7d8a94'),
  steelDark: hex('#4f5961'),
  steelLight: hex('#b5c0c8'),
  denim: hex('#3f5873'),
  denimDark: hex('#2b3d52'),
  olive: hex('#6b7339'),
  oliveDark: hex('#474d24'),
  khaki: hex('#a89a6a'),
  white: hex('#e8e4d8'),
  whiteDark: hex('#b3ad9c'),
  red: hex('#b83a2e'),
  redDark: hex('#7a241c'),
  leather: hex('#6e4a2f'),
  leatherDark: hex('#4a3020'),
  boot: hex('#2e2520'),
  gun: hex('#2b2b2e'),
  wood: hex('#7a5532'),
  mutant: hex('#7fa14a'),
  mutantDark: hex('#4e6b2c'),
  mutantLight: hex('#b5cf7a'),
  purple: hex('#6a4a7a'),
  eye: hex('#ff4a2e'),
  yellow: hex('#f2c94c'),
  orange: hex('#f28c28'),
  green: hex('#6fcf4a'),
  blue: hex('#5ab0f2'),
  gray: hex('#9a9a9a'),
  black: hex('#141010'),
};

// ------------------------------------------------------------------ canvas helpers
class Canvas {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h * 4);
  }
  set(x, y, c) {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || !c) return;
    const i = (y * this.w + x) * 4;
    this.px.set(c, i);
  }
  get(x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return [0, 0, 0, 0];
    const i = (y * this.w + x) * 4;
    return [this.px[i], this.px[i + 1], this.px[i + 2], this.px[i + 3]];
  }
  rect(x, y, w, h, c) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  blit(src, dx, dy) {
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const c = src.get(x, y);
        if (c[3] > 0) this.set(dx + x, dy + y, c);
      }
  }
}

function outline(c) {
  const out = new Canvas(c.w, c.h);
  out.px.set(c.px);
  for (let y = 0; y < c.h; y++)
    for (let x = 0; x < c.w; x++) {
      if (c.get(x, y)[3] > 0) continue;
      const n = [c.get(x - 1, y), c.get(x + 1, y), c.get(x, y - 1), c.get(x, y + 1)];
      if (n.some((p) => p[3] > 0 && !(p[0] === P.outline[0] && p[1] === P.outline[1] && p[2] === P.outline[2]))) out.set(x, y, P.outline);
    }
  return out;
}

function mirror(c) {
  const out = new Canvas(c.w, c.h);
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) out.set(c.w - 1 - x, y, c.get(x, y));
  return out;
}

function tint(c, color, amount) {
  const out = new Canvas(c.w, c.h);
  for (let y = 0; y < c.h; y++)
    for (let x = 0; x < c.w; x++) {
      const p = c.get(x, y);
      if (p[3] === 0) continue;
      out.set(x, y, [0, 1, 2].map((k) => Math.round(p[k] + (color[k] - p[k]) * amount)).concat(255));
    }
  return out;
}

/** Rotate around the feet pivot (px, py) by deg, nearest neighbor. */
function rotate(c, deg, px, py) {
  const out = new Canvas(c.w, c.h);
  const r = (deg * Math.PI) / 180;
  const cs = Math.cos(r);
  const sn = Math.sin(r);
  for (let y = 0; y < c.h; y++)
    for (let x = 0; x < c.w; x++) {
      const dx = x - px;
      const dy = y - py;
      const sx = Math.round(px + dx * cs + dy * sn);
      const sy = Math.round(py - dx * sn + dy * cs);
      const p = c.get(sx, sy);
      if (p[3] > 0) out.set(x, y, p);
    }
  return out;
}

// ------------------------------------------------------------------ humanoid survivors (24x24, facing right)
// pose: { bob, legA, legB, lean, arm: 'down'|'forward'|'up'|'back', flash }
function humanoid(look, pose) {
  const c = new Canvas(24, 24);
  const bob = pose.bob ?? 0;
  const lean = pose.lean ?? 0;
  const baseX = 9 + lean;
  const feetY = 22;
  // legs
  const leg = (dx, lift) => {
    c.rect(baseX + dx, feetY - 5 - lift, 2, 4, look.pants);
    c.rect(baseX + dx, feetY - 1 - lift, 3, 1, P.boot);
  };
  leg(0 + (pose.legA ?? 0), pose.liftA ?? 0);
  leg(3 + (pose.legB ?? 0), pose.liftB ?? 0);
  // torso
  const ty = feetY - 12 + bob;
  c.rect(baseX - 1, ty, 7, 7, look.body);
  c.rect(baseX - 1, ty + 5, 7, 2, look.bodyDark);
  if (look.cross) {
    c.rect(baseX + 2, ty + 1, 1, 3, P.red);
    c.rect(baseX + 1, ty + 2, 3, 1, P.red);
  }
  // head
  const hy = ty - 5;
  c.rect(baseX, hy, 5, 5, P.skin);
  c.rect(baseX + 3, hy + 2, 1, 1, P.black); // eye
  c.rect(baseX, hy + 4, 5, 1, P.skinDark);
  if (look.helmet) c.rect(baseX - 1, hy - 1, 7, 2, look.helmet);
  else c.rect(baseX - 1, hy - 1, 6, 2, look.hair ?? P.hair);
  if (look.band) c.rect(baseX - 1, hy + 1, 6, 1, look.band);
  // arm + weapon
  const ax = baseX + 3;
  const ay = ty + 2;
  look.weapon(c, ax, ay, pose.arm ?? 'down', pose.flash);
  if (look.shield) look.shield(c, baseX, ty, pose.arm ?? 'down');
  return c;
}

const rifle = (c, ax, ay, arm, flash) => {
  const y = arm === 'back' ? ay - 1 : ay;
  c.rect(ax, y, 2, 2, P.skin);
  c.rect(ax - 2, y + 1, 12, 1, P.gun);
  c.rect(ax - 3, y + 1, 3, 2, P.wood);
  c.rect(ax + 4, y, 2, 1, P.gun);
  if (flash) {
    c.rect(ax + 10, y, 2, 3, P.yellow);
    c.rect(ax + 12, y + 1, 1, 1, P.orange);
  }
};
const pistol = (c, ax, ay, arm, flash) => {
  if (arm === 'up') {
    c.rect(ax, ay - 5, 2, 5, P.skin);
    c.rect(ax - 1, ay - 8, 4, 3, P.green);
    c.rect(ax, ay - 9, 2, 1, P.mutantLight);
    return;
  }
  const y = arm === 'forward' ? ay : ay + 2;
  c.rect(ax, y, arm === 'forward' ? 5 : 2, 2, P.skin);
  if (arm === 'forward') {
    c.rect(ax + 5, y, 3, 1, P.gun);
    if (flash) c.rect(ax + 8, y - 1, 2, 2, P.yellow);
  } else {
    c.rect(ax + 1, y + 2, 2, 2, P.gun);
  }
};
const baton = (c, ax, ay, arm) => {
  if (arm === 'back') {
    c.rect(ax - 2, ay - 1, 2, 2, P.skin);
    c.rect(ax - 4, ay - 6, 1, 6, P.steelDark);
  } else if (arm === 'forward') {
    c.rect(ax, ay, 5, 2, P.skin);
    c.rect(ax + 5, ay - 1, 6, 2, P.steelDark);
  } else if (arm === 'up') {
    c.rect(ax, ay - 4, 2, 4, P.skin);
    c.rect(ax + 1, ay - 9, 1, 5, P.steelDark);
  } else {
    c.rect(ax, ay + 2, 2, 3, P.skin);
    c.rect(ax + 1, ay + 5, 1, 4, P.steelDark);
  }
};
const riotShield = (c, bx, ty, arm) => {
  const x = bx + (arm === 'forward' ? 9 : 6);
  c.rect(x, ty - 2, 3, 11, P.steelLight);
  c.rect(x + 1, ty - 1, 1, 9, P.steel);
  c.rect(x, ty + 2, 3, 1, P.steelDark);
};

const LOOKS = {
  bulwark: { body: P.steel, bodyDark: P.steelDark, pants: P.denimDark, helmet: P.steelDark, weapon: baton, shield: riotShield },
  sharpshooter: { body: P.olive, bodyDark: P.oliveDark, pants: P.khaki, hair: P.hair, band: P.oliveDark, weapon: rifle },
  medic: { body: P.white, bodyDark: P.whiteDark, pants: P.denim, hair: P.leather, cross: true, weapon: pistol },
};

function survivorFrames(look) {
  const H = (pose) => outline(humanoid(look, pose));
  const idle = [H({}), H({ bob: 1 })];
  const walk = [
    H({ legA: -1, legB: 1, liftB: 1 }),
    H({ bob: 1 }),
    H({ legA: 1, legB: -1, liftA: 1 }),
    H({ bob: 1 }),
  ];
  const attack = [H({ lean: -1, arm: 'back' }), H({ lean: 1, arm: 'forward', flash: true }), H({ arm: 'forward' })];
  const cast = [H({ arm: 'up' }), H({ arm: 'up', bob: -1 }), H({ arm: 'up' })];
  const hit = [tint(H({ lean: -1 }), P.white, 0.6)];
  const base = H({});
  const death = [rotate(base, -20, 11, 21), rotate(base, -50, 11, 21), rotate(base, -80, 11, 22), tint(rotate(base, -90, 11, 22), P.black, 0.35)];
  return { idle, walk, attack, cast, hit, death };
}

// ------------------------------------------------------------------ enemies (drawn facing right, then mirrored)
function raider(pose) {
  const look = { body: P.leather, bodyDark: P.leatherDark, pants: P.denimDark, band: P.red, hair: P.black, weapon: baton };
  return humanoid(look, pose);
}

function crawler({ step = 0, bob = 0, lunge = 0, open = false }) {
  const c = new Canvas(24, 24);
  const x = 5 + lunge;
  const y = 14 + bob;
  c.rect(x, y, 12, 6, P.mutant);
  c.rect(x + 1, y - 1, 9, 1, P.mutant);
  c.rect(x, y + 4, 12, 2, P.mutantDark);
  c.rect(x + 2, y + 1, 2, 1, P.mutantLight);
  c.rect(x + 6, y, 2, 1, P.mutantLight);
  // head
  c.rect(x + 11, y - 1, 5, 5, P.mutant);
  c.rect(x + 14, y, 1, 1, P.eye);
  if (open) c.rect(x + 14, y + 2, 3, 2, P.redDark);
  // legs
  const legs = [0, 3, 7, 10];
  legs.forEach((lx, i) => {
    const off = (i + step) % 2 === 0 ? 0 : 1;
    c.rect(x + lx + off, y + 6, 1, 2, P.mutantDark);
  });
  return c;
}

function drone({ bob = 0, blade = 0, flash = false }) {
  const c = new Canvas(24, 24);
  const x = 5;
  const y = 7 + bob;
  c.rect(x, y + 3, 12, 6, P.steel);
  c.rect(x, y + 7, 12, 2, P.steelDark);
  c.rect(x + 8, y + 4, 3, 3, P.black);
  c.rect(x + 9, y + 5, 1, 1, P.eye);
  c.rect(x + 2, y + 4, 3, 1, P.steelLight);
  // rotor
  c.rect(x + 5, y + 1, 2, 2, P.steelDark);
  if (blade === 0) c.rect(x - 1, y, 14, 1, P.gray);
  else c.rect(x + 3, y, 6, 1, P.gray);
  // gun
  c.rect(x + 12, y + 7, 4, 1, P.gun);
  if (flash) c.rect(x + 16, y + 6, 2, 3, P.yellow);
  // shadow-ish thruster glow
  c.rect(x + 4, y + 9, 4, 1, P.orange);
  return c;
}

function brute({ bob = 0, arm = 'down', lean = 0 }) {
  const c = new Canvas(40, 40);
  const x = 10 + lean;
  const feet = 38;
  // legs
  c.rect(x + 3, feet - 9, 5, 8, P.purple);
  c.rect(x + 13, feet - 9, 5, 8, P.purple);
  c.rect(x + 2, feet - 2, 7, 2, P.boot);
  c.rect(x + 12, feet - 2, 7, 2, P.boot);
  // torso
  const ty = feet - 24 + bob;
  c.rect(x, ty, 22, 16, P.mutant);
  c.rect(x, ty + 12, 22, 4, P.mutantDark);
  c.rect(x + 4, ty + 3, 6, 2, P.mutantLight);
  c.rect(x + 13, ty + 6, 4, 3, P.mutantLight);
  // head
  c.rect(x + 14, ty - 6, 8, 7, P.mutant);
  c.rect(x + 19, ty - 4, 2, 2, P.eye);
  c.rect(x + 17, ty - 1, 5, 1, P.redDark);
  // arm
  if (arm === 'up') {
    c.rect(x + 18, ty - 12, 5, 12, P.mutant);
    c.rect(x + 17, ty - 16, 8, 5, P.mutantDark);
  } else if (arm === 'forward') {
    c.rect(x + 20, ty + 2, 14, 5, P.mutant);
    c.rect(x + 32, ty, 6, 8, P.mutantDark);
  } else {
    c.rect(x + 20, ty + 2, 5, 14, P.mutant);
    c.rect(x + 19, ty + 15, 7, 5, P.mutantDark);
  }
  return c;
}

function enemyFrames(kind) {
  const O = (c) => mirror(outline(c));
  if (kind === 'raider') {
    const H = (p) => O(raider(p));
    const base = raider({});
    return {
      idle: [H({}), H({ bob: 1 })],
      walk: [H({ legA: -1, legB: 1, liftB: 1 }), H({ bob: 1 }), H({ legA: 1, legB: -1, liftA: 1 }), H({ bob: 1 })],
      attack: [H({ lean: -1, arm: 'up' }), H({ lean: 1, arm: 'forward' }), H({ arm: 'forward' })],
      cast: [H({ arm: 'up' }), H({ arm: 'up' }), H({ arm: 'up' })],
      hit: [tint(H({ lean: -1 }), P.white, 0.6)],
      death: deathFrames(O(base), 12, 21),
    };
  }
  if (kind === 'crawler') {
    const H = (p) => O(crawler(p));
    return {
      idle: [H({}), H({ bob: 1 })],
      walk: [H({ step: 0 }), H({ step: 1, bob: 1 }), H({ step: 0 }), H({ step: 1, bob: 1 })],
      attack: [H({ lunge: -2, open: true }), H({ lunge: 3, open: true }), H({ lunge: 1 })],
      cast: [H({}), H({}), H({})],
      hit: [tint(H({ lunge: -1 }), P.white, 0.6)],
      // Crawlers collapse flat and darken instead of tipping over.
      death: [H({ bob: 1 }), tint(H({ bob: 2 }), P.black, 0.15), tint(H({ bob: 3 }), P.black, 0.3), tint(H({ bob: 3 }), P.black, 0.45)],
    };
  }
  if (kind === 'drone') {
    const H = (p) => O(drone(p));
    return {
      idle: [H({ blade: 0 }), H({ blade: 1, bob: 1 })],
      walk: [H({ blade: 0 }), H({ blade: 1, bob: 1 }), H({ blade: 0, bob: 1 }), H({ blade: 1 })],
      attack: [H({ blade: 0 }), H({ blade: 1, flash: true }), H({ blade: 0 })],
      cast: [H({}), H({}), H({})],
      hit: [tint(H({ blade: 1 }), P.white, 0.6)],
      // Drones drop out of the air instead of tipping over.
      death: [H({ blade: 1, bob: 3 }), H({ blade: 1, bob: 6 }), tint(H({ blade: 1, bob: 9 }), P.black, 0.2), tint(H({ blade: 1, bob: 10 }), P.black, 0.4)],
    };
  }
  // brute (40x40)
  const H = (p) => O(brute(p));
  return {
    idle: [H({}), H({ bob: 1 })],
    walk: [H({}), H({ bob: 1 }), H({}), H({ bob: 1 })],
    attack: [H({ arm: 'up', lean: -1 }), H({ arm: 'forward', lean: 2 }), H({ arm: 'forward' })],
    cast: [H({ arm: 'up' }), H({ arm: 'up' }), H({ arm: 'up' })],
    hit: [tint(H({ lean: -1 }), P.white, 0.6)],
    death: deathFrames(O(brute({})), 20, 38),
  };
}

function deathFrames(base, px, py) {
  // Enemies face left, so they fall backwards to the right.
  return [rotate(base, 20, px, py), rotate(base, 50, px, py), rotate(base, 80, px, py), tint(rotate(base, 90, px, py), P.black, 0.35)];
}

// ------------------------------------------------------------------ small sprites
const FONT = {
  0: ['111', '101', '101', '101', '111'],
  1: ['010', '110', '010', '010', '111'],
  2: ['111', '001', '111', '100', '111'],
  3: ['111', '001', '011', '001', '111'],
  4: ['101', '101', '111', '001', '001'],
  5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'],
  7: ['111', '001', '010', '010', '010'],
  8: ['111', '101', '111', '101', '111'],
  9: ['111', '101', '111', '001', '111'],
  '+': ['000', '010', '111', '010', '000'],
  M: ['101', '111', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'],
  S: ['111', '100', '111', '001', '111'],
};
const GLYPHS = Object.keys(FONT);

function glyph(ch, color) {
  // 3x5 glyph plus a 1px dark outline -> 5x7 cell
  const c = new Canvas(5, 7);
  FONT[ch].forEach((row, y) => [...row].forEach((b, x) => b === '1' && c.set(x + 1, y + 1, color)));
  return outline(c);
}

// ------------------------------------------------------------------ backgrounds (320x96, tile horizontally)
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sky() {
  const c = new Canvas(320, 96);
  const top = hex('#5b4a5e');
  const mid = hex('#b8735a');
  const low = hex('#e0a96d');
  for (let y = 0; y < 96; y++) {
    const t = y / 95;
    const [a, b, k] = t < 0.6 ? [top, mid, t / 0.6] : [mid, low, (t - 0.6) / 0.4];
    // Banded gradient (no dithering noise) keeps the pixel look.
    const kk = Math.floor(k * 6) / 6;
    const col = [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * kk)).concat(255);
    for (let x = 0; x < 320; x++) c.set(x, y, col);
  }
  // A pale sun disk behind the haze.
  for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) if (x * x + y * y <= 64) c.set(240 + x, 34 + y, hex('#f2d29b'));
  return c;
}

function skyline() {
  const c = new Canvas(320, 96);
  const r = seeded(11);
  const col = hex('#6b4f55');
  const win = hex('#7d5e60');
  let x = 0;
  while (x < 320) {
    const w = 10 + Math.floor(r() * 18);
    const h = 18 + Math.floor(r() * 34);
    const top = 70 - h;
    for (let i = 0; i < w; i++) for (let y = top; y < 96; y++) c.set((x + i) % 320, y, col);
    // broken top
    for (let i = 0; i < w; i += 2) if (r() < 0.5) c.set((x + i) % 320, top - 1, col);
    for (let wy = top + 3; wy < 68; wy += 5) for (let wx = 2; wx < w - 2; wx += 4) if (r() < 0.35) c.set((x + wx) % 320, wy, win);
    x += w + Math.floor(r() * 6);
  }
  return c;
}

function ruins() {
  const c = new Canvas(320, 96);
  const r = seeded(23);
  const col = hex('#4a3a3c');
  const dark = hex('#3a2c2e');
  let x = 4;
  while (x < 316) {
    const w = 14 + Math.floor(r() * 20);
    const h = 12 + Math.floor(r() * 22);
    const top = 78 - h;
    for (let i = 0; i < w; i++) {
      // jagged, collapsed roofline
      const jag = Math.floor(Math.abs(Math.sin((i + x) * 0.9)) * 4 * r());
      for (let y = top + jag; y < 96; y++) c.set((x + i) % 320, y, i % 7 === 0 ? dark : col);
    }
    // girders sticking out
    if (r() < 0.6) for (let i = 0; i < 6; i++) c.set((x + w + i) % 320, top + 2 + Math.floor(i / 2), dark);
    x += w + 10 + Math.floor(r() * 26);
  }
  return c;
}

function ground() {
  const c = new Canvas(320, 96);
  const r = seeded(37);
  const dirt = hex('#3b2f2a');
  const dirtLight = hex('#5a4638');
  const crack = hex('#2a211d');
  for (let y = 74; y < 96; y++) for (let x = 0; x < 320; x++) c.set(x, y, dirt);
  for (let x = 0; x < 320; x++) c.set(x, 74, dirtLight);
  for (let i = 0; i < 60; i++) {
    const x = Math.floor(r() * 320);
    const y = 76 + Math.floor(r() * 19);
    c.set(x, y, r() < 0.5 ? dirtLight : crack);
    c.set((x + 1) % 320, y, r() < 0.5 ? dirtLight : crack);
  }
  // rubble chunks and a few rusted barrels in the foreground
  for (let i = 0; i < 10; i++) {
    const x = Math.floor(r() * 300);
    const w = 3 + Math.floor(r() * 5);
    for (let j = 0; j < w; j++) for (let k = 0; k < 2 + (j % 2); k++) c.set((x + j) % 320, 74 - k, hex('#5e5048'));
  }
  for (const bx of [60, 210]) {
    c.rect(bx, 66, 6, 8, hex('#8a4a2a'));
    c.rect(bx, 68, 6, 1, hex('#5a2e1a'));
    c.rect(bx, 71, 6, 1, hex('#5a2e1a'));
  }
  return c;
}

// ------------------------------------------------------------------ pack
const W = 1024;
const atlas = new Canvas(W, 1024);
const manifest = { width: W, height: 0, units: {}, glyphs: {}, misc: {}, bg: {} };
let cursorY = 0;

const ANIMS = ['idle', 'walk', 'attack', 'cast', 'hit', 'death'];
// Frames per second for each animation (sim runs at 10 ticks/s).
const FPS = { idle: 3, walk: 8, attack: 7.5, cast: 6, hit: 10, death: 8 };

function packUnit(name, frames, size) {
  const entry = { size, anims: {} };
  let x = 0;
  for (const anim of ANIMS) {
    const list = frames[anim];
    entry.anims[anim] = { x, y: cursorY, n: list.length, fps: FPS[anim], loop: anim === 'idle' || anim === 'walk' };
    for (const f of list) {
      atlas.blit(f, x, cursorY);
      x += size;
    }
  }
  manifest.units[name] = entry;
  cursorY += size;
}

for (const [name, look] of Object.entries(LOOKS)) packUnit(name, survivorFrames(look), 24);
for (const kind of ['raider', 'crawler', 'drone']) packUnit(kind, enemyFrames(kind), 24);
packUnit('brute', enemyFrames('brute'), 40);

// glyphs: three color rows (damage white, crit yellow, heal green) and gray for misses
const glyphColors = { dmg: P.white, crit: P.yellow, heal: P.green, miss: P.gray };
for (const [k, color] of Object.entries(glyphColors)) {
  manifest.glyphs[k] = { y: cursorY, x: 0, w: 5, h: 7, chars: GLYPHS.join('') };
  GLYPHS.forEach((ch, i) => atlas.blit(glyph(ch, color), i * 5, cursorY));
  cursorY += 7;
}

// misc small sprites
let mx = 0;
const addMisc = (name, c) => {
  atlas.blit(c, mx, cursorY);
  manifest.misc[name] = { x: mx, y: cursorY, w: c.w, h: c.h };
  mx += c.w + 1;
};
const solid = (w, h, color) => {
  const c = new Canvas(w, h);
  c.rect(0, 0, w, h, color);
  return c;
};
addMisc('barBg', solid(16, 2, P.black));
addMisc('barSquad', solid(16, 2, P.green));
addMisc('barEnemy', solid(16, 2, P.red));
addMisc('barShield', solid(16, 2, P.blue));
const shadow = new Canvas(14, 3);
shadow.rect(2, 0, 10, 3, [0, 0, 0, 90]);
shadow.rect(0, 1, 14, 1, [0, 0, 0, 90]);
addMisc('shadow', shadow);
const shadowBig = new Canvas(26, 4);
shadowBig.rect(3, 0, 20, 4, [0, 0, 0, 90]);
shadowBig.rect(0, 1, 26, 2, [0, 0, 0, 90]);
addMisc('shadowBig', shadowBig);
const taunt = new Canvas(5, 7);
taunt.rect(2, 1, 1, 3, P.orange);
taunt.rect(2, 5, 1, 1, P.orange);
addMisc('taunt', outline(taunt));
const mark = new Canvas(7, 7);
mark.rect(3, 0, 1, 7, P.red);
mark.rect(0, 3, 7, 1, P.red);
mark.set(3, 3, [0, 0, 0, 0]);
addMisc('mark', mark);
const spark = new Canvas(7, 7);
[[3, 0], [3, 1], [3, 5], [3, 6], [0, 3], [1, 3], [5, 3], [6, 3], [2, 2], [4, 4], [2, 4], [4, 2], [3, 3]].forEach(([x, y]) => spark.set(x, y, P.yellow));
addMisc('spark', spark);
const plus = new Canvas(7, 7);
plus.rect(2, 0, 3, 7, P.green);
plus.rect(0, 2, 7, 3, P.green);
addMisc('healFx', outline(plus));
cursorY += 16;

// backgrounds: one 320x96 band per layer
for (const [name, fn] of Object.entries({ sky, skyline, ruins, ground })) {
  atlas.blit(fn(), 0, cursorY);
  manifest.bg[name] = { x: 0, y: cursorY, w: 320, h: 96 };
  cursorY += 96;
}
manifest.height = cursorY;

// crop and write
const png = new PNG({ width: W, height: cursorY });
png.data = Buffer.from(atlas.px.subarray(0, W * cursorY * 4));
fs.mkdirSync(path.dirname(outPng), { recursive: true });
fs.mkdirSync(path.dirname(outJson), { recursive: true });
fs.writeFileSync(outPng, PNG.sync.write(png));
fs.writeFileSync(outJson, JSON.stringify(manifest, null, 2) + '\n');
console.log(`atlas ${W}x${cursorY} -> ${path.relative(root, outPng)}`);
