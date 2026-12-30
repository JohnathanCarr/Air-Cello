// One Euro filter (Casiez et al. 2012): low jitter when still, low lag when moving.
// Adapted from https://github.com/pokejaysim/air-strings (MIT). See THIRD_PARTY_NOTICES.md.

export interface OneEuroOptions {
  minCutoff: number;
  beta: number;
  dCutoff: number;
}

function smoothingFactor(cutoff: number, dt: number): number {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

export class OneEuro {
  private last: { time: number; raw: number; smooth: number; speed: number } | null = null;

  constructor(private readonly options: OneEuroOptions) {}

  reset(): void {
    this.last = null;
  }

  filter(value: number, timeSeconds: number): number {
    const last = this.last;
    if (!last) {
      this.last = { time: timeSeconds, raw: value, smooth: value, speed: 0 };
      return value;
    }
    const { minCutoff, beta, dCutoff } = this.options;
    const dt = Math.max(1e-3, timeSeconds - last.time);
    const rawSpeed = (value - last.raw) / dt;
    const speed = last.speed + smoothingFactor(dCutoff, dt) * (rawSpeed - last.speed);
    const cutoff = minCutoff + beta * Math.abs(speed);
    const smooth = last.smooth + smoothingFactor(cutoff, dt) * (value - last.smooth);
    this.last = { time: timeSeconds, raw: value, smooth, speed };
    return smooth;
  }
}
