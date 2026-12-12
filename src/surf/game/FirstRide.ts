import { clamp, DEG } from '../math/scalar';
import { faceYaw } from '../physics/faceYaw';
import type { SurferInput } from '../physics/input';
import type { Surfer } from '../physics/Surfer';

export type Lesson = 'turn' | 'release' | 'correct' | 'pump' | 'flow' | null;
export const LESSON_KEY = 'zf-first-ride-v1';

export function takeFirstRide(storage: Storage | null): boolean {
  try {
    if (storage?.getItem(LESSON_KEY)) return false;
    storage?.setItem(LESSON_KEY, 'seen');
  } catch {
    // SurfApp remembers the lesson for this session when storage is blocked.
  }
  return true;
}

/**
 * Slow just the opening turn. The player always steers the actual board.
 * The target is slightly uphill, so the next pump carries us back up the face.
 */
export class FirstRide {
  stage: Lesson = null;
  line = 0;
  beat = 0;
  private lastPump = -Infinity;
  private since = 0;

  reset(on: boolean): void {
    this.stage = on ? 'turn' : null;
    this.line = this.beat = this.since = 0;
    this.lastPump = -Infinity;
  }

  get rate(): number {
    if (this.stage !== 'turn' && this.stage !== 'release' && this.stage !== 'correct') return 1;
    return this.line > 0.3 && this.line < 0.85 ? 0.085 : 0.26;
  }

  pump(time: number): void {
    if (this.stage !== 'pump') return;
    const gap = time - this.lastPump;
    if (gap >= 0.65 && gap <= 1.35) {
      this.stage = 'flow';
      this.since = time;
    }
    this.lastPump = time;
  }

  update(surfer: Surfer, input: SurferInput): void {
    if (!this.stage) return;
    const s = surfer.state;
    if (s.mode !== 'riding' || input.stall || input.ollieDown || input.ollie || s.inTube) {
      this.stage = null;
      return;
    }
    if (this.stage === 'flow') {
      if (s.time - this.since > 2.5) this.stage = null;
      return;
    }
    if (this.stage === 'pump') {
      this.beat = (s.time - Math.max(this.since, this.lastPump)) % 1;
      if (s.time - this.since > 5) this.stage = null;
      return;
    }
    // If the rider ignores this hint, fall back to the regular recovery coach.
    if (s.time > 1.05 || input.pump) {
      this.stage = null;
      return;
    }
    const yaw = faceYaw(surfer.wave, s.param, s.heading) / DEG;
    this.line = clamp((yaw + 25) / 50, 0, 1);
    if (yaw < 0) this.stage = 'turn';
    else if (yaw > 11) this.stage = 'correct';
    else if (input.carve !== 0) this.stage = 'release';
    else {
      this.since = s.time;
      this.stage = 'pump';
    }
  }
}
