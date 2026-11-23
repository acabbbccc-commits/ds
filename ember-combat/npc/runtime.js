import { Group, Mesh, MeshBasicMaterial, OctahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import { actor } from '../src/combat/actor.js';
import { ARENA_HALF_EXTENT } from '../src/combat/ground-motion.js';
import { angleDelta, clamp, distance, facing, forward } from '../src/core/math.js';
import { installMethodLayer } from '../src/core/method-layers.js';
import { MOVES, instantiateMove } from '../src/data/moves.js';
import { basicMoveId } from '../src/data/weapons.js';
import { createNpcModel } from './model.js';
import { NPCS, NPC_STATUS } from './registry.js';

const MOVE = MOVES[basicMoveId('sword', 'light')];
const SWEEPS = new Set(['slash', 'backcut', 'hook']);
const OVERHEAD = new Set(['cleave']);
const BODY_CONTACT = new Set(['bash', 'kick']);
const DEFAULT_TURN_SPEED = 3.2;
const CONTACT_PADDING = 0.25;
const CORPSE_TIME = 1.45;

export function createNpcAttackData(npc, attack, combatant) {
  const { windup, active, recovery, reach, arc = 1, advance = 0, projectile } = attack;
  const sweep = SWEEPS.has(attack.motion);
  const overhead = OVERHEAD.has(attack.motion);
  const motion = sweep ? 'slash' : overhead ? 'overhead' : BODY_CONTACT.has(attack.motion) ? 'shieldBash' : 'thrust';
  const damage = attack.damage ?? 1;
  return {
    ...instantiateMove(MOVE, combatant),
    kind: overhead || damage >= 1.25 ? 'heavy' : 'light',
    attackId: attack.id,
    label: attack.label,
    npcAttack: attack,
    motion,
    projectile: projectile ? 'npcShot' : undefined,
    projectileSpeed: projectile?.speed,
    windup,
    active,
    recovery,
    duration: windup + active + recovery,
    range: reach,
    lunge: advance,
    ar: npc.combat.ar * damage * (combatant.npcAttackPowerScale ?? 1),
    cost: attack.cost ?? (overhead ? 21 : 14),
    poise: attack.poise ?? (overhead ? 42 : 23),
    staminaDamage: attack.staminaDamage ?? (overhead ? 57 : 36),
    combo: attack.motion === 'backcut' ? 1 : 0,
    continuous: Boolean(projectile),
    unparryable: Boolean(projectile || attack.unparryable),
    trajectory: { start: arc / 2, travel: arc, interpolation: 'smooth' }
  };
}

function startNpcAttack(world, enemy, attack) {
  const data = createNpcAttackData(enemy.npcProfile, attack, enemy);
  if (!world.spend(enemy, data.cost)) return false;
  world.setState(enemy, 'attack', data.duration, data);
  world.emit('attackStart', enemy, {
    kind: attack.id, moveId: data.moveId, motionId: data.motionId, motion: data.motion, label: attack.label
  });
  enemy.speed = 0;
  enemy.brain = enemy.npcProfile.combat.attackPause;
  return true;
}

function selectAttack(enemy, gap) {
  const { attacks } = enemy.npcProfile.combat;
  for (let offset = 0; offset < attacks.length; offset++) {
    const index = (enemy.npcAttackCursor + offset) % attacks.length;
    const attack = attacks[index];
    const effectiveReach = attack.projectile
      ? Math.min(attack.reach, attack.projectile.range)
      : attack.reach + Math.max(0, attack.advance ?? 0) + CONTACT_PADDING;
    const minimumDistance = attack.minRange ?? (attack.projectile ? enemy.npcProjectileMinRange : 0);
    if (gap <= effectiveReach && gap >= minimumDistance) return [attack, index];
  }
  return [];
}

export function updateNpcAI(world, enemy, target, dt) {
  if (world.finished || !target || target.hp <= 0 || world.riposteState.active?.yielding.has(enemy)) {
    enemy.speed = 0;
    return;
  }
  if (!world.available(enemy) || enemy.hp <= 0) return;
  const { combat } = enemy.npcProfile;
  const gap = distance(enemy, target);
  const turn = angleDelta(enemy.angle, facing(enemy, target));
  const maxTurn = dt * (combat.turnSpeed ?? DEFAULT_TURN_SPEED);
  enemy.angle += clamp(turn, -maxTurn, maxTurn);
  enemy.brain -= dt;
  enemy.speed = 0;

  const [attack, attackIndex] = selectAttack(enemy, gap);
  const seesTarget = world.lineOfSight(enemy, target);
  if (attack && enemy.brain <= 0 && Math.abs(turn) <= 0.35 && seesTarget) {
    if (startNpcAttack(world, enemy, attack)) {
      enemy.npcAttackCursor = (attackIndex + 1) % combat.attacks.length;
      return;
    }
  }

  const canGuard = enemy.hasShield && enemy.stamina > 19 && gap < enemy.npcMeleeReach + 1;
  enemy.guard = canGuard && Math.abs(turn) < 0.8 && Math.sin(world.clock * 4 + enemy.npcAttackCursor) > 0.1;
  enemy.state = enemy.guard ? 'guard' : 'idle';
  const walking = forward(enemy.angle);
  let stride = 0;
  if ((!attack || !seesTarget) && gap > enemy.npcMeleeReach * 0.75) stride = combat.speed;
  if (gap < 1.2 && enemy.npcMeleeReach === 0) stride = -combat.speed * 0.7;
  if (enemy.guard) stride *= 0.42;
  enemy.speed = Math.abs(stride);
  enemy.x += walking.x * stride * dt;
  enemy.z += walking.z * stride * dt;
}

function spawnEnemy(world, profile, index) {
  const player = world.player;
  const margin = ARENA_HALF_EXTENT - 1;
  const towardCenter = distance(player, { x: 0, z: 0 }) > 4 ? facing(player, { x: 0, z: 0 }) : player.angle;
  const direction = forward(towardCenter + (index % 3 - 1) * 0.33);
  const x = clamp(player.x + direction.x * 5.1, -margin, margin);
  const z = clamp(player.z + direction.z * 5.1, -margin, margin);
  return createNpcCombatant(world, profile, { x, z, angle: facing({ x, z }, player), brain: index ? 1.2 : 0.65 });
}

export function createNpcCombatant(world, profile, { x, z, angle = 0, brain = 0.65, ...overrides }) {
  const { combat } = profile;
  const { hp: maxHp, stamina: maxStamina, poise: maxPoise, shield, souls: soulReward } = combat;
  const reach = Math.max(0, ...combat.attacks.filter(attack => !attack.projectile).map(attack => attack.reach));
  return actor('soldier', x, z, {
    y: world.ground(x, z), angle, hp: maxHp, maxHp, stamina: maxStamina, maxStamina,
    weapon: 'sword', shield: shield ?? 'kite', soulReward, poise: maxPoise, maxPoise, hasShield: Boolean(shield),
    brain, npcProfile: profile, npcAttackCursor: 0, npcMeleeReach: reach,
    npcProjectileMinRange: reach ? Math.max(1.7, reach * 0.75) : 0, ...overrides
  });
}

function createNpcRig(enemy) {
  const model = createNpcModel(enemy.npcProfile, { battleColor: enemy.npcTeamColor });
  const shell = new Group();
  shell.name = `npc-${enemy.npcProfile.id}`;
  shell.userData.actor = enemy;
  shell.add(model.root);
  let x = enemy.x;
  let z = enemy.z;
  const rig = {
    root: shell,
    actor: enemy,
    npcRig: true,
    update(deltaTime, clock) {
      shell.position.set(enemy.x, enemy.y + (enemy.visualJump || 0), enemy.z);
      shell.rotation.y = enemy.angle;
      const state = enemy.data.npcAnimation ? 'attack' : enemy.state === 'idle' && enemy.speed > 0 ? 'walk' : enemy.state;
      const time = state === 'idle' || state === 'guard' ? clock : enemy.time;
      const walking = state === 'walk' || state === 'guard';
      const distance = walking ? Math.hypot(enemy.x - x, enemy.z - z) : 0;
      const attack = state === 'attack' ? enemy.data.npcAnimation ?? enemy.data.npcAttack : undefined;
      x = enemy.x;
      z = enemy.z;
      model.play(state, time, deltaTime, attack, { clock, speed: enemy.speed, duration: enemy.duration, distance });
    },
    dispose() {
      model.dispose();
    }
  };
  rig.update(0, 0);
  return rig;
}

export function syncNpcRigs(scene, actors) {
  for (const enemy of actors) {
    if (!enemy.npcProfile) continue;
    const index = scene.rigs.findIndex(rig => rig.actor === enemy);
    const existing = scene.rigs[index];
    if (existing?.npcRig) continue;
    const rig = createNpcRig(enemy);
    if (existing) {
      existing.root.removeFromParent();
      existing.dispose();
      scene.rigs[index] = rig;
    } else {
      scene.rigs.push(rig);
    }
    scene.scene.add(rig.root);
  }
}

function paintProjectile(mesh, data) {
  const { projectile, effect, motion } = data.npcAttack;
  const { color, radius } = projectile;
  for (const geometry of new Set(mesh.children.map(child => child.geometry))) geometry.dispose();
  for (const material of new Set(mesh.children.map(child => child.material))) material.dispose();
  const material = new MeshBasicMaterial({ color, toneMapped: false });
  mesh.clear();
  if (effect === 'ring') {
    const ring = new Mesh(new TorusGeometry(radius, radius * .16, 7, 22), material);
    const echo = new Mesh(ring.geometry.clone(), material.clone());
    echo.scale.setScalar(.69);
    echo.position.z = -.72 * radius;
    mesh.add(ring, echo);
  } else if (effect === 'shard' || effect === 'arrow' || motion === 'shoot') {
    const shard = new Mesh(new OctahedronGeometry(radius), material);
    shard.scale.z = motion === 'shoot' ? 3.6 : 1.9;
    if (motion !== 'shoot') shard.rotation.z = .51;
    mesh.add(shard);
  } else if (effect === 'ember') {
    const geometry = new OctahedronGeometry(radius);
    const centre = new Mesh(geometry, material);
    centre.scale.z = 1.35;
    const tail = new Mesh(geometry.clone(), material.clone());
    tail.scale.set(.43, .43, .95);
    tail.position.z = -1.43 * radius;
    mesh.add(centre, tail);
  } else {
    mesh.add(new Mesh(new SphereGeometry(radius, 10, 8), material));
  }
  mesh.userData.npcProjectile = true;
}

function addTitlePanel(doc, start) {
  const aside = doc.createElement('section');
  aside.id = 'npc-encounters';
  aside.className = 'enemy-catalog';
  aside.setAttribute('aria-labelledby', 'npc-encounters-title');
  const title = doc.createElement('h2');
  title.id = 'npc-encounters-title';
  title.textContent = '人型NPCとの対戦';
  const heading = doc.createElement('div');
  heading.className = 'enemy-catalog-heading';
  heading.append(title);

  const select = doc.createElement('select');
  select.id = 'npc-opponent';
  select.setAttribute('aria-label', '対戦相手');
  for (const npc of NPCS) {
    const option = doc.createElement('option');
    option.value = npc.id;
    option.textContent = npc.name;
    select.append(option);
  }
  const makeButton = (id, label, onClick) => {
    const button = doc.createElement('button');
    button.type = 'button';
    button.id = id;
    button.textContent = label;
    button.onclick = onClick;
    return button;
  };
  const changeSelection = step => {
    select.selectedIndex = (select.selectedIndex + step + NPCS.length) % NPCS.length;
  };
  const previous = makeButton('npc-previous', '前のNPC', () => changeSelection(-1));
  const next = makeButton('npc-next', '次のNPC', () => changeSelection(1));
  const duel = makeButton('npc-duel-button', '1対1で戦う', () => start(select.value));
  const series = makeButton('npc-series-button', `${NPCS.length}体と連戦`, () => start('series'));
  const preview = doc.createElement('a');
  preview.id = 'npc-preview-link';
  preview.setAttribute('href', './npc/preview_npc.html');
  preview.textContent = '3Dモデル・モーション・参考画像';
  const selection = doc.createElement('div');
  selection.className = 'enemy-preview-buttons';
  selection.append(previous, next, duel, series);
  aside.append(heading, select, selection, preview);
  doc.querySelector('.start-buttons')?.after(aside);
  return { aside, buttons: [select, previous, next, duel, series, preview] };
}

export function installNpcRuntime(app, doc = globalThis.document, { showEncounters = true } = {}) {
  if (app.patch10) return app.patch10;
  const { world, scene, hud } = app;
  const roster = new Map(NPCS.map(npc => [npc.id, npc]));
  let requested = null;
  let session = null;
  const undo = [];

  const layer = (target, name, override) => {
    undo.push(installMethodLayer(target, name, next => function (...args) {
      return override.call(this, next.bind(this), ...args);
    }));
  };

  function start(id) {
    const opponents = id === 'series' ? NPCS : [roster.get(id)];
    if (!opponents[0]) throw new RangeError(`不明なNPC ID ${id}`);
    requested = opponents;
    try {
      app.startMode('npc');
    } finally {
      requested = null;
    }
  }

  layer(world, 'reset', function (next, options = this.options) {
    const opponents = requested ?? (options.mode === 'npc' ? session?.opponents : null);
    session = null;
    if (!opponents) return next(options);
    const result = next({ ...options, mode: 'npc', encounter: 'soldier' });
    session = { opponents, index: 0 };
    this.enemies = [spawnEnemy(this, opponents[0], 0)];
    this.say(`対戦相手 ${opponents[0].name}`);
    return result;
  });

  layer(world, 'ai', function (next, enemy, dt) {
    if (enemy.npcProfile) return updateNpcAI(this, enemy, this.attackTarget(enemy), dt);
    return next(enemy, dt);
  });

  layer(world, 'kill', function (next, enemy, ...args) {
    if (session && enemy.npcProfile && enemy.state !== 'dead' && !this.finished && this.player.hp > 0 &&
        enemy.npcProfile === session.opponents[session.index] && session.index + 1 < session.opponents.length) {
      const successor = session.opponents[++session.index];
      this.enemies.push(spawnEnemy(this, successor, session.index));
      this.say(`${session.index + 1} / ${session.opponents.length}　${successor.name}`);
    }
    return next(enemy, ...args);
  });

  layer(world, 'step', function (next, ...args) {
    const result = next(...args);
    if (!session || this.finished) return result;
    const expired = this.enemies.filter(enemy => enemy.npcProfile && enemy.state === 'dead' && enemy.time > CORPSE_TIME);
    if (expired.length) {
      this.enemies = this.enemies.filter(enemy => !expired.includes(enemy));
      for (const enemy of expired) {
        const index = scene.rigs.findIndex(rig => rig.actor === enemy);
        if (index >= 0) {
          const [rig] = scene.rigs.splice(index, 1);
          rig.root.removeFromParent();
          rig.dispose();
        }
        hud.enemyEls.get(enemy.id)?.remove();
        hud.enemyEls.delete(enemy.id);
      }
    }
    return result;
  });

  layer(world, 'emit', function (next, type, enemy, extra) {
    if (type === 'projectileFired' && enemy?.data.npcAttack?.projectile) {
      const projectile = this.projectiles.at(-1);
      const config = enemy.data.npcAttack.projectile;
      if (projectile?.owner === enemy) {
        projectile.life = config.range / config.speed;
        projectile.y = enemy.y + 1.18;
      }
    }
    return next(type, enemy, extra);
  });

  layer(scene, 'bind', function (next, currentWorld) {
    const result = next(currentWorld);
    syncNpcRigs(this, [currentWorld.player, ...currentWorld.enemies]);
    return result;
  });

  layer(scene, 'update', function (next, ...args) {
    syncNpcRigs(this, [world.player, ...world.enemies]);
    return next(...args);
  });

  layer(scene, 'updateProjectiles', function (next, ...args) {
    const result = next(...args);
    for (const projectile of world.projectiles) {
      if (!projectile.data.npcAttack?.projectile) continue;
      const mesh = this.projectileMeshes.get(projectile.id);
      if (mesh && !mesh.userData.npcProjectile) paintProjectile(mesh, projectile.data);
    }
    return result;
  });

  layer(scene, 'project', function (next, enemy, height, ...args) {
    const adjusted = enemy.npcProfile && height === 2.5 ? enemy.npcProfile.height + 0.25 : height;
    return next(enemy, adjusted, ...args);
  });

  layer(hud, 'syncEnemies', function (next, currentWorld) {
    const result = next(currentWorld);
    for (const enemy of currentWorld.enemies) {
      if (!enemy.npcProfile) continue;
      const label = this.enemyEls.get(enemy.id)?.firstElementChild;
      if (label && label.textContent !== enemy.npcProfile.name) label.textContent = enemy.npcProfile.name;
    }
    return result;
  });

  layer(hud, 'updateWave', function (next, currentWorld) {
    const result = next(currentWorld);
    if (!session || !doc || session.opponents.length < 2) return result;
    const status = doc.getElementById('wave-status');
    if (status) {
      status.hidden = false;
      status.textContent = `人型NPC連戦　${session.index + 1} / ${session.opponents.length}`;
    }
    return result;
  });

  const panel = doc && showEncounters ? addTitlePanel(doc, start) : null;
  const navigation = app.enemyPreview?.buttons;
  if (panel && navigation) navigation.push(...panel.buttons);
  const api = {
    roster: NPCS,
    statuses: NPC_STATUS,
    start,
    get current() { return session?.opponents[session.index] ?? null; },
    uninstall() {
      if (app.patch10 !== api) return;
      const returnHome = Boolean(session);
      session = null;
      for (const remove of undo.reverse()) remove();
      if (panel) {
        for (const button of panel.buttons) {
          const index = navigation?.indexOf(button) ?? -1;
          if (index >= 0) navigation.splice(index, 1);
        }
        panel.aside.remove();
      }
      delete app.patch10;
      if (returnHome) app.home();
    }
  };
  app.patch10 = api;
  return api;
}
