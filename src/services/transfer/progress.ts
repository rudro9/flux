export interface Progress { transferred: number; total: number; fraction: number; bytesPerSecond: number; etaSeconds: number | null }

/** Speed is measured over a sliding window so it reacts to changes but doesn't jitter. */
export class ProgressTracker {
  private samples: Array<[number, number]> = [];
  private transferred = 0;

  constructor(readonly total: number, private now: () => number = () => performance.now(), private windowMs = 3000) {
    this.samples.push([now(), 0]);
  }

  add(bytes: number): void {
    this.transferred += bytes;
    const t = this.now();
    this.samples.push([t, this.transferred]);
    while (this.samples.length > 2 && t - this.samples[0][0] > this.windowMs) this.samples.shift();
  }

  snapshot(): Progress {
    const [t0, b0] = this.samples[0];
    const [t1, b1] = this.samples[this.samples.length - 1];
    const dt = (t1 - t0) / 1000;
    const bytesPerSecond = dt > 0 ? (b1 - b0) / dt : 0;
    const remaining = this.total - this.transferred;
    return {
      transferred: this.transferred,
      total: this.total,
      fraction: this.total === 0 ? 1 : this.transferred / this.total,
      bytesPerSecond,
      etaSeconds: remaining <= 0 ? 0 : bytesPerSecond > 0 ? remaining / bytesPerSecond : null,
    };
  }
}
