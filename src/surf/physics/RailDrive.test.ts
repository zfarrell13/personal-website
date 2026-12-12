import { describe, expect, it } from 'vitest';
import { DEG } from '../math/scalar';
import { RailDrive } from './RailDrive';
import { Surfer } from './Surfer';
import { SURF_CONFIG } from '../config';
import { WaveShape } from '../wave/WaveShape';
import { EventBus, type SurfEvent } from './events';
import { NO_INPUT } from './input';
import { faceYaw } from './faceYaw';

describe('rail drive', () => {
  it('requires an excursion, rewards a controlled release and alternates sides', () => {
    const rail = new RailDrive();
    const turn = (height: number, dir: number, aim = 5) => {
      rail.step(height, dir, dir * 20 * DEG, 0);
      return rail.step(height, 0, 0, aim * dir * DEG);
    };
    expect(turn(0.65, -1)).toBe(0);
    expect(turn(0.31, 1)).toBe(1);
    expect(turn(0.32, -1)).toBe(0);
    expect(turn(0.8, -1, 70)).toBe(0);
    expect(turn(0.25, 1)).toBe(0);
    expect(turn(0.72, -1)).toBe(-1);
    rail.reset();
    expect(turn(0.31, 1)).toBe(0);
  });

  it('returns speed along the selected line without steering for the player', () => {
    function ride(railDrive: number) {
      const w = new WaveShape(SURF_CONFIG.wave);
      const bus = new EventBus<SurfEvent>();
      const rider = new Surfer(w, { ...SURF_CONFIG.physics, railDrive }, bus);
      const s = rider.state;
      for (let i = 0; i <= 60; i++) rider.step({ ...NO_INPUT, carve: i >= 30 && i < 60 ? 1 : 0 }, 1 / 120);
      return { speed: rider.worldSpeed(rider.peelSpeed), yaw: faceYaw(w, s.param, s.heading) };
    }
    const plain = ride(0);
    const loaded = ride(SURF_CONFIG.physics.railDrive);
    expect(loaded.speed - plain.speed).toBeGreaterThan(0.45);
    expect(loaded.yaw).toBeCloseTo(plain.yaw, 4);
  });
});
