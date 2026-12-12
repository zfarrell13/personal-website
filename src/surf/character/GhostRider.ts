import type { MeshLambertMaterial, Vector3 } from 'three';
import type { Side, SurferLook } from '../config';
import { PierPlayback, type PierRecord } from '../game/PierRun';
import { smoothstep } from '../math/scalar';
import { Character } from './Character';
import { buildProceduralRig } from './rig';

/** Race the PB in world space, even if the two rides trigger their surges at different times. */
export class GhostRider {
  private readonly character: Character;
  private readonly materials: MeshLambertMaterial[];
  readonly playback: PierPlayback;
  gap = 0;

  constructor(look: SurferLook, side: Side, best: PierRecord) {
    this.character = new Character(buildProceduralRig(look), look);
    this.character.setSide(side);
    this.playback = new PierPlayback(best, () => this.character.onLanded());
    this.materials = [this.character.rig.mesh.material as MeshLambertMaterial, ...this.character.board.material as MeshLambertMaterial[]];
    for (const m of this.materials) {
      m.transparent = true;
      m.depthWrite = false;
      m.vertexColors = false;
      m.color.set(0x4eeefd);
      m.emissive.set(0x197e96);
    }
    this.root.visible = false;
    this.character.board.renderOrder = this.character.rig.mesh.renderOrder = 3;
  }

  get root() {
    return this.character.root;
  }

  render(rider: Vector3, travel: number, alpha: number, dt: number): void {
    const ghost = this.playback;
    const world = ghost.prevTravel + (ghost.travel - ghost.prevTravel) * alpha;
    this.character.update(ghost.surfer, alpha, dt);
    const p = this.root.position;
    p.x += world - travel;
    this.gap = p.x - rider.x;
    // Fade when our lines meet. The ghost can never obscure the player's board.
    const opacity = 0.47 * smoothstep(0.45, 1.95, p.distanceTo(rider)) * (1 - smoothstep(22, 35, Math.abs(this.gap)));
    this.root.visible = !ghost.done && opacity > 0.01;
    for (const m of this.materials) m.opacity = opacity;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.playback.dispose();
    this.character.dispose();
  }
}
