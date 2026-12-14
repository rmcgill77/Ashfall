import React from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import {
  Atlas,
  Canvas,
  FilterMode,
  Group,
  MipmapMode,
  useImage,
  useRSXformBuffer,
  useRectBuffer,
} from '@shopify/react-native-skia';
import { useDerivedValue, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import atlas from '../game/atlas.json';
import { MAX_FLOATERS, MAX_UNITS, renderFrame } from '../game/runner';

export const STRIP_W = 320;
export const STRIP_H = 96;

// Sprite slots, in draw order (back to front).
const BG_SLOTS = 7; // sky + 2 copies each of skyline, ruins, ground
const PER_UNIT = 7; // shadow, body, hp bg, hp fill, shield, icon, fx
const GLYPHS_PER_FLOATER = 5;
const UNIT_BASE = BG_SLOTS;
const FLOATER_BASE = UNIT_BASE + MAX_UNITS * PER_UNIT;
const SPRITE_COUNT = FLOATER_BASE + MAX_FLOATERS * GLYPHS_PER_FLOATER;
/** Each slot: sx, sy, sw, sh, scale, tx, ty */
const STRIDE = 7;

const FLOATER_LIFE = 10;
const PARALLAX = [0.25, 0.5, 1];

const sampling = { filter: FilterMode.Nearest, mipmap: MipmapMode.None };

/**
 * Integer scale in device pixels so the pixel art stays crisp,
 * expressed in layout units (dp).
 */
export function stripScale(widthDp: number): number {
  const ratio = PixelRatio.get();
  const devicePx = widthDp * ratio;
  const factor = Math.max(1, Math.floor(devicePx / STRIP_W));
  return factor / ratio;
}

export default function BattleStrip({ width }: { width: number }) {
  const image = useImage(require('../../assets/atlas.png'));
  const scale = stripScale(width);
  const drawW = STRIP_W * scale;
  const drawH = STRIP_H * scale;

  // UI-thread clock: interpolate from the previous tick to the current one.
  const clock = useSharedValue({ now: 0, seq: -1, arrived: 0, renderTick: 0 });
  useFrameCallback((info) => {
    const dt = info.timeSincePreviousFrame ?? 16;
    const f = renderFrame.value;
    const c = clock.value;
    const now = c.now + dt;
    let { seq, arrived } = c;
    if (f.seq !== seq) {
      seq = f.seq;
      arrived = now;
    }
    const alpha = Math.min(1, (now - arrived) / f.tickMs);
    clock.value = { now, seq, arrived, renderTick: f.tick - 1 + alpha };
  });

  const layout = useDerivedValue(() => {
    const out = new Array<number>(SPRITE_COUNT * STRIDE).fill(0);
    const f = renderFrame.value;
    const rt = clock.value.renderTick;
    const alpha = Math.max(0, Math.min(1, rt - (f.tick - 1)));
    let slot = 0;
    const put = (sx: number, sy: number, sw: number, sh: number, tx: number, ty: number) => {
      const o = slot * STRIDE;
      out[o] = sx;
      out[o + 1] = sy;
      out[o + 2] = sw;
      out[o + 3] = sh;
      out[o + 4] = 1;
      out[o + 5] = Math.round(tx);
      out[o + 6] = Math.round(ty);
      slot++;
    };
    const skip = () => {
      slot++;
    };

    // Background: static sky, then three parallax layers drawn twice to wrap.
    const scroll = f.scroll0 + (f.scroll1 - f.scroll0) * alpha;
    const bg = atlas.bg;
    put(bg.sky.x, bg.sky.y, bg.sky.w, bg.sky.h, 0, 0);
    const layers = [bg.skyline, bg.ruins, bg.ground];
    for (let i = 0; i < 3; i++) {
      const l = layers[i];
      const off = -((scroll * PARALLAX[i]) % STRIP_W);
      put(l.x, l.y, l.w, l.h, off, 0);
      put(l.x, l.y, l.w, l.h, off + STRIP_W, 0);
    }

    // Units: dead ones first so the living draw on top; then by y for depth.
    const order = f.units
      .map((u, i) => i)
      .sort((a, b) => {
        const ua = f.units[a];
        const ub = f.units[b];
        if (ua.alive !== ub.alive) return ua.alive ? 1 : -1;
        return ua.y - ub.y;
      });
    const misc = atlas.misc;
    const units = atlas.units as Record<
      string,
      { size: number; anims: Record<string, { x: number; y: number; n: number; fps: number; loop: boolean }> }
    >;
    for (let k = 0; k < MAX_UNITS; k++) {
      slot = UNIT_BASE + k * PER_UNIT;
      if (k >= order.length) continue;
      const u = f.units[order[k]];
      const def = units[u.sprite];
      if (!def) continue;
      const size = def.size;
      const anim = def.anims[u.anim] ?? def.anims.idle;
      const age = Math.max(0, rt - u.animStart);
      let frame = Math.floor((age * anim.fps) / 10);
      frame = anim.loop ? frame % anim.n : Math.min(frame, anim.n - 1);

      let x = u.x0 + (u.x1 - u.x0) * alpha;
      if (u.anim === 'attack' && u.lunge !== 0) {
        const p = Math.min(1, age / 4);
        x += u.lunge * Math.sin(Math.PI * p);
      }
      const feet = size === 40 ? 38 : 22;
      const left = x - size / 2;
      const top = u.y - feet;

      const sh = size === 40 ? misc.shadowBig : misc.shadow;
      put(sh.x, sh.y, sh.w, sh.h, x - sh.w / 2, u.y - 1);
      put(anim.x + frame * size, anim.y, size, size, left, top);

      if (u.alive) {
        const barY = top + (size === 40 ? 4 : 2) - 4;
        const barX = x - 8;
        put(misc.barBg.x, misc.barBg.y, 16, 2, barX, barY);
        const fill = u.enemy ? misc.barEnemy : misc.barSquad;
        const w = Math.max(1, Math.round(16 * u.hpPct));
        put(fill.x, fill.y, w, 2, barX, barY);
        if (u.shieldPct > 0) {
          put(misc.barShield.x, misc.barShield.y, Math.max(1, Math.round(16 * u.shieldPct)), 1, barX, barY + 2);
        } else skip();
        if (u.taunting) put(misc.taunt.x, misc.taunt.y, misc.taunt.w, misc.taunt.h, x - 2, barY - 8);
        else if (u.marked) put(misc.mark.x, misc.mark.y, misc.mark.w, misc.mark.h, x - 3, top + size / 2 - 3);
        else skip();
        // Muzzle flash or cast sparkle.
        if (u.anim === 'attack' && u.ranged && age < 2) {
          const dir = u.enemy ? -1 : 1;
          put(misc.spark.x, misc.spark.y, misc.spark.w, misc.spark.h, x + dir * 12 - 3, top + 10);
        } else if (u.anim === 'cast' && age < 4) {
          const fx = u.sprite === 'medic' ? misc.healFx : misc.spark;
          put(fx.x, fx.y, fx.w, fx.h, x - 3, barY - 10 - Math.floor(age));
        }
      }
    }

    // Floating combat numbers.
    const g = atlas.glyphs;
    for (let i = 0; i < MAX_FLOATERS; i++) {
      slot = FLOATER_BASE + i * GLYPHS_PER_FLOATER;
      if (i >= f.floaters.length) continue;
      const fl = f.floaters[i];
      const age = rt - fl.born;
      if (age < 0 || age > FLOATER_LIFE) continue;
      const row = g[fl.kind];
      const n = Math.min(GLYPHS_PER_FLOATER, fl.glyphs.length);
      const startX = fl.x - (n * 4) / 2;
      const y = fl.y - 6 - age * 1.2 - (age < 2 ? (2 - age) * 1.5 : 0);
      for (let j = 0; j < n; j++) {
        put(row.x + fl.glyphs[j] * row.w, row.y, row.w, row.h, startX + j * 4, y);
      }
    }
    return out;
  });

  const sprites = useRectBuffer(SPRITE_COUNT, (rect, i) => {
    'worklet';
    const l = layout.value;
    const o = i * STRIDE;
    rect.setXYWH(l[o], l[o + 1], l[o + 2], l[o + 3]);
  });
  const transforms = useRSXformBuffer(SPRITE_COUNT, (xf, i) => {
    'worklet';
    const l = layout.value;
    const o = i * STRIDE;
    // Hidden slots have scale 0.
    xf.set(l[o + 4], 0, l[o + 5], l[o + 6]);
  });

  return (
    <View style={[styles.wrap, { height: drawH }]}>
      <Canvas style={{ width: drawW, height: drawH }}>
        <Group transform={[{ scale }]}>
          <Atlas image={image} sprites={sprites} transforms={transforms} sampling={sampling} />
        </Group>
      </Canvas>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    alignItems: 'center',
    backgroundColor: '#141010',
  },
});
