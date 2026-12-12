import { describe, expect, it } from 'vitest';
import { SURF_CONFIG } from '../config';
import { EventBus, type SurfEvent } from '../physics/events';
import { lineBot } from '../physics/lineBot';
import { Surfer } from '../physics/Surfer';
import { NO_INPUT } from '../physics/input';
import { PierDirector } from '../pier/PierDirector';
import { PeelController } from '../wave/PeelController';
import { WaveShape } from '../wave/WaveShape';
import { SectionDirector } from './SectionDirector';
import { beatsBest, loadPierBest, PIER_KEY, PIER_LIMIT, PIER_SEED, PierPlayback, PierRun, savePierBest, type Medal } from './PierRun';

const cfg = SURF_CONFIG;
const hz = cfg.physics.hz;
const dt = 1 / hz;

describe('Crystal Pier Run', () => {
  // Exercise the real section, water, trick and swept collision code over a complete course.
  it.each<Medal>(['bronze', 'silver', 'gold'])('earns %s and reproduces the board path tick for tick', (medal) => {
    const wave = new WaveShape(cfg.wave);
    const bus = new EventBus<SurfEvent>();
    const rider = new Surfer(wave, cfg.physics, bus);
    const peel = new PeelController(cfg.wave, cfg.sections, cfg.peak);
    const section = new SectionDirector(peel, wave, rider, bus, cfg.peak);
    const pier = new PierDirector(rider, bus);
    const course = new PierRun();
    bus.onAny((e) => course.onEvent(e));
    peel.reset(PIER_SEED);
    section.reset();
    pier.reset();
    const steer = lineBot(rider, wave, { pumpEvery: 0 });
    const path: number[][] = [];
    const s = rider.state;
    let travel = 0;
    let wasTubed = false;
    for (let i = 0; i < hz * PIER_LIMIT && !course.medal; i++) {
      const input = { ...steer(dt), pump: i > 0 && i % hz === 0 };
      if (medal === 'silver') {
        input.ollieDown = i >= 3 * hz && i < 3 * hz + 30;
        input.ollie = i === 3 * hz + 30;
        input.grab = i >= 3 * hz + 32 && i <= 3 * hz + 84 ? 'method' : null;
      }
      // A cancelled load on focus loss must not pop on the next frame.
      if (i === 6 * hz) input.ollieDown = true;
      if (i === 6 * hz + 1) {
        rider.cancelOllie();
        course.cancelOllie();
        input.ollie = true;
      }
      if (medal === 'gold' && i >= 22 * hz) {
        input.stall = s.p.x > 0 && pier.ahead > 0;
        input.pump = input.pump && s.p.x < 0;
      }
      course.record(input);
      section.step(input, dt);
      const last = travel;
      travel += peel.speed * dt;
      pier.step(last, travel);
      wasTubed ||= s.inTube;
      path.push([s.p.x, s.p.y, s.p.z, travel, s.airYaw]);
    }
    expect(course.medal).toBe(medal);
    expect(course.landedAir).toBe(medal === 'silver');
    if (medal === 'gold') expect(wasTubed).toBe(true);
    expect(s.time).toBeGreaterThan(29);
    expect(s.time).toBeLessThan(PIER_LIMIT);
    const record = course.result(2500)!;
    expect(record.ticks).toBe(path.length);
    const saved = new Map<string, string>();
    savePierBest({ setItem: (k, v) => saved.set(k, v) }, record);
    expect(saved.get(PIER_KEY)!.length).toBeLessThan(26000);
    const best = loadPierBest({ getItem: (k) => saved.get(k) ?? null })!;
    expect(best).toEqual(record);
    const replay = new PierPlayback(best);
    const reproduced = [];
    for (let i = 0; i < record.ticks; i++) {
      replay.step();
      const { p, airYaw } = replay.surfer.state;
      reproduced.push([p.x, p.y, p.z, replay.travel, airYaw]);
    }
    expect(reproduced).toEqual(path);
    expect(replay.done).toBe(true);
    replay.step();
    expect(replay.remaining).toBe(0);
    replay.dispose();
    section.dispose();
  });

  it('allows exactly 40 seconds of inputs and saves no ghost on a miss', () => {
    const course = new PierRun();
    for (let i = 0; i < PIER_LIMIT * hz - 1; i++) course.record(NO_INPUT);
    expect(course.expired).toBe(false);
    course.record(NO_INPUT);
    expect(course.expired).toBe(true);
    expect(course.result(10000)).toBeNull();
  });

  it('ranks medal, then elapsed ticks, then score, preserving ties', () => {
    const pb = { medal: 'silver' as const, score: 500, ticks: 3700 };
    expect(beatsBest(pb, null)).toBe(true);
    expect(beatsBest(pb, pb)).toBe(false);
    expect(beatsBest({ ...pb, medal: 'gold', ticks: 4090 }, pb)).toBe(true);
    expect(beatsBest({ ...pb, medal: 'bronze', ticks: 3400 }, pb)).toBe(false);
    expect(beatsBest({ ...pb, ticks: 3699, score: 100 }, pb)).toBe(true);
    expect(beatsBest({ ...pb, score: 600 }, pb)).toBe(true);
  });

  it('does not trust invalid or unavailable local storage', () => {
    const record = { medal: 'bronze' as const, score: 1000, ticks: 1, tape: [5] };
    const fail = () => { throw new Error('blocked'); };
    savePierBest({ setItem: fail }, record);
    expect(loadPierBest({ getItem: fail })).toBeNull();
    for (const raw of ['{', 'null', '{}', ...[{ ticks: 2 }, { medal: 'g' }, { tape: [4096] },
      { tape: [-1] }, { tape: [3] }, { tape: [7 << 8] }, { tape: [null] }, { score: -10 }].map((r) => JSON.stringify({ ...record, ...r }))]) {
      expect(loadPierBest({ getItem: () => raw })).toBeNull();
    }
  });
});
