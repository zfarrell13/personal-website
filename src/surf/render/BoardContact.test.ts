import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SURF_CONFIG } from '../config';
import { EventBus } from '../physics/events';
import { Surfer } from '../physics/Surfer';
import { WaveShape } from '../wave/WaveShape';
import { BoardContact } from './BoardContact';

describe('board contact', () => {
  it('carries foam with the water, conforms to the changing wave and expires the old wake after a gap', () => {
    const wave = new WaveShape(SURF_CONFIG.wave);
    const s = new Surfer(wave, SURF_CONFIG.physics, new EventBus()).state;
    const foam = new BoardContact();
    const { uContact, uTrail } = foam.uniforms;
    foam.update(wave, s, 0, s.p);
    expect(uContact.value.w).toBe(0);
    const x = s.p.x - 0.5;
    wave.setPeak(x, 0.32, 4);
    s.time = 1 / 16;
    foam.update(wave, s, 0.5, s.p);
    const sample = uTrail.value[1]!;
    expect(sample.w).toBeGreaterThan(0);
    expect(new Vector3(sample.x, sample.y, sample.z)).toEqual(wave.profile(x, s.param.t, new Vector3()));
    s.time += 1;
    foam.update(wave, s, 8.5, s.p);
    expect(uTrail.value.slice(1).every(p => !p.w)).toBe(true);
  });

  it('casts an air shadow on the water, leaves a gap and clears the effect on wipeout', () => {
    const wave = new WaveShape(SURF_CONFIG.wave);
    const s = new Surfer(wave, SURF_CONFIG.physics, new EventBus()).state;
    const foam = new BoardContact();
    const { uContact, uNose, uTrail } = foam.uniforms;
    foam.update(wave, s, 0, s.p);
    s.mode = 'airborne';
    s.airYaw = Math.PI;
    s.time = 0.125;
    const up = s.p.clone();
    up.y += 2;
    foam.update(wave, s, 1, up);
    expect(uContact.value.y).toBeCloseTo(s.p.y);
    expect(uContact.value.w).toBeCloseTo(2);
    expect(uNose.value.x).toBeCloseTo(-s.heading.x);
    expect(uTrail.value[0]!.w).toBe(0);
    s.mode = 'riding';
    s.time += 0.125;
    foam.update(wave, s, 2, s.p);
    expect(uTrail.value[0]!.w).toBeGreaterThan(0);
    expect(uTrail.value[1]!.w).toBe(0);
    s.mode = 'wipeout';
    foam.update(wave, s, 2, s.p);
    expect(uContact.value.w).toBeLessThan(0);
  });
});
