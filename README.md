# Ashfall (working name)

A post-apocalyptic idle RPG for Android (iOS later). Phase 0 is the "feel" prototype:
a pure TypeScript battle engine plus a pixel-art battle strip that stays on top of every screen.

## What is here

| Path | What it is |
| --- | --- |
| `packages/engine` | Pure TS game engine, no React. Seeded RNG (sfc32), 10 Hz fixed-tick battle sim, 3 survivors, 4 enemy types, 3 skills, waves, Vitest tests. |
| `apps/mobile` | Expo SDK 58 app. Battle strip drawn with React Native Skia `Atlas` + Reanimated (interpolated to 60 fps on the UI thread), Expo Router tabs underneath, Zustand store. |
| `tools/make-placeholder-atlas.mjs` | Draws the placeholder sprite atlas from code (no licensed art yet). |
| `tools/balance-sim.ts` | Runs 30 minutes of game time per seed and prints progress and wipes. |

## Run it

```bash
npm install
npm test                     # engine tests
cd apps/mobile
npx expo start               # scan the QR code with Expo Go on your Android phone
npx expo start --web         # or watch it in a browser
```

Expo Go already includes Skia and Reanimated, so no custom build is needed for Phase 0.
(MMKV saves arrive in Phase 1 and will need a development build.)

## How the strip works

1. `GameRunner` (`apps/mobile/src/game/runner.ts`) steps the engine 10 times a second on the JS thread.
2. After each tick it publishes a small render frame (unit positions, animation, HP, floating numbers) into a Reanimated shared value.
3. `BattleStrip` reads that on the UI thread every frame, interpolates between the last two ticks, and fills one sprite buffer for a single Skia `Atlas` draw call (about 100 sprites: parallax background, units, HP bars, effects, numbers).
4. The strip sits above the tab navigator in the root layout, so it never unmounts while you switch tabs.

Double-tap the strip, or tap `1x`, to switch to 2x speed.

## Phase 0 gate

- The strip holds 60 fps on a low-end Android phone (needs a real-device check).
- Watching a fight is fun for 2 minutes.

## Placeholder rules in Phase 0

- Between waves the squad heals 25% and downed survivors get back up at 35% HP (stand-in for the Med Bay and wounds).
- A squad wipe falls back two waves and fully heals (no deaths yet).
- The squad levels up every 2 waves cleared.
