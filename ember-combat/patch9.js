import * as THREE from 'three';
import { ARENA_HALF_EXTENT } from './src/combat/ground-motion.js';
import { clamp, distance, facing, forward } from './src/core/math.js';
import { installMethodLayer } from './src/core/method-layers.js';

const CHOICE_AFTER_WAVE = 3;
const PORTAL_RADIUS = 0.95;
const PORTAL_SIDE_OFFSET = 1.75;
const PORTAL_FORWARD_OFFSET = 4;
const HEALTH_MULTIPLIER = 3;
const ATTACK_MULTIPLIER = 2;
const PAYOUT_MULTIPLIER = 2;
const DIFFICULTY_OPTIONS = [
  { id: 'normal', label: 'ノーマル', color: '#a6e7df' },
  { id: 'high', label: 'ハイステークス', color: '#ffc174' }
];

function positionDifficultyPortals(world, yaw) {
  const player = world.player;
  const arenaCenter = { x: 0, z: 0 };
  let direction = forward(yaw ?? player.angle);
  const portalCenterLimit = ARENA_HALF_EXTENT - PORTAL_RADIUS;
  const projectRowCenter = () => ({
    x: player.x + direction.x * PORTAL_FORWARD_OFFSET,
    z: player.z + direction.z * PORTAL_FORWARD_OFFSET
  });
  let rowCenter = projectRowCenter();
  if (Math.abs(rowCenter.x) > portalCenterLimit || Math.abs(rowCenter.z) > portalCenterLimit) {
    direction = forward(facing(player, arenaCenter));
    rowCenter = projectRowCenter();
  }
  const sideOffset = { x: -direction.z * PORTAL_SIDE_OFFSET, z: direction.x * PORTAL_SIDE_OFFSET };
  const xLimit = portalCenterLimit - Math.abs(sideOffset.x);
  const zLimit = portalCenterLimit - Math.abs(sideOffset.z);
  const rowX = clamp(rowCenter.x, -xLimit, xLimit);
  const rowZ = clamp(rowCenter.z, -zLimit, zLimit);
  return DIFFICULTY_OPTIONS.map((option, index) => {
    const side = index === 0 ? -1 : 1;
    const portalX = rowX + sideOffset.x * side;
    const portalZ = rowZ + sideOffset.z * side;
    return { ...option, x: portalX, y: world.ground(portalX, portalZ), z: portalZ };
  });
}

function createSign(doc, choice, wager) {
  const sign = doc.createElement('div');
  sign.className = 'patch9-choice-sign';
  sign.hidden = true;
  sign.style.color = choice.color;
  const title = doc.createElement('strong');
  title.textContent = choice.label;
  const detail = doc.createElement('small');
  detail.textContent = choice.id === 'high' ? `${wager.toLocaleString()} SOULS を賭ける` : '通常の難易度で続行';
  sign.append(title, detail);
  return sign;
}

function showDifficultyPortals(scene, doc, choices, wager) {
  const hud = doc?.getElementById('hud');
  if (!scene?.scene || !hud) return null;
  const root = new THREE.Group();
  root.name = 'patch9-wave-choice';
  const signs = choices.map(choice => {
    const portal = new THREE.Group();
    portal.name = `patch9-${choice.id}`;
    portal.position.set(choice.x, choice.y, choice.z);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(PORTAL_RADIUS - 0.1, PORTAL_RADIUS, 48),
      new THREE.MeshBasicMaterial({ color: choice.color, toneMapped: false })
    );
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(PORTAL_RADIUS - 0.1, 48),
      new THREE.MeshBasicMaterial({ color: choice.color, transparent: true, opacity: 0.22, depthWrite: false })
    );
    ring.rotation.x = floor.rotation.x = -Math.PI / 2;
    ring.position.y = 0.07;
    floor.position.y = 0.05;
    floor.renderOrder = 1;
    portal.add(floor, ring);
    root.add(portal);
    const sign = createSign(doc, choice, wager);
    hud.append(sign);
    return { choice, sign };
  });
  scene.scene.add(root);
  const prompt = doc.createElement('div');
  prompt.id = 'patch9-choice-prompt';
  prompt.setAttribute('role', 'status');
  const instruction = doc.createElement('strong');
  instruction.textContent = '円に入って残りのウェーブの難易度を選択';
  const terms = doc.createElement('div');
  terms.textContent = `ハイステークス：敵HP ${HEALTH_MULTIPLIER}倍・攻撃力 ${ATTACK_MULTIPLIER}倍。全クリアで賭け金が${PAYOUT_MULTIPLIER}倍、敗北・リタイアで没収。`;
  prompt.append(instruction, terms);
  hud.append(prompt);
  const damageFlash = doc.getElementById('damage-flash');
  const wasFlashHidden = damageFlash?.hidden;
  if (damageFlash) damageFlash.hidden = true;
  return {
    update() {
      for (const { choice, sign } of signs) {
        const { x, y, visible } = scene.project(choice, 1.65);
        sign.hidden = !visible;
        if (visible) {
          sign.style.left = `${x}px`;
          sign.style.top = `${y}px`;
        }
      }
    },
    dispose() {
      root.removeFromParent();
      root.traverse(object => {
        if (object.isMesh) {
          object.geometry.dispose();
          object.material.dispose();
        }
      });
      for (const { sign } of signs) sign.remove();
      prompt.remove();
      if (damageFlash) damageFlash.hidden = wasFlashHidden;
    }
  };
}

export function installPatch9(context) {
  if (context.patch9) return context.patch9;
  const { world, scene, document: doc = globalThis.document } = context;
  let totalSoulsAtRunStart = world.totalSouls;
  let difficultyPortals = null;
  let difficultyDisplay = null;
  let selectedDifficulty = null;
  let wager = 0;
  const highStakesEnemyIds = new Set();
  const isRegularWaveRun = () => world.waveMode && !world.bossMode;
  const clearDifficultyPortals = () => {
    difficultyDisplay?.dispose();
    difficultyDisplay = null;
    difficultyPortals = null;
  };

  if (scene?.update) {
    installMethodLayer(scene, 'update', next => function (...args) {
      if (difficultyPortals) this.shake = 0;
      const result = next.apply(this, args);
      difficultyDisplay?.update();
      return result;
    });
  }

  installMethodLayer(world, 'reset', next => function (...args) {
    clearDifficultyPortals();
    selectedDifficulty = null;
    wager = 0;
    highStakesEnemyIds.clear();
    const result = next.apply(this, args);
    totalSoulsAtRunStart = this.totalSouls;
    return result;
  });

  installMethodLayer(world, 'spawnWave', next => function (healthMultiplier = 1) {
    if (isRegularWaveRun() && !this.finished && this.wavePending && this.wave === CHOICE_AFTER_WAVE && !selectedDifficulty) {
      if (!difficultyPortals) {
        this.projectiles.length = 0;
        wager = Math.max(0, Math.min(this.souls, this.totalSouls - totalSoulsAtRunStart));
        difficultyPortals = positionDifficultyPortals(this, scene?.yaw);
        difficultyDisplay = showDifficultyPortals(scene, doc, difficultyPortals, wager);
      }
      return;
    }
    const firstNewEnemyIndex = this.enemies.length;
    const highStakes = selectedDifficulty === 'high' && isRegularWaveRun();
    const result = next.call(this, highStakes ? healthMultiplier * HEALTH_MULTIPLIER : healthMultiplier);
    if (highStakes) {
      for (const enemy of this.enemies.slice(firstNewEnemyIndex)) {
        highStakesEnemyIds.add(enemy.id);
      }
    }
    return result;
  });

  installMethodLayer(world, 'step', next => function (...args) {
    const portalsWereAvailable = Boolean(difficultyPortals);
    const result = next.apply(this, args);
    if (!result || !portalsWereAvailable || !difficultyPortals || this.finished || this.player.hp <= 0) return result;
    const enteredPortal = difficultyPortals.find(candidatePortal =>
      distance(candidatePortal, this.player) <= PORTAL_RADIUS && Math.abs(this.player.y - candidatePortal.y) < 0.75
    );
    if (!enteredPortal) return result;
    selectedDifficulty = enteredPortal.id;
    clearDifficultyPortals();
    if (selectedDifficulty === 'high' && wager) {
      this.souls -= wager;
      if (this.progression) {
        this.progression.data.souls -= wager;
        this.progression.save();
      }
    } else {
      wager = 0;
    }
    this.spawnWave();
    return result;
  });

  installMethodLayer(world, 'resolveHit', next => function (attacker, target, data, ...args) {
    const attack = target.player && highStakesEnemyIds.has(attacker.id) ? { ...data, ar: data.ar * ATTACK_MULTIPLIER } : data;
    return next.call(this, attacker, target, attack, ...args);
  });

  installMethodLayer(world, 'kill', next => function (actor, ...args) {
    const result = next.call(this, actor, ...args);
    if (this.finished) {
      if (selectedDifficulty === 'high' && wager && this.outcome === 'victory') {
        const payout = wager * PAYOUT_MULTIPLIER;
        this.souls += payout;
        this.progression?.earn(payout);
      }
      wager = 0;
      clearDifficultyPortals();
    }
    return result;
  });

  return context.patch9 = {
    get choosing() { return difficultyPortals !== null; }
  };
}
