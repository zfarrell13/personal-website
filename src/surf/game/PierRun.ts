import { SURF_CONFIG } from '../config';
import { EventBus, type GrabKind, type SurfEvent } from '../physics/events';
import { NO_INPUT, type SurferInput } from '../physics/input';
import { Surfer } from '../physics/Surfer';
import { PeelController } from '../wave/PeelController';
import { WaveShape } from '../wave/WaveShape';
import { SectionDirector } from './SectionDirector';

export type Course = 'free' | 'pier';
export type Medal = 'bronze' | 'silver' | 'gold';
export const PIER_LIMIT = 40;
// One section at ~15 s, then enough room to stall into the barrel before the pier.
export const PIER_SEED = 11;
const HZ = SURF_CONFIG.physics.hz;
const MAX_TICKS = PIER_LIMIT * HZ;
const DT = 1 / HZ;
// Bump the version if the course or physics change. A ghost uses the same sim as a live run.
export const PIER_KEY = 'zf-crystal-pier-v1';

export interface PierBest {
  medal: Medal;
  score: number;
  ticks: number;
}

export interface PierRecord extends PierBest {
  tape: readonly number[];
}

export function beatsBest(run: PierBest, best: PierBest | null): boolean {
  if (!best) return true;
  const rank = { bronze: 1, silver: 2, gold: 3 };
  if (run.medal !== best.medal) return rank[run.medal] > rank[best.medal];
  return run.ticks < best.ticks || (run.ticks === best.ticks && run.score > best.score);
}

export function bestLabel(best: PierBest): string {
  return best.medal.toUpperCase() + ' · ' + (best.ticks / HZ).toFixed(2) + 's';
}

// Record the actual physics controls, after mirroring and camera-facing changes.
// A single 12-bit number per tick keeps a complete run comfortably under 25 KB.
const GRABS: readonly (GrabKind | null)[] = [null, 'method', 'rail', 'stalefish', 'indy'];
const CANCEL = 1 << 11;
function encode(i: SurferInput): number {
  return (i.carve + 1) | ((i.spin + 1) << 2) | (+i.pump << 4) | (+i.stall << 5)
    | (+i.ollieDown << 6) | (+i.ollie << 7) | (GRABS.indexOf(i.grab) << 8);
}

function valid(n: number): boolean {
  return Number.isInteger(n) && n >= 0 && n < CANCEL * 2 && (n & 3) <= 2 && ((n >> 2) & 3) <= 2 && ((n >> 8) & 7) < GRABS.length;
}

function decode(n: number, i: SurferInput): void {
  i.carve = (n & 3) - 1;
  i.spin = ((n >> 2) & 3) - 1;
  i.pump = !!(n & 16);
  i.stall = !!(n & 32);
  i.ollieDown = !!(n & 64);
  i.ollie = !!(n & 128);
  i.grab = GRABS[(n >> 8) & 7]!;
}

export function loadPierBest(storage: Pick<Storage, 'getItem'> | null): PierRecord | null {
  try {
    const raw = storage?.getItem(PIER_KEY);
    if (!raw || raw.length > 26000) return null;
    const { medal, score, tape, ticks } = JSON.parse(raw) as PierRecord;
    if (!['gold', 'silver', 'bronze'].includes(medal) || !Number.isSafeInteger(score) || score < 0
      || !Array.isArray(tape) || tape.length !== ticks || ticks < 1 || ticks > MAX_TICKS || !tape.every(valid)) return null;
    return { medal, score, tape, ticks };
  } catch {
    return null;
  }
}

export function savePierBest(storage: Pick<Storage, 'setItem'> | null, run: PierRecord): void {
  try {
    storage?.setItem(PIER_KEY, JSON.stringify(run));
  } catch {
    // The current session still keeps the ride if browser storage is unavailable.
  }
}

/** Medal decisions use the pier's swept collision test and the tube flag at the centre line. */
export class PierRun {
  private readonly tape: number[] = [];
  private cancel = false;
  landedAir = false;
  medal: Medal | null = null;

  onEvent(event: SurfEvent): void {
    if (event.type === 'landed') this.landedAir = true;
    if (event.type === 'shotThePier') this.medal = event.inTube ? 'gold' : this.landedAir ? 'silver' : 'bronze';
  }

  cancelOllie(): void {
    this.cancel = true;
  }

  record(input: SurferInput): void {
    this.tape.push(encode(input) | (this.cancel ? CANCEL : 0));
    this.cancel = false;
  }

  get expired(): boolean {
    return this.tape.length >= MAX_TICKS;
  }

  result(score: number): PierRecord | null {
    return this.medal && { medal: this.medal, score, ticks: this.tape.length, tape: this.tape };
  }
}

/** A silent, isolated copy of the ride. It cannot score, alter the live wave or emit gameplay effects. */
export class PierPlayback {
  private readonly bus = new EventBus<SurfEvent>();
  private readonly input: SurferInput = { ...NO_INPUT };
  readonly wave = new WaveShape(SURF_CONFIG.wave);
  readonly surfer = new Surfer(this.wave, SURF_CONFIG.physics, this.bus);
  readonly peel = new PeelController(SURF_CONFIG.wave, SURF_CONFIG.sections, SURF_CONFIG.peak);
  readonly sections = new SectionDirector(this.peel, this.wave, this.surfer, this.bus, SURF_CONFIG.peak);
  private index = 0;
  travel = 0;
  prevTravel = 0;

  constructor(private readonly record: PierRecord, onLanding?: () => void) {
    this.peel.reset(PIER_SEED);
    this.sections.reset();
    if (onLanding) this.bus.on('landed', onLanding);
  }

  get done(): boolean {
    return this.index >= this.record.ticks;
  }

  get remaining(): number {
    return (this.record.ticks - this.index) * DT;
  }

  step(): void {
    if (this.done) return;
    const n = this.record.tape[this.index++]!;
    if (n & CANCEL) this.surfer.cancelOllie();
    decode(n, this.input);
    this.sections.step(this.input, DT);
    this.prevTravel = this.travel;
    this.travel += this.peel.speed * DT;
  }

  dispose(): void {
    this.sections.dispose();
    this.bus.clear();
  }
}
