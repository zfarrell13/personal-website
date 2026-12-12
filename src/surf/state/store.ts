import { createStore, type StoreApi } from 'zustand/vanilla';
import type { Side } from '../config';
import type { Lesson } from '../game/FirstRide';
import type { Course, Medal, PierBest } from '../game/PierRun';
import type { WipeoutReason } from '../physics/events';

export type Phase = 'loading' | 'title' | 'playing' | 'paused' | 'replay' | 'results';

export interface TickerItem {
  id: number;
  text: string;
  points: number;
}

export interface RunSummary {
  score: number;
  side: Side;
  end: 'wipeout' | 'kickedOut' | 'cleared' | 'timeout';
  pier?: { medal: Medal | null; landedAir: boolean; best: PierBest | null; newBest: boolean };
  wipeoutReason: WipeoutReason | null;
  bestCombo: number;
  longestTube: number;
  tricks: number;
  durationSec: number;
}

export interface SurfHudState {
  phase: Phase;
  course: Course;
  bestPier: PierBest | null;
  ghost: boolean;
  ghostGap: number | null;
  distance: number;
  elapsed: number;
  landedAir: boolean;
  airborne: boolean;
  comboRemaining: number;
  lesson: Lesson;
  lessonLine: number;
  lessonBeat: number;
  side: Side;
  score: number;
  pot: number;
  multiplier: number;
  tubeTime: number;
  speedKmh: number;
  ticker: TickerItem[];
  run: RunSummary | null;
  underwater: boolean;
  /** A fast section is on: the HUD shows ⚡ FAST SECTION. */
  fastSection: boolean;
  /** Crystal Pier is within PIER_AHEAD_M down the line: the HUD shows PIER AHEAD (set up a line). */
  pierAhead: boolean;
  /** GUIDE option (title menu): the in-game coach may prompt. */
  guide: boolean;
  /** The coach's "▲ PUMP!" prompt is up. */
  pumpPrompt: boolean;
  /** … while the rider is in the tube: "▲ PUMP OUT!". */
  pumpTube: boolean;
  /** Pumps landed this run: the prompt re-pops (and its beat restarts) on each. */
  pumpCount: number;
}

export type SurfStore = StoreApi<SurfHudState>;

export const INITIAL_HUD: SurfHudState = {
  phase: 'loading',
  course: 'free',
  bestPier: null,
  ghost: true,
  ghostGap: null,
  distance: 0,
  elapsed: 0,
  landedAir: false,
  airborne: false,
  comboRemaining: 0,
  lesson: null,
  lessonLine: 0,
  lessonBeat: 0,
  side: 'right',
  score: 0,
  pot: 0,
  multiplier: 0,
  tubeTime: 0,
  speedKmh: 0,
  ticker: [],
  run: null,
  underwater: false,
  fastSection: false,
  pierAhead: false,
  guide: true,
  pumpPrompt: false,
  pumpTube: false,
  pumpCount: 0,
};

/** Vanilla (React-free) store; the engine writes, HUD components read via `useStore`. */
export function createSurfStore(): SurfStore {
  return createStore<SurfHudState>()(() => ({ ...INITIAL_HUD }));
}

export const MAX_TICKER = 5;

export function pushTicker(list: readonly TickerItem[], item: TickerItem): TickerItem[] {
  return [...list, item].slice(-MAX_TICKER);
}

/**
 * Coalesces engine -> store writes to at most `hz` per second so React
 * re-renders the HUD at <= 15 Hz. `push` merges into a pending patch; `tick`
 * flushes when the interval has elapsed; `flush` forces it (phase changes).
 */
export class ThrottledWriter {
  private pending: Partial<SurfHudState> | null = null;
  private last = -Infinity;

  constructor(
    private readonly store: SurfStore,
    private readonly hz = 15,
  ) {}

  push(patch: Partial<SurfHudState>): void {
    this.pending = this.pending ? { ...this.pending, ...patch } : { ...patch };
  }

  tick(nowMs: number): boolean {
    if (!this.pending || nowMs - this.last < 1000 / this.hz) return false;
    this.store.setState(this.pending);
    this.pending = null;
    this.last = nowMs;
    return true;
  }

  flush(nowMs: number): void {
    if (this.pending) this.store.setState(this.pending);
    this.pending = null;
    this.last = nowMs;
  }
}
