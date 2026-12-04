import * as THREE from 'three';
import { ARENA_HALF_EXTENT } from './src/combat/ground-motion.js';
import { clamp, distance, facing, forward } from './src/core/math.js';
import { installMethodLayer } from './src/core/method-layers.js';

const CHOICE_AFTER_WAVE = 3;
const RADIUS = 0.95;
const PORTAL_SPACING = 1.75;
const HEALTH_MULTIPLIER = 3;
const ATTACK_MULTIPLIER = 2;
const PAYOUT_MULTIPLIER = 2;
const OPTIONS = [
  { id: 'normal', label: 'ノーマル', color: '#a6e7df' },
  { id: 'high', label: 'ハイステークス', color: '#ffc174' }
];

function placeChoices(world, yaw) {
  const player = world.player;
  const center = { x: 0, z: 0 };
  let direction = forward(yaw ?? player.angle);
  const limit = ARENA_HALF_EXTENT - RADIUS;
  const centerInDirection = () => ({ x: player.x + direction.x * 4, z: player.z + direction.z * 4 });
  let position = centerInDirection();
  if (Math.abs(position.x) > limit || Math.abs(position.z) > limit) {
    direction = forward(facing(player, center));
    position = centerInDirection();
  }
  const side = { x: -direction.z * PORTAL_SPACING, z: direction.x * PORTAL_SPACING };
  const xLimit = limit - Math.abs(side.x);
  const zLimit = limit - Math.abs(side.z);
  const x = clamp(position.x, -xLimit, xLimit);
  const z = clamp(position.z, -zLimit, zLimit);
  return OPTIONS.map((option, index) => {
    const sign = index === 0 ? -1 : 1;
    const px = x + side.x * sign;
    const pz = z + side.z * sign;
    return { ...option, x: px, y: world.ground(px, pz), z: pz };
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

function showChoices(scene, doc, choices, wager) {
  const hud = doc?.getElementById('hud');
  if (!scene?.scene || !hud) return null;
  const root = new THREE.Group();
  root.name = 'patch9-wave-choice';
  const signs = choices.map(choice => {
    const portal = new THREE.Group();
    portal.name = `patch9-${choice.id}`;
    portal.position.set(choice.x, choice.y, choice.z);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(RADIUS - 0.1, RADIUS, 48),
      new THREE.MeshBasicMaterial({ color: choice.color, toneMapped: false })
    );
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(RADIUS - 0.1, 48),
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
  let startingSouls = world.totalSouls;
  let choices = null;
  let choiceDisplay = null;
  let selected = null;
  let wager = 0;
  const strengthened = new Set();
  const inWaveRun = () => world.waveMode && !world.bossMode;
  const clearChoices = () => {
    choiceDisplay?.dispose();
    choiceDisplay = null;
    choices = null;
  };

  if (scene?.update) {
    installMethodLayer(scene, 'update', next => function (...args) {
      if (choices) this.shake = 0;
      const result = next.apply(this, args);
      choiceDisplay?.update();
      return result;
    });
  }

  installMethodLayer(world, 'reset', next => function (...args) {
    clearChoices();
    selected = null;
    wager = 0;
    strengthened.clear();
    const result = next.apply(this, args);
    startingSouls = this.totalSouls;
    return result;
  });

  installMethodLayer(world, 'spawnWave', next => function (...args) {
    if (inWaveRun() && !this.finished && this.wavePending && this.wave === CHOICE_AFTER_WAVE && !selected) {
      if (!choices) {
        this.projectiles.length = 0;
        wager = Math.max(0, Math.min(this.souls, this.totalSouls - startingSouls));
        choices = placeChoices(this, scene?.yaw);
        choiceDisplay = showChoices(scene, doc, choices, wager);
      }
      return;
    }
    const firstNewEnemy = this.enemies.length;
    const result = next.apply(this, args);
    if (selected === 'high' && inWaveRun()) {
      for (const enemy of this.enemies.slice(firstNewEnemy)) {
        enemy.hp = enemy.maxHp = Math.round(enemy.maxHp * HEALTH_MULTIPLIER);
        strengthened.add(enemy.id);
      }
    }
    return result;
  });

  installMethodLayer(world, 'step', next => function (...args) {
    const wasChoosing = Boolean(choices);
    const result = next.apply(this, args);
    if (!result || !wasChoosing || !choices || this.finished || this.player.hp <= 0) return result;
    const choice = choices.find(point => distance(point, this.player) <= RADIUS && Math.abs(this.player.y - point.y) < 0.75);
    if (!choice) return result;
    selected = choice.id;
    clearChoices();
    if (selected === 'high' && wager) {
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
    const attack = target.player && strengthened.has(attacker.id) ? { ...data, ar: data.ar * ATTACK_MULTIPLIER } : data;
    return next.call(this, attacker, target, attack, ...args);
  });

  installMethodLayer(world, 'kill', next => function (actor, ...args) {
    const result = next.call(this, actor, ...args);
    if (this.finished) {
      if (selected === 'high' && wager && this.outcome === 'victory') {
        const payout = wager * PAYOUT_MULTIPLIER;
        this.souls += payout;
        this.progression?.earn(payout);
      }
      wager = 0;
      clearChoices();
    }
    return result;
  });

  return context.patch9 = {
    get choosing() { return choices !== null; }
  };
}
