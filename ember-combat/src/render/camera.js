import * as THREE from 'three';
import { angleDelta, clamp, facing, lerp, smooth } from '../core/math.js';

// Reference: ds1_combat.mp4, 04:22–04:31 and 07:54–07:56.
// Close lock-on frames the player low in the foreground and looks down into
// the space between the fighters, rather than looking level over the shoulder.
export class CombatCamera {
  constructor(camera) {
    this.camera = camera;
    this.focus = new THREE.Vector3();
    this.desired = new THREE.Vector3();
    this.aim = new THREE.Vector3();
    this.reset();
  }

  reset(world) {
    this.yaw = Math.PI;
    this.pitch = .32;
    this.distance = 4.6;
    const p = world?.player || { x: 0, y: 0, z: 4 };
    this.focus.set(p.x, p.y + 1.15, p.z);
    this.camera.position.set(p.x, p.y + 1.55 + Math.sin(this.pitch) * this.distance, p.z + this.distance);
    this.camera.lookAt(this.focus);
  }

  update(dt, clock, world, input, title = false, shake = 0) {
    const p = world.player;
    const critical = p.state === 'critical';
    const locked = title ? null : (world.lock || (critical ? p.data?.target : null));
    let distance = 4.6;
    this.aim.set(p.x, p.y + 1.15, p.z);

    if (title) {
      this.yaw = Math.PI + .30 + Math.sin(clock * .09) * .12;
      this.pitch = .27;
      distance = 7.1;
      this.aim.x -= 1.15;
      this.aim.y = .95;
    } else if (locked) {
      const gap = Math.hypot(locked.x - p.x, locked.z - p.z);
      const close = 1 - smooth((gap - 1.2) / 3.8);
      // At contact, tiny position changes must not flip the camera by 180°.
      if (gap > .35) this.yaw += angleDelta(this.yaw, facing(p, locked)) * (1 - Math.exp(-dt * 6));
      this.pitch = lerp(this.pitch, lerp(.30, .65, close), 1 - Math.exp(-dt * 4));
      distance = lerp(5.6, 4.0, close);
      // Aim between the actors; cap the lead so distant targets don't push
      // the player out of frame. Include their relative elevation on ramps.
      const lead = clamp(gap * .5, .9, 2.2);
      const bearing = gap > .35 ? facing(p, locked) : this.yaw;
      this.aim.x += Math.sin(bearing) * lead;
      this.aim.z += Math.cos(bearing) * lead;
      this.aim.y = p.y + lerp(1.15, 1.4, close);
      this.aim.y += clamp(locked.y - p.y, -2, 3) * .4;
    } else {
      this.yaw -= (input?.camera?.x || 0) * dt * 2.2;
      this.pitch = clamp(this.pitch + (input?.camera?.y || 0) * dt, .05, .85);
    }

    if (critical) distance = 3.8;
    const follow = 1 - Math.exp(-dt * 7);
    this.distance = lerp(this.distance, distance, follow);
    this.desired.set(
      p.x - Math.sin(this.yaw) * this.distance,
      p.y + 1.55 + Math.sin(this.pitch) * this.distance,
      p.z - Math.cos(this.yaw) * this.distance,
    );
    this.desired.x = clamp(this.desired.x, -11.6, 11.6);
    this.desired.z = clamp(this.desired.z, -11.6, 11.6);
    this.desired.y = Math.max(this.desired.y, world.ground(this.desired.x, this.desired.z) + .65);
    this.camera.position.lerp(this.desired, follow);
    this.focus.lerp(this.aim, follow);
    this.aim.copy(this.focus);
    this.aim.x += (Math.random() - .5) * shake;
    this.aim.y += (Math.random() - .5) * shake;
    this.camera.lookAt(this.aim);
    this.camera.updateMatrixWorld();
  }
}
