import * as THREE from 'three';
import {
  angleDelta,
  clamp,
  facing,
  lerp,
  smooth
} from '../core/math.js';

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
    this.pitch = 0.32;
    this.distance = 4.6;
    const player = world?.player || {
      x: 0,
      y: 0,
      z: 4
    };
    this.focus.set(player.x, player.y + 1.15, player.z);
    this.camera.position.set(player.x, player.y + 1.55 + Math.sin(this.pitch) * this.distance, player.z + this.distance);
    this.camera.lookAt(this.focus);
  }
  update(deltaTime, clock, world, input, title = false, shake = 0) {
    const player = world.player;
    const critical = player.state === 'critical';
    const locked = title ? null : world.lock || (critical ? player.data?.target : null);
    let distance = 4.6;
    this.aim.set(player.x, player.y + 1.15, player.z);
    if (title) {
      this.yaw = Math.PI + 0.3 + Math.sin(clock * 0.09) * 0.12;
      this.pitch = 0.27;
      distance = 7.1;
      this.aim.x -= 1.15;
      this.aim.y = 0.95;
    } else if (locked) {
      const targetDistance = Math.hypot(locked.x - player.x, locked.z - player.z);
      const proximityBlend = 1 - smooth((targetDistance - 1.2) / 3.8);
      if (targetDistance > 0.35) {
        this.yaw += angleDelta(this.yaw, facing(player, locked)) * (1 - Math.exp(-deltaTime * 6));
      }
      this.pitch = lerp(this.pitch, lerp(0.3, 0.65, proximityBlend), 1 - Math.exp(-deltaTime * 4));
      distance = lerp(5.6, 4, proximityBlend);
      const lookAheadDistance = clamp(targetDistance * 0.5, 0.9, 2.2);
      const bearing = targetDistance > 0.35 ? facing(player, locked) : this.yaw;
      this.aim.x += Math.sin(bearing) * lookAheadDistance;
      this.aim.z += Math.cos(bearing) * lookAheadDistance;
      this.aim.y = player.y + lerp(1.15, 1.4, proximityBlend);
      this.aim.y += clamp(locked.y - player.y, -2, 3) * 0.4;
    } else {
      this.yaw -= (input?.camera?.x || 0) * deltaTime * 2.2;
      this.pitch = clamp(this.pitch + (input?.camera?.y || 0) * deltaTime, 0.05, 0.85);
    }
    if (critical) {
      distance = 3.8;
    }
    const followBlend = 1 - Math.exp(-deltaTime * 7);
    this.distance = lerp(this.distance, distance, followBlend);
    this.desired.set(player.x - Math.sin(this.yaw) * this.distance, player.y + 1.55 + Math.sin(this.pitch) * this.distance, player.z - Math.cos(this.yaw) * this.distance);
    this.desired.x = clamp(this.desired.x, -11.6, 11.6);
    this.desired.z = clamp(this.desired.z, -11.6, 11.6);
    this.desired.y = Math.max(this.desired.y, world.ground(this.desired.x, this.desired.z) + 0.65);
    this.camera.position.lerp(this.desired, followBlend);
    this.focus.lerp(this.aim, followBlend);
    this.aim.copy(this.focus);
    this.aim.x += (Math.random() - 0.5) * shake;
    this.aim.y += (Math.random() - 0.5) * shake;
    this.camera.lookAt(this.aim);
    this.camera.updateMatrixWorld();
  }
}
