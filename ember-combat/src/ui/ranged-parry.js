import { PARRY, SHIELDS } from '../data/combat.js';
import { SIMULATION_STEP_SECONDS } from '../core/simulation.js';
import { STAMINA_MULTIPLIER, MAX_STAMINA_BONUS, INVULNERABILITY_SECONDS, CUE_SECONDS } from '../data/ranged-parry.js';

function createGauge(documentAdapter, hud) {
  if (!documentAdapter?.createElement) return null;
  const root = documentAdapter.getElementById?.('hud') || hud?.el;
  if (!root?.append) return null;

  const gauge = documentAdapter.createElement('div');
  gauge.id = 'ranged-parry';
  gauge.hidden = true;
  gauge.setAttribute('aria-label', '遠距離パリィ後の無敵時間');

  const heading = documentAdapter.createElement('div');
  heading.className = 'heading';
  const title = documentAdapter.createElement('span');
  title.textContent = '遠距離パリィ';
  const invulnerabilityMeter = documentAdapter.createElement('div');
  invulnerabilityMeter.className = 'invulnerability';
  invulnerabilityMeter.setAttribute('role', 'meter');
  invulnerabilityMeter.setAttribute('aria-label', '遠距離パリィ後の無敵時間');
  invulnerabilityMeter.setAttribute('aria-valuemin', '0');
  invulnerabilityMeter.setAttribute('aria-valuemax', String(INVULNERABILITY_SECONDS));
  const invulnerabilityFill = documentAdapter.createElement('i');
  invulnerabilityMeter.append(invulnerabilityFill);
  const invulnerabilityLabel = documentAdapter.createElement('span');
  invulnerabilityLabel.textContent = '無敵時間 0.0秒';
  heading.append(title, invulnerabilityLabel);

  gauge.append(heading, invulnerabilityMeter);
  root.append(gauge);

  return {
    gauge,
    invulnerabilityMeter,
    invulnerabilityFill,
    invulnerabilityLabel
  };
}

function createStaminaDisplay(documentAdapter) {
  const bar = documentAdapter?.getElementById?.('stamina-fill')?.parentElement;
  const meta = bar?.nextElementSibling;
  if (!meta?.classList?.contains('vital-meta')) return null;
  const segments = documentAdapter.createElement('span');
  segments.className = 'stamina-segments';
  segments.setAttribute('aria-hidden', 'true');
  const count = documentAdapter.createElement('span');
  count.className = 'stamina-count';
  const stance = documentAdapter.getElementById('stance-label');
  meta.insertBefore(count, stance);
  bar.append(segments);
  let displayedStages;

  return {
    update(stages) {
      if (displayedStages === stages) return;
      displayedStages = stages;
      const multiplier = STAMINA_MULTIPLIER ** stages;
      const progress = (multiplier - 1) / MAX_STAMINA_BONUS;
      bar.classList.toggle('stamina-expanded', stages > 0);
      bar.style.setProperty('--stamina-progress', String(progress));
      count.hidden = stages === 0;
      count.textContent = `ST +${ stages }段`;
      count.setAttribute('aria-label', `ST最大値 ${ stages }段階強化`);
      const additions = Array.from({ length: stages }, (_, index) => {
        const segment = documentAdapter.createElement('i');
        segment.style.left = `${ STAMINA_MULTIPLIER ** index / multiplier * 100 }%`;
        segment.style.right = `${ (1 - STAMINA_MULTIPLIER ** (index + 1) / multiplier) * 100 }%`;
        return segment;
      });
      segments.replaceChildren(...additions);
    }
  };
}

function impactSeconds(player, x, z, vx, vz, radius) {
  const dx = player.x - x;
  const dz = player.z - z;
  const gapSquared = dx * dx + dz * dz - radius * radius;
  if (gapSquared < 0) return 0;
  const speedSquared = vx * vx + vz * vz;
  const toward = dx * vx + dz * vz;
  const discriminant = toward * toward - speedSquared * gapSquared;
  if (speedSquared === 0 || toward <= 0 || discriminant <= 0) return Infinity;
  return (toward - Math.sqrt(discriminant)) / speedSquared;
}

function arrowImpact(world) {
  const player = world.player;
  let soonest = Infinity;
  for (const projectile of world.projectiles || []) {
    if (projectile.owner?.player !== false ||
      projectile.y <= player.y + 0.12 || projectile.y >= player.y + 1.95) continue;
    const impact = impactSeconds(player, projectile.x, projectile.z, projectile.vx, projectile.vz, 0.38);
    if (impact <= projectile.life - projectile.age) soonest = Math.min(soonest, impact);
  }
  return soonest;
}

function magicImpact(world, scene, samples) {
  if (!world.bossMode) return Infinity;
  const root = scene?.scene?.getObjectByName('boss-magic');
  if (!root) return Infinity;
  const player = world.player;
  let soonest = Infinity;
  for (const mesh of root.children) {
    const { x, y, z } = mesh.position;
    const [core, tail, glow] = mesh.children;
    const bolt = y === 1 && mesh.isGroup && mesh.children.length === 3 && core?.isMesh &&
      tail?.isMesh && tail.position.z === -0.48 && glow?.isSprite;
    const lightning = y === 0.045 && mesh.children.length === 6 && core?.scale.x === 1.05;
    if (!bolt && !lightning) continue;
    const clock = world.clock;
    let sample = samples.get(mesh);
    if (!sample) {
      sample = { x, z, clock, firstSeen: clock, vx: 0, vz: 0 };
      samples.set(mesh, sample);
    } else if (clock > sample.clock) {
      const elapsed = clock - sample.clock;
      Object.assign(sample, { x, z, clock, vx: (x - sample.x) / elapsed, vz: (z - sample.z) / elapsed });
    }
    if (Math.abs(player.y) >= 0.9) continue;
    if (bolt && (sample.vx || sample.vz)) {
      const radius = core.scale.x === 0.24 ? 0.57 : core.scale.x === 0.15 ? 0.52 : 0.55;
      soonest = Math.min(soonest, impactSeconds(player, x, z, sample.vx, sample.vz, radius));
    } else if (lightning && Math.hypot(x - player.x, z - player.z) < 1.37) {
      soonest = Math.min(soonest, Math.max(0, sample.firstSeen + 0.9 - SIMULATION_STEP_SECONDS - clock));
    }
  }
  return soonest;
}

function rangedParryCue(world, scene, samples) {
  const player = world.player;
  if (!player.witchPlayer && (player.twoHand || !player.hasShield || SHIELDS[player.shield]?.noParry)) return null;
  const remaining = Math.min(arrowImpact(world), magicImpact(world, scene, samples));
  if (remaining > CUE_SECONDS) return null;
  const step = SIMULATION_STEP_SECONDS;
  const contactTime = (Math.floor(remaining / step) + 1) * step;
  return {
    remaining,
    progress: 1 - remaining / CUE_SECONDS,
    orangeStart: 1 - (PARRY.end - step) / CUE_SECONDS,
    orangeEnd: 1 - (PARRY.start - step) / CUE_SECONDS,
    phase: contactTime >= PARRY.end ? 'wait' : contactTime < PARRY.start ? 'danger' : 'ready',
    canInput: world.available(player)
  };
}

function updateGauge(gauge, world, state, visible) {
  if (!gauge) return;
  const remaining = Math.max(0, Math.min(INVULNERABILITY_SECONDS, state.invulnerableUntil - world.clock));
  const invulnerable = visible && remaining > 0;
  gauge.gauge.hidden = !invulnerable;
  gauge.gauge.dataset.invulnerable = String(invulnerable);
  if (!invulnerable) return;
  gauge.invulnerabilityFill.style.width = `${ remaining / INVULNERABILITY_SECONDS * 100 }%`;
  gauge.invulnerabilityMeter.setAttribute('aria-valuenow', remaining.toFixed(2));
  gauge.invulnerabilityMeter.setAttribute('aria-valuetext', `無敵時間 残り${ remaining.toFixed(1) }秒`);
  gauge.invulnerabilityLabel.textContent = `無敵時間 ${ remaining.toFixed(1) }秒`;
}

export class RangedParryDisplay {
  constructor(documentAdapter, hud) {
    this.gauge = createGauge(documentAdapter, hud);
    this.stamina = createStaminaDisplay(documentAdapter);
    this.samples = new WeakMap();
    this.state = null;
    this.testPlayer = null;
  }
  reset(world) {
    this.state = world.rangedParryState;
    if (this.testPlayer !== world.player) this.testPlayer = null;
    this.samples = new WeakMap();
    this.stamina?.update(0);
    updateGauge(this.gauge, world, this.state, false);
  }
  update(world, scene, active, timingEnabled) {
    if (this.state !== world.rangedParryState) this.reset(world);
    const visible = active && world.player.hp > 0 && !world.finished &&
      world.enemyDrill?.mode !== 'preview' && world.knightDrill?.mode !== 'preview';
    this.stamina?.update(this.state.stages);
    updateGauge(this.gauge, world, this.state, visible);
    return visible && (timingEnabled || this.testPlayer === world.player)
      ? rangedParryCue(world, scene, this.samples) : null;
  }
}
