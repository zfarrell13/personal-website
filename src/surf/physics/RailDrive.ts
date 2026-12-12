import { DEG } from '../math/scalar';

/**
 * A turn earns drive by crossing the face, setting a rail, then releasing into
 * the next line. Measure the excursion in fractions of the local wave height.
 * After a bottom turn, only a top turn can reload the rail (and vice versa).
 */
export class RailDrive {
  private high = 0;
  private low = 1;
  private last = 0;
  private held = 0;
  private sweep = 0;

  reset(): void {
    this.high = this.held = this.last = this.sweep = 0;
    this.low = 1;
  }

  /** +1 bottom turn, −1 top turn, 0 no release. Positive angles point up the face. */
  step(height: number, key: number, rotation: number, line: number): -1 | 0 | 1 {
    this.high = Math.max(this.high, height);
    this.low = Math.min(this.low, height);
    const releasing = key === 0 && this.held !== 0;
    const swept = this.sweep;
    if (key !== this.held) this.sweep = 0;
    this.held = key;
    this.sweep += rotation;
    if (!releasing || Math.abs(swept) < 10 * DEG || Math.abs(swept) > 95 * DEG) return 0;
    const dir = swept > 0 ? 1 : -1;
    if (dir === this.last || dir * line < -1 * DEG || dir * line > 38 * DEG) return 0;
    if (dir > 0 ? height > 0.42 || this.high - height < 0.32 : height < 0.58 || height - this.low < 0.32) return 0;
    this.high = this.low = height;
    this.last = dir;
    return dir;
  }
}
