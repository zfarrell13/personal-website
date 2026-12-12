import { Vector3, Vector4 } from 'three';
import { clamp } from '../math/scalar';
import type { SurferState } from '../physics/Surfer';
import type { WaveShape } from '../wave/WaveShape';

const COUNT = 12;
const PERIOD = 1 / 16;
const UP = new Vector3(0, 1, 0);

/**
 * The board prints a line into the water. Save world distance and height on the
 * face, then reproject each sample onto this frame's moving, growing wave.
 * The shader paints both effects directly on the water, including steep faces.
 */
export class BoardContact {
  readonly uniforms = {
    uContact: { value: new Vector4(0, 0, 0, -1) },
    uNose: { value: new Vector3(1, 0, 0) },
    uTrail: { value: Array.from({ length: COUNT }, () => new Vector4()) },
  };
  private readonly print = Array.from({ length: COUNT }, () => ({ x: 0, t: 0, width: 0 }));
  private readonly anchor = new Vector3();
  private at = -Infinity;

  reset(): void {
    this.uniforms.uContact.value.w = -1;
    this.at = -Infinity;
    for (const p of this.print) p.width = 0;
  }

  update(wave: WaveShape, s: SurferState, travel: number, board: Vector3): void {
    if (s.mode !== 'riding' && s.mode !== 'airborne') {
      this.reset();
      return;
    }
    const { uContact, uNose, uTrail } = this.uniforms;
    const air = s.mode === 'airborne';
    const point = air ? wave.profile(s.param.x, s.param.t, this.anchor) : board;
    const height = air ? board.distanceTo(point) : 0;
    uContact.value.set(point.x, point.y, point.z, height);
    uNose.value.copy(s.heading);
    if (air) uNose.value.applyAxisAngle(UP, s.airYaw);
    if (s.time < this.at || s.time - this.at >= PERIOD * COUNT) this.resetTrail(s.time);
    // Slot zero follows the board between samples. Empty samples leave a gap
    // across every air, including a kick off the lip and a landing far ahead.
    while (s.time - this.at >= PERIOD) {
      this.at += PERIOD;
      const next = this.print.pop()!;
      // A slow frame may skip multiple samples. The shader joins the
      // endpoints, so fill the gap with the previous endpoint for now.
      Object.assign(next, this.print[0]!);
      this.print.unshift(next);
    }
    const p = this.print[0]!;
    p.x = board.x + travel;
    p.t = s.param.t;
    p.width = air ? 0 : 0.18 + 0.13 * clamp(Math.abs(s.turnRate) / 2, 0, 1) + (s.stalling ? 0.09 : 0);
    for (let i = 0; i < COUNT; i++) {
      const old = this.print[i]!;
      const sample = uTrail.value[i]!;
      const x = old.x - travel;
      if (!old.width || x < wave.params.xMin || x > wave.params.xMax) {
        sample.w = 0;
        continue;
      }
      const pos = i === 0 ? board : wave.profile(x, old.t, this.anchor);
      sample.set(pos.x, pos.y, pos.z, old.width);
    }
  }

  private resetTrail(time: number): void {
    this.at = time;
    for (const p of this.print) p.width = 0;
  }
}

export const CONTACT_HEADER = /* glsl */ `
  varying vec3 vWaterPoint;
  uniform vec4 uContact;
  uniform vec3 uNose;
  uniform vec4 uTrail[${COUNT}];
`;

export const CONTACT_GLSL = /* glsl */ `
  if (uContact.w >= 0.0 && (vFace > 0.01 || vHeight < 0.42) && length(vViewPosition) < 17.0) {
    vec3 delta = vWaterPoint - uContact.xyz;
    float shadowAlong = dot(delta, uNose);
    float shadowAcross = length(delta - uNose * shadowAlong);
    float lift = min(uContact.w, 3.5);
    float footprint = length(vec2(shadowAlong * 0.94, shadowAcross / (0.35 + 0.07 * lift)));
    float shade = (1.0 - smoothstep(0.53 - 0.12 * lift, 1.12 + 0.16 * lift, footprint)) * (0.55 - 0.08 * lift);
    outgoingLight *= 1.0 - shade;
    diffuseColor.a = mix(diffuseColor.a, 1.0, shade);
    float froth = 0.0;
    // Limit the segment work to water near the rider. Each capsule overlaps
    // its neighbours, so the foam follows even a tight turn at low frame rates.
    if (abs(delta.x) < 12.0 && abs(delta.z) < 7.5) {
      // Physical coordinates avoid the sharp UV stretch over the lip. Mix
      // broad, torn patches with finer bubbles breaking off the two rails.
      vec2 flow = vec2(vWaterPoint.x + uTravel, vWaterPoint.y - vWaterPoint.z);
      float swash = texture2D(uFoamTex, flow * vec2(0.21, 0.3) + 0.04 * uTime).r;
      float bubbles = texture2D(uFoamTex, flow * vec2(0.6, 0.82) - 0.07 * uTime).r;
      for (int i = 1; i < ${COUNT}; ++i) {
        vec4 a = uTrail[i - 1];
        vec4 b = uTrail[i];
        if (min(a.w, b.w) <= 0.0) continue;
        vec3 path = b.xyz - a.xyz;
        vec3 offset = vWaterPoint - a.xyz;
        float t = clamp(dot(offset, path) / max(0.0001, dot(path, path)), 0.0, 1.0);
        float age = (float(i - 1) + t) / ${(COUNT - 1).toFixed(1)};
        float width = mix(a.w, b.w, t) * (1.0 + 2.15 * sin(age * 3.14159));
        float d = length(offset - t * path) / width;
        float lace = 1.0 - smoothstep(0.38, 1.26, d + (0.5 - swash) * 1.1 + (0.5 - bubbles) * 0.45);
        float rails = 1.0 - smoothstep(0.08, 0.36, abs(d - 0.63));
        froth = max(froth, (lace * (0.16 + swash * 0.72 + bubbles * 0.36) + rails * 0.32) * (1.0 - age));
      }
    }
    outgoingLight = mix(outgoingLight, vec3(0.72, 0.96, 0.99) * (0.78 + foamA * 0.32), min(0.92, froth));
    diffuseColor.a = max(diffuseColor.a, min(1.0, froth));
  }
`;
