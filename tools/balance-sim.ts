// Quick balance check: how far does the default squad get, and how often does it wipe?
// Run with: npm run sim
import { Battle } from '../packages/engine/src';

for (const seed of ['a', 'b', 'c', 'd', 'e']) {
  const b = new Battle({ seed });
  let wipes = 0;
  let clears = 0;
  const waveAt: number[] = [];
  let fightTicks = 0;
  let fights = 0;
  let fightStart = 0;
  for (let t = 1; t <= 30 * 60 * 10; t++) {
    const prev = b.phase;
    for (const e of b.step()) {
      if (e.type === 'wipe') wipes++;
      if (e.type === 'waveClear') clears++;
    }
    if (prev !== 'fight' && b.phase === 'fight') fightStart = t;
    if (prev === 'fight' && b.phase !== 'fight') { fightTicks += t - fightStart; fights++; }
    if (t % (5 * 60 * 10) === 0) waveAt.push(b.wave);
  }
  console.log(`seed ${seed}: clears ${clears}, wipes ${wipes}, wave every 5 min ${waveAt.join(' ')}, level ${b.squadLevel}, avg fight ${(fightTicks / fights / 10).toFixed(1)}s`);
}
