import { TICK_MS } from './battle';

/**
 * Fixed-timestep scheduler: feed it real elapsed time, it steps whole ticks.
 * Caps catch-up so a long pause (app in background) does not freeze the UI;
 * real offline progress is handled separately.
 */
export class FixedStepper {
  private acc = 0;
  /** 1 = normal speed, 2 = double speed. */
  speed = 1;

  constructor(
    private readonly onTick: () => void,
    private readonly maxTicksPerUpdate = 5,
  ) {}

  get tickMs(): number {
    return TICK_MS / this.speed;
  }

  /** Returns how many ticks ran. */
  update(elapsedMs: number): number {
    this.acc += Math.max(0, elapsedMs);
    const step = this.tickMs;
    let ran = 0;
    while (this.acc >= step && ran < this.maxTicksPerUpdate) {
      this.acc -= step;
      this.onTick();
      ran++;
    }
    if (ran === this.maxTicksPerUpdate) this.acc = Math.min(this.acc, step);
    return ran;
  }

  /** Fraction of the way to the next tick, 0..1, for render interpolation. */
  get alpha(): number {
    return Math.min(1, this.acc / this.tickMs);
  }
}
