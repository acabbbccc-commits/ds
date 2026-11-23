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
    this.criticalShot = null;
    this.impactAction = null;
    this.impactAge = 1;
    this.baseFov = 48;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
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
  event(event, world) {
    if (event.type === 'hit' && event.critical && event.from === world?.player.id) {
      if (event.combo && (!event.comboFinisher || event.comboSplash)) return;
      this.impactAge = 0;
      this.impactAction = event.combo ? world.comboState.session?.cameraAction : world.player.data;
    }
  }
  constrain(world, position) {
    position.x = clamp(position.x, -11.6, 11.6);
    position.z = clamp(position.z, -11.6, 11.6);
    position.y = Math.max(position.y, world.ground(position.x, position.z) + 0.65);
  }
  updateCritical(world, shake, action = world.player.data, time = world.player.time || 0) {
    const player = world.player;
    const target = action.target;
    if (this.criticalShot?.action !== action) {
      const bearing = facing(player, target);
      this.criticalShot = {
        action,
        position: this.camera.position.clone(),
        playerPosition: new THREE.Vector3(player.x, player.y, player.z),
        focus: this.focus.clone(),
        yaw: this.yaw,
        side: angleDelta(bearing, this.yaw) < -0.1 ? -1 : 1,
        exitSeconds: 0
      };
    }
    const shot = this.criticalShot;
    const enter = smooth(time / 0.28);
    const circle = smooth((time - 0.18) / 0.62);
    const hasImpact = this.impactAction === action;
    const impactDrive = hasImpact ? 1 - (1 - clamp(this.impactAge / 0.085, 0, 1)) ** 3 : 0;
    const impactSettle = hasImpact ? smooth((this.impactAge - 0.11) / 0.22) : 0;
    const impact = impactDrive * (1 - impactSettle * 0.16);
    const withdraw = smooth((time - 1.35) / 0.45);
    const recover = smooth((time - 1.8) / 0.45);
    const gap = Math.hypot(target.x - player.x, target.z - player.z);
    const bearing = gap > 0.35 ? facing(player, target) : player.angle || this.yaw;
    const orbit = shot.side * (0.12 + circle * 0.93 + impact * 0.22 + withdraw * 0.06) * (1 - recover * 0.35);
    this.yaw = shot.yaw + angleDelta(shot.yaw, bearing + orbit) * enter;
    this.pitch = lerp(0.2, 0.35, recover);
    const framingScale = 1 + Math.max(0, 1 - this.camera.aspect) * 0.8;
    this.distance = lerp(4.75 - impact * 1.72, 4.35, recover) * framingScale;
    const lookAhead = Math.min(gap * 0.55, 0.85);
    this.aim.set(player.x + Math.sin(bearing) * lookAhead, lerp(player.y, target.y, 0.45) + 1.08 + impact * 0.15 - withdraw * 0.1, player.z + Math.cos(bearing) * lookAhead);
    this.desired.set(this.aim.x - Math.sin(this.yaw) * this.distance, player.y + 2.35 - circle * 0.35 - impact * 0.12 + recover * 0.65, this.aim.z - Math.cos(this.yaw) * this.distance);
    this.desired.lerp(shot.position, 1 - enter);
    this.desired.x += (player.x - shot.playerPosition.x) * (1 - enter);
    this.desired.y += (player.y - shot.playerPosition.y) * (1 - enter);
    this.desired.z += (player.z - shot.playerPosition.z) * (1 - enter);
    this.aim.lerp(shot.focus, 1 - enter);
    this.aim.x += (player.x - shot.playerPosition.x) * (1 - enter);
    this.aim.y += (player.y - shot.playerPosition.y) * (1 - enter);
    this.aim.z += (player.z - shot.playerPosition.z) * (1 - enter);
    const kick = hasImpact && this.impactAge < 0.32 ? Math.sin(this.impactAge * 48) * Math.exp(-this.impactAge * 15) : 0;
    this.desired.x -= Math.sin(this.yaw) * kick * 0.14;
    this.desired.z -= Math.cos(this.yaw) * kick * 0.14;
    this.constrain(world, this.desired);
    this.camera.position.copy(this.desired);
    this.focus.copy(this.aim);
    this.aim.y += kick * 0.045;
    this.aim.x += (Math.random() - 0.5) * shake * 0.35;
    this.aim.y += (Math.random() - 0.5) * shake * 0.35;
    this.camera.fov = lerp(this.baseFov + circle - impact * 14, this.baseFov, recover);
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.aim);
    this.camera.rotateZ(shot.side * circle * 0.014 * (1 - recover) + kick * 0.02);
    this.camera.updateMatrixWorld();
  }
  update(deltaTime, clock, world, input, title = false, shake = 0) {
    const player = world.player;
    this.impactAge += deltaTime;
    const combo = world.comboState?.session;
    if (!title && combo?.phase === 'executing') {
      if (!combo.finalCritical) this.impactAction = null;
      this.updateCritical(world, shake, combo.cameraAction, clamp(world.clock - combo.executionStarted, 0, 1.3));
      return;
    }
    const critical = !title && player.state === 'critical' && player.data?.target;
    if (critical) {
      this.updateCritical(world, shake);
      return;
    }
    const locked = title ? null : world.lock;
    const returnRate = this.criticalShot ? 24 : 6;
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
        this.yaw += angleDelta(this.yaw, facing(player, locked)) * (1 - Math.exp(-deltaTime * returnRate));
      }
      this.pitch = lerp(this.pitch, lerp(0.3, 0.65, proximityBlend), 1 - Math.exp(-deltaTime * (this.criticalShot ? 24 : 4)));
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
    const followBlend = 1 - Math.exp(-deltaTime * (this.criticalShot ? 24 : 7));
    this.distance = lerp(this.distance, distance, followBlend);
    this.desired.set(player.x - Math.sin(this.yaw) * this.distance, player.y + 1.55 + Math.sin(this.pitch) * this.distance, player.z - Math.cos(this.yaw) * this.distance);
    this.constrain(world, this.desired);
    this.camera.position.lerp(this.desired, followBlend);
    this.focus.lerp(this.aim, followBlend);
    this.aim.copy(this.focus);
    this.aim.x += (Math.random() - 0.5) * shake;
    this.aim.y += (Math.random() - 0.5) * shake;
    this.camera.lookAt(this.aim);
    this.camera.fov = lerp(this.camera.fov, this.baseFov, 1 - Math.exp(-deltaTime * returnRate));
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    if (this.criticalShot) {
      this.criticalShot.exitSeconds += deltaTime;
      if (this.criticalShot.exitSeconds > 0.35) this.criticalShot = null;
    }
  }
}
