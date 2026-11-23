import {
  KNIGHT_ENEMIES,
  KNIGHT_ATTACKS,
  knightAttack
} from '../data/knights.js';
import {
  clamp,
  angleDelta,
  distance,
  facing,
  forward,
  segmentDistance
} from '../core/math.js';

export function startKnightAttack(world, knight, id) {
  return world.startKnightAttack(knight, id);
}

export function knightAI(world, knight, deltaTime, target) {
  const knightDefinition = KNIGHT_ENEMIES[knight.type];
  const drill = world.enemyDrill;
  if (drill?.mode === 'repeat') {
    knight.speed = 0;
    if (!world.available(knight)) {
      return;
    }
    if (!KNIGHT_ATTACKS[knight.type][drill.attack]) {
      knight.guard = drill.attack === '@guard';
      knight.state = knight.guard ? 'guard' : 'idle';
      return;
    }
    knight.brain -= deltaTime;
    if (knight.brain <= 0) {
      knight.x = 0;
      knight.z = 0;
      knight.y = world.ground(0, 0);
      knight.angle = 0;
      startKnightAttack(world, knight, drill.attack);
      knight.brain = 1;
    }
    return;
  }
  if (!world.available(knight) || !target) {
    return;
  }
  const reachScale = knightDefinition.legacyScale;
  const scaledPlayerDistance = distance(knight, target) * reachScale;
  const turn = angleDelta(knight.angle, facing(knight, target));
  knight.angle += clamp(turn, -deltaTime * (knightDefinition.family === 'heavy' ? 1.3 : 2.5), deltaTime * (knightDefinition.family === 'heavy' ? 1.3 : 2.5));
  knight.brain -= deltaTime;
  knight.speed = 0;
  knight.guard = false;
  if (scaledPlayerDistance > 23) {
    return;
  }
  if (knight.ranged) {
    if (scaledPlayerDistance < 3.7) {
      startKnightAttack(world, knight, 'switchMelee');
      knight.brain = 0.5;
      return;
    }
    if (knight.brain <= 0 && Math.abs(turn) < 0.18) {
      startKnightAttack(world, knight, knight.type === 'silverGreatbow' ? 'greatShot' : 'shot');
      knight.brain = 1.2;
      return;
    }
  } else {
    if (knight.brain <= 0 && Math.abs(turn) < 0.45) {
      let pool;
      if (knightDefinition.family === 'heavy') {
        pool = scaledPlayerDistance > 3.8 && scaledPlayerDistance < 7 ? ['charge'] : scaledPlayerDistance < 3.3 ? ['swing', 'doubleSwing', 'slam', 'bash'] : [];
      } else if (knight.type === 'balderRapier') {
        pool = scaledPlayerDistance < 2.8 ? ['quickThrust', 'doubleThrust', 'parryStance'] : [];
      } else if (knight.type === 'silverSpear') {
        pool = scaledPlayerDistance > 4 && scaledPlayerDistance < 8 ? ['lunge'] : scaledPlayerDistance < 4 ? [
          'triplePoke',
          'spin',
          'spinThrust',
          'slowSpin',
          'shieldPierce',
          ...scaledPlayerDistance < 1.8 ? ['bash'] : []
        ] : [];
      } else if (knightDefinition.family === 'silver') {
        pool = scaledPlayerDistance > 3.7 && scaledPlayerDistance < 8 ? ['runningSlash'] : scaledPlayerDistance < 3 ? [
          'thrust',
          'rightSlash',
          'tripleSlash',
          'bashThrust',
          'shieldPierce',
          ...scaledPlayerDistance < 1.7 ? ['bash'] : []
        ] : [];
      } else {
        pool = scaledPlayerDistance < 2.8 ? [
          'thrust',
          'doubleThrust',
          'heavySlash',
          'doubleSlash',
          'tripleSlash',
          ...scaledPlayerDistance < 1.65 ? ['bash'] : []
        ] : [];
      }
      if (pool.length) {
        const id = pool[(knight.attackCycle || 0) % pool.length];
        knight.attackCycle = (knight.attackCycle || 0) + 1;
        startKnightAttack(world, knight, id);
        knight.brain = 0.75;
        return;
      }
    }
    const hold = knight.type === 'silverSpear' ? 2.7 : knightDefinition.family === 'heavy' ? 2 : 1.65;
    if (scaledPlayerDistance > hold) {
      const direction = forward(knight.angle);
      knight.speed = knightDefinition.family === 'heavy' ? 0.85 : scaledPlayerDistance > 6 ? 2 : 1.25;
      knight.x += direction.x * knight.speed * deltaTime;
      knight.z += direction.z * knight.speed * deltaTime;
    }
    knight.guard = knight.hasShield && knight.stamina > 20 && scaledPlayerDistance < 4 && Math.sin(world.clock * 0.9 + knight.id) > 0.2;
  }
  knight.state = knight.guard ? 'guard' : 'idle';
}

export function launchProjectile(world, knight, data) {
  const direction = forward(knight.angle);
  const height = data.projectile === 'greatArrow' ? 1.55 : 1.22;
  const projectile = {
    id: world.nextProjectileId++,
    owner: knight,
    kind: data.projectile,
    x: knight.x + direction.x * 0.65,
    z: knight.z + direction.z * 0.65,
    y: knight.y + height,
    angle: knight.angle,
    vx: direction.x * data.projectileSpeed,
    vz: direction.z * data.projectileSpeed,
    age: 0,
    life: 3,
    data: {
      ...data,
      hit: new Set()
    },
    length: data.projectile === 'greatArrow' ? 1.65 : 0.55
  };
  world.projectiles.push(projectile);
  world.emit('projectileFired', knight, { projectile: projectile.kind });
}

export function updateProjectiles(world, deltaTime) {
  for (const movingProjectile of world.projectiles) {
    const last = {
      x: movingProjectile.x,
      z: movingProjectile.z
    };
    movingProjectile.x += movingProjectile.vx * deltaTime;
    movingProjectile.z += movingProjectile.vz * deltaTime;
    movingProjectile.age += deltaTime;
    const target = world.attackTargets(movingProjectile.owner)
      .filter(actor => !movingProjectile.data.hit.has(actor.id) && segmentDistance(actor, last, movingProjectile) < 0.38 &&
        movingProjectile.y > actor.y + 0.12 && movingProjectile.y < actor.y + 1.95)
      .sort((first, second) => distance(first, last) - distance(second, last))[0];
    if (target) {
      const from = {
        ...movingProjectile.owner,
        x: last.x,
        z: last.z,
        angle: movingProjectile.angle
      };
      world.hit(from, target, movingProjectile.data);
      movingProjectile.data.hit.add(target.id);
      movingProjectile.age = movingProjectile.life;
    }
    if (world.ground(movingProjectile.x, movingProjectile.z) > movingProjectile.y) {
      movingProjectile.age = movingProjectile.life;
    }
  }
  world.projectiles = world.projectiles.filter(movingProjectile => movingProjectile.age < movingProjectile.life && Math.abs(movingProjectile.x) < 13 && Math.abs(movingProjectile.z) < 13);
}
