import { describe, expect, it } from 'vitest';
import { SURF_CONFIG } from '../config';
import { NO_INPUT } from '../physics/input';
import { EventBus, type SurfEvent } from '../physics/events';
import { Surfer } from '../physics/Surfer';
import { faceYaw } from '../physics/faceYaw';
import { WaveShape } from '../wave/WaveShape';
import { FirstRide, LESSON_KEY, takeFirstRide } from './FirstRide';

function lesson() {
  const wave = new WaveShape(SURF_CONFIG.wave);
  const bus = new EventBus<SurfEvent>();
  const board = new Surfer(wave, SURF_CONFIG.physics, bus);
  const coach = new FirstRide();
  bus.on('pump', e => coach.pump(e.time));
  coach.reset(true);
  const tick = (carve = 0, pump = false) => {
    const input = { ...NO_INPUT, carve, pump };
    board.step(input, 1 / 120);
    coach.update(board, input);
  };
  return { board, coach, tick };
}

describe('first ride', () => {
  it('slows the real turn into the target, holds the released heading, then teaches the beat', () => {
    const { board, coach, tick } = lesson();
    expect(coach.rate).toBeLessThan(1);
    for (let i = 0; i < 30; i++) tick();
    for (let i = 0; i < 50 && coach.stage === 'turn'; i++) tick(1);
    expect(coach.stage).toBe('release');
    expect(coach.rate).toBeLessThan(0.15);
    for (let i = 0; i < 3; i++) tick(1);
    const yaw = () => faceYaw(board.wave, board.state.param, board.state.heading);
    const atRelease = yaw();
    tick();
    expect(yaw()).toBeCloseTo(atRelease, 4);
    expect(coach.stage).toBe('pump');
    expect(coach.rate).toBe(1);
    tick(0, true);
    tick(0, true);
    expect(coach.stage).toBe('pump');
    for (let i = 0; i < 119; i++) tick();
    expect(coach.beat).toBeCloseTo(119 / 120, 4);
    tick(0, true);
    expect(coach.stage).toBe('flow');
    for (let i = 0; i < 310; i++) tick(0, i % 120 === 119);
    expect(coach.stage).toBeNull();
  });

  it('cues a correction if the rider keeps turning, and hands back control on skip or inactivity', () => {
    const { coach, tick } = lesson();
    for (let i = 0; i < 42; i++) tick(1);
    expect(coach.stage).toBe('correct');
    coach.reset(false);
    expect(coach.stage).toBeNull();
    expect(coach.rate).toBe(1);
    const unattended = lesson();
    for (let i = 0; i < 130; i++) unattended.tick();
    expect(unattended.coach.stage).toBeNull();
    expect(unattended.coach.rate).toBe(1);
  });

  it('offers the lesson just once when storage works and tolerates blocked storage', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => data.set(k, v),
    } as unknown as Storage;
    expect(takeFirstRide(storage)).toBe(true);
    expect(data.get(LESSON_KEY)).toBe('seen');
    expect(takeFirstRide(storage)).toBe(false);
    expect(takeFirstRide(null)).toBe(true);
  });
});
