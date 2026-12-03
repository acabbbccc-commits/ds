import { createNpcAttackData } from '../npc/runtime.js';
import { angleDelta, clamp, distance, facing, forward } from '../src/core/math.js';
import { installMethodLayer } from '../src/core/method-layers.js';

const FOLLOW_UP_TURN = Math.PI / 3;
const SIGNATURE_COOLDOWN = 5.2;
const FIRST_SIGNATURE_DELAY = 1.55;
const FIRST_SPECIAL_DELAY = 3.2;
const ZONE_HEIGHT = .48;

export function prepareBossSignatures(boss, clock) {
  boss.patch11Signature = null;
  boss.patch11SignatureReadyAt = clock + FIRST_SIGNATURE_DELAY;
  boss.patch11SpecialsUnlockAt = clock + FIRST_SPECIAL_DELAY;
  boss.patch11SignatureCursor = 0;
}

function isPlaying(boss, sequence) {
  return boss.state === 'attack' && boss.data === sequence.action;
}

function finishSignature(world, boss) {
  if (!boss.patch11Signature) return;
  boss.patch11Signature = null;
  boss.patch11SignatureReadyAt = world.clock + SIGNATURE_COOLDOWN;
  boss.brain = boss.npcProfile.combat.attackPause;
}

function groundZone(stage, boss, target) {
  if (!stage.zone) return null;
  const { aim, offset = 0, delay = 0, innerRadius = 0 } = stage.zone;
  const direction = forward(boss.angle);
  const position = aim === 'target' ? target : {
    x: boss.x + direction.x * offset,
    z: boss.z + direction.z * offset
  };
  return { ...stage.zone, x: position.x, z: position.z, innerRadius, impactAt: stage.windup + delay, fired: false };
}

function startStage(world, boss, sequence) {
  const { definition, index, target } = sequence;
  const step = definition.steps[index];
  const action = createNpcAttackData(boss.npcProfile, step, boss);
  if (!world.spend(boss, action.cost)) return false;
  const turn = angleDelta(boss.angle, facing(boss, target));
  boss.angle += clamp(turn, -FOLLOW_UP_TURN, FOLLOW_UP_TURN);
  boss.speed = 0;
  action.approach = step.approach ?? 0;
  action.continuous = Boolean(step.continuous);
  action.parryStance = Boolean(step.stance || step.zone?.only);
  sequence.step = step;
  sequence.action = action;
  sequence.conditionMet = false;
  sequence.zone = groundZone(step, boss, target);
  sequence.origin = { x: boss.x, z: boss.z, angle: boss.angle };
  world.setState(boss, 'attack', action.duration, action);
  boss.guard = Boolean(step.guarded && boss.hasShield);
  if (index === 0) {
    world.emit('patch11Signature', boss, { signatureId: definition.id, stageCount: definition.steps.length });
  }
  world.emit('attackStart', boss, {
    kind: step.id, label: step.label, moveId: action.moveId, motion: action.motion, motionId: action.motionId,
    signatureId: definition.id, stageIndex: index
  });
  return true;
}

function trySignature(world, boss, dt) {
  if (!world.available(boss) || world.aiFrozen || world.finished || boss.brain > dt || boss.stamina <= 0 ||
      world.riposteState.active?.yielding.has(boss) || world.clock + .8 < boss.patch11SignatureReadyAt) return false;
  const target = world.attackTarget(boss);
  if (!target || Math.abs(angleDelta(boss.angle, facing(boss, target))) > .42 ||
      !world.lineOfSight(boss, target)) return false;
  const gap = distance(boss, target);
  const { signatures } = boss.npcProfile;
  for (let offset = 0; offset < signatures.length; offset++) {
    const slot = (boss.patch11SignatureCursor + offset) % signatures.length;
    const definition = signatures[slot];
    const { trigger, minRange, maxRange, phaseAt = 1 } = definition;
    if (gap < minRange || gap > maxRange || boss.hp > boss.maxHp * phaseAt ||
        (slot > 0 && world.clock < boss.patch11SpecialsUnlockAt)) continue;
    const reactive = trigger === 'guard' && target.guard || trigger === 'attack' && target.state === 'attack';
    if (world.clock + (reactive ? .8 : 0) < boss.patch11SignatureReadyAt) continue;
    const sequence = { definition, index: 0, target };
    boss.patch11Signature = sequence;
    if (!startStage(world, boss, sequence)) {
      finishSignature(world, boss);
      return false;
    }
    boss.patch11SignatureCursor = (slot + 1) % signatures.length;
    return true;
  }
  return false;
}

function impactZone(world, boss, sequence) {
  const { action, definition, index, zone } = sequence;
  zone.fired = true;
  world.emit('patch11ZoneImpact', boss, {
    signatureId: definition.id, stageIndex: index, x: zone.x, z: zone.z, radius: zone.radius, innerRadius: zone.innerRadius
  });
  if (zone.only) world.emit('swing', boss, { heavy: true, motion: action.motion });
  const y = world.ground(zone.x, zone.z);
  const data = {
    ar: boss.npcProfile.combat.ar * (zone.damage ?? 1),
    poise: zone.poise ?? 32,
    staminaDamage: zone.staminaDamage ?? 44,
    damageType: zone.damageType || 'normal',
    kind: 'heavy',
    unparryable: true,
    continuous: true,
    bleed: 0
  };
  for (const target of world.attackTargets(boss)) {
    const gap = distance(zone, target);
    if (gap < zone.innerRadius || gap > zone.radius ||
        target.y + (target.visualJump ?? 0) > y + ZONE_HEIGHT ||
        !world.lineOfSight(zone, target)) continue;
    const source = { ...boss, angle: facing(zone, target) };
    world.hit(source, target, data);
  }
}

function recordFollowUp(world, type, target) {
  const boss = world.patch11Boss;
  const sequence = boss?.patch11Signature;
  if (!sequence || !isPlaying(boss, sequence)) return;
  if (sequence.step.followUp === 'blocked' && type === 'block' && target === boss) sequence.conditionMet = true;
  if (sequence.step.followUp === 'guardbreak' && type === 'guardbreak' && target === sequence.target &&
      boss.time >= sequence.action.windup && boss.time < sequence.action.windup + sequence.action.active) {
    sequence.conditionMet = true;
  }
}

export function installBossSignatures(world) {
  const removeAI = installMethodLayer(world, 'ai', next => function (boss, dt) {
    if (boss === this.patch11Boss && trySignature(this, boss, dt)) return;
    return next.call(this, boss, dt);
  });
  const removeEmit = installMethodLayer(world, 'emit', next => function (type, target, extra) {
    if (type === 'block' || type === 'guardbreak') recordFollowUp(this, type, target);
    return next.call(this, type, target, extra);
  });
  const removeActorUpdate = installMethodLayer(world, 'updateActor', next => function (boss, dt) {
    const sequence = boss === this.patch11Boss ? boss.patch11Signature : null;
    if (!sequence) return next.call(this, boss, dt);
    if (!isPlaying(boss, sequence) || this.finished) {
      finishSignature(this, boss);
      boss.guard = false;
      return next.call(this, boss, dt);
    }
    const elapsed = boss.time + dt;
    const { zone, step, action, target } = sequence;
    if (step.guarded && elapsed >= action.windup) boss.guard = false;
    const result = next.call(this, boss, dt);
    if (zone && !zone.fired && elapsed >= zone.impactAt && isPlaying(boss, sequence) && !this.finished) {
      impactZone(this, boss, sequence);
    }
    if (isPlaying(boss, sequence) && !this.finished) return result;
    const complete = !this.finished && boss.state === 'idle' && elapsed >= action.duration;
    const canChain = complete && target.hp > 0 && (!step.followUp || sequence.conditionMet) &&
      sequence.index + 1 < sequence.definition.steps.length;
    if (canChain) {
      sequence.index++;
      if (startStage(this, boss, sequence)) return result;
    }
    finishSignature(this, boss);
    return result;
  });
  return () => {
    removeActorUpdate();
    removeEmit();
    removeAI();
  };
}
